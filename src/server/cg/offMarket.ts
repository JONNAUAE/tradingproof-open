// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — off-market prints in a token's on-chain tape.
//
// Tiny swaps ("dust") price off integer rounding, not off the pool, and stale or thin pools
// print far from the market. CoinGecko does not flag them, so they would paint fake wicks.
// The rule (pure, in TRADE-TIME order even if trades arrive shuffled):
//   · reference = median of the last `refTrades` ACCEPTED earlier trades;
//   · within the threshold of the reference ⇒ accepted at once;
//   · farther (or no reference yet) ⇒ SUSPECT: shown nowhere until decided;
//   · decided by the next `confirmTrades` non-dust trades (US$-weighted median, at least
//     `confirmMinUsd` in total): if they sit within the threshold of the suspect's price,
//     the new level is real and the suspect is ACCEPTED (retroactively); otherwise it is
//     OFF-MARKET for good. A real fast move is never clipped: the followers confirm it.
//   · a suspect still open after `maxPendingMs` is decided with whatever neighbours exist.
// Big trades (≥ bigUsd) move the pool with their own impact: wider threshold. Dust: narrower.
// The threshold scales with the token's own noise (adaptiveThreshold) so a volatile meme
// is not judged with a large-cap's yardstick.
// ═══════════════════════════════════════════════════════════════════

import type { CgTrade } from './parse'

export interface OffMarketConfig {
  thresholdPct: number
  refTrades: number
  minRef: number
  confirmTrades: number
  dustUsd: number
  dustThresholdPct: number
  bigUsd: number
  bigThresholdPct: number
  confirmMinUsd: number
  confirmMax: number
  maxPendingMs: number
  keepMs: number
  keepMax: number
}

export const OFF_MARKET_DEFAULTS: Readonly<OffMarketConfig> = Object.freeze({
  thresholdPct: 0.004,
  refTrades: 31,
  minRef: 5,
  confirmTrades: 5,
  dustUsd: 1,
  dustThresholdPct: 0.0015,
  bigUsd: 1_000,
  bigThresholdPct: 0.02,
  confirmMinUsd: 25,
  confirmMax: 25,
  maxPendingMs: 2 * 60_000,
  keepMs: 6 * 60 * 60_000,
  keepMax: 20_000,
})

export type TradeStatus = 'accepted' | 'pending' | 'off_market'

const median = (xs: number[]): number => {
  const s = xs.slice().sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const within = (a: number, b: number, thr: number): boolean => Math.abs(a / b - 1) <= thr

/**
 * Threshold scaled to the token's noise: 4 × the median absolute move between consecutive
 * non-dust trades, never below `floor` (0.4 %) nor above `cap` (5 %).
 */
export function adaptiveThreshold(trades: ReadonlyArray<Pick<CgTrade, 'price' | 'usd' | 'timeMs'>>, floor = 0.004, cap = 0.05, dustUsd = 1): number {
  const xs = trades.filter((t) => t.usd >= dustUsd && t.price > 0).slice().sort((a, b) => a.timeMs - b.timeMs)
  if (xs.length < 10) return floor
  const moves: number[] = []
  for (let i = 1; i < xs.length; i++) moves.push(Math.abs(xs[i].price / xs[i - 1].price - 1))
  return Math.min(cap, Math.max(floor, 4 * median(moves)))
}

interface Entry {
  trade: CgTrade
  status: TradeStatus
  dust: boolean
  arrivedAt: number
  hadRef: boolean
}

/** Off-market detector of ONE token (all pools merged, US$ prices). Pure: time comes in as a parameter. */
export class OffMarketDetector {
  private readonly cfg: OffMarketConfig
  private readonly entries: Entry[] = []
  private readonly byId = new Map<string, Entry>()
  private readonly pendingSet = new Set<Entry>()

  constructor(cfg: Partial<OffMarketConfig> = {}) {
    this.cfg = { ...OFF_MARKET_DEFAULTS, ...cfg }
  }

  /** Re-tunes the main threshold (e.g. after measuring the token's noise). */
  setThreshold(pct: number): void {
    if (Number.isFinite(pct) && pct > 0) this.cfg.thresholdPct = pct
  }

  threshold(): number {
    return this.cfg.thresholdPct
  }

  status(id: string): TradeStatus | null {
    return this.byId.get(id)?.status ?? null
  }

  pendingCount(): number {
    return this.pendingSet.size
  }

  /** A batch of trades (any order; repeats ignored). Returns how many were new. */
  push(trades: ReadonlyArray<CgTrade>, nowMs: number): number {
    let fresh = 0
    for (const trade of trades) {
      if (!(trade.price > 0) || !Number.isFinite(trade.timeMs) || this.byId.has(trade.id)) continue
      const e: Entry = { trade, status: 'pending', dust: !(trade.usd >= this.cfg.dustUsd), arrivedAt: nowMs, hadRef: false }
      this.insert(e)
      this.pendingSet.add(e)
      fresh++
    }
    this.resolve(true, nowMs)
    this.prune()
    return fresh
  }

  /** Decides every open suspect with whatever is there (end of a historical batch). */
  settleAll(nowMs: number): void {
    this.resolve(true, nowMs, true)
  }

  /** Trades still remembered, ASC by time, with their status. */
  snapshot(): Array<{ trade: CgTrade; status: TradeStatus }> {
    return this.entries.map((e) => ({ trade: e.trade, status: e.status }))
  }

  private insert(e: Entry): void {
    const t = e.trade.timeMs
    let lo = 0, hi = this.entries.length
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.entries[mid].trade.timeMs <= t) lo = mid + 1; else hi = mid }
    this.entries.splice(lo, 0, e)
    this.byId.set(e.trade.id, e)
  }

  private indexOfEntry(e: Entry): number {
    const t = e.trade.timeMs
    let lo = 0, hi = this.entries.length
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.entries[mid].trade.timeMs < t) lo = mid + 1; else hi = mid }
    for (let i = lo; i < this.entries.length && this.entries[i].trade.timeMs === t; i++) if (this.entries[i] === e) return i
    return -1
  }

  private reference(i: number): number | null {
    const prices: number[] = []
    for (let j = i - 1; j >= 0 && prices.length < this.cfg.refTrades; j--) {
      if (this.entries[j].status === 'accepted') prices.push(this.entries[j].trade.price)
    }
    return prices.length >= this.cfg.minRef ? median(prices) : null
  }

  private followers(i: number): { list: Entry[]; complete: boolean } {
    const out: Entry[] = []
    let usd = 0
    const enough = () => out.length >= this.cfg.confirmTrades && usd >= this.cfg.confirmMinUsd
    for (let j = i + 1; j < this.entries.length && out.length < this.cfg.confirmMax && !enough(); j++) {
      if (this.entries[j].dust) continue
      out.push(this.entries[j])
      usd += this.entries[j].trade.usd
    }
    return { list: out, complete: enough() || out.length >= this.cfg.confirmMax }
  }

  private thresholdOf(e: Entry): number {
    if (e.dust) return Math.min(this.cfg.dustThresholdPct, this.cfg.thresholdPct)
    return e.trade.usd >= this.cfg.bigUsd ? Math.max(this.cfg.thresholdPct, this.cfg.bigThresholdPct) : this.cfg.thresholdPct
  }

  private neighborsBefore(i: number): number | null {
    const es: Entry[] = []
    for (let j = i - 1; j >= 0 && es.length < this.cfg.confirmTrades; j--) {
      if (!this.entries[j].dust) es.push(this.entries[j])
    }
    return es.length > 0 ? weightedMedian(es) : null
  }

  private resolve(force: boolean, nowMs: number, all = false): void {
    for (let pass = 0; pass < 4 && this.pendingSet.size > 0; pass++) {
      let changed = false
      const list = [...this.pendingSet].sort((a, b) => a.trade.timeMs - b.trade.timeMs)
      for (const e of list) {
        if (e.status !== 'pending') continue
        const i = this.indexOfEntry(e)
        if (i < 0) { this.pendingSet.delete(e); continue }
        const p = e.trade.price
        const thr = this.thresholdOf(e)
        const ref = this.reference(i)
        if (ref !== null) {
          if (within(p, ref, thr)) { this.decide(e, 'accepted'); changed = true; continue }
          e.hadRef = true
        }
        const { list: next, complete } = this.followers(i)
        const timedOut = all || (force && nowMs - e.arrivedAt >= this.cfg.maxPendingMs)
        if (complete) {
          const level = weightedMedian(next)
          if (within(level, p, thr)) {
            this.decide(e, 'accepted')
            for (const f of next) if (f.status === 'pending' && within(f.trade.price, level, this.cfg.thresholdPct)) this.decide(f, 'accepted')
          } else {
            this.decide(e, 'off_market')
          }
          changed = true
        } else if (timedOut) {
          const around = next.length > 0 ? weightedMedian(next) : this.neighborsBefore(i)
          if (around !== null) this.decide(e, within(around, p, thr) ? 'accepted' : 'off_market')
          else this.decide(e, e.hadRef || e.dust ? 'off_market' : 'accepted')
          changed = true
        }
      }
      if (!changed) break
    }
  }

  private decide(e: Entry, status: TradeStatus): void {
    e.status = status
    this.pendingSet.delete(e)
  }

  private prune(): void {
    const n = this.entries.length
    if (n === 0) return
    const newest = this.entries[n - 1].trade.timeMs
    let drop = 0
    while (drop < n) {
      const e = this.entries[drop]
      const old = e.trade.timeMs < newest - this.cfg.keepMs || n - drop > this.cfg.keepMax
      if (!old || e.status === 'pending') break
      drop++
    }
    if (drop === 0) return
    for (const e of this.entries.splice(0, drop)) this.byId.delete(e.trade.id)
  }
}

function weightedMedian(es: ReadonlyArray<Entry>): number {
  const s = es.map((e) => ({ p: e.trade.price, w: Math.max(e.trade.usd, 0.01) })).sort((a, b) => a.p - b.p)
  const half = s.reduce((n, x) => n + x.w, 0) / 2
  let acc = 0
  for (const x of s) { acc += x.w; if (acc >= half) return x.p }
  return s[s.length - 1].p
}

/** Historical batch (tests, one-shot use): ids of the trades that end OFF-MARKET. */
export function classifyOffMarket(trades: ReadonlyArray<CgTrade>, cfg: Partial<OffMarketConfig> = {}): Set<string> {
  const d = new OffMarketDetector({ ...cfg, keepMs: Number.POSITIVE_INFINITY, keepMax: Number.POSITIVE_INFINITY })
  d.push(trades, 0)
  d.settleAll(0)
  const off = new Set<string>()
  for (const { trade, status } of d.snapshot()) if (status === 'off_market') off.add(trade.id)
  return off
}
