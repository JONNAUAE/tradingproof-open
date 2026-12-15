// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — why a market list failed, as a stable kind the UI
// turns into "cause + what to do" (messages: openShell.markets.error.*).
// Pure, unit-tested.
// ═══════════════════════════════════════════════════════════════════
import type { MarketItem } from '../contracts'
import { isOpenSymbol } from '../symbols'

export { clampLabel } from './format'

export type MarketsErrorKind = 'offline' | 'rateLimited' | 'unavailable' | 'badResponse'

export interface FailureInput {
  /** HTTP status, or null when the request never got a response. */
  status: number | null
  /** navigator.onLine at the time of the failure. */
  online: boolean
  /** `error` code of the JSON body, when there was one (the server says `rate_limited`). */
  code?: string | null
}

export function classifyFailure({ status, online, code }: FailureInput): MarketsErrorKind {
  if (status === null) return online ? 'unavailable' : 'offline'
  if (status === 429 || code === 'rate_limited') return 'rateLimited'
  if (status >= 200 && status < 300) return 'badResponse'
  return 'unavailable'
}

function isRow(it: unknown): it is MarketItem {
  if (!it || typeof it !== 'object') return false
  const r = it as Partial<MarketItem>
  return typeof r.id === 'string' && isOpenSymbol(r.id) && typeof r.ticker === 'string' && typeof r.name === 'string'
}

/**
 * The rows of a /api/open/markets body that the list can render safely. A malformed row, an id
 * the chart cannot open or a repeated id is dropped (and counted) instead of failing the whole
 * list. Null when the body is not a list at all.
 */
export function readMarketsItems(v: unknown): { items: MarketItem[]; dropped: number } | null {
  if (!v || typeof v !== 'object') return null
  const raw = (v as { items?: unknown }).items
  if (!Array.isArray(raw)) return null
  const seen = new Set<string>()
  const items: MarketItem[] = []
  for (const it of raw) {
    if (!isRow(it) || seen.has(it.id.toUpperCase())) continue
    seen.add(it.id.toUpperCase())
    items.push(it)
  }
  return { items, dropped: raw.length - items.length }
}

export type BootFailureKey = 'failedBody' | 'failedBodyRateLimited' | 'failedBodyOffline' | 'failedBodyNoKey'

/**
 * Message of the start screen when the first list cannot be loaded (namespace open.boot).
 * The CoinGecko key is named only when this deployment really has none (`keyless`, said by the server).
 */
export function bootFailureKey(kind: MarketsErrorKind, keyless: boolean): BootFailureKey {
  if (kind === 'offline') return 'failedBodyOffline'
  if (keyless) return 'failedBodyNoKey'
  return kind === 'rateLimited' ? 'failedBodyRateLimited' : 'failedBody'
}
