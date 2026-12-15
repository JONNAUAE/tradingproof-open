// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the token tape, accumulated in the server process.
//
// Serverless: there is no database. Each call brings the newest trades page (cached for a
// couple of seconds and shared by every caller) and merges it into an in-memory tape per
// token, so the tape grows beyond one page (300 trades) while the instance lives. A cold
// tape is seeded with a few older pages. No promise of long history: a new instance starts
// over. Off-market prints are decided by OffMarketDetector; only ACCEPTED trades leave here.
//
// Sources:
//   · pro plan → /networks/{net}/tokens/{addr}/trades: every pool of the token;
//   · demo / public → /networks/{net}/pools/{pool}/trades of the most liquid pool
//     (token-level trades are a paid endpoint).
// ═══════════════════════════════════════════════════════════════════

import type { CgClient } from './client'
import { OffMarketDetector, adaptiveThreshold } from './offMarket'
import { parseTokenPools, parseTrades, type CgTrade, type PoolInfo } from './parse'

/** Live trades page cache per plan (ms). Without a key the whole app shares ~12 calls/min. */
export function liveTtlMs(client: CgClient): number {
  return client.plan() === 'pro' ? 2_000 : 15_000
}

const MAX_TAPES = 60
const SEED_PAGES_PRO = 3
const POOLS_TTL_MS = 10 * 60_000

export interface TapeView {
  /** Accepted trades, ASC by time. */
  trades: CgTrade[]
  /** Time from which the tape is continuous (no missed trades after it), ms; null when empty. */
  coverageFrom: number | null
  /** Newest trade time seen (accepted or not), ms; null when empty. */
  lastTradeAt: number | null
  /** Pools the trades came from (most active first). */
  pools: string[]
  /** 'token' = every pool of the token; 'pool' = the most liquid pool only. */
  scope: 'token' | 'pool'
  thresholdPct: number
}

interface Tape {
  detector: OffMarketDetector
  coverageFrom: number | null
  newest: number | null
  /** Ids of the newest page already merged (to spot the overlap with the next page). */
  seeded: boolean
  scope: 'token' | 'pool'
  tuned: boolean
  poolHits: Map<string, number>
  refreshing: Promise<void> | null
  lastPoll: number
}

const g = globalThis as unknown as { __tpoTapes?: Map<string, Tape> }
const tapes: Map<string, Tape> = g.__tpoTapes ?? (g.__tpoTapes = new Map())

/** Tests only. */
export function __clearTapes(): void {
  tapes.clear()
}

const keyOf = (network: string, address: string) => `${network}|${address}`
const enc = encodeURIComponent

/** Pools of a token on a network, most liquid first (cached 10 min). */
export async function tokenPools(client: CgClient, network: string, address: string): Promise<PoolInfo[]> {
  const body = await client.onchain(`/networks/${enc(network)}/tokens/${enc(address)}/pools?page=1`, { ttlMs: POOLS_TTL_MS })
  return parseTokenPools(body)
}

/**
 * Merges one page into the tape. Returns true when the page overlaps what we had (the
 * tape stays continuous); false when trades may have been missed in between (a gap).
 */
export function mergePage(tape: Pick<Tape, 'detector' | 'coverageFrom' | 'newest' | 'poolHits'>, page: CgTrade[], nowMs: number): boolean {
  if (page.length === 0) return true
  const oldest = page[0].timeMs
  const newest = page[page.length - 1].timeMs
  // Continuous when the page reaches back to (or before) the newest trade we already had.
  const continuous = tape.newest === null || oldest <= tape.newest
  tape.detector.push(page, nowMs)
  for (const t of page) tape.poolHits.set(t.pool, (tape.poolHits.get(t.pool) ?? 0) + 1)
  if (!continuous || tape.coverageFrom === null) tape.coverageFrom = oldest
  tape.newest = tape.newest === null ? newest : Math.max(tape.newest, newest)
  return continuous
}

function newTape(scope: 'token' | 'pool'): Tape {
  return {
    detector: new OffMarketDetector(), coverageFrom: null, newest: null, seeded: false, scope,
    tuned: false, poolHits: new Map(), refreshing: null, lastPoll: 0,
  }
}

async function fetchPage(client: CgClient, network: string, address: string, scope: 'token' | 'pool', pool: string | null, cursor: string | null, ttlMs: number) {
  const base = scope === 'token'
    ? `/networks/${enc(network)}/tokens/${enc(address)}/trades`
    : `/networks/${enc(network)}/pools/${enc(pool ?? '')}/trades`
  const path = cursor ? `${base}?cursor=${enc(cursor)}` : base
  // Older pages never change: cache them longer.
  const body = await client.onchain(path, { ttlMs: cursor ? 5 * 60_000 : ttlMs, staleMs: 30_000 })
  return parseTrades(body, address, pool ?? undefined)
}

async function refresh(client: CgClient, network: string, address: string, tape: Tape, nowMs: number, poolHint: string | null): Promise<void> {
  const ttl = liveTtlMs(client)
  let pool: string | null = null
  if (tape.scope === 'pool') {
    pool = poolHint ?? (await tokenPools(client, network, address))[0]?.address ?? null
    if (!pool) return
  }
  const head = await fetchPage(client, network, address, tape.scope, pool, null, ttl)
  if (!tape.seeded) {
    // Cold tape: the newest page plus a few older ones (token scope only: the public budget is small).
    const pages: CgTrade[][] = [head.trades]
    let cursor = head.nextCursor
    for (let i = 1; i < (tape.scope === 'token' ? SEED_PAGES_PRO : 1) && cursor; i++) {
      try {
        const older = await fetchPage(client, network, address, tape.scope, pool, cursor, ttl)
        if (older.trades.length === 0) break
        pages.push(older.trades)
        cursor = older.nextCursor
      } catch {
        break
      }
    }
    const all = pages.flat().sort((a, b) => a.timeMs - b.timeMs)
    if (!tape.tuned && all.length > 0) { tape.detector.setThreshold(adaptiveThreshold(all)); tape.tuned = true }
    mergePage(tape, all, nowMs)
    tape.seeded = true
    return
  }
  mergePage(tape, head.trades, nowMs)
}

/**
 * Brings the token's tape up to date (shared by concurrent callers) and returns the accepted view.
 * `poolHint` (pairs): without token-level trades, read this pool instead of the most liquid one.
 * With token-level trades the hint is ignored: one tape per token serves every pair.
 */
export async function readTape(client: CgClient, network: string, address: string, nowMs = Date.now(), poolHint: string | null = null): Promise<TapeView> {
  const hint = client.tokenLevel() ? null : poolHint
  const key = hint ? `${keyOf(network, address)}|${hint}` : keyOf(network, address)
  const scope: 'token' | 'pool' = client.tokenLevel() ? 'token' : 'pool'
  let tape = tapes.get(key)
  if (!tape || tape.scope !== scope) {
    tape = newTape(scope)
    tapes.set(key, tape)
    while (tapes.size > MAX_TAPES) {
      const oldest = tapes.keys().next().value
      if (oldest === undefined) break
      tapes.delete(oldest)
    }
  } else {
    // LRU: most recently read last.
    tapes.delete(key)
    tapes.set(key, tape)
  }
  if (!tape.refreshing && (nowMs - tape.lastPoll >= liveTtlMs(client) || !tape.seeded)) {
    const t = tape
    t.lastPoll = nowMs
    t.refreshing = refresh(client, network, address, t, nowMs, hint).finally(() => { t.refreshing = null })
  }
  if (tape.refreshing) {
    try {
      await tape.refreshing
    } catch (e) {
      // A failed refresh with an empty tape is an error for the caller; otherwise serve what we have.
      if (!tape.seeded) throw e
    }
  }
  return viewOf(tape)
}

function viewOf(tape: Tape): TapeView {
  const snap = tape.detector.snapshot()
  const trades = snap.filter((s) => s.status === 'accepted').map((s) => s.trade)
  const pools = [...tape.poolHits.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p).filter((p) => p !== '')
  return {
    trades,
    coverageFrom: tape.coverageFrom,
    lastTradeAt: tape.newest,
    pools,
    scope: tape.scope,
    thresholdPct: tape.detector.threshold(),
  }
}
