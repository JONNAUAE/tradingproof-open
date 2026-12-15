// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — asset lists (contract MarketsResponse) and single assets.
//
//   · trending: trending Solana pools, then top and new pools, until 100 unique tokens
//     (stablecoins, wrapped SOL and liquid-staking SOL left out). All on-chain ⇒ order flow.
//   · top: CoinGecko Top 100 by market cap. Each coin is charted from its token on the
//     network where it has the most on-chain liquidity (overrides: BTC → cbBTC / WBTC,
//     ETH → WETH, SOL → wSOL, BNB → WBNB; XRP and coins without a liquid token → CG_ id,
//     candles only).
//   · search: CoinGecko search (coins) + on-chain pool search, at most 50.
// Pure readers are exported for tests; fetchers go through the shared client cache.
// ═══════════════════════════════════════════════════════════════════

import type { MarketItem, MarketsResponse, PairAvailability, PairQuote } from '@/open/contracts'
import { encodeOpenSymbol, pairLabel, quoteFor, type OpenSymbol } from '@/open/symbols'
import type { CgClient } from './client'
import { pairPools } from './pairs'

const enc = encodeURIComponent
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN
  return Number.isFinite(n) ? n : null
}
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

export const LIST_SIZE = 100
export const SEARCH_MAX = 50
/** A token needs this much on-chain liquidity (US$) to be charted from its pools. */
export const MIN_LIQUIDITY_USD = 100_000

// ─── Exclusions (trending list) ──────────────────────────────────────

const SOLANA_EXCLUDED = new Set([
  'So11111111111111111111111111111111111111112', // wSOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', // JitoSOL
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So', // mSOL
  'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1', // bSOL
  'jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v', // JupSOL
  '5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm', // INF
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', // PYUSD
  'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB', // USD1
])

const STABLE_SYMBOL = /^(USDC|USDT|USDS|USDE|USDG|USD1|PYUSD|DAI|FDUSD|TUSD|USDH|EURC|USDC\.E|USDT0|SOL|WSOL)$/i

export function isExcludedTrendingToken(address: string, symbol: string | null): boolean {
  return SOLANA_EXCLUDED.has(address) || (symbol !== null && STABLE_SYMBOL.test(symbol.trim()))
}

// ─── Pool pages (trending / top / new / search) ──────────────────────

interface TokenMeta { address: string; name: string | null; symbol: string | null; image: string | null; coinId: string | null }

interface PoolRow {
  base: string | null
  quote: string | null
  basePriceUsd: number | null
  quotePriceUsd: number | null
  change24hPct: number | null
  volume24hUsd: number | null
  marketCapUsd: number | null
  liquidityUsd: number | null
}

function tokenAddressOfRel(rel: unknown, network: string): string | null {
  const id = str((rel as { data?: { id?: unknown } })?.data?.id)
  if (!id) return null
  const prefix = `${network}_`
  return id.startsWith(prefix) ? id.slice(prefix.length) : id.slice(id.indexOf('_') + 1) || null
}

/** A pools page with `include=base_token,quote_token` ⇒ rows + token metadata. Pure. */
export function readPoolsPage(body: unknown, network: string): { rows: PoolRow[]; tokens: Map<string, TokenMeta> } {
  const tokens = new Map<string, TokenMeta>()
  const included = (body as { included?: unknown })?.included
  if (Array.isArray(included)) {
    for (const inc of included) {
      const a = (inc as { attributes?: Record<string, unknown> })?.attributes
      const address = str(a?.address)
      if (!a || !address) continue
      tokens.set(address, {
        address, name: str(a.name), symbol: str(a.symbol),
        image: str(a.image_url) && a.image_url !== 'missing.png' ? (a.image_url as string) : null,
        coinId: str(a.coingecko_coin_id),
      })
    }
  }
  const rows: PoolRow[] = []
  const data = (body as { data?: unknown })?.data
  if (Array.isArray(data)) {
    for (const item of data) {
      const it = item as { attributes?: Record<string, unknown>; relationships?: Record<string, unknown> }
      const a = it.attributes
      if (!a) continue
      const pc = a.price_change_percentage as Record<string, unknown> | undefined
      const vol = a.volume_usd as Record<string, unknown> | undefined
      rows.push({
        base: tokenAddressOfRel(it.relationships?.base_token, network),
        quote: tokenAddressOfRel(it.relationships?.quote_token, network),
        basePriceUsd: num(a.base_token_price_usd),
        quotePriceUsd: num(a.quote_token_price_usd),
        change24hPct: num(pc?.h24),
        volume24hUsd: num(vol?.h24),
        marketCapUsd: num(a.market_cap_usd) ?? num(a.fdv_usd),
        liquidityUsd: num(a.reserve_in_usd),
      })
    }
  }
  return { rows, tokens }
}

/**
 * Pool rows (in rank order) ⇒ unique token items. The charted token of a pool is its base
 * token, or its quote token when the base is excluded (a SOL / MEME pool). Volume and
 * liquidity add up across a token's pools; price and change come from its most liquid pool.
 */
export function poolsToItems(
  pages: ReadonlyArray<{ rows: PoolRow[]; tokens: Map<string, TokenMeta> }>, network: string, max: number,
  exclude: (address: string, symbol: string | null) => boolean = () => false,
): MarketItem[] {
  const byToken = new Map<string, MarketItem & { bestLiq: number }>()
  const order: string[] = []
  for (const page of pages) {
    for (const r of page.rows) {
      let address = r.base
      let price = r.basePriceUsd
      let change = r.change24hPct
      if (!address || exclude(address, page.tokens.get(address)?.symbol ?? null)) {
        address = r.quote
        price = r.quotePriceUsd
        change = null // the pool's 24 h change is the base token's
      }
      if (!address) continue
      const meta = page.tokens.get(address)
      if (exclude(address, meta?.symbol ?? null)) continue
      const liq = r.liquidityUsd ?? 0
      const cur = byToken.get(address)
      if (cur) {
        cur.volume24hUsd = (cur.volume24hUsd ?? 0) + (r.volume24hUsd ?? 0)
        cur.liquidityUsd = (cur.liquidityUsd ?? 0) + liq
        if (liq > cur.bestLiq) {
          cur.bestLiq = liq
          if (price !== null) cur.priceUsd = price
          if (change !== null) cur.change24hPct = change
        }
        continue
      }
      if (order.length >= max) continue
      let id: string
      try { id = encodeOpenSymbol({ kind: 'onchain', network, address }) } catch { continue }
      order.push(address)
      byToken.set(address, {
        id, ticker: (meta?.symbol ?? address.slice(0, 6)).toUpperCase(), name: meta?.name ?? meta?.symbol ?? address,
        network, address, coinId: meta?.coinId ?? null, image: meta?.image ?? null,
        priceUsd: price, change24hPct: change, volume24hUsd: r.volume24hUsd, marketCapUsd: r.marketCapUsd,
        liquidityUsd: liq, rank: null, hasOrderFlow: true, bestLiq: liq,
      })
    }
  }
  return order.map((a, i) => {
    const { bestLiq: _bestLiq, ...item } = byToken.get(a)!
    return { ...item, rank: i + 1 }
  })
}

// ─── Trending ────────────────────────────────────────────────────────

export async function trendingList(client: CgClient): Promise<MarketItem[]> {
  const pro = client.plan() === 'pro'
  const pageTtl = pro ? 60_000 : 5 * 60_000
  // Without a key the budget is tiny: trending pools only (best effort, usually 40–60 tokens).
  const maxPages = pro ? 5 : 3
  const feeds = pro ? ['trending_pools', 'pools', 'new_pools'] : ['trending_pools']
  const pages: Array<ReturnType<typeof readPoolsPage>> = []
  let items: MarketItem[] = []
  for (const feed of feeds) {
    for (let p = 1; p <= maxPages; p++) {
      let body: unknown
      try {
        body = await client.onchain(`/networks/solana/${feed}?include=base_token,quote_token&page=${p}`, { ttlMs: pageTtl })
      } catch (e) {
        if (pages.length === 0) throw e
        break
      }
      const page = readPoolsPage(body, 'solana')
      if (page.rows.length === 0) break
      pages.push(page)
      items = poolsToItems(pages, 'solana', LIST_SIZE, isExcludedTrendingToken)
      if (items.length >= LIST_SIZE) return items
    }
  }
  return items
}

// ─── Top 100 ─────────────────────────────────────────────────────────

/** CoinGecko asset platform id ⇒ on-chain network id (fallback when /networks is unavailable). */
export const PLATFORM_TO_NETWORK: Readonly<Record<string, string>> = Object.freeze({
  'ethereum': 'eth', 'solana': 'solana', 'base': 'base', 'binance-smart-chain': 'bsc',
  'arbitrum-one': 'arbitrum', 'polygon-pos': 'polygon_pos', 'avalanche': 'avax',
  'optimistic-ethereum': 'optimism', 'tron': 'tron', 'sui': 'sui-network', 'the-open-network': 'ton',
})

/** Networks considered for the Top 100 mapping, in tie-break order. */
export const TOP_NETWORKS = ['solana', 'eth', 'base', 'bsc', 'arbitrum', 'polygon_pos', 'avax', 'optimism', 'tron', 'sui-network', 'ton']

/** Fixed candidates for coins whose chartable token is a wrapped one. */
export const COIN_OVERRIDES: Readonly<Record<string, ReadonlyArray<{ network: string; address: string }> | 'coin'>> = Object.freeze({
  bitcoin: [
    { network: 'base', address: '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf' }, // cbBTC
    { network: 'eth', address: '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599' }, // WBTC
    { network: 'eth', address: '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf' }, // cbBTC
  ],
  ethereum: [
    { network: 'eth', address: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2' }, // WETH
    { network: 'base', address: '0x4200000000000000000000000000000000000006' }, // WETH
  ],
  solana: [{ network: 'solana', address: 'So11111111111111111111111111111111111111112' }], // wSOL
  binancecoin: [{ network: 'bsc', address: '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c' }], // WBNB
  ripple: 'coin',
})

interface CoinMarketRow {
  id: string; symbol: string; name: string; image: string | null; price: number | null
  marketCap: number | null; rank: number | null; volume: number | null; change24h: number | null
}

/** /coins/markets ⇒ rows. Pure. */
export function readCoinMarkets(body: unknown): CoinMarketRow[] {
  if (!Array.isArray(body)) return []
  const out: CoinMarketRow[] = []
  for (const r of body) {
    const o = r as Record<string, unknown>
    const id = str(o.id)
    if (!id) continue
    out.push({
      id, symbol: str(o.symbol) ?? id, name: str(o.name) ?? id, image: str(o.image),
      price: num(o.current_price), marketCap: num(o.market_cap), rank: num(o.market_cap_rank),
      volume: num(o.total_volume), change24h: num(o.price_change_percentage_24h),
    })
  }
  return out
}

/** /coins/list?include_platform=true ⇒ coin id ⇒ { platform id ⇒ address }. Pure. */
export function readPlatforms(body: unknown): Map<string, Record<string, string>> {
  const out = new Map<string, Record<string, string>>()
  if (!Array.isArray(body)) return out
  for (const r of body) {
    const o = r as { id?: unknown; platforms?: unknown }
    const id = str(o.id)
    if (!id || !o.platforms || typeof o.platforms !== 'object') continue
    const p: Record<string, string> = {}
    for (const [k, v] of Object.entries(o.platforms as Record<string, unknown>)) if (str(v)) p[k] = (v as string).trim()
    out.set(id, p)
  }
  return out
}

/** /onchain/networks pages ⇒ platform id ⇒ network id. Pure. */
export function readNetworks(bodies: unknown[]): Map<string, string> {
  const out = new Map<string, string>(Object.entries(PLATFORM_TO_NETWORK))
  for (const body of bodies) {
    const data = (body as { data?: unknown })?.data
    if (!Array.isArray(data)) continue
    for (const n of data) {
      const id = str((n as { id?: unknown }).id)
      const pid = str((n as { attributes?: { coingecko_asset_platform_id?: unknown } }).attributes?.coingecko_asset_platform_id)
      if (id && pid && !out.has(pid)) out.set(pid, id)
    }
  }
  return out
}

/** Candidate (network, address) pairs of a coin on the networks we consider. Pure. */
export function coinCandidates(coinId: string, platforms: Record<string, string> | undefined, platformToNetwork: Map<string, string>): Array<{ network: string; address: string }> {
  const o = COIN_OVERRIDES[coinId]
  if (o === 'coin') return []
  if (o) return o.slice()
  const out: Array<{ network: string; address: string }> = []
  for (const [pid, addr] of Object.entries(platforms ?? {})) {
    const network = platformToNetwork.get(pid)
    if (!network || !TOP_NETWORKS.includes(network)) continue
    out.push({ network, address: network === 'solana' ? addr : addr.toLowerCase() })
  }
  return out.sort((a, b) => TOP_NETWORKS.indexOf(a.network) - TOP_NETWORKS.indexOf(b.network))
}

/** /tokens/multi ⇒ address ⇒ total on-chain liquidity (US$). Pure. */
export function readMultiLiquidity(body: unknown): Map<string, number> {
  const out = new Map<string, number>()
  const data = (body as { data?: unknown })?.data
  if (!Array.isArray(data)) return out
  for (const d of data) {
    const a = (d as { attributes?: Record<string, unknown> }).attributes
    const addr = str(a?.address)
    const liq = num(a?.total_reserve_in_usd)
    if (addr && liq !== null) out.set(addr.startsWith('0x') ? addr.toLowerCase() : addr, liq)
  }
  return out
}

/** The best candidate: most liquidity at or above the floor, ties by network order. Pure. */
export function pickCandidate(
  candidates: ReadonlyArray<{ network: string; address: string }>, liquidity: (network: string, address: string) => number | undefined,
  minLiq = MIN_LIQUIDITY_USD,
): { network: string; address: string; liquidityUsd: number } | null {
  let best: { network: string; address: string; liquidityUsd: number } | null = null
  for (const c of candidates) {
    const l = liquidity(c.network, c.address)
    if (l === undefined || l < minLiq) continue
    if (!best || l > best.liquidityUsd) best = { ...c, liquidityUsd: l }
  }
  return best
}

const DAY_MS = 86_400_000

async function platformIndex(client: CgClient): Promise<{ platforms: Map<string, Record<string, string>>; networks: Map<string, string> }> {
  const listBody = await client.coins('/coins/list?include_platform=true', { ttlMs: DAY_MS, staleMs: 7 * DAY_MS })
  const netBodies: unknown[] = []
  for (let p = 1; p <= 3; p++) {
    try {
      const b = await client.onchain(`/networks?page=${p}`, { ttlMs: DAY_MS, staleMs: 7 * DAY_MS })
      netBodies.push(b)
      const len = (b as { data?: unknown[] })?.data?.length ?? 0
      if (len < 100) break
    } catch {
      break
    }
  }
  return { platforms: readPlatforms(listBody), networks: readNetworks(netBodies) }
}

/** Liquidity of many tokens, batched 30 per network (cached 1 h). Unknown ⇒ absent. */
async function liquidityOf(client: CgClient, wanted: ReadonlyArray<{ network: string; address: string }>, maxCalls: number): Promise<Map<string, number>> {
  const byNet = new Map<string, string[]>()
  for (const w of wanted) {
    const list = byNet.get(w.network) ?? []
    if (!list.includes(w.address)) list.push(w.address)
    byNet.set(w.network, list)
  }
  const out = new Map<string, number>()
  let calls = 0
  for (const network of TOP_NETWORKS) {
    const addrs = byNet.get(network)
    if (!addrs) continue
    for (let i = 0; i < addrs.length && calls < maxCalls; i += 30) {
      calls++
      const chunk = addrs.slice(i, i + 30).sort()
      try {
        const body = await client.onchain(`/networks/${enc(network)}/tokens/multi/${chunk.map(enc).join(',')}`, { ttlMs: 60 * 60_000, staleMs: DAY_MS })
        for (const [a, l] of readMultiLiquidity(body)) out.set(`${network}|${a}`, l)
      } catch {
        // One network failing leaves its coins as CG_ (candles only); the list still answers.
      }
    }
  }
  return out
}

/**
 * A coin row ⇒ item. `quote` (Top 100): a coin charted on-chain becomes its pair against that
 * stablecoin (`BTC/USDT`); the client swaps USDT ⇄ USDC with withPairQuote.
 */
function coinItem(row: CoinMarketRow, chosen: { network: string; address: string; liquidityUsd: number } | null, quote: PairQuote | null = null): MarketItem {
  const base = row.symbol.toUpperCase()
  const q = chosen && quote ? quoteFor(base, quote) : null
  const id = chosen
    ? encodeOpenSymbol({ kind: 'onchain', network: chosen.network, address: chosen.address, ...(q ? { quote: q } : {}) })
    : encodeOpenSymbol({ kind: 'coin', coinId: row.id })
  return {
    id, ticker: pairLabel(base, q), name: row.name,
    ...(q ? { quote: q, baseTicker: base } : {}),
    network: chosen?.network ?? null, address: chosen?.address ?? null, coinId: row.id, image: row.image,
    priceUsd: row.price, change24hPct: row.change24h, volume24hUsd: row.volume, marketCapUsd: row.marketCap,
    liquidityUsd: chosen?.liquidityUsd ?? null, rank: row.rank, hasOrderFlow: chosen !== null,
  }
}

/** Maps coin rows to items (on-chain where liquid). `perCoin` = candidates checked per coin. */
async function mapCoins(client: CgClient, rows: CoinMarketRow[], perCoin: number, maxCalls: number, quote: PairQuote | null = null): Promise<MarketItem[]> {
  let index: Awaited<ReturnType<typeof platformIndex>> | null = null
  try {
    index = await platformIndex(client)
  } catch {
    index = null // no platform data: overrides still work
  }
  const cands = rows.map((r) => coinCandidates(r.id, index?.platforms.get(r.id), index?.networks ?? new Map(Object.entries(PLATFORM_TO_NETWORK))).slice(0, perCoin))
  const liq = await liquidityOf(client, cands.flat(), maxCalls)
  return rows.map((r, i) => {
    let chosen: { network: string; address: string; liquidityUsd: number } | null = null
    try {
      chosen = pickCandidate(cands[i], (n, a) => liq.get(`${n}|${a.startsWith('0x') ? a.toLowerCase() : a}`))
      if (chosen) encodeOpenSymbol({ kind: 'onchain', ...chosen })
    } catch {
      chosen = null
    }
    return coinItem(r, chosen, quote)
  })
}

export async function topList(client: CgClient): Promise<MarketItem[]> {
  const body = await client.coins('/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h', { ttlMs: 60_000 })
  const rows = readCoinMarkets(body)
  const pro = client.plan() === 'pro'
  // Top 100 = pairs, USDT by default (the client remembers USDT / USDC per user).
  return mapCoins(client, rows, pro ? 4 : 1, pro ? 30 : 6, 'USDT')
}

// ─── Search ──────────────────────────────────────────────────────────

export async function searchList(client: CgClient, q: string): Promise<MarketItem[]> {
  const query = enc(q)
  const [coinsRes, poolsRes] = await Promise.allSettled([
    client.coins(`/search?query=${query}`, { ttlMs: 5 * 60_000 }),
    client.onchain(`/search/pools?query=${query}&include=base_token,quote_token`, { ttlMs: 5 * 60_000 }),
  ])
  if (coinsRes.status === 'rejected' && poolsRes.status === 'rejected') throw coinsRes.reason
  const out: MarketItem[] = []
  const seen = new Set<string>()
  // Coins first (ranked by CoinGecko), mapped to on-chain where liquid.
  if (coinsRes.status === 'fulfilled') {
    const coins = ((coinsRes.value as { coins?: unknown[] })?.coins ?? []).slice(0, 20) as Array<Record<string, unknown>>
    const ids = coins.map((c) => str(c.id)).filter((x): x is string => x !== null)
    if (ids.length > 0) {
      let rows: CoinMarketRow[] = []
      try {
        rows = readCoinMarkets(await client.coins(`/coins/markets?vs_currency=usd&ids=${ids.map(enc).join(',')}&price_change_percentage=24h`, { ttlMs: 5 * 60_000 }))
      } catch {
        rows = coins.map((c) => ({
          id: str(c.id)!, symbol: str(c.symbol) ?? '', name: str(c.name) ?? '', image: str(c.large) ?? str(c.thumb),
          price: null, marketCap: null, rank: num(c.market_cap_rank), volume: null, change24h: null,
        })).filter((r) => r.id)
      }
      const order = new Map(ids.map((id, i) => [id, i]))
      rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
      for (const item of await mapCoins(client, rows, client.plan() === 'pro' ? 2 : 1, 3)) {
        if (seen.has(item.id)) continue
        seen.add(item.id)
        out.push(item)
      }
    }
  }
  if (poolsRes.status === 'fulfilled') {
    const byNet = new Map<string, unknown[]>()
    const data = (poolsRes.value as { data?: unknown[] })?.data ?? []
    // Search results span networks: split them per network (pool id = "<network>_<address>").
    for (const d of data) {
      const id = str((d as { id?: unknown }).id) ?? ''
      const network = id.slice(0, id.indexOf('_'))
      if (!network) continue
      const list = byNet.get(network) ?? []
      list.push(d)
      byNet.set(network, list)
    }
    const included = (poolsRes.value as { included?: unknown })?.included
    for (const [network, rows] of byNet) {
      const page = readPoolsPage({ data: rows, included }, network)
      for (const item of poolsToItems([page], network, SEARCH_MAX, (a, s) => network === 'solana' ? isExcludedTrendingToken(a, s) : false)) {
        if (seen.has(item.id)) continue
        seen.add(item.id)
        out.push({ ...item, rank: null })
      }
    }
  }
  return out.slice(0, SEARCH_MAX)
}

// ─── One asset ───────────────────────────────────────────────────────

/** Native coins charted through a wrapped on-chain token (COIN_OVERRIDES): their ticker and name. */
const NATIVE_NAMES: Readonly<Record<string, readonly [string, string]>> = {
  bitcoin: ['BTC', 'Bitcoin'], ethereum: ['ETH', 'Ethereum'], solana: ['SOL', 'Solana'], binancecoin: ['BNB', 'BNB'],
}

/** The native coin a wrapped token stands for in the Top 100 (WBTC/cbBTC -> bitcoin), or null. Pure. */
export function nativeCoinFor(network: string, address: string): string | null {
  const addr = address.toLowerCase()
  for (const [coinId, list] of Object.entries(COIN_OVERRIDES)) {
    if (list === 'coin' || !NATIVE_NAMES[coinId]) continue
    if (list.some((t) => t.network === network && t.address.toLowerCase() === addr)) return coinId
  }
  return null
}

/** /networks/{net}/tokens/{addr}?include=top_pools ⇒ item. Pure. */
export function readTokenAsset(body: unknown, network: string, address: string): MarketItem | null {
  const a = (body as { data?: { attributes?: Record<string, unknown> } })?.data?.attributes
  if (!a) return null
  const included = (body as { included?: unknown })?.included
  let change: number | null = null
  if (Array.isArray(included) && included.length > 0) {
    const pa = (included[0] as { attributes?: Record<string, unknown> })?.attributes
    change = num((pa?.price_change_percentage as Record<string, unknown> | undefined)?.h24)
  }
  const symbol = str(a.symbol)
  return {
    id: encodeOpenSymbol({ kind: 'onchain', network, address }),
    ticker: (symbol ?? address.slice(0, 6)).toUpperCase(), name: str(a.name) ?? symbol ?? address,
    network, address, coinId: str(a.coingecko_coin_id),
    image: str(a.image_url) && a.image_url !== 'missing.png' ? (a.image_url as string) : null,
    priceUsd: num(a.price_usd), change24hPct: change,
    volume24hUsd: num((a.volume_usd as Record<string, unknown> | undefined)?.h24),
    marketCapUsd: num(a.market_cap_usd) ?? num(a.fdv_usd), liquidityUsd: num(a.total_reserve_in_usd),
    rank: null, hasOrderFlow: true,
    // A wrapped token opened by link reads as its coin (WBTC -> BTC), like the Top 100 row.
    ...nativeOverride(network, address),
  }
}

function nativeOverride(network: string, address: string): Partial<MarketItem> {
  const coinId = nativeCoinFor(network, address)
  if (!coinId) return {}
  const [ticker, name] = NATIVE_NAMES[coinId]
  return { ticker, name, coinId }
}

/** A token item read as one of its pairs (pure): pair id, `WBTC/USDT` label, the pools per quote. */
export function asPairItem(item: MarketItem, quote: PairQuote, pairs: PairAvailability): MarketItem {
  if (!item.network || !item.address) return item
  const base = item.ticker.replace(/\/(USDT|USDC)$/i, '')
  return {
    ...item,
    id: encodeOpenSymbol({ kind: 'onchain', network: item.network, address: item.address, quote }),
    ticker: pairLabel(base, quote), quote, baseTicker: base, pairs,
    // The pair's own liquidity and volume (its pools), not the token's.
    liquidityUsd: pairs[quote].reduce((s, p) => s + p.liquidityUsd, 0),
    volume24hUsd: pairs[quote].reduce((s, p) => s + p.volume24hUsd, 0),
    hasOrderFlow: pairs[quote].length > 0,
  }
}

export async function assetItem(client: CgClient, sym: OpenSymbol): Promise<MarketItem | null> {
  if (sym.kind === 'onchain') {
    const body = await client.onchain(`/networks/${enc(sym.network)}/tokens/${enc(sym.address)}?include=top_pools`, { ttlMs: 60_000 })
    const item = readTokenAsset(body, sym.network, sym.address)
    if (!item || !sym.quote) return item
    return asPairItem(item, sym.quote, (await pairPools(client, sym.network, sym.address)).pools)
  }
  const rows = readCoinMarkets(await client.coins(`/coins/markets?vs_currency=usd&ids=${enc(sym.coinId)}&price_change_percentage=24h`, { ttlMs: 60_000 }))
  return rows[0] ? coinItem(rows[0], null) : null
}

export function marketsResponse(client: CgClient, list: MarketsResponse['list'], items: MarketItem[], nowMs = Date.now()): MarketsResponse {
  return { list, items, updatedAt: nowMs, source: client.source() }
}
