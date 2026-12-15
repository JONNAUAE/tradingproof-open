// GET /api/market/ticker?symbol=<OC_…|CG_…> — 24 h stats in the chart's ticker form (strings,
// like an exchange 24 h ticker). Built from the asset item and the last 24 hourly candles.

import { getCgClient } from '@/server/cg/client'
import { coinCandles, onchainCandles } from '@/server/cg/candles'
import { assetItem } from '@/server/cg/markets'
import { CACHE, json, jsonError, upstreamFailure } from '@/server/http'
import { decodeOpenSymbol } from '@/open/symbols'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request): Promise<Response> {
  const raw = new URL(req.url).searchParams.get('symbol')
  if (!raw) return jsonError(400, 'invalid_params', 'symbol is required', { param: 'symbol' })
  const sym = decodeOpenSymbol(raw)
  if (!sym) return jsonError(404, 'unknown_symbol', 'symbol is not a TradingProof Open id (OC_… or CG_…)')
  const id = raw.trim().toUpperCase()
  const client = getCgClient()
  try {
    const [item, series] = await Promise.all([
      assetItem(client, sym),
      sym.kind === 'onchain'
        ? onchainCandles(client, id, sym, '1h', { limit: 24 })
        : coinCandles(client, id, sym.coinId, '1h', { limit: 24 }),
    ])
    const last = series.candles[series.candles.length - 1]?.close ?? item?.priceUsd ?? null
    if (last === null) return jsonError(404, 'not_found', 'no price for this asset')
    const pct = item?.change24hPct ?? null
    const open = pct !== null ? last / (1 + pct / 100) : (series.candles[0]?.open ?? last)
    const high = series.candles.reduce((m, c) => Math.max(m, c.high), last)
    const low = series.candles.reduce((m, c) => Math.min(m, c.low), last)
    const quoteVolume = item?.volume24hUsd ?? series.candles.reduce((s, c) => s + c.volume, 0)
    return json({
      symbol: id,
      lastPrice: String(last),
      priceChange: String(last - open),
      priceChangePercent: String(pct ?? (open > 0 ? (last / open - 1) * 100 : 0)),
      highPrice: String(high),
      lowPrice: String(low),
      volume: String(last > 0 ? quoteVolume / last : 0),
      quoteVolume: String(quoteVolume),
      count: 0,
      source: 'coingecko',
    }, { sMaxAge: 10, swr: 30 })
  } catch (err) {
    const f = upstreamFailure(err)
    return jsonError(f.status, f.error, 'ticker unavailable', { retryAfterMs: f.retryAfterMs })
  }
}
