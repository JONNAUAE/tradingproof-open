// GET /api/monitoring/health — liveness for the status bar ({ status, db }). No upstream call;
// `dataSource` says which CoinGecko access this deployment uses (never the key).

import { getCgClient } from '@/server/cg/client'
import { CACHE, json } from '@/server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET(): Response {
  return json({ status: 'ok', db: { status: 'ok' }, dataSource: getCgClient().source(), timestamp: Date.now() }, CACHE.recent)
}
