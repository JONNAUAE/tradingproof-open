import { afterEach, describe, expect, test } from 'bun:test'
import { NextRequest } from 'next/server'
import { GET } from '../../app/api/[...fixture]/route'
import { FIXTURE_FIRST_ID } from './synthetic'

const saved = process.env.OPEN_FIXTURES
afterEach(() => {
  if (saved === undefined) delete process.env.OPEN_FIXTURES
  else process.env.OPEN_FIXTURES = saved
})

const call = (path: string, qs: string) =>
  GET(new NextRequest(`http://localhost/api/${path}?${qs}`), { params: Promise.resolve({ fixture: path.split('/') }) })

describe('api/[...fixture]', () => {
  test('404 for every path without OPEN_FIXTURES=1', async () => {
    delete process.env.OPEN_FIXTURES
    for (const p of ['candles', 'candles/latest', 'candles/cg-orderflow', 'open/markets', 'open/asset']) {
      expect((await call(p, `symbol=${FIXTURE_FIRST_ID}&timeframe=1h&list=trending&id=${FIXTURE_FIRST_ID}`)).status).toBe(404)
    }
    process.env.OPEN_FIXTURES = 'true'
    expect((await call('open/markets', 'list=trending')).status).toBe(404)
  })

  test('serves synthetic data with OPEN_FIXTURES=1, marked and uncached', async () => {
    process.env.OPEN_FIXTURES = '1'
    const res = await call('candles', `symbol=${FIXTURE_FIRST_ID.toLowerCase()}&timeframe=15m&limit=10`)
    expect(res.status).toBe(200)
    expect(res.headers.get('x-tp-synthetic')).toBe('1')
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = (await res.json()) as { candles: unknown[]; synthetic: boolean }
    expect(body.candles.length).toBe(10)
    expect(body.synthetic).toBe(true)
    expect((await call('nope', '')).status).toBe(404)
    expect((await call('candles', 'symbol=BTCUSDT&timeframe=1h')).status).toBe(404)
  })
})
