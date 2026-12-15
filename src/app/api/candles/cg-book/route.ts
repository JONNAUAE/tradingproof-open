// GET /api/candles/cg-book — on-chain pools have no order book: an empty book, never an error.
import { CACHE, json } from '@/server/http'

export const runtime = 'nodejs'

export function GET(): Response {
  return json({ book: null, events: [], status: { connected: false } }, CACHE.static)
}
