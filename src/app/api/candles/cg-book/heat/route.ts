// GET /api/candles/cg-book/heat — no order book on-chain, so no book heatmap: 204.
import { privateFeature } from '@/server/stub'

export const runtime = 'nodejs'
export const GET = privateFeature
