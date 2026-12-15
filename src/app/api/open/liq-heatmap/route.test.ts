import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { LiqHeatmapResponse } from '@/open/contracts'
import { H, marketChartBody, ohlcRows, venueBody } from '@/server/liq/testFixtures'

// The real route, end to end, against a fake CoinGecko (synthetic bodies, fake key).
const realFetch = globalThis.fetch
const realKey = process.env.COINGECKO_API_KEY
const seen: Array<{ url: string; key: string | undefined }> = []

beforeAll(() => {
  process.env.COINGECKO_API_KEY = 'test-key'
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const headers = (init?.headers ?? {}) as Record<string, string>
    seen.push({ url, key: headers['x-cg-pro-api-key'] })
    const now = Date.now()
    const end = Math.floor(now / H) * H
    let body: unknown = null
    if (url.includes('/derivatives/exchanges/binance_futures')) body = venueBody('Binance (Futures)', [{ base: 'SOL', oi: 5e8, funding: 0.004, index: 57 }])
    else if (url.includes('/derivatives/exchanges/')) body = venueBody('Other (Futures)', [])
    else if (url.includes('/coins/solana/ohlc')) body = ohlcRows(end, 24 * 30, 57)
    else if (url.includes('/coins/solana/market_chart')) body = marketChartBody(end, 24 * 30, 57, 3e9)
    return body === null ? new Response('{}', { status: 404 }) : new Response(JSON.stringify(body), { status: 200 })
  }) as typeof fetch
})

afterAll(() => {
  globalThis.fetch = realFetch
  if (realKey === undefined) delete process.env.COINGECKO_API_KEY
  else process.env.COINGECKO_API_KEY = realKey
})

describe('GET /api/open/liq-heatmap', () => {
  test('answers the contract for SOL, from the Pro API, key in the header only', async () => {
    const { GET } = await import('./route')
    const now = Date.now()
    const res = await GET(new Request(`http://local/api/open/liq-heatmap?asset=SOL&tf=${H}&from=${now - 72 * H}&to=${now}`))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('public, s-maxage=60, stale-while-revalidate=120')
    const body = (await res.json()) as LiqHeatmapResponse
    expect(body.asset).toBe('SOL')
    expect(body.exchanges).toEqual(['Binance (Futures)'])
    expect(body.priceUsd).toBe(57)
    expect(body.cells.length).toBe(body.times.length)
    expect(body.shortLevels.every((l) => l.price > 57)).toBe(true)
    expect(seen.length).toBeGreaterThan(0)
    for (const s of seen) {
      expect(s.url.startsWith('https://pro-api.coingecko.com/api/v3/')).toBe(true)
      expect(s.url).not.toContain('test-key')
      expect(s.key).toBe('test-key')
    }
  })

  test('a second identical request does not call CoinGecko again', async () => {
    const { GET } = await import('./route')
    const before = seen.length
    const now = Date.now()
    await GET(new Request(`http://local/api/open/liq-heatmap?asset=SOL&tf=${H}&from=${now - 24 * H}&to=${now}`))
    expect(seen.length).toBe(before)
  })

  test('bad asset → 400 JSON', async () => {
    const { GET } = await import('./route')
    const res = await GET(new Request('http://local/api/open/liq-heatmap?asset=PEPE'))
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ error: { code: 'bad_asset' } })
  })
})
