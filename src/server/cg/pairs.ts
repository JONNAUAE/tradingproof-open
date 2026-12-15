// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — on-chain pairs: a token's pools whose other side is a US dollar
// stablecoin (USDT or USDC). The pair id (src/open/symbols.ts) carries the quote; the
// server keeps only the trades of these pools for its order flow.
//
// Source: /networks/{net}/tokens/{addr}/pools?include=base_token,quote_token (cached
// 10 min, the same budget as the token's pool list). A pool belongs to the USDT pair when
// the token on the OTHER side of the pool is a USDT (USDT, USDT0, USDT.e, USD₮0…).
// ═══════════════════════════════════════════════════════════════════

import type { PairAvailability, PairPool, PairQuote } from '@/open/contracts'
import type { CgClient } from './client'
import { sameAddress, type CgTrade } from './parse'

const POOLS_TTL_MS = 10 * 60_000
const enc = encodeURIComponent

const USDT_RE = /^(USDT|USDT0|USDT\.E|USDTE|USD₮|USD₮0|AXLUSDT)$/i
const USDC_RE = /^(USDC|USDC\.E|USDCE|USDBC|AXLUSDC)$/i

/** Stablecoin quote of a token symbol, null for anything else. Pure. */
export function quoteOfSymbol(symbol: string | null | undefined): PairQuote | null {
  const s = (symbol ?? '').trim()
  if (USDT_RE.test(s)) return 'USDT'
  if (USDC_RE.test(s)) return 'USDC'
  return null
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN
  return Number.isFinite(n) ? n : 0
}

function relAddress(rel: unknown): string | null {
  const id = str((rel as { data?: { id?: unknown } })?.data?.id)
  if (!id) return null
  const cut = id.indexOf('_')
  return cut >= 0 ? id.slice(cut + 1) : id
}

export interface PairPools {
  /** Symbol of the token itself (e.g. "WBTC"), null when CoinGecko does not say. */
  tokenSymbol: string | null
  pools: PairAvailability
}

/** A pools page with base/quote tokens included ⇒ the token's USDT and USDC pools, most liquid first. Pure. */
export function readPairPools(body: unknown, token: string): PairPools {
  const symbols = new Map<string, string>()
  const included = (body as { included?: unknown })?.included
  if (Array.isArray(included)) {
    for (const inc of included) {
      const a = (inc as { attributes?: Record<string, unknown> })?.attributes
      const address = str(a?.address)
      const symbol = str(a?.symbol)
      if (address && symbol) symbols.set(address.startsWith('0x') ? address.toLowerCase() : address, symbol)
    }
  }
  const symbolOf = (addr: string) => symbols.get(addr.startsWith('0x') ? addr.toLowerCase() : addr) ?? null
  const out: PairAvailability = { USDT: [], USDC: [] }
  const tokenSymbol: string | null = symbolOf(token)
  const data = (body as { data?: unknown })?.data
  if (Array.isArray(data)) {
    for (const item of data) {
      const it = item as { attributes?: Record<string, unknown>; relationships?: Record<string, unknown> }
      const a = it.attributes
      const address = str(a?.address)
      if (!a || !address) continue
      const base = relAddress(it.relationships?.base_token)
      const quote = relAddress(it.relationships?.quote_token)
      // The pool's other side: the quote when the token is the base, and the other way round.
      let other: string | null = null
      if (base && sameAddress(base, token)) other = quote
      else if (quote && sameAddress(quote, token)) other = base
      if (!other) continue
      const q = quoteOfSymbol(symbolOf(other))
      if (!q) continue
      const pool: PairPool = {
        address, name: str(a.name) ?? '', liquidityUsd: num(a.reserve_in_usd),
        volume24hUsd: num((a.volume_usd as Record<string, unknown> | undefined)?.h24), quoteToken: other,
      }
      out[q].push(pool)
    }
  }
  for (const q of ['USDT', 'USDC'] as const) out[q].sort((x, y) => y.liquidityUsd - x.liquidityUsd)
  return { tokenSymbol, pools: out }
}

/** Pool address key: EVM addresses compare case-insensitively, Solana ones do not. */
export const poolKey = (a: string): string => (a.startsWith('0x') ? a.toLowerCase() : a)

/**
 * Trades of the pair only: in one of its pools AND against its stablecoin (a 3-token pool
 * such as USDT / WBTC / WETH also swaps WBTC for WETH; those stay out). Pure.
 */
export function pairTrades(trades: readonly CgTrade[], pools: ReadonlyArray<Pick<PairPool, 'address' | 'quoteToken'>>): CgTrade[] {
  const quoteOf = new Map(pools.map((p) => [poolKey(p.address), p.quoteToken ? poolKey(p.quoteToken) : null]))
  return trades.filter((t) => {
    const key = poolKey(t.pool)
    if (!quoteOf.has(key)) return false
    const q = quoteOf.get(key)
    return !q || !t.counter || poolKey(t.counter) === q
  })
}

/** "WBTC/USDT". Pure. */
export function pairName(tokenSymbol: string | null, quote: PairQuote): string {
  return `${(tokenSymbol ?? '?').toUpperCase()}/${quote}`
}

/** The token's USDT and USDC pools (cached 10 min, one call per token). */
export async function pairPools(client: CgClient, network: string, address: string): Promise<PairPools> {
  const body = await client.onchain(`/networks/${enc(network)}/tokens/${enc(address)}/pools?include=base_token,quote_token&page=1`, { ttlMs: POOLS_TTL_MS })
  return readPairPools(body, address)
}
