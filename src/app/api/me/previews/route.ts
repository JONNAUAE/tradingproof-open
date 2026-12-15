// GET /api/me/previews — feature flags the chart reads (`=== true`). TradingProof Open turns on
// the CoinGecko tape order flow (`cgPairs`) and nothing that needs the full product's backend.

import { CACHE, json } from '@/server/http'

export const runtime = 'nodejs'

const PREVIEWS = Object.freeze({
  cgPairs: true,
  phoenixBook: false,
  gamma: false,
  drawing: false,
  chartTabsSync: false,
  pendingShow: false,
  settingsSync: false,
  positionPriceShift: false,
  mt5LiveClosePnl: false,
  quickOrders: false,
  sltpInstant: false,
  orderPanelV2: false,
  watchlistSheetV2: false,
  agentMode: false,
})

export function GET(): Response {
  return json(PREVIEWS, CACHE.static)
}
