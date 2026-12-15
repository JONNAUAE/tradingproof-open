// GET /api/candles?symbol=<OC_…|CG_…>&timeframe=1m&limit=1500[&before=<ms>]
// Candles of a TradingProof Open asset from CoinGecko (src/server/cg/candles.ts).
// Upstream trouble answers 200 with `historyStatus: 'unavailable'` + `retryAfterMs`, which
// the chart retries by itself; a non-Open symbol answers 404 so the chart falls back.

import { getCgClient } from '@/server/cg/client'
import { CANDLES_MAX_LIMIT, coinCandles, onchainCandles, unavailableBody } from '@/server/cg/candles'
import { CACHE, json, jsonError, parseIntParam, parseMs, parseTimeframe, upstreamFailure } from '@/server/http'
import { decodeOpenSymbol } from '@/open/symbols'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams
  const rawSymbol = q.get('symbol')
  if (!rawSymbol) return jsonError(400, 'invalid_params', 'symbol is required', { param: 'symbol' })
  const sym = decodeOpenSymbol(rawSymbol)
  if (!sym) return jsonError(404, 'unknown_symbol', 'symbol is not a TradingProof Open id (OC_… or CG_…)')
  const id = rawSymbol.trim().toUpperCase()
  const tf = parseTimeframe(q.get('timeframe'))
  if (!tf.ok) return tf.response
  const limit = parseIntParam(q.get('limit'), 'limit', 1, CANDLES_MAX_LIMIT, 500)
  if (!limit.ok) return limit.response
  const before = parseMs(q.get('before'), 'before')
  if (!before.ok) return before.response

  const client = getCgClient()
  const query = { limit: limit.value, ...(before.value !== undefined ? { before: before.value } : {}) }
  try {
    const body = sym.kind === 'onchain'
      ? await onchainCandles(client, id, sym, tf.value, query)
      : await coinCandles(client, id, sym.coinId, tf.value, query)
    // Head of the series: short CDN life (the live bar moves); older pages barely change.
    const cache = before.value === undefined ? (limit.value <= 5 ? CACHE.live : CACHE.recent) : CACHE.history
    return json(body, cache)
  } catch (err) {
    const f = upstreamFailure(err)
    const retry = f.error === 'not_found' ? undefined : f.retryAfterMs
    return json(unavailableBody(id, tf.value, f.error, retry), CACHE.none)
  }
}
