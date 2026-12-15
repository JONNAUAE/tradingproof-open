// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — what the chart says when it cannot draw
//
// The chart needs two candles; with fewer it shows a pulsing skeleton («loading»). That is right while the history
// is on its way, and wrong forever after: a token CoinGecko has no history for yet, a provider that answers
// «unavailable» (rate limit, not found), a token with a single candle so far, or this app's own server failing
// (a raw 5xx of /api/candles, or no answer). These decide the notice shown over the chart (shell/ChartNotice.tsx);
// the data hook keeps retrying behind it.
// ═══════════════════════════════════════════════════════════════════
import type { HistoryStatus } from '@/stores/marketDataStatusStore'
import { isOpenSymbol } from './symbols'

export type OpenChartNoticeKind = 'unavailable' | 'oneCandle' | 'serverError'

export function openChartNotice(s: { candles: number; history: HistoryStatus | null | undefined; reason?: string | null }): OpenChartNoticeKind | null {
  if (s.candles >= 2) return null
  if (s.history === 'unavailable') return s.reason === 'server_error' ? 'serverError' : 'unavailable'
  if (s.candles === 1) return 'oneCandle'
  return null
}

/** An empty history of an Open id is asked again after this (the data hook bounds the retries). */
export const OPEN_EMPTY_HISTORY_RETRY_MS = 30_000

/** After a server error of this app, the candles are asked again after this (backed off and bounded by the hook). */
export const OPEN_SERVER_ERROR_RETRY_MS = 8_000

/** A non-2xx answer of this app's own /api route (the status is kept so 5xx can be told apart). */
export class BackendHttpError extends Error {
  constructor(public readonly status: number) {
    super(`Backend ${status}`)
    this.name = 'BackendHttpError'
  }
}

/**
 * /api/candles answered an Open id with no candles (CoinGecko has no OHLCV for the token yet): an honest
 * «unavailable / no history» result, retried later — instead of an error the hook retried every few seconds
 * behind an endless skeleton. null for any other symbol (the old path).
 */
export function emptyOpenHistory(symbol: string): {
  candles: never[]; source: 'mock'; hasMore: false; historyStatus: 'unavailable'; reason: 'no_history'; retryAfterMs: number; fetchedAt: number
} | null {
  if (!isOpenSymbol(symbol)) return null
  return { candles: [], source: 'mock', hasMore: false, historyStatus: 'unavailable', reason: 'no_history', retryAfterMs: OPEN_EMPTY_HISTORY_RETRY_MS, fetchedAt: Date.now() }
}

/**
 * The candles request of an Open id failed: a 5xx of this app or no answer at all (network) ⇒ «unavailable /
 * server_error», which the chart explains (with a retry button) while the hook retries. A timeout is a cold asset
 * still loading on the server, and a 4xx is not a server failure: both keep the old path (null), as does any
 * non-Open symbol.
 */
export function openServerFailure(symbol: string, err: unknown): {
  candles: never[]; source: 'mock'; hasMore: true; historyStatus: 'unavailable'; reason: 'server_error'; retryAfterMs: number; fetchedAt: number
} | null {
  if (!isOpenSymbol(symbol)) return null
  const name = (err as { name?: unknown } | null)?.name
  const serverDown = err instanceof BackendHttpError ? err.status >= 500 : err instanceof TypeError && name !== 'AbortError' && name !== 'TimeoutError'
  if (!serverDown) return null
  return { candles: [], source: 'mock', hasMore: true, historyStatus: 'unavailable', reason: 'server_error', retryAfterMs: OPEN_SERVER_ERROR_RETRY_MS, fetchedAt: Date.now() }
}

// ─── «Retry now» from the notice ────────────────────────────────────
// The data hook owns the refetch; the notice only asks for it.

const retryListeners = new Set<() => void>()

/** The data hook listens here; returns the unsubscribe. */
export function onOpenCandlesRetry(cb: () => void): () => void {
  retryListeners.add(cb)
  return () => { retryListeners.delete(cb) }
}

/** The notice's «Retry now» button. */
export function requestOpenCandlesRetry(): void {
  for (const cb of [...retryListeners]) {
    try { cb() } catch { /* a listener failing must not stop the others */ }
  }
}
