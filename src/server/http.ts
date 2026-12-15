// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — shared helpers of the /api route handlers (server only).
// JSON bodies with CDN cache headers, clear JSON errors and strict query parsing.
// Error bodies never carry upstream messages verbatim (no URL, no key).
// ═══════════════════════════════════════════════════════════════════

import { decodeOpenSymbol, type OpenSymbol } from '@/open/symbols'
import { isChartTimeframe, type TimeframeId } from './cg/timeframes'
import { CgApiError } from './cg/client'

/** CDN cache profile: s-maxage and stale-while-revalidate, seconds. */
export interface CacheProfile { sMaxAge: number; swr: number }

export const CACHE = {
  /** Live data (polled every few seconds). */
  live: { sMaxAge: 2, swr: 5 },
  /** Recent history (head of a series). */
  recent: { sMaxAge: 15, swr: 60 },
  /** Older history, lists. */
  history: { sMaxAge: 60, swr: 300 },
  lists: { sMaxAge: 60, swr: 120 },
  search: { sMaxAge: 300, swr: 600 },
  static: { sMaxAge: 3600, swr: 86_400 },
  none: { sMaxAge: 0, swr: 0 },
} as const satisfies Record<string, CacheProfile>

export function cacheControl(p: CacheProfile): string {
  return p.sMaxAge <= 0 ? 'no-store' : `public, s-maxage=${p.sMaxAge}, stale-while-revalidate=${p.swr}`
}

export function json(body: unknown, cache: CacheProfile, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cacheControl(cache) },
  })
}

/**
 * JSON error `{ error, message }` (short cache so a burst of bad calls does not hit the function).
 * A 429 / 503 with `retryAfterMs` also gets the standard Retry-After header (seconds, rounded up).
 */
export function jsonError(status: number, error: string, message: string, extra: Record<string, unknown> = {}): Response {
  const res = json({ error, message, ...extra }, status >= 500 ? CACHE.none : { sMaxAge: 10, swr: 0 }, status)
  const wait = Number(extra.retryAfterMs)
  if ((status === 429 || status === 503) && Number.isFinite(wait) && wait > 0) {
    res.headers.set('retry-after', String(Math.max(1, Math.ceil(wait / 1000))))
  }
  return res
}

/** 204 for private features of the full product that this edition does not have. */
export function noContent(): Response {
  return new Response(null, { status: 204, headers: { 'cache-control': cacheControl(CACHE.static) } })
}

/**
 * Upstream failure ⇒ status, code and a retry hint (never the upstream text).
 * Rate limiting is always 429 `rate_limited` + Retry-After, the code every client of this app reads.
 */
export function upstreamFailure(err: unknown): { status: number; error: string; retryAfterMs: number } {
  if (err instanceof CgApiError) {
    if (err.code === 'cg_rate_limited') return { status: 429, error: 'rate_limited', retryAfterMs: Math.max(1_000, Math.min(60_000, err.retryAfterMs ?? 15_000)) }
    if (err.code === 'cg_http' && err.status === 404) return { status: 404, error: 'not_found', retryAfterMs: 60_000 }
    return { status: 502, error: 'upstream_unavailable', retryAfterMs: 10_000 }
  }
  return { status: 500, error: 'internal_error', retryAfterMs: 10_000 }
}

// ─── Query parsing ───────────────────────────────────────────────────

export type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response }

const bad = (param: string, message: string): { ok: false; response: Response } =>
  ({ ok: false, response: jsonError(400, 'invalid_params', message, { param }) })

export function parseSymbol(raw: string | null): Parsed<{ id: string; sym: OpenSymbol }> {
  if (!raw) return bad('symbol', 'symbol is required')
  const sym = decodeOpenSymbol(raw)
  if (!sym) return bad('symbol', 'symbol must be a TradingProof Open id (OC_… or CG_…)')
  return { ok: true, value: { id: raw.trim().toUpperCase(), sym } }
}

export function parseTimeframe(raw: string | null): Parsed<TimeframeId> {
  if (!raw) return bad('timeframe', 'timeframe is required')
  if (!isChartTimeframe(raw)) return bad('timeframe', 'timeframe must be one of 1m 3m 5m 15m 30m 1h 2h 4h 6h 12h 1D 1W 1M')
  return { ok: true, value: raw }
}

/** Integer in [min, max]; missing ⇒ fallback. */
export function parseIntParam(raw: string | null, name: string, min: number, max: number, fallback: number): Parsed<number> {
  if (raw === null || raw === '') return { ok: true, value: fallback }
  if (!/^\d{1,16}$/.test(raw)) return bad(name, `${name} must be an integer`)
  const n = Number(raw)
  if (n < min || n > max) return bad(name, `${name} must be between ${min} and ${max}`)
  return { ok: true, value: n }
}

/** Epoch milliseconds (2009 … now + 1 day); missing ⇒ undefined. */
export function parseMs(raw: string | null, name: string, nowMs = Date.now()): Parsed<number | undefined> {
  if (raw === null || raw === '') return { ok: true, value: undefined }
  if (!/^\d{12,14}$/.test(raw)) return bad(name, `${name} must be epoch milliseconds`)
  const n = Number(raw)
  if (n < 1_230_768_000_000 || n > nowMs + 86_400_000) return bad(name, `${name} is out of range`)
  return { ok: true, value: n }
}

/** Positive finite decimal (e.g. a price step); missing ⇒ undefined. */
export function parsePositive(raw: string | null, name: string): Parsed<number | undefined> {
  if (raw === null || raw === '') return { ok: true, value: undefined }
  if (!/^\d*\.?\d+(e-?\d+)?$/i.test(raw)) return bad(name, `${name} must be a positive number`)
  const n = Number(raw)
  if (!(n > 0) || !Number.isFinite(n)) return bad(name, `${name} must be a positive number`)
  return { ok: true, value: n }
}
