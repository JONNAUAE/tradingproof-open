// GET /api/users/me/watchlist/available — the symbols the chart may offer: { symbols, all }.
// A fixed starter set of Open ids (no upstream call); the lists live in /api/open/markets.

import { CACHE, json } from '@/server/http'
import { STARTER_SYMBOLS } from '@/server/cg/starter'

export const runtime = 'nodejs'

export function GET(): Response {
  return json({ symbols: STARTER_SYMBOLS, all: STARTER_SYMBOLS }, CACHE.static)
}
