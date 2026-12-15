import { describe, expect, test } from 'bun:test'
import type { LiqHeatmapResponse } from '@/open/contracts'
import { CACHE_HEADER_OK, DATA_HORIZON_MS, MAX_COLS, createLiqHeatmapHandler, parseLiqParams } from './handler'
import { LiqDataError, mergeCandles, parseMarketChart, parseOhlc, type LiqMarketData } from './data'
import { CgApiError } from '@/server/cg/client'
import { H, marketChartBody, ohlcRows } from './testFixtures'

const NOW = Date.UTC(2026, 5, 1, 12)

function market(): LiqMarketData {
  const ohlc = parseOhlc(ohlcRows(NOW, 24 * 30, 100))
  const chart = parseMarketChart(marketChartBody(NOW, 24 * 30, 100, 2.4e8))
  return {
    candles: mergeCandles(ohlc, chart.volumes, H),
    candleMs: H,
    openInterestUsd: 5e8,
    fundingPct: 0.01,
    exchanges: ['Venue A (Futures)'],
    priceUsd: 100,
    maintenanceMargin: 0.005,
    source: 'coingecko-pro',
  }
}

const q = (s: string) => new URLSearchParams(s)

describe('parseLiqParams', () => {
  test('asset is required and case-insensitive', () => {
    expect(parseLiqParams(q(''), NOW)).toMatchObject({ ok: false, status: 400, code: 'bad_asset' })
    expect(parseLiqParams(q('asset=DOGE'), NOW)).toMatchObject({ ok: false, code: 'bad_asset' })
    expect(parseLiqParams(q('asset=sol'), NOW)).toMatchObject({ ok: true, value: { asset: 'SOL' } })
  })
  test('tf must be an integer within 1 min - 7 days', () => {
    expect(parseLiqParams(q('asset=BTC&tf=abc'), NOW)).toMatchObject({ ok: false, code: 'bad_tf' })
    expect(parseLiqParams(q('asset=BTC&tf=1000'), NOW)).toMatchObject({ ok: false, code: 'bad_tf' })
    expect(parseLiqParams(q('asset=BTC&tf=-60000'), NOW)).toMatchObject({ ok: false, code: 'bad_tf' })
  })
  test('range checks', () => {
    expect(parseLiqParams(q(`asset=BTC&from=${NOW}&to=${NOW - H}`), NOW)).toMatchObject({ ok: false, code: 'bad_range' })
    expect(parseLiqParams(q(`asset=BTC&from=${NOW - 40 * 86_400_000}&to=${NOW}`), NOW)).toMatchObject({ ok: false, code: 'range_too_wide' })
    expect(parseLiqParams(q(`asset=BTC&from=1.5&to=${NOW}`), NOW)).toMatchObject({ ok: false, code: 'bad_range' })
    expect(parseLiqParams(q(`asset=BTC&from=${NOW - DATA_HORIZON_MS - 10 * H}&to=${NOW - DATA_HORIZON_MS - H}`), NOW)).toMatchObject({ ok: false, status: 422, code: 'out_of_range' })
  })
  test('columns are whole timeframes, at most MAX_COLS, and the window is snapped to them', () => {
    const r = parseLiqParams(q(`asset=BTC&tf=60000&from=${NOW - 10 * 86_400_000 + 123}&to=${NOW + 456}`), NOW)
    if (!r.ok) throw new Error('expected ok')
    const v = r.value
    expect(v.colMs % 60_000).toBe(0)
    expect((v.to - v.from) / v.colMs).toBeLessThanOrEqual(MAX_COLS + 1)
    expect(v.from % v.colMs).toBe(0)
    expect(v.to % v.colMs).toBe(0)
  })
  test('defaults: 1 h timeframe ending now', () => {
    const r = parseLiqParams(q('asset=ETH'), NOW)
    expect(r).toMatchObject({ ok: true, value: { tf: H, colMs: H } })
  })
})

describe('createLiqHeatmapHandler', () => {
  const url = (s: string) => new Request(`http://local/api/open/liq-heatmap?${s}`)

  test('200 with the contract shape and CDN headers', async () => {
    const h = createLiqHeatmapHandler({ now: () => NOW, loadMarket: async () => market() })
    const res = await h(url(`asset=BTC&tf=${H}&from=${NOW - 48 * H}&to=${NOW}`))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe(CACHE_HEADER_OK)
    const body = (await res.json()) as LiqHeatmapResponse
    expect(body.asset).toBe('BTC')
    expect(body.times.length).toBe(48)
    expect(body.cells.length).toBe(48)
    expect(body.cells[0].length).toBe(body.prices.length)
    expect(body.openInterestUsd).toBe(5e8)
    expect(body.model).toContain('Estimate')
    expect(body.exchanges).toEqual(['Venue A (Futures)'])
    expect(body.source).toBe('coingecko-pro')
    expect(body.longLevels.length).toBeGreaterThan(0)
  })

  test('the same snapped window within 60 s is served from the cache', async () => {
    let t = NOW
    let loads = 0
    const h = createLiqHeatmapHandler({ now: () => t, loadMarket: async () => { loads++; return market() } })
    await h(url(`asset=BTC&from=${NOW - 48 * H}&to=${NOW}`))
    await h(url(`asset=BTC&from=${NOW - 48 * H + 5}&to=${NOW - 5}`))
    expect(loads).toBe(1)
    t += 61_000
    await h(url(`asset=BTC&from=${NOW - 48 * H}&to=${NOW}`))
    expect(loads).toBe(2)
  })

  test('bad params → 400 JSON error, not cached by the CDN', async () => {
    const h = createLiqHeatmapHandler({ now: () => NOW, loadMarket: async () => market() })
    const res = await h(url('asset=nope'))
    expect(res.status).toBe(400)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toMatchObject({ error: { code: 'bad_asset' } })
  })

  test('upstream errors map to clear JSON', async () => {
    const rate = createLiqHeatmapHandler({ now: () => NOW, loadMarket: async () => { throw new CgApiError('cg_rate_limited', 429, '/x') } })
    const r1 = await rate(url('asset=BTC'))
    expect(r1.status).toBe(429)
    expect(r1.headers.get('retry-after')).toBe('60')
    expect(await r1.json()).toMatchObject({ error: { code: 'rate_limited' } })
    // The shared client knows how long CoinGecko asked to wait: that is the Retry-After.
    const paused = createLiqHeatmapHandler({ now: () => NOW, loadMarket: async () => { throw new CgApiError('cg_rate_limited', 429, '/x', 12_300) } })
    const r1b = await paused(url('asset=BTC'))
    expect(r1b.status).toBe(429)
    expect(r1b.headers.get('retry-after')).toBe('13')

    const none = createLiqHeatmapHandler({ now: () => NOW, loadMarket: async () => { throw new LiqDataError('no_derivatives') } })
    const r2 = await none(url('asset=XRP'))
    expect(r2.status).toBe(502)
    expect(await r2.json()).toMatchObject({ error: { code: 'no_derivatives' } })

    const boom = createLiqHeatmapHandler({ now: () => NOW, loadMarket: async () => { throw new Error('secret detail') } })
    const r3 = await boom(url('asset=BTC'))
    expect(r3.status).toBe(502)
    expect(await r3.text()).not.toContain('secret detail')
  })
})
