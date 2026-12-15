// GET /api/open/markets?list=trending|top|search[&q=<text>]  →  MarketsResponse (src/open/contracts.ts)

import { getCgClient } from '@/server/cg/client'
import { marketsResponse, searchList, topList, trendingList } from '@/server/cg/markets'
import { CACHE, json, jsonError, upstreamFailure } from '@/server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams
  const list = q.get('list') ?? 'trending'
  if (list !== 'trending' && list !== 'top' && list !== 'search') {
    return jsonError(400, 'invalid_params', 'list must be trending, top or search', { param: 'list' })
  }
  const client = getCgClient()
  try {
    if (list === 'search') {
      const text = (q.get('q') ?? '').trim()
      if (text.length < 1 || text.length > 64) return jsonError(400, 'invalid_params', 'q must be 1 to 64 characters', { param: 'q' })
      // Letters, digits, spaces and the few symbols tickers and addresses use.
      if (!/^[\p{L}\p{N} ._\-$]+$/u.test(text)) return jsonError(400, 'invalid_params', 'q has characters that are not allowed', { param: 'q' })
      return json(marketsResponse(client, 'search', await searchList(client, text)), CACHE.search)
    }
    const items = list === 'top' ? await topList(client) : await trendingList(client)
    return json(marketsResponse(client, list, items), CACHE.lists)
  } catch (err) {
    const f = upstreamFailure(err)
    // `keyless`: the start screen names COINGECKO_API_KEY only when this deployment has none.
    return jsonError(f.status === 404 ? 502 : f.status, f.error, 'the list is unavailable right now', { retryAfterMs: f.retryAfterMs, keyless: !client.hasKey() })
  }
}
