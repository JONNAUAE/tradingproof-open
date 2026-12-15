// GET /api/candles/cg-orderflow?symbol=<OC_…>&from=<ms>&to=<ms>[&bin=<price step>]
// Tape order flow of an on-chain token: 1-minute OfCandles + big trades (src/server/cg/orderflow.ts).
// Window ≤ 24 h (default: last 3 h). `bin` is the chart's footprint step for the asset (the chart
// always sends it); without it the server applies the same rule, src/open/bins.ts (≈ 10 bps).

import { getCgClient } from '@/server/cg/client'
import { orderflowBody, resolveWindow } from '@/server/cg/orderflow'
import { CACHE, json, jsonError, parseMs, parsePositive, upstreamFailure } from '@/server/http'
import { decodeOpenSymbol } from '@/open/symbols'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const LIVE_EDGE_MS = 5 * 60_000

export async function GET(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams
  const rawSymbol = q.get('symbol')
  if (!rawSymbol) return jsonError(400, 'invalid_params', 'symbol is required', { param: 'symbol' })
  const sym = decodeOpenSymbol(rawSymbol)
  if (!sym) return jsonError(404, 'unknown_symbol', 'symbol is not a TradingProof Open id (OC_… or CG_…)')
  if (sym.kind !== 'onchain') return jsonError(404, 'no_order_flow', 'order flow exists only for on-chain tokens (OC_… ids)')
  const now = Date.now()
  const from = parseMs(q.get('from'), 'from', now)
  if (!from.ok) return from.response
  const to = parseMs(q.get('to'), 'to', now)
  if (!to.ok) return to.response
  const bin = parsePositive(q.get('bin'), 'bin')
  if (!bin.ok) return bin.response
  const w = resolveWindow(from.value, to.value, now)
  if ('error' in w) {
    return jsonError(400, w.error, w.error === 'range_too_long' ? 'the window can be at most 24 hours' : 'from and to are epoch ms with from < to')
  }
  try {
    const body = await orderflowBody(getCgClient(), rawSymbol.trim().toUpperCase(), sym.network, sym.address, { ...w, ...(bin.value !== undefined ? { bin: bin.value } : {}) }, now, sym.quote ?? null)
    return json(body, w.to >= now - LIVE_EDGE_MS ? CACHE.live : CACHE.history)
  } catch (err) {
    const f = upstreamFailure(err)
    return jsonError(f.status === 404 || f.status === 429 ? f.status : 503, f.error, 'order flow is unavailable right now', { retryAfterMs: f.retryAfterMs })
  }
}
