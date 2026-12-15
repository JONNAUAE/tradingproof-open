// GET /api/open/liq-heatmap?asset=BTC|ETH|SOL|BNB|XRP&tf=<ms>&from=<ms>&to=<ms>
// Estimated liquidation heatmap (see src/server/liq/model.ts). Logic in src/server/liq/handler.ts;
// the handler instance (and its 60 s response cache) is shared with the MCP tool.
import { liqHeatmapHandler } from '@/server/liq/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request): Promise<Response> {
  return liqHeatmapHandler()(req)
}
