// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — candles of an Open asset for the chart (GET /api/candles).
//
// On-chain token (OC_…):
//   · history = CoinGecko OHLCV of the TOKEN (pro plan; every pool) or of its most liquid
//     pool (demo / public), in US$, off-market wicks cut (ohlcvClean.cleanWicks);
//   · timeframes CoinGecko lacks are built by aggregating the closest native one;
//   · head requests (no `before`) get their recent bars' high/low from the ACCEPTED tape
//     and the bucket in progress rebuilt from it, so the live candle moves with the tape.
// CoinGecko coin without on-chain data (CG_…):
//   · price history from /coins (OHLC ranges on the pro plan, market_chart points
//     otherwise). No order flow, no per-bar volume. 1m / 3m are not available.
// ═══════════════════════════════════════════════════════════════════

import type { OpenSymbol } from '@/open/symbols'
import type { CgClient } from './client'
import { applyTapeExtremes, cleanWicks, minuteExtremes } from './ohlcvClean'
import { parseOhlcv, type Bar } from './parse'
import { tapeBar } from './footprint'
import { readTape, tokenPools } from './tape'
import { pairPools, pairTrades } from './pairs'
import type { PairPool, PairQuote } from '@/open/contracts'
import {
  NATIVE_TF, aggregateBars, bucketStart, fillGaps, nativeFor, nextBucketStart, pointsToBars, tfMs, type TimeframeId,
} from './timeframes'

/** The chart asks up to 1500 on open and 2000 per page when scrolling back. */
export const CANDLES_MAX_LIMIT = 2_000
const NATIVE_PAGE_MAX = 1_000
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export interface Candle { time: number; open: number; high: number; low: number; close: number; volume: number }

export interface CandlesBody {
  symbol: string
  timeframe: TimeframeId
  count: number
  candles: Candle[]
  source: 'coingecko' | 'unavailable'
  hasMore: boolean
  oldestAvailable: number | null
  attribution: string
  timezone: 'UTC'
  /** Set when the series cannot be served (e.g. `timeframe_unavailable`). */
  historyStatus?: 'unavailable'
  reason?: string
  retryAfterMs?: number
}

export const CG_ATTRIBUTION = 'Data: CoinGecko'

export interface CandlesQuery { limit: number; before?: number }

/**
 * How long a head request waits for the token's tape (ms). A cold tape reads several trade pages
 * (seconds): past this wait the answer goes out with history alone, the tape keeps filling in the
 * background and the next poll (/api/candles/latest, every ~3 s) carries the live candle.
 */
export const TAPE_WAIT_MS = 1_200

const toCandle = (b: Bar): Candle => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume })

/** The promise's value when it settles within `ms`, else null. It keeps running; a late failure is swallowed. */
function within<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ms) })
  return Promise.race([p.catch(() => null), late]).finally(() => clearTimeout(timer))
}

/** Body for a series that cannot be served (same shape, no candles). */
export function unavailableBody(symbol: string, timeframe: TimeframeId, reason: string, retryAfterMs?: number): CandlesBody {
  return {
    symbol, timeframe, count: 0, candles: [], source: 'unavailable', historyStatus: 'unavailable', reason,
    ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
    hasMore: false, oldestAvailable: null, attribution: CG_ATTRIBUTION, timezone: 'UTC',
  }
}

/** The live tail: same bucket ⇒ keep history's open, widen extremes, take the tape's close. Newer ⇒ append. */
export function withLiveTail(bars: Bar[], live: Bar | null): Bar[] {
  if (!live) return bars
  const last = bars[bars.length - 1]
  if (!last) return [live]
  if (live.time === last.time) {
    return [...bars.slice(0, -1), {
      ...last, high: Math.max(last.high, live.high, live.close), low: Math.min(last.low, live.low, live.close),
      close: live.close, volume: Math.max(last.volume, live.volume),
    }]
  }
  if (live.time > last.time) return [...bars, { ...live, open: last.close, high: Math.max(live.high, last.close), low: Math.min(live.low, last.close) }]
  return bars
}

// ─── On-chain ────────────────────────────────────────────────────────

interface OhlcvSource { path: string; pool: boolean; pairPools: PairPool[] | null }

async function ohlcvSource(client: CgClient, network: string, address: string, quote: PairQuote | null): Promise<OhlcvSource | null> {
  const enc = encodeURIComponent
  if (quote) {
    // A pair: history of its most liquid pool (token-level OHLCV would mix every pool).
    const feeding = (await pairPools(client, network, address)).pools[quote]
    const pool = feeding[0]?.address
    return pool ? { path: `/networks/${enc(network)}/pools/${enc(pool)}/ohlcv`, pool: true, pairPools: feeding } : null
  }
  if (client.tokenLevel()) return { path: `/networks/${enc(network)}/tokens/${enc(address)}/ohlcv`, pool: false, pairPools: null }
  const pools = await tokenPools(client, network, address)
  const pool = pools[0]?.address
  return pool ? { path: `/networks/${enc(network)}/pools/${enc(pool)}/ohlcv`, pool: true, pairPools: null } : null
}

/** Native bars, newest `count` before `beforeMs` (exclusive), ASC. At most two pages. */
async function nativeBars(
  client: CgClient, src: OhlcvSource, address: string, native: TimeframeId, count: number, beforeMs: number | undefined, head: boolean,
): Promise<{ bars: Bar[]; exhausted: boolean }> {
  const n = NATIVE_TF[native]!
  let out: Bar[] = []
  let cursor = beforeMs
  let exhausted = false
  let remaining = count
  for (let page = 0; page < 2 && remaining > 0; page++) {
    // Head polls share one cache entry: the page size is rounded up.
    const limit = head && page === 0 ? Math.min(NATIVE_PAGE_MAX, Math.max(100, Math.ceil(remaining / 100) * 100)) : Math.min(NATIVE_PAGE_MAX, remaining)
    const qs = new URLSearchParams({ aggregate: String(n.aggregate), limit: String(limit), currency: 'usd' })
    if (src.pool) qs.set('token', address)
    if (cursor !== undefined) qs.set('before_timestamp', String(Math.floor((cursor - 1) / 1000)))
    // The head's last bars are refreshed from the tape, so the OHLCV head can be cached a while.
    const minuteTtl = client.plan() === 'pro' ? 20_000 : 60_000
    const ttlMs = cursor === undefined ? (n.cgTf === 'minute' ? minuteTtl : n.cgTf === 'hour' ? 60_000 : 300_000) : 10 * 60_000
    const body = await client.onchain(`${src.path}/${n.cgTf}?${qs.toString()}`, { ttlMs })
    let bars = parseOhlcv(body)
    if (cursor !== undefined) { const c = cursor; bars = bars.filter((b) => b.time < c) }
    if (bars.length < limit * 0.9 && bars.length < remaining) exhausted = true
    out = [...bars, ...out.filter((b) => !bars.length || b.time > bars[bars.length - 1].time)]
    remaining = count - out.length
    if (exhausted || bars.length === 0) { exhausted = true; break }
    cursor = bars[0].time
  }
  return { bars: out, exhausted }
}

/** GET /api/candles body for an on-chain token. Throws when CoinGecko does not answer. */
export async function onchainCandles(
  client: CgClient, symbolId: string, sym: Extract<OpenSymbol, { kind: 'onchain' }>, tf: TimeframeId, q: CandlesQuery, nowMs = Date.now(),
  opts: { tapeWaitMs?: number } = {},
): Promise<CandlesBody> {
  const head = q.before === undefined
  const src = await ohlcvSource(client, sym.network, sym.address, sym.quote ?? null)
  if (!src) return unavailableBody(symbolId, tf, 'no_pool')
  const { native, perBucket } = nativeFor(tf)
  // One spare bucket: the oldest built bucket can start mid-way.
  const want = Math.min(NATIVE_PAGE_MAX * 2, (q.limit + 1) * perBucket)
  const { bars: raw, exhausted } = await nativeBars(client, src, sym.address, native, want, q.before, head)
  let bars = cleanWicks(raw)
  if (head) {
    try {
      const tape = await within(readTape(client, sym.network, sym.address, nowMs, src.pairPools?.[0]?.address ?? null), opts.tapeWaitMs ?? TAPE_WAIT_MS)
      if (tape && tape.trades.length > 0 && tape.coverageFrom !== null) {
        const trades = src.pairPools ? pairTrades(tape.trades, src.pairPools) : tape.trades
        const covered = trades.filter((t) => t.timeMs >= tape.coverageFrom!)
        bars = applyTapeExtremes(bars, tfMs(native), minuteExtremes(covered), nowMs)
        const start = bucketStart(native, nowMs)
        const live = tapeBar(covered, start, nextBucketStart(native, start))
        // History keeps the bucket's open; the tape brings its extremes and close.
        if (live) bars = withLiveTail(bars, live)
      }
    } catch {
      // The tape is a refinement: history alone is still a correct answer.
    }
  }
  let series = perBucket > 1 || native !== tf ? aggregateBars(bars, tf) : bars
  series = fillGaps(series, tf)
  if (q.before !== undefined) { const b = q.before; series = series.filter((x) => x.time < b) }
  // Drop a first bucket that may be missing its start (built timeframes).
  if (perBucket > 1 && !exhausted && series.length > q.limit) series = series.slice(1)
  series = series.slice(-q.limit)
  const candles = series.map(toCandle)
  const hasMore = !exhausted && candles.length > 0
  return {
    symbol: symbolId, timeframe: tf, count: candles.length, candles, source: 'coingecko',
    hasMore, oldestAvailable: hasMore ? null : (candles[0]?.time ?? null), attribution: CG_ATTRIBUTION, timezone: 'UTC',
  }
}

// ─── CoinGecko coin (no on-chain data) ───────────────────────────────

type Points = Array<[number, number]>

function readPoints(body: unknown): Points {
  const prices = (body as { prices?: unknown })?.prices
  if (!Array.isArray(prices)) return []
  const out: Points = []
  for (const p of prices) {
    if (Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number' && p[1] > 0) out.push([p[0], p[1]])
  }
  return out
}

/** /coins/{id}/ohlc(/range) rows [ts_close_ms, o, h, l, c] ⇒ bars opening `intervalMs` earlier. */
export function readCoinOhlc(body: unknown, intervalMs: number): Bar[] {
  if (!Array.isArray(body)) return []
  const seen = new Set<number>()
  const out: Bar[] = []
  for (const r of body) {
    if (!Array.isArray(r) || r.length < 5) continue
    const [t, o, h, l, c] = r.map(Number)
    if (![t, o, h, l, c].every((x) => Number.isFinite(x) && x > 0)) continue
    const time = t - intervalMs
    if (seen.has(time)) continue
    seen.add(time)
    out.push({ time, open: o, high: Math.max(h, o, c), low: Math.min(l, o, c), close: c, volume: 0 })
  }
  return out.sort((a, b) => a.time - b.time)
}

/** GET /api/candles body for a CoinGecko coin charted without on-chain data. */
export async function coinCandles(
  client: CgClient, symbolId: string, coinId: string, tf: TimeframeId, q: CandlesQuery, nowMs = Date.now(),
): Promise<CandlesBody> {
  if (tf === '1m' || tf === '3m') return unavailableBody(symbolId, tf, 'timeframe_unavailable')
  const enc = encodeURIComponent(coinId)
  const end = q.before ?? nowMs
  const span = Math.max(tfMs(tf) * (q.limit + 1), DAY)
  const intraday = tfMs(tf) < HOUR
  const head = q.before === undefined
  let bars: Bar[] = []
  let exhausted = false

  if (intraday) {
    // 5-minute points exist only for the last day.
    if (!head && end < nowMs - DAY) return { ...unavailableBody(symbolId, tf, 'history_limit'), source: 'coingecko', historyStatus: undefined, reason: undefined }
    const body = await client.coins(`/coins/${enc}/market_chart?vs_currency=usd&days=1`, { ttlMs: 60_000 })
    bars = pointsToBars(readPoints(body), tf)
    exhausted = true
  } else if (client.plan() === 'pro' && tfMs(tf) < DAY) {
    // Real hourly OHLC, ≤ 31 days per call.
    const from = Math.max(end - Math.min(span, 31 * DAY), 0)
    const body = await client.coins(
      `/coins/${enc}/ohlc/range?vs_currency=usd&from=${Math.floor(from / 1000)}&to=${Math.floor(end / 1000)}&interval=hourly`,
      { ttlMs: head ? 60_000 : 10 * 60_000 },
    )
    bars = aggregateBars(readCoinOhlc(body, HOUR), tf)
    exhausted = bars.length === 0
  } else if (client.plan() === 'pro' && tf === '1D') {
    const from = Math.max(end - Math.min(span, 180 * DAY), 0)
    const body = await client.coins(
      `/coins/${enc}/ohlc/range?vs_currency=usd&from=${Math.floor(from / 1000)}&to=${Math.floor(end / 1000)}&interval=daily`,
      { ttlMs: head ? 5 * 60_000 : 30 * 60_000 },
    )
    bars = readCoinOhlc(body, DAY)
    exhausted = bars.length === 0
  } else {
    // Points: hourly up to 90 days back, daily beyond.
    const hourly = tfMs(tf) < DAY
    const from = Math.max(end - (hourly ? Math.min(span, 89 * DAY) : Math.max(span, 91 * DAY)), 0)
    const body = await client.coins(
      `/coins/${enc}/market_chart/range?vs_currency=usd&from=${Math.floor(from / 1000)}&to=${Math.floor(end / 1000)}`,
      { ttlMs: head ? 60_000 : 30 * 60_000 },
    )
    bars = pointsToBars(readPoints(body), tf)
    exhausted = bars.length === 0
  }
  if (q.before !== undefined) { const b = q.before; bars = bars.filter((x) => x.time < b) }
  bars = fillGaps(bars, tf).slice(-q.limit)
  const candles = bars.map(toCandle)
  const hasMore = !exhausted && candles.length > 0
  return {
    symbol: symbolId, timeframe: tf, count: candles.length, candles, source: 'coingecko',
    hasMore, oldestAvailable: hasMore ? null : (candles[0]?.time ?? null), attribution: CG_ATTRIBUTION, timezone: 'UTC',
  }
}
