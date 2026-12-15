// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — «Coin» tab data: fundamentals and news of one CoinGecko coin.
//
//   · fundamentals: /coins/{id} (no tickers, community, developer or sparkline data).
//   · news:         /news?coin_id={id}&per_page=10.
// Both go through the shared client (one per-minute budget, in-memory cache: 5 min for
// fundamentals, 10 min for news). News is best effort: when it fails the fundamentals
// still ship, with `newsError` set. Pure readers are exported for tests.
// ═══════════════════════════════════════════════════════════════════

import type { CgClient } from './client'
import { CgApiError } from './client'

export const FUNDAMENTALS_TTL_MS = 5 * 60_000
export const NEWS_TTL_MS = 10 * 60_000
export const NEWS_MAX = 10

export interface CoinFundamentals {
  coinId: string
  name: string
  symbol: string
  image: string | null
  rank: number | null
  priceUsd: number | null
  change24hPct: number | null
  marketCapUsd: number | null
  fdvUsd: number | null
  volume24hUsd: number | null
  circulatingSupply: number | null
  totalSupply: number | null
  maxSupply: number | null
  athUsd: number | null
  /** ms since epoch */
  athAt: number | null
  /** Distance from the ATH, % (negative below it). */
  athChangePct: number | null
  atlUsd: number | null
  atlAt: number | null
  atlChangePct: number | null
  categories: string[]
  /** CoinGecko's own last update, ms since epoch. */
  updatedAt: number | null
}

export interface CoinNewsItem {
  title: string
  url: string
  image: string | null
  author: string | null
  source: string | null
  /** ms since epoch */
  postedAt: number | null
  type: string | null
}

export interface CoinResponse {
  fundamentals: CoinFundamentals
  news: CoinNewsItem[]
  /** Set when the news request failed (the fundamentals are still valid). */
  newsError: string | null
  updatedAt: number
}

// ─── Small readers ───────────────────────────────────────────────────

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN
  return Number.isFinite(n) ? n : null
}
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)
const usd = (v: unknown): number | null => num((v as Record<string, unknown> | null | undefined)?.usd)

/** ISO date, epoch seconds or epoch ms ⇒ ms. */
export function toMs(v: unknown): number | null {
  const n = num(v)
  if (n !== null) {
    if (n <= 0) return null
    return n < 1e11 ? Math.round(n * 1000) : Math.round(n) // seconds until year 5138
  }
  const s = str(v)
  if (!s) return null
  const t = Date.parse(s)
  return Number.isFinite(t) ? t : null
}

/** Only absolute http(s) links reach the page (no javascript:, data:, relative paths). */
export function safeHttpUrl(v: unknown): string | null {
  const s = str(v)
  if (!s || s.length > 2048) return null
  try {
    const u = new URL(s)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null
  } catch {
    return null
  }
}

/** CoinGecko coin ids: lowercase letters, digits, hyphens, dots and underscores. */
export function isCoinId(raw: string | null | undefined): raw is string {
  return typeof raw === 'string' && /^[a-z0-9][a-z0-9._-]{0,99}$/.test(raw)
}

// ─── Pure readers ────────────────────────────────────────────────────

/** /coins/{id} body ⇒ fundamentals; null when the body is not a coin. Pure. */
export function readFundamentals(body: unknown): CoinFundamentals | null {
  const b = body as Record<string, unknown> | null
  const coinId = str(b?.id)
  if (!b || !coinId) return null
  const md = (b.market_data ?? {}) as Record<string, unknown>
  const img = b.image as Record<string, unknown> | undefined
  const cats = Array.isArray(b.categories) ? b.categories : []
  const categories = Array.from(new Set(cats.map(str).filter((c): c is string => c !== null))).slice(0, 12)
  return {
    coinId,
    name: str(b.name) ?? coinId,
    symbol: (str(b.symbol) ?? '').toUpperCase(),
    image: safeHttpUrl(img?.small) ?? safeHttpUrl(img?.thumb),
    rank: num(b.market_cap_rank) ?? num(md.market_cap_rank),
    priceUsd: usd(md.current_price),
    change24hPct: num(md.price_change_percentage_24h),
    marketCapUsd: usd(md.market_cap),
    fdvUsd: usd(md.fully_diluted_valuation),
    volume24hUsd: usd(md.total_volume),
    circulatingSupply: num(md.circulating_supply),
    totalSupply: num(md.total_supply),
    maxSupply: num(md.max_supply),
    athUsd: usd(md.ath),
    athAt: toMs((md.ath_date as Record<string, unknown> | undefined)?.usd),
    athChangePct: usd(md.ath_change_percentage),
    atlUsd: usd(md.atl),
    atlAt: toMs((md.atl_date as Record<string, unknown> | undefined)?.usd),
    atlChangePct: usd(md.atl_change_percentage),
    categories,
    updatedAt: toMs(md.last_updated ?? b.last_updated),
  }
}

/** /news body (an array, or `{ data: [...] }`) ⇒ up to NEWS_MAX items, newest first. Pure. */
export function readNews(body: unknown, max = NEWS_MAX): CoinNewsItem[] {
  const list = Array.isArray(body) ? body : Array.isArray((body as { data?: unknown })?.data) ? (body as { data: unknown[] }).data : []
  const out: CoinNewsItem[] = []
  const seen = new Set<string>()
  for (const raw of list) {
    const r = ((raw as { attributes?: unknown })?.attributes ?? raw) as Record<string, unknown> | null
    const title = str(r?.title)
    const url = safeHttpUrl(r?.url)
    if (!r || !title || !url || seen.has(url)) continue
    seen.add(url)
    out.push({
      title: title.length > 300 ? `${title.slice(0, 299)}…` : title,
      url,
      image: safeHttpUrl(r.image ?? r.thumb_2x),
      author: str(r.author),
      source: str(r.source_name) ?? str(r.news_site),
      postedAt: toMs(r.posted_at ?? r.created_at ?? r.updated_at),
      type: str(r.type),
    })
  }
  out.sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0))
  return out.slice(0, max)
}

// ─── Fetcher ─────────────────────────────────────────────────────────

const enc = encodeURIComponent

/**
 * Fundamentals and news of one coin. Fundamentals failures throw (the route maps them);
 * a news failure leaves `news: []` and `newsError` set. Null when CoinGecko has no such coin.
 */
export async function coinData(client: CgClient, coinId: string, nowMs = Date.now()): Promise<CoinResponse | null> {
  const fundPath = `/coins/${enc(coinId)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`
  const newsPath = `/news?coin_id=${enc(coinId)}&per_page=${NEWS_MAX}`
  const [fund, news] = await Promise.allSettled([
    client.coins(fundPath, { ttlMs: FUNDAMENTALS_TTL_MS }),
    client.coins(newsPath, { ttlMs: NEWS_TTL_MS }),
  ])
  if (fund.status === 'rejected') {
    const err = fund.reason
    if (err instanceof CgApiError && err.code === 'cg_http' && err.status === 404) return null
    throw err
  }
  const fundamentals = readFundamentals(fund.value)
  if (!fundamentals) return null
  let newsError: string | null = null
  let items: CoinNewsItem[] = []
  if (news.status === 'fulfilled') items = readNews(news.value)
  else newsError = news.reason instanceof CgApiError && news.reason.code === 'cg_rate_limited' ? 'rate_limited' : 'upstream_unavailable'
  return { fundamentals, news: items, newsError, updatedAt: nowMs }
}
