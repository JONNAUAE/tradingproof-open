// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — tape order flow of a token, built from its ACCEPTED trades.
//
// 1-minute candles with their inside (OfCandle: buy / sell volume per price step, delta,
// point of control) and the big trades (OfEvent `big_trade`, basis 'tape'). Volumes are in
// token units (like a footprint in base units on an exchange). A pool has no order book, so
// there are no walls or icebergs here. Pure.
// ═══════════════════════════════════════════════════════════════════

import type { OfCandle, OfEvent } from '@tp/types'
import { footprintBin } from '@/open/bins'
import type { Bar, CgTrade } from './parse'

const MINUTE = 60_000

const roundSig = (x: number): number => Number(x.toPrecision(6))

/**
 * Default price step of a token's footprint when the caller sends none (the chart always sends
 * its own): the same rule as the chart's order flow spec (src/open/bins.ts), ~10 bps of the
 * price on a 1-2-5 step, so server levels and chart rows share one grid.
 */
export function defaultBin(price: number): number {
  return footprintBin(price)
}

/** Lower edge of the step holding `price` (float-safe). */
export function binOf(price: number, bin: number): number {
  const idx = Math.floor(price / bin + 1e-9)
  return roundSig(idx * bin)
}

/** Accepted trades ⇒ 1-minute OfCandles, ASC (only minutes with trades); OHLC from the trades. */
export function buildOfCandles(trades: ReadonlyArray<CgTrade>, bin: number, nowMs: number): OfCandle[] {
  interface Acc { t: number; o: number; h: number; l: number; c: number; first: number; last: number; levels: Map<number, { buy: number; sell: number }>; buy: number; sell: number; n: number }
  const byMinute = new Map<number, Acc>()
  for (const tr of trades) {
    const t = Math.floor(tr.timeMs / MINUTE) * MINUTE
    let a = byMinute.get(t)
    if (!a) {
      a = { t, o: tr.price, h: tr.price, l: tr.price, c: tr.price, first: tr.timeMs, last: tr.timeMs, levels: new Map(), buy: 0, sell: 0, n: 0 }
      byMinute.set(t, a)
    }
    if (tr.timeMs < a.first) { a.first = tr.timeMs; a.o = tr.price }
    if (tr.timeMs >= a.last) { a.last = tr.timeMs; a.c = tr.price }
    if (tr.price > a.h) a.h = tr.price
    if (tr.price < a.l) a.l = tr.price
    const p = binOf(tr.price, bin)
    let lv = a.levels.get(p)
    if (!lv) { lv = { buy: 0, sell: 0 }; a.levels.set(p, lv) }
    if (tr.side === 'buy') { lv.buy += tr.qty; a.buy += tr.qty } else { lv.sell += tr.qty; a.sell += tr.qty }
    a.n++
  }
  const out: OfCandle[] = []
  for (const t of [...byMinute.keys()].sort((x, y) => x - y)) {
    const a = byMinute.get(t)!
    const levels = [...a.levels.entries()].sort((x, y) => x[0] - y[0]).map(([p, v]) => ({ p, sell: v.sell, buy: v.buy }))
    let poc = levels[0]?.p ?? Number.NaN
    let best = -1
    for (const lv of levels) {
      const v = lv.buy + lv.sell
      if (v > best) { best = v; poc = lv.p }
    }
    out.push({
      t, tfMs: MINUTE, bin,
      o: a.o, h: a.h, l: a.l, c: a.c,
      levels, buy: a.buy, sell: a.sell, delta: a.buy - a.sell,
      trades: a.n, poc, live: t + MINUTE > nowMs,
    })
  }
  return out
}

/**
 * Big-trade floor of a token: the 98th percentile of its trade sizes, kept between
 * US$1,000 and US$250,000 (a whale on a meme is not a whale on BTC).
 */
export function bigTradeFloorUsd(trades: ReadonlyArray<Pick<CgTrade, 'usd'>>): number {
  const xs = trades.map((t) => t.usd).filter((u) => Number.isFinite(u) && u > 0).sort((a, b) => a - b)
  if (xs.length < 20) return 1_000
  const p98 = xs[Math.min(xs.length - 1, Math.floor(xs.length * 0.98))]
  return Math.min(250_000, Math.max(1_000, p98))
}

/** Accepted trades ≥ floor ⇒ OfEvents (largest first, at most `max`). */
export function bigTradeEvents(trades: ReadonlyArray<CgTrade>, floorUsd: number, max = 500): OfEvent[] {
  return trades
    .filter((t) => t.usd >= floorUsd)
    .sort((a, b) => b.usd - a.usd || a.timeMs - b.timeMs)
    .slice(0, max)
    .map((t) => ({ kind: 'big_trade' as const, t: t.timeMs, price: t.price, side: t.side, qty: t.qty, usd: t.usd, basis: 'tape' as const }))
}

/** The bucket of the accepted tape holding `bucketStartMs` (live candle), or null without trades. */
export function tapeBar(trades: ReadonlyArray<CgTrade>, fromMs: number, toMs: number): Bar | null {
  let bar: Bar | null = null
  let firstT = Infinity, lastT = -Infinity
  for (const t of trades) {
    if (t.timeMs < fromMs || t.timeMs >= toMs) continue
    if (!bar) bar = { time: fromMs, open: t.price, high: t.price, low: t.price, close: t.price, volume: 0 }
    if (t.timeMs < firstT) { firstT = t.timeMs; bar.open = t.price }
    if (t.timeMs >= lastT) { lastT = t.timeMs; bar.close = t.price }
    if (t.price > bar.high) bar.high = t.price
    if (t.price < bar.low) bar.low = t.price
    bar.volume += t.usd
  }
  return bar
}
