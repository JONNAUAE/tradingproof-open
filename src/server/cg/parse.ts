// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — pure readers of CoinGecko on-chain responses.
//
//   · parseOhlcv    — /networks/{net}/(tokens|pools)/{addr}/ohlcv/{tf}
//   · parseTrades   — /networks/{net}/tokens/{addr}/trades (all pools) or
//                     /networks/{net}/pools/{pool}/trades (one pool)
//
// Every trade is read from the CHARTED TOKEN's side: `buy` = someone bought the token
// (aggressive buyer), `sell` = someone sold it. Prices are in US$ so trades of pools with
// different quote tokens (SOL, USDC, USDT…) share one scale.
// ═══════════════════════════════════════════════════════════════════

/** One normalised trade of the token's tape. */
export interface CgTrade {
  /** Unique id (CoinGecko trade id, or tx:pool when missing). */
  id: string
  pool: string
  txHash: string
  /** Block time, ms (CoinGecko gives seconds). */
  timeMs: number
  side: 'buy' | 'sell'
  /** US$ per token. */
  price: number
  /** Token amount. */
  qty: number
  /** Trade size in US$. */
  usd: number
  /** Address of the token on the other side of the swap (what was paid or received). */
  counter?: string
}

/** One OHLCV bar: open time in ms, volume in US$. */
export interface Bar {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

const num = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN)
const pos = (n: number): boolean => Number.isFinite(n) && n > 0

/** EVM addresses compare case-insensitively; Solana (base58) addresses are case-sensitive. */
export function sameAddress(a: unknown, b: string): boolean {
  if (typeof a !== 'string') return false
  return a.startsWith('0x') || b.startsWith('0x') ? a.toLowerCase() === b.toLowerCase() : a === b
}

/**
 * ohlcv_list = [[ts_s, o, h, l, c, v], …] newest first. Returns ASC, without duplicates
 * (first seen wins) and without broken rows.
 */
export function parseOhlcv(body: unknown): Bar[] {
  const list = (body as { data?: { attributes?: { ohlcv_list?: unknown } } })?.data?.attributes?.ohlcv_list
  if (!Array.isArray(list)) return []
  const seen = new Set<number>()
  const out: Bar[] = []
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 6) continue
    const ts = num(row[0])
    const [o, h, l, c, v] = [num(row[1]), num(row[2]), num(row[3]), num(row[4]), num(row[5])]
    if (!pos(ts) || ![o, h, l, c].every(pos) || !Number.isFinite(v) || v < 0) continue
    const time = Math.round(ts * 1000)
    if (seen.has(time)) continue
    seen.add(time)
    out.push({ time, open: o, high: Math.max(h, o, c), low: Math.min(l, o, c), close: c, volume: v })
  }
  out.sort((a, b) => a.time - b.time)
  return out
}

/**
 * A trades page ⇒ trades of `token`, ASC by time. Skips `is_anomalous`, swaps that do not
 * touch the token and broken rows. `pool` is used when the row has no pool_address (the
 * pool trades endpoint). `nextCursor` = meta.next_cursor (older page) or null.
 */
export function parseTrades(body: unknown, token: string, pool?: string): { trades: CgTrade[]; nextCursor: string | null } {
  const data = (body as { data?: unknown })?.data
  const meta = (body as { meta?: { next_cursor?: unknown } })?.meta
  const nextCursor = typeof meta?.next_cursor === 'string' && meta.next_cursor !== '' ? meta.next_cursor : null
  if (!Array.isArray(data)) return { trades: [], nextCursor }
  const out: CgTrade[] = []
  for (const item of data) {
    const a = (item as { attributes?: Record<string, unknown> })?.attributes
    if (!a || a.is_anomalous === true) continue
    const txHash = typeof a.tx_hash === 'string' ? a.tx_hash : ''
    const timeMs = typeof a.block_timestamp === 'string' ? Date.parse(a.block_timestamp) : Number.NaN
    if (!txHash || !Number.isFinite(timeMs)) continue
    const poolAddr = typeof a.pool_address === 'string' && a.pool_address !== '' ? a.pool_address : (pool ?? '')
    let side: 'buy' | 'sell'
    let qty: number
    let unitUsd: number
    let counter: unknown
    if (sameAddress(a.to_token_address, token)) {
      side = 'buy'; qty = num(a.to_token_amount); unitUsd = num(a.price_to_in_usd); counter = a.from_token_address
    } else if (sameAddress(a.from_token_address, token)) {
      side = 'sell'; qty = num(a.from_token_amount); unitUsd = num(a.price_from_in_usd); counter = a.to_token_address
    } else continue
    if (!pos(qty)) continue
    const vol = num(a.volume_in_usd)
    // The swap's own US$ value is the steadiest price; the per-token US$ field is the fallback.
    const price = pos(vol) ? vol / qty : unitUsd
    if (!pos(price)) continue
    const rawId = (item as { id?: unknown }).id
    out.push({
      id: typeof rawId === 'string' && rawId !== '' ? rawId : `${txHash}:${poolAddr}:${side}:${qty}`,
      pool: poolAddr, txHash, timeMs, side, price, qty,
      usd: pos(vol) ? vol : price * qty,
      ...(typeof counter === 'string' && counter !== '' ? { counter } : {}),
    })
  }
  out.sort((x, y) => x.timeMs - y.timeMs)
  return { trades: out, nextCursor }
}

/** A pool of a token, read from /tokens/{addr}/pools or an `include=top_pools` block. */
export interface PoolInfo {
  address: string
  name: string
  liquidityUsd: number
  volume24hUsd: number
}

/** /networks/{net}/tokens/{addr}/pools ⇒ pools, most liquid first. */
export function parseTokenPools(body: unknown): PoolInfo[] {
  const data = (body as { data?: unknown })?.data
  if (!Array.isArray(data)) return []
  const out: PoolInfo[] = []
  for (const item of data) {
    const a = (item as { attributes?: Record<string, unknown> })?.attributes
    if (!a || typeof a.address !== 'string' || a.address === '') continue
    const liq = num(a.reserve_in_usd)
    const vol = num((a.volume_usd as Record<string, unknown> | undefined)?.h24)
    out.push({
      address: a.address,
      name: typeof a.name === 'string' ? a.name : '',
      liquidityUsd: Number.isFinite(liq) ? liq : 0,
      volume24hUsd: Number.isFinite(vol) ? vol : 0,
    })
  }
  out.sort((x, y) => y.liquidityUsd - x.liquidityUsd)
  return out
}
