// GET /api/open/coin?coinId=<CoinGecko coin id>  →  CoinResponse (src/server/cg/coin.ts)

import { getCgClient } from '@/server/cg/client'
import { coinData, isCoinId } from '@/server/cg/coin'
import { json, jsonError, upstreamFailure, type CacheProfile } from '@/server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Fundamentals live 5 min in the server cache; the CDN keeps the same and serves stale while it refreshes. */
const COIN_CACHE: CacheProfile = { sMaxAge: 300, swr: 600 }
/** Shorter when the news half failed, so the next visitor retries it sooner. */
const COIN_PARTIAL_CACHE: CacheProfile = { sMaxAge: 30, swr: 60 }

export async function GET(req: Request): Promise<Response> {
  const raw = (new URL(req.url).searchParams.get('coinId') ?? '').trim()
  if (!raw) return jsonError(400, 'invalid_params', 'coinId is required', { param: 'coinId' })
  if (!isCoinId(raw)) return jsonError(400, 'invalid_params', 'coinId must be a CoinGecko coin id', { param: 'coinId' })
  try {
    const data = await coinData(getCgClient(), raw)
    if (!data) return jsonError(404, 'not_found', 'CoinGecko does not know this coin')
    return json(data, data.newsError ? COIN_PARTIAL_CACHE : COIN_CACHE)
  } catch (err) {
    const f = upstreamFailure(err)
    return jsonError(f.status, f.error, f.status === 404 ? 'CoinGecko does not know this coin' : 'the coin data is unavailable right now', { retryAfterMs: f.retryAfterMs })
  }
}
