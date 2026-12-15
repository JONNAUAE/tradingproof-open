// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — off-market wicks in CoinGecko OHLCV history.
//
// CoinGecko's OHLCV sums every trade, dust prints included: wicks pinned at the same exact
// number hour after hour. Two pure steps:
//   1. cleanWicks — without the tape. A wick is off-market when the SAME exact price is a
//      wick in another bar of the series (a real price does not repeat to 12 significant
//      digits across bars; a dust bot's rounding does) and it is farther than pinMinPct
//      from the body. It is cut back to the body (the body is the only safe number). The
//      same test fixes a pinned open/close that CoinGecko carries into the next bar.
//   2. tapeExtremes — where the ACCEPTED tape (off-market prints removed) covers a bar
//      (≥ coverMin of its elapsed minutes have trades), its high/low come from the tape,
//      never beyond CoinGecko's and never inside the body.
// Open, close and volume stay CoinGecko's.
// ═══════════════════════════════════════════════════════════════════

import type { Bar } from './parse'

export const PIN_MIN_PCT = 0.0002
export const TAPE_COVER_MIN = 0.8
const MINUTE = 60_000

const pinKey = (x: number): string => x.toPrecision(12)

export interface WickCleanReport { highs: number; lows: number; ends: number }

/** Cuts pinned (repeated) off-market wicks back to the body. Returns copies, ASC. */
export function cleanWicks(bars: ReadonlyArray<Bar>, pinMinPct = PIN_MIN_PCT, report?: WickCleanReport): Bar[] {
  const wickCount = new Map<string, number>()
  const add = (x: number) => { const k = pinKey(x); wickCount.set(k, (wickCount.get(k) ?? 0) + 1) }
  for (const b of bars) {
    const top = Math.max(b.open, b.close), bot = Math.min(b.open, b.close)
    if (b.high > top * (1 + pinMinPct)) add(b.high)
    if (b.low < bot * (1 - pinMinPct)) add(b.low)
  }
  const offWick = (x: number, edge: number): boolean =>
    Math.abs(x / edge - 1) > pinMinPct && (wickCount.get(pinKey(x)) ?? 0) >= 2
  const offEnd = (x: number, other: number, neighbor: number | null): boolean =>
    (neighbor === null ? [other] : [other, neighbor]).every((r) => offWick(x, r))
  const out: Bar[] = []
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]
    let { open, close } = b
    const prevClose = i > 0 ? out[i - 1].close : null
    const nextClose = i + 1 < bars.length ? bars[i + 1].close : null
    if (offEnd(open, close, prevClose)) { open = prevClose ?? close; if (report) report.ends++ }
    if (offEnd(close, open, nextClose)) { close = open; if (report) report.ends++ }
    const top = Math.max(open, close), bot = Math.min(open, close)
    let high = Math.max(b.high, top), low = Math.min(b.low, bot)
    if (high > top && offWick(high, top)) { high = top; if (report) report.highs++ }
    if (low < bot && offWick(low, bot)) { low = bot; if (report) report.lows++ }
    out.push({ ...b, open, high, low, close })
  }
  return out
}

/** High and low of the ACCEPTED trades of one minute. */
export interface MinuteExtreme { minute: number; high: number; low: number }

/** Accepted trades ⇒ per-minute extremes. */
export function minuteExtremes(trades: ReadonlyArray<{ timeMs: number; price: number }>): MinuteExtreme[] {
  const m = new Map<number, MinuteExtreme>()
  for (const t of trades) {
    const minute = Math.floor(t.timeMs / MINUTE) * MINUTE
    const e = m.get(minute)
    if (!e) m.set(minute, { minute, high: t.price, low: t.price })
    else { if (t.price > e.high) e.high = t.price; if (t.price < e.low) e.low = t.price }
  }
  return [...m.values()].sort((a, b) => a.minute - b.minute)
}

/**
 * Bars whose elapsed minutes are covered (≥ coverMin) by the accepted tape take their
 * high/low from it, clamped to CoinGecko's extremes and to the body. Others stay.
 */
export function applyTapeExtremes(
  bars: ReadonlyArray<Bar>, barMs: number, minutes: ReadonlyArray<MinuteExtreme>, nowMs: number, coverMin = TAPE_COVER_MIN,
): Bar[] {
  if (minutes.length === 0 || !(barMs >= MINUTE)) return bars.slice()
  const byMinute = new Map<number, MinuteExtreme>()
  for (const m of minutes) byMinute.set(m.minute, m)
  return bars.map((b) => {
    const end = Math.min(b.time + barMs, Math.ceil(nowMs / MINUTE) * MINUTE)
    const span = Math.max(0, Math.round((end - b.time) / MINUTE))
    if (span === 0) return b
    let covered = 0, hi = -Infinity, lo = Infinity
    for (let t = b.time; t < end; t += MINUTE) {
      const m = byMinute.get(t)
      if (!m) continue
      covered++
      if (m.high > hi) hi = m.high
      if (m.low < lo) lo = m.low
    }
    if (covered / span < coverMin) return b
    const top = Math.max(b.open, b.close), bot = Math.min(b.open, b.close)
    return { ...b, high: Math.max(top, Math.min(b.high, hi)), low: Math.min(bot, Math.max(b.low, lo)) }
  })
}
