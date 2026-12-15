// ═══════════════════════════════════════════════════════════════════
// TradingProof Open MCP — where the tools read their data
//
// The interface the tools code against. The server implementation (./serverData.ts) calls the
// same data services as the app's /api routes, in-process:
//   markets      ⇐ src/server/cg/markets.ts      (GET /api/open/markets)
//   candles      ⇐ src/server/cg/candles.ts      (GET /api/candles)
//   orderflow    ⇐ src/server/cg/orderflow.ts    (GET /api/candles/cg-orderflow)
//   liqHeatmap   ⇐ src/server/liq/service.ts     (GET /api/open/liq-heatmap)
// ═══════════════════════════════════════════════════════════════════
import type { OfCandle, OfEvent, OHLCV } from '@tp/types'
import type { LiqAsset, LiqHeatmapResponse, MarketList, MarketsResponse } from '../contracts'

export interface McpDataSource {
  markets(list: MarketList, q?: string): Promise<MarketsResponse>
  candles(id: string, timeframe: string, limit: number): Promise<OHLCV[]>
  /** 1-minute interiors + events in [from, to] (at most 24 h). */
  orderflow(id: string, from: number, to: number): Promise<{ candles: OfCandle[]; events: OfEvent[] }>
  liqHeatmap(asset: LiqAsset, tfMs: number, from: number, to: number): Promise<LiqHeatmapResponse>
}

/** The data layer refused or failed (HTTP-like status + a short code, safe to show to the model). */
export class DataRouteError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
    this.name = 'DataRouteError'
  }
}

function num(v: unknown): number {
  return typeof v === 'number' ? v : Number(v)
}

/** Keeps only well-formed candles, ascending by time. */
export function parseCandles(body: unknown): OHLCV[] {
  const list = Array.isArray(body) ? body : Array.isArray((body as { candles?: unknown })?.candles) ? (body as { candles: unknown[] }).candles : []
  const out: OHLCV[] = []
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const c = { time: num(r.time), open: num(r.open), high: num(r.high), low: num(r.low), close: num(r.close), volume: num(r.volume ?? 0) }
    if ([c.time, c.open, c.high, c.low, c.close].every(Number.isFinite)) out.push({ ...c, volume: Number.isFinite(c.volume) ? c.volume : 0 })
  }
  return out.sort((a, b) => a.time - b.time)
}
