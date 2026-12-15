// TradingProof Open — SYNTHETIC data routes for development and QA.
//
// Active only when the server runs with OPEN_FIXTURES=1; otherwise every path answers 404, so in
// production this catch-all never shadows anything (the real routes, when present, are more specific
// and win anyway). Data is generated in src/open/fixtures/synthetic.ts — never real market data.
import { NextResponse, type NextRequest } from 'next/server'
import { assetBody, candlesBody, latestBody, marketsBody, orderflowBody } from '@/open/fixtures/synthetic'
import type { MarketList } from '@/open/contracts'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'cache-control': 'no-store', 'x-tp-synthetic': '1' }

function notFound() {
  return NextResponse.json({ error: 'not_found' }, { status: 404, headers: { 'cache-control': 'no-store' } })
}

function json(body: unknown) {
  return body === null ? notFound() : NextResponse.json(body, { headers: NO_STORE })
}

function num(v: string | null): number | undefined {
  if (v === null || v.trim() === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ fixture: string[] }> }) {
  if (process.env.OPEN_FIXTURES !== '1') return notFound()
  const { fixture } = await ctx.params
  const path = fixture.join('/')
  const q = req.nextUrl.searchParams
  const now = Date.now()
  const symbol = q.get('symbol') ?? ''
  const timeframe = q.get('timeframe') ?? '1h'

  switch (path) {
    case 'candles':
      return json(candlesBody(symbol, timeframe, { limit: num(q.get('limit')), before: num(q.get('before')) }, now))
    case 'candles/latest':
      return json(latestBody(symbol, timeframe, now))
    case 'candles/cg-orderflow': {
      const to = num(q.get('to')) ?? now
      const from = num(q.get('from')) ?? to - 3 * 60_000
      return json(orderflowBody(symbol, from, to, now))
    }
    case 'open/markets': {
      const raw = q.get('list')
      const list: MarketList = raw === 'top' || raw === 'search' ? raw : 'trending'
      return json(marketsBody(list, q.get('q'), now))
    }
    case 'open/asset':
      return json(assetBody(q.get('id') ?? '', now))
    default:
      return notFound()
  }
}
