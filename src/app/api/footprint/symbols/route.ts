// GET /api/footprint/symbols — recorded exchange footprints are part of the full product. The
// open edition's order flow comes from /api/candles/cg-orderflow, so the recorded list is empty.
import { CACHE, json } from '@/server/http'

export const runtime = 'nodejs'

export function GET(): Response {
  return json({ symbols: [] }, CACHE.static)
}
