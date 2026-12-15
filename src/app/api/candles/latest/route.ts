// GET /api/candles/latest?symbol=<OC_…|CG_…>&timeframe=1m
// The candle in progress (or the last one) of an Open asset: { candle, source, attribution }.
// Cheap enough for a live poll: it reads the same cached series head as /api/candles.

import { getCgClient } from '@/server/cg/client'
import { CG_ATTRIBUTION, coinCandles, onchainCandles } from '@/server/cg/candles'
import { CACHE, json, jsonError, parseTimeframe, upstreamFailure } from '@/server/http'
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
  const client = getCgClient()
  try {
    const body = sym.kind === 'onchain'
      ? await onchainCandles(client, id, sym, tf.value, { limit: 2 })
      : await coinCandles(client, id, sym.coinId, tf.value, { limit: 2 })
    const candle = body.candles[body.candles.length - 1] ?? null
    return json({
      candle, source: candle ? 'coingecko' : 'unavailable', attribution: CG_ATTRIBUTION, timezone: 'UTC',
      ...(body.reason ? { historyStatus: 'unavailable', reason: body.reason } : {}),
    }, CACHE.live)
  } catch (err) {
    const f = upstreamFailure(err)
    return json({ candle: null, source: 'unavailable', historyStatus: 'unavailable', reason: f.error, retryAfterMs: f.retryAfterMs, timezone: 'UTC' }, CACHE.none)
  }
}
