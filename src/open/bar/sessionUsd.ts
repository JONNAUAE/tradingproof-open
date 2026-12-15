// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — buys and sells of the visible session in US$.
//
// The order flow reading shows «Buys %» and «Session delta» in base units; next to them the bar
// shows the same session in dollars: Σ(buy volume × close) and Σ(sell volume × close) over the
// footprint candles on screen (the same first..last range the reading uses). The chart layer
// publishes it; the bar reads it through useSessionUsd (one object per change, never per frame).
// ═══════════════════════════════════════════════════════════════════
import { useSyncExternalStore } from 'react'

export interface UsdCandle {
  readonly c: number
  readonly buy: number
  readonly sell: number
}

export interface SessionUsd {
  readonly symbol: string
  readonly buyUsd: number
  readonly sellUsd: number
}

export const EMPTY_SESSION_USD: SessionUsd = Object.freeze({ symbol: '', buyUsd: 0, sellUsd: 0 })

const finite = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0)

/** Σ(buy × close) and Σ(sell × close) over candles[first..last] (inclusive, clamped). Bad numbers count as 0. */
export function sessionUsd(candles: ReadonlyArray<UsdCandle>, first: number, last: number): { buyUsd: number; sellUsd: number } {
  let buyUsd = 0
  let sellUsd = 0
  const from = Math.max(0, Math.floor(first))
  const to = Math.min(candles.length - 1, Math.floor(last))
  for (let i = from; i <= to; i++) {
    const k = candles[i]
    const close = finite(k.c)
    buyUsd += finite(k.buy) * close
    sellUsd += finite(k.sell) * close
  }
  return { buyUsd, sellUsd }
}

/** Compact US$ amount: $950, $12.3K, $1.2M, $3.4B (locale decimal separator). */
export function fmtUsdCompact(n: number, locale: string): string {
  const v = Math.abs(n)
  const steps: Array<[number, string]> = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]
  for (const [size, suffix] of steps) {
    if (v >= size) {
      const x = v / size
      const digits = x >= 100 ? 0 : 1
      return `$${x.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })}${suffix}`
    }
  }
  return `$${Math.round(v).toLocaleString(locale)}`
}

// ─── Tiny store (the chart layer writes, the bar reads) ──────────────

let current: SessionUsd = EMPTY_SESSION_USD
const listeners = new Set<() => void>()

export function setSessionUsd(next: SessionUsd): void {
  if (next.symbol === current.symbol && next.buyUsd === current.buyUsd && next.sellUsd === current.sellUsd) return
  current = next
  for (const cb of Array.from(listeners)) cb()
}

export function getSessionUsd(): SessionUsd {
  return current
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

/** The session in US$ for `symbol`; null when what is published belongs to another symbol. */
export function useSessionUsd(symbol: string): SessionUsd | null {
  const s = useSyncExternalStore(subscribe, getSessionUsd, getSessionUsd)
  return s.symbol === symbol ? s : null
}
