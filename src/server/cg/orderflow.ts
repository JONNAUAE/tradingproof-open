// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — GET /api/candles/cg-orderflow body for an on-chain token.
//
// 1-minute OfCandles (footprint per price step, delta, POC) and big trades (OfEvent, basis
// 'tape') of the token's ACCEPTED tape in [from, to). Only what the in-process tape holds
// (tape.ts): no long history is promised; minutes before `coverageFrom` are simply absent
// and the first covered minute is flagged `partial`. A pool has no order book: `book: false`.
// ═══════════════════════════════════════════════════════════════════

import type { OfCandle, OfEvent } from '@tp/types'
import type { DataSource } from '@/open/contracts'
import type { CgClient } from './client'
import { bigTradeEvents, bigTradeFloorUsd, buildOfCandles, defaultBin } from './footprint'
import { readTape, liveTtlMs } from './tape'
import { CG_ATTRIBUTION } from './candles'
import { pairName, pairPools, pairTrades, poolKey } from './pairs'
import type { PairPool, PairQuote } from '@/open/contracts'

export const OF_MAX_WINDOW_MS = 24 * 60 * 60_000
export const OF_DEFAULT_WINDOW_MS = 3 * 60 * 60_000
const MINUTE = 60_000

export interface Freshness {
  lastTradeAt: number | null
  lagMs: number | null
  staleAfterMs: number
  stale: boolean
}

export interface OrderflowBody {
  symbol: string
  source: 'coingecko'
  dataSource: DataSource
  attribution: string
  basis: 'tape'
  book: false
  /** 'token' = trades of every pool; 'pool' = the most liquid pool only (no API key). */
  scope: 'token' | 'pool'
  pools: string[]
  /** Pair ids only: "WBTC/USDT" — trades of the token's other pools are left out. Null = every pool. */
  pair: string | null
  /** Pair ids only: the pools that feed the pair (CoinGecko names), most liquid first. */
  pairPools: PairPool[]
  from: number
  to: number
  bin: number
  bigTradeUsd: number
  coverageFrom: number | null
  candles: OfCandle[]
  events: OfEvent[]
  freshness: Freshness
}

/** Resolves the window: defaults to the last 3 h, at most 24 h, from < to. */
export function resolveWindow(from: number | undefined, to: number | undefined, nowMs: number): { from: number; to: number } | { error: string } {
  const end = to ?? nowMs
  const start = from ?? end - OF_DEFAULT_WINDOW_MS
  if (!(start < end)) return { error: 'invalid_range' }
  if (end - start > OF_MAX_WINDOW_MS) return { error: 'range_too_long' }
  return { from: start, to: end }
}

export function freshnessOf(lastTradeAt: number | null, nowMs: number, staleAfterMs: number): Freshness {
  const lagMs = lastTradeAt === null ? null : Math.max(0, nowMs - lastTradeAt)
  return { lastTradeAt, lagMs, staleAfterMs, stale: lagMs === null || lagMs > staleAfterMs }
}

export async function orderflowBody(
  client: CgClient, symbolId: string, network: string, address: string,
  w: { from: number; to: number; bin?: number }, nowMs = Date.now(), quote: PairQuote | null = null,
): Promise<OrderflowBody> {
  let pair: string | null = null
  let feeding: PairPool[] = []
  if (quote) {
    const pp = await pairPools(client, network, address)
    pair = pairName(pp.tokenSymbol, quote)
    feeding = pp.pools[quote]
  }
  const raw = await readTape(client, network, address, nowMs, quote ? (feeding[0]?.address ?? null) : null)
  // A pair with no pool has no trades: never the token's other pools under the pair's name.
  const feedKeys = new Set(feeding.map((p) => poolKey(p.address)))
  const tape = quote
    ? { ...raw, trades: pairTrades(raw.trades, feeding), pools: raw.pools.filter((p) => feedKeys.has(poolKey(p))) }
    : raw
  const last = tape.trades[tape.trades.length - 1]
  const bin = w.bin ?? (last ? defaultBin(last.price) : 1)
  const inWindow = tape.trades.filter((t) => t.timeMs >= w.from && t.timeMs < w.to)
  const candles = buildOfCandles(inWindow, bin, nowMs)
  if (tape.coverageFrom !== null) {
    const firstMinute = Math.floor(tape.coverageFrom / MINUTE) * MINUTE
    for (const c of candles) if (c.t === firstMinute && tape.coverageFrom > firstMinute) c.partial = true
  }
  const floor = bigTradeFloorUsd(tape.trades)
  return {
    symbol: symbolId, source: 'coingecko', dataSource: client.source(), attribution: CG_ATTRIBUTION,
    basis: 'tape', book: false, scope: tape.scope, pools: tape.pools.slice(0, 50),
    pair, pairPools: feeding.slice(0, 20),
    from: w.from, to: w.to, bin, bigTradeUsd: floor, coverageFrom: tape.coverageFrom,
    candles, events: bigTradeEvents(inWindow, floor),
    // Quiet tokens can go minutes without a trade: stale = no trade for 10 polls or 5 min.
    freshness: freshnessOf(tape.lastTradeAt, nowMs, Math.max(5 * MINUTE, 10 * liveTtlMs(client))),
  }
}
