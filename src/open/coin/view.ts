// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — pure helpers of the «Coin» tab (unit-tested in view.test.ts):
// relative time of a news item, compact token amounts, error causes of the two calls.
// ═══════════════════════════════════════════════════════════════════

import { formatFixed, type ShellLocale } from '@/open/shell/format'
import { COIN_OVERRIDES } from '@/server/cg/markets'

const DASH = '—'

/**
 * Coin to describe for an asset. BTC, ETH, SOL and BNB are charted from a wrapped token
 * (cbBTC, WETH, wSOL, WBNB) whose own CoinGecko id is the wrapper's; the tab shows the
 * native coin instead, using the same override table the Top 100 list uses.
 */
export function coinIdForAsset(network: string | null, address: string | null, coinId: string | null): string | null {
  if (network && address) {
    const addr = address.toLowerCase()
    for (const [native, cands] of Object.entries(COIN_OVERRIDES)) {
      if (cands !== 'coin' && cands.some((c) => c.network === network && c.address.toLowerCase() === addr)) return native
    }
  }
  return coinId
}

/** "5 min ago" / "hace 5 min" with Intl, coarse units only (news freshness, not a clock). */
export function relativeAgo(atMs: number | null, nowMs: number, locale: ShellLocale): string {
  if (atMs === null || !Number.isFinite(atMs)) return DASH
  const s = Math.max(0, Math.round((nowMs - atMs) / 1000))
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  if (s < 60) return rtf.format(0, 'second')
  const m = Math.floor(s / 60)
  if (m < 60) return rtf.format(-m, 'minute')
  const h = Math.floor(m / 60)
  if (h < 24) return rtf.format(-h, 'hour')
  const d = Math.floor(h / 24)
  if (d < 30) return rtf.format(-d, 'day')
  const mo = Math.floor(d / 30)
  if (mo < 12) return rtf.format(-mo, 'month')
  return rtf.format(-Math.floor(d / 365), 'year')
}

/** Short date of an ATH / ATL: "19 Jan 2025" / "19 ene 2025" (UTC, so SSR and client agree). */
export function shortDate(atMs: number | null, locale: ShellLocale): string {
  if (atMs === null || !Number.isFinite(atMs)) return DASH
  return new Intl.DateTimeFormat(locale === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(atMs))
    .replace('.', '')
}

const UNITS: Array<[number, string]> = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]

/** Token amount without the $: 19.8M, 465.21M, 21M. Below 1 000, whole units. */
export function formatCompactAmount(value: number | null | undefined, locale: ShellLocale): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return DASH
  for (const [size, unit] of UNITS) {
    if (value >= size * 0.9995) {
      const scaled = value / size
      return `${formatFixed(scaled, scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2, locale)}${unit}`
    }
  }
  return formatFixed(Math.round(value), 0, locale)
}

/** Share of the max (or total) supply in circulation, %, or null when unknown. */
export function circulatingShare(circ: number | null, max: number | null, total: number | null): number | null {
  const cap = max && max > 0 ? max : total && total > 0 ? total : null
  if (circ === null || cap === null || circ < 0) return null
  return Math.min(100, (circ / cap) * 100)
}

export type CoinErrorCause = 'rate_limited' | 'not_found' | 'unsupported' | 'upstream' | 'network'

/** HTTP status + JSON error code of our routes ⇒ the cause shown to the user. */
export function errorCause(status: number | null, code: string | null | undefined): CoinErrorCause {
  if (status === null) return 'network'
  if (status === 429 || code === 'rate_limited') return 'rate_limited'
  if (status === 404 || code === 'not_found') return 'not_found'
  if (status === 400 || code === 'invalid_params') return 'unsupported'
  return 'upstream'
}

/** Seconds to wait from a Retry-After header or the body's retryAfterMs; null when none. */
export function retryAfterSeconds(header: string | null, bodyMs: unknown): number | null {
  const h = header !== null && /^\d+$/.test(header.trim()) ? Number(header.trim()) : null
  if (h !== null && h > 0) return h
  const ms = typeof bodyMs === 'number' && Number.isFinite(bodyMs) && bodyMs > 0 ? bodyMs : null
  return ms === null ? null : Math.max(1, Math.ceil(ms / 1000))
}
