// ═══════════════════════════════════════════════════════════════════
// TradingProof Open MCP — data source on the server functions (server only).
//
// The tools read the same services the app's /api routes use, in-process: the candles and order
// flow builders and the market lists of src/server/cg (through the repo's one CoinGecko client:
// one budget, one cache, key in the header only) and the shared liquidation heatmap service.
// No HTTP request to its own deployment, so a protected preview or a spoofed Host header cannot
// break or redirect it.
// ═══════════════════════════════════════════════════════════════════
import type { OfCandle, OfEvent } from '@tp/types'
import type { LiqAsset, LiqHeatmapResponse, MarketList, MarketsResponse } from '../contracts'
import { decodeOpenSymbol } from '../symbols'
import { getCgClient, type CgClient } from '@/server/cg/client'
import { coinCandles, onchainCandles } from '@/server/cg/candles'
import { orderflowBody, resolveWindow } from '@/server/cg/orderflow'
import { marketsResponse, searchList, topList, trendingList } from '@/server/cg/markets'
import { isChartTimeframe } from '@/server/cg/timeframes'
import { upstreamFailure } from '@/server/http'
import { getLiqHeatmap, LiqServiceError } from '@/server/liq/service'
import { DataRouteError, parseCandles, type McpDataSource } from './dataSource'

export interface ServerDataDeps {
  client?: () => CgClient
  now?: () => number
  liq?: (asset: LiqAsset, tfMs: number, from: number, to: number) => Promise<LiqHeatmapResponse>
}

/** Same whitelist as GET /api/open/markets?list=search. */
const SEARCH_RE = /^[\p{L}\p{N} ._\-$]+$/u
const LIST_TTL_MS = 30_000
const CACHE_MAX = 50

const lists = new Map<string, { exp: number; value: Promise<MarketsResponse> }>()

/** Tests only. */
export function _clearServerDataCacheForTests(): void { lists.clear() }

/** Any failure ⇒ DataRouteError with the status the tools understand (404 / 429 / 4xx / 5xx) and a code. */
function toDataError(err: unknown): DataRouteError {
  if (err instanceof DataRouteError) return err
  if (err instanceof LiqServiceError) return new DataRouteError(err.code === 'rate_limited' ? 429 : err.status, err.code)
  const f = upstreamFailure(err)
  return new DataRouteError(f.error === 'rate_limited' ? 429 : f.status, f.error)
}

async function guard<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (e) {
    throw toDataError(e)
  }
}

export function createServerDataSource(deps: ServerDataDeps = {}): McpDataSource {
  const client = deps.client ?? getCgClient
  const now = deps.now ?? Date.now
  const liq = deps.liq ?? ((asset, tfMs, from, to) => getLiqHeatmap(asset, tfMs, from, to))

  const symbolOf = (id: string) => {
    const sym = decodeOpenSymbol(id)
    if (!sym) throw new DataRouteError(404, 'unknown_symbol')
    return { sym, id: id.trim().toUpperCase() }
  }

  return {
    markets(list: MarketList, q?: string) {
      const text = (q ?? '').trim()
      if (list === 'search' && (text.length < 1 || text.length > 64 || !SEARCH_RE.test(text))) {
        return Promise.reject(new DataRouteError(400, 'q must be 1-64 letters, digits, spaces or . _ - $'))
      }
      const key = list === 'search' ? `search:${text.toLowerCase()}` : list
      const t = now()
      const hit = lists.get(key)
      if (hit && hit.exp > t) return hit.value
      const value = guard(async () => {
        const c = client()
        const items = list === 'search' ? await searchList(c, text) : list === 'top' ? await topList(c) : await trendingList(c)
        return marketsResponse(c, list, items, now())
      })
      // Failures are not kept (the next call retries).
      value.catch(() => { if (lists.get(key)?.value === value) lists.delete(key) })
      if (lists.size >= CACHE_MAX) lists.delete(lists.keys().next().value as string)
      lists.set(key, { exp: t + LIST_TTL_MS, value })
      return value
    },

    candles(id, timeframe, limit) {
      return guard(async () => {
        const { sym, id: up } = symbolOf(id)
        if (!isChartTimeframe(timeframe)) throw new DataRouteError(400, 'bad_timeframe')
        const c = client()
        const body = sym.kind === 'onchain'
          ? await onchainCandles(c, up, sym, timeframe, { limit }, now())
          : await coinCandles(c, up, sym.coinId, timeframe, { limit }, now())
        if (body.historyStatus === 'unavailable') {
          throw new DataRouteError(body.reason === 'timeframe_unavailable' || body.reason === 'no_pool' ? 422 : 503, body.reason ?? 'unavailable')
        }
        return parseCandles(body)
      })
    },

    orderflow(id, from, to): Promise<{ candles: OfCandle[]; events: OfEvent[] }> {
      return guard(async () => {
        const { sym, id: up } = symbolOf(id)
        if (sym.kind !== 'onchain') throw new DataRouteError(404, 'no_order_flow')
        const t = now()
        const w = resolveWindow(from, to, t)
        if ('error' in w) throw new DataRouteError(400, w.error)
        const body = await orderflowBody(client(), up, sym.network, sym.address, w, t)
        return { candles: body.candles, events: body.events }
      })
    },

    liqHeatmap(asset, tfMs, from, to) {
      return guard(() => liq(asset, tfMs, from, to))
    },
  }
}
