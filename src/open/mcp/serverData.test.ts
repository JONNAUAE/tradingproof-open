import { beforeEach, describe, expect, test } from 'bun:test'
import { encodeOpenSymbol } from '../symbols'
import type { LiqHeatmapResponse } from '../contracts'
import { CgApiError } from '@/server/cg/client'
import { fakeClient, ohlcvBody, tradesPage } from '@/server/cg/testkit'
import { __clearTapes } from '@/server/cg/tape'
import { LiqServiceError } from '@/server/liq/service'
import { DataRouteError } from './dataSource'
import { _clearServerDataCacheForTests, createServerDataSource } from './serverData'

// Synthetic data only: a fake CoinGecko client behind the real server functions.
const TOKEN = 'McpMint1111111111111111111111111111111111'
const OC = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: TOKEN })
const CG = encodeOpenSymbol({ kind: 'coin', coinId: 'ripple' })
const M = 60_000
const NOW = Date.UTC(2026, 11, 14, 12, 0, 30)
const bars = (n: number, start: number, step: number) =>
  Array.from({ length: n }, (_, i) => ({ time: start + i * step, open: 1, high: 1.01, low: 0.99, close: 1, volume: 10 }))

beforeEach(() => {
  __clearTapes()
  _clearServerDataCacheForTests()
})

describe('MCP data source on the server functions (no HTTP to itself)', () => {
  test('candles of an on-chain token come from the candles service', async () => {
    const client = fakeClient([
      [/\/tokens\/McpMint1+\/ohlcv\/hour/, ohlcvBody(bars(30, NOW - 30 * 3_600_000, 3_600_000))],
      [/\/tokens\/McpMint1+\/trades/, tradesPage(TOKEN, [])],
    ])
    const ds = createServerDataSource({ client: () => client, now: () => NOW })
    const candles = await ds.candles(OC, '1h', 10)
    expect(candles.length).toBe(10)
    expect(candles[0].time).toBeLessThan(candles[9].time)
    expect(client.calls.some((p) => p.includes('/ohlcv/hour'))).toBe(true)
  })

  test('a coin has no 1m candles and no order flow: clear refusals', async () => {
    const ds = createServerDataSource({ client: () => fakeClient([]), now: () => NOW })
    await expect(ds.candles(CG, '1m', 10)).rejects.toMatchObject({ status: 422, message: 'timeframe_unavailable' })
    await expect(ds.orderflow(CG, NOW - 3_600_000, NOW)).rejects.toMatchObject({ status: 404 })
    await expect(ds.candles('NOT_AN_ID', '1h', 10)).rejects.toMatchObject({ status: 404 })
  })

  test('order flow of a token: 1-minute interiors and big trades from the tape', async () => {
    // Price = usd / qty = 1 for every print (the large one too, or the off-market filter drops it).
    const rows = Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, t: NOW - 40 * M + i * M, side: (i % 2 ? 'buy' : 'sell') as 'buy' | 'sell', qty: i === 39 ? 50_000 : 10, usd: i === 39 ? 50_000 : 10 }))
    const client = fakeClient([[/\/tokens\/McpMint1+\/trades/, tradesPage(TOKEN, rows)]])
    const ds = createServerDataSource({ client: () => client, now: () => NOW })
    const of = await ds.orderflow(OC, NOW - 3_600_000, NOW + M)
    expect(of.candles.length).toBeGreaterThan(10)
    expect(of.candles.every((c) => c.tfMs === M)).toBe(true)
    expect(of.events.some((e) => e.kind === 'big_trade')).toBe(true)
    await expect(ds.orderflow(OC, NOW, NOW - M)).rejects.toMatchObject({ status: 400 })
  })

  test('lists: trending from the markets service, cached briefly; search text is whitelisted', async () => {
    const page = { data: [], included: [] }
    const client = fakeClient([[/trending_pools|\/pools\?|new_pools/, page]])
    const ds = createServerDataSource({ client: () => client, now: () => NOW })
    const a = await ds.markets('trending')
    expect(a.list).toBe('trending')
    expect(a.source).toBe('coingecko-pro')
    const calls = client.calls.length
    await ds.markets('trending')
    expect(client.calls.length).toBe(calls)
    await expect(ds.markets('search', 'a<script>')).rejects.toMatchObject({ status: 400 })
  })

  test('upstream rate limit → 429 for the tool layer', async () => {
    const client = fakeClient([[/./, new CgApiError('cg_rate_limited', 429, '/x', 20_000)]])
    const ds = createServerDataSource({ client: () => client, now: () => NOW })
    const err = await ds.markets('top').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(DataRouteError)
    expect((err as DataRouteError).status).toBe(429)
  })

  test('the heatmap goes through the shared liquidation service', async () => {
    const asked: string[] = []
    const body = { asset: 'BTC', cells: [], times: [], prices: [] } as unknown as LiqHeatmapResponse
    const ok = createServerDataSource({ now: () => NOW, liq: async (asset, tf, from, to) => { asked.push(`${asset}:${tf}:${from}:${to}`); return body } })
    expect(await ok.liqHeatmap('BTC', 3_600_000, 1, 2)).toBe(body)
    expect(asked).toEqual(['BTC:3600000:1:2'])
    const refused = createServerDataSource({ now: () => NOW, liq: async () => { throw new LiqServiceError(503, 'rate_limited', 'wait') } })
    await expect(refused.liqHeatmap('ETH', 3_600_000, 1, 2)).rejects.toMatchObject({ status: 429, message: 'rate_limited' })
  })
})
