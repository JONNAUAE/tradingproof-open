// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the process-wide liquidation heatmap service (server only).
//
// One handler per server process, fed by the repo's one CoinGecko client, so the HTTP route
// (/api/open/liq-heatmap) and the MCP tool share the same validation, 60 s response cache and
// error mapping. The MCP calls it in-process (no HTTP round trip to its own deployment).
// ═══════════════════════════════════════════════════════════════════

import type { LiqAsset, LiqHeatmapResponse } from '@/open/contracts'
import { getCgClient } from '@/server/cg/client'
import { loadLiqMarket } from './data'
import { createLiqHeatmapHandler } from './handler'

type Handler = (req: Request) => Promise<Response>

const GLOBAL_KEY = '__tpoLiqHeatmapHandler'

/** The shared GET handler (created on first use). */
export function liqHeatmapHandler(): Handler {
  const g = globalThis as unknown as Record<string, Handler | undefined>
  if (!g[GLOBAL_KEY]) g[GLOBAL_KEY] = createLiqHeatmapHandler({ loadMarket: (asset) => loadLiqMarket(getCgClient(), asset) })
  return g[GLOBAL_KEY] as Handler
}

/** A heatmap request the service refused (status and code of the route's JSON error). */
export class LiqServiceError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
    this.name = 'LiqServiceError'
  }
}

/** The estimated heatmap for one window, in-process. Throws LiqServiceError like the route answers. */
export async function getLiqHeatmap(asset: LiqAsset, tfMs: number, from: number, to: number, handler: Handler = liqHeatmapHandler()): Promise<LiqHeatmapResponse> {
  const qs = new URLSearchParams({ asset, tf: String(Math.round(tfMs)), from: String(Math.round(from)), to: String(Math.round(to)) })
  const res = await handler(new Request(`http://in-process/api/open/liq-heatmap?${qs}`))
  const body = (await res.json().catch(() => null)) as LiqHeatmapResponse | { error?: { code?: string; message?: string } } | null
  if (!res.ok || !body || 'error' in body) {
    const err = body && 'error' in body ? body.error : undefined
    throw new LiqServiceError(res.status, err?.code ?? 'upstream_error', err?.message ?? 'the heatmap is unavailable right now')
  }
  return body as LiqHeatmapResponse
}
