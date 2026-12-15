// GET /api/open/asset?id=<OC_…|CG_…>  →  MarketItem (src/open/contracts.ts)

import { getCgClient } from '@/server/cg/client'
import { assetItem } from '@/server/cg/markets'
import { CACHE, json, jsonError, upstreamFailure } from '@/server/http'
import { decodeOpenSymbol } from '@/open/symbols'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request): Promise<Response> {
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return jsonError(400, 'invalid_params', 'id is required', { param: 'id' })
  const sym = decodeOpenSymbol(id)
  if (!sym) return jsonError(400, 'invalid_params', 'id must be a TradingProof Open id (OC_… or CG_…)', { param: 'id' })
  try {
    const item = await assetItem(getCgClient(), sym)
    if (!item) return jsonError(404, 'not_found', 'CoinGecko does not know this asset')
    return json(item, CACHE.lists)
  } catch (err) {
    const f = upstreamFailure(err)
    return jsonError(f.status, f.error, f.status === 404 ? 'CoinGecko does not know this asset' : 'the asset is unavailable right now', { retryAfterMs: f.retryAfterMs })
  }
}
