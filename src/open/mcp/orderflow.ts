// ═══════════════════════════════════════════════════════════════════
// TradingProof Open MCP — order flow summary per candle (pure)
// Input: 1-minute candle interiors (OfCandle, from the tape of every pool of the token) and
// order flow events. Output: compact per-candle rows for a language model: buy, sell, delta,
// running CVD, POC, value area, trade count and large trades.
// ═══════════════════════════════════════════════════════════════════
import { ofValueArea, type OfCandle, type OfEvent, type OfLevel } from '@tp/types'

/** Groups 1-minute interiors into candles of `tfMs` aligned to the epoch (like the chart). */
export function aggregateOfCandles(minutes: ReadonlyArray<OfCandle>, tfMs: number): OfCandle[] {
  const sorted = minutes.filter((c) => c && Number.isFinite(c.t)).slice().sort((a, b) => a.t - b.t)
  if (!(tfMs > 0)) return sorted
  const out: OfCandle[] = []
  let cur: OfCandle | null = null
  let levels = new Map<number, OfLevel>()
  const flush = () => {
    if (!cur) return
    const lv = [...levels.values()].sort((a, b) => a.p - b.p)
    let poc = cur.poc
    let best = -1
    for (const l of lv) { const v = l.buy + l.sell; if (v > best) { best = v; poc = l.p } }
    out.push({ ...cur, levels: lv, delta: cur.buy - cur.sell, poc })
  }
  for (const m of sorted) {
    const t = Math.floor(m.t / tfMs) * tfMs
    if (!cur || cur.t !== t) {
      flush()
      cur = { t, tfMs, bin: m.bin, o: m.o, h: m.h, l: m.l, c: m.c, levels: [], buy: 0, sell: 0, delta: 0, trades: 0, poc: m.poc, live: false }
      levels = new Map()
    }
    cur.h = Math.max(cur.h, m.h)
    cur.l = Math.min(cur.l, m.l)
    cur.c = m.c
    cur.buy += Number.isFinite(m.buy) ? m.buy : 0
    cur.sell += Number.isFinite(m.sell) ? m.sell : 0
    cur.trades += Number.isFinite(m.trades) ? m.trades : 0
    cur.live = cur.live || m.live === true
    if (m.partial) cur.partial = true
    for (const l of Array.isArray(m.levels) ? m.levels : []) {
      const prev = levels.get(l.p)
      if (prev) { prev.buy += l.buy; prev.sell += l.sell } else levels.set(l.p, { p: l.p, buy: l.buy, sell: l.sell })
    }
  }
  flush()
  return out
}

/** Rounds to 8 significant digits (compact JSON, no false precision). */
export function sig(x: number | null | undefined, digits = 8): number | null {
  if (typeof x !== 'number' || !Number.isFinite(x)) return null
  if (x === 0) return 0
  return Number(x.toPrecision(digits))
}

export interface OrderflowRow {
  time: number
  buy: number | null
  sell: number | null
  delta: number | null
  /** Running sum of delta from the first row of this response. */
  cvd: number | null
  poc: number | null
  vah: number | null
  val: number | null
  trades: number
  bigBuyUsd: number
  bigSellUsd: number
  bigCount: number
  live?: true
  partial?: true
}

export interface OrderflowSummary {
  rows: OrderflowRow[]
  /** Profile of the whole window. */
  window: { poc: number | null; vah: number | null; val: number | null; buy: number; sell: number; delta: number }
  /** Largest trades of the window, newest first, at most `maxBig`. */
  largestTrades: Array<{ time: number; side: string; price: number | null; usd: number | null }>
}

/** Per-candle rows + window profile. `limit` keeps the most recent rows. */
export function summarizeOrderflow(
  minutes: ReadonlyArray<OfCandle>,
  events: ReadonlyArray<OfEvent>,
  tfMs: number,
  limit: number,
  maxBig = 20,
): OrderflowSummary {
  const candles = aggregateOfCandles(minutes, tfMs).slice(-Math.max(1, limit))
  const big = (Array.isArray(events) ? events : []).filter((e) => e && e.kind === 'big_trade' && Number.isFinite(e.t))
  const byT = new Map<number, OrderflowRow>()
  const all = new Map<number, OfLevel>()
  let cvd = 0
  let tb = 0, ts = 0
  const rows: OrderflowRow[] = candles.map((c) => {
    const va = ofValueArea(c.levels)
    const delta = c.buy - c.sell
    cvd += delta
    tb += c.buy; ts += c.sell
    for (const l of c.levels) {
      const p = all.get(l.p)
      if (p) { p.buy += l.buy; p.sell += l.sell } else all.set(l.p, { ...l })
    }
    const row: OrderflowRow = {
      time: c.t,
      buy: sig(c.buy), sell: sig(c.sell), delta: sig(delta), cvd: sig(cvd),
      poc: sig(va?.poc ?? c.poc), vah: sig(va?.vah), val: sig(va?.val),
      trades: c.trades, bigBuyUsd: 0, bigSellUsd: 0, bigCount: 0,
      ...(c.live ? { live: true as const } : {}),
      ...(c.partial ? { partial: true as const } : {}),
    }
    byT.set(c.t, row)
    return row
  })
  const first = candles[0]?.t ?? Infinity
  const inWindow = big.filter((e) => e.t >= first)
  for (const e of inWindow) {
    const row = byT.get(Math.floor(e.t / tfMs) * tfMs)
    if (!row) continue
    row.bigCount++
    if (e.side === 'buy') row.bigBuyUsd += e.usd || 0
    else if (e.side === 'sell') row.bigSellUsd += e.usd || 0
  }
  for (const r of rows) { r.bigBuyUsd = sig(r.bigBuyUsd) ?? 0; r.bigSellUsd = sig(r.bigSellUsd) ?? 0 }
  const prof = ofValueArea([...all.values()].sort((a, b) => a.p - b.p))
  const largestTrades = inWindow
    .slice()
    .sort((a, b) => (b.usd || 0) - (a.usd || 0))
    .slice(0, maxBig)
    .sort((a, b) => b.t - a.t)
    .map((e) => ({ time: e.t, side: e.side, price: sig(e.price), usd: sig(e.usd, 6) }))
  return {
    rows,
    window: { poc: sig(prof?.poc), vah: sig(prof?.vah), val: sig(prof?.val), buy: sig(tb) ?? 0, sell: sig(ts) ?? 0, delta: sig(tb - ts) ?? 0 },
    largestTrades,
  }
}
