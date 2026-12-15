// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — chart timeframes on top of CoinGecko's native ones.
//
// CoinGecko gives on-chain candles in minute (1, 5, 15), hour (1, 4, 12) and day (1). The
// chart has 13 timeframes; the missing ones are BUILT from the closest native one that fits
// exactly (3m = 3 × 1m, 30m = 2 × 15m, 2h = 2 × 1h, 6h = 6 × 1h, 1W = Monday→Sunday days,
// 1M = calendar-month days). UTC buckets, weeks from Monday 00:00 UTC. Pure.
// ═══════════════════════════════════════════════════════════════════

// Direct file import (not the package index): the server needs only this pure module.
import { TF_MS, isTimeframeId, type TimeframeId } from '../../../packages/types/src/timeframes'
import type { Bar } from './parse'

export type { TimeframeId }

export interface NativeTf { cgTf: 'minute' | 'hour' | 'day'; aggregate: number }

export const NATIVE_TF: Readonly<Partial<Record<TimeframeId, NativeTf>>> = Object.freeze({
  '1m': { cgTf: 'minute', aggregate: 1 },
  '5m': { cgTf: 'minute', aggregate: 5 },
  '15m': { cgTf: 'minute', aggregate: 15 },
  '1h': { cgTf: 'hour', aggregate: 1 },
  '4h': { cgTf: 'hour', aggregate: 4 },
  '12h': { cgTf: 'hour', aggregate: 12 },
  '1D': { cgTf: 'day', aggregate: 1 },
})

/** Built timeframe ⇒ the native one it comes from and how many of those fit (at most) in a bucket. */
export const DERIVED_TF: Readonly<Partial<Record<TimeframeId, { base: TimeframeId; perBucket: number }>>> = Object.freeze({
  '3m': { base: '1m', perBucket: 3 },
  '30m': { base: '15m', perBucket: 2 },
  '2h': { base: '1h', perBucket: 2 },
  '6h': { base: '1h', perBucket: 6 },
  '1W': { base: '1D', perBucket: 7 },
  '1M': { base: '1D', perBucket: 31 },
})

const DAY_MS = 86_400_000
const WEEK_MS = 7 * DAY_MS
/** 1970-01-05 was a Monday. */
const MONDAY_OFFSET_MS = 4 * DAY_MS

/** Strict timeframe check (case-sensitive: '1M' month ≠ '1m' minute). */
export function isChartTimeframe(tf: unknown): tf is TimeframeId {
  return typeof tf === 'string' && isTimeframeId(tf)
}

/** Nominal length of a timeframe, ms (month = 30 days). */
export function tfMs(tf: TimeframeId): number {
  return TF_MS[tf]
}

/** The native timeframe a request is served from, and the bucket factor. */
export function nativeFor(tf: TimeframeId): { native: TimeframeId; perBucket: number } {
  if (NATIVE_TF[tf]) return { native: tf, perBucket: 1 }
  const d = DERIVED_TF[tf]
  if (!d) return { native: '1m', perBucket: 1 }
  return { native: d.base, perBucket: d.perBucket }
}

/** Start of the bucket holding `t` (ms). */
export function bucketStart(tf: TimeframeId, t: number): number {
  if (tf === '1M') {
    const d = new Date(t)
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
  }
  if (tf === '1W') return Math.floor((t - MONDAY_OFFSET_MS) / WEEK_MS) * WEEK_MS + MONDAY_OFFSET_MS
  const ms = TF_MS[tf]
  return Math.floor(t / ms) * ms
}

/** Start of the next bucket. */
export function nextBucketStart(tf: TimeframeId, start: number): number {
  if (tf === '1M') {
    const d = new Date(start)
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
  }
  if (tf === '1W') return start + WEEK_MS
  return start + TF_MS[tf]
}

/** Folds ASC bars of a smaller timeframe into `tf` buckets (first open, last close, extremes, summed volume). */
export function aggregateBars(bars: ReadonlyArray<Bar>, tf: TimeframeId): Bar[] {
  const out: Bar[] = []
  let cur: Bar | null = null
  for (const b of bars) {
    const start = bucketStart(tf, b.time)
    if (!cur || cur.time !== start) {
      if (cur) out.push(cur)
      cur = { time: start, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }
      continue
    }
    cur.high = Math.max(cur.high, b.high)
    cur.low = Math.min(cur.low, b.low)
    cur.close = b.close
    cur.volume += b.volume
  }
  if (cur) out.push(cur)
  return out
}

/**
 * A bucket without trades has no CoinGecko candle; the chart expects a continuous series:
 * flat bar at the previous close, volume 0. A huge gap (history cut) is not filled.
 */
export function fillGaps(bars: ReadonlyArray<Bar>, tf: TimeframeId, maxPerGap = 1_000): Bar[] {
  if (bars.length < 2) return bars.slice()
  const out: Bar[] = [bars[0]]
  for (let i = 1; i < bars.length; i++) {
    const prev = out[out.length - 1]
    const next = bars[i]
    let t = nextBucketStart(tf, prev.time)
    let filled = 0
    const pending: Bar[] = []
    while (t < next.time && filled < maxPerGap) {
      pending.push({ time: t, open: prev.close, high: prev.close, low: prev.close, close: prev.close, volume: 0 })
      t = nextBucketStart(tf, t)
      filled++
    }
    if (t >= next.time) out.push(...pending)
    out.push(next)
  }
  return out
}

/**
 * Price points [ms, price] (CoinGecko /coins market_chart) ⇒ bars of `tf`: each bucket opens
 * at the previous bucket's close, so the series stays continuous; volume is not per-bucket
 * in that endpoint, so it is 0.
 */
export function pointsToBars(points: ReadonlyArray<readonly [number, number]>, tf: TimeframeId): Bar[] {
  const out: Bar[] = []
  let cur: Bar | null = null
  const sorted = points.filter((p) => Number.isFinite(p[0]) && p[1] > 0).slice().sort((a, b) => a[0] - b[0])
  for (const [t, p] of sorted) {
    const start = bucketStart(tf, t)
    if (!cur || cur.time !== start) {
      if (cur) out.push(cur)
      const open: number = cur ? cur.close : p
      cur = { time: start, open, high: Math.max(open, p), low: Math.min(open, p), close: p, volume: 0 }
      continue
    }
    cur.high = Math.max(cur.high, p)
    cur.low = Math.min(cur.low, p)
    cur.close = p
  }
  if (cur) out.push(cur)
  return out
}
