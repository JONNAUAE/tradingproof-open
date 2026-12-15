import { describe, expect, test } from 'bun:test'
import { CgApiError } from '@/server/cg/client'
import { createLiqHeatmapHandler } from './handler'
import { getLiqHeatmap, LiqServiceError } from './service'
import { mergeCandles, parseMarketChart, parseOhlc, type LiqMarketData } from './data'
import { H, marketChartBody, ohlcRows } from './testFixtures'

const NOW = Date.UTC(2026, 5, 1, 12)

function market(): LiqMarketData {
  const ohlc = parseOhlc(ohlcRows(NOW, 24 * 30, 100))
  const chart = parseMarketChart(marketChartBody(NOW, 24 * 30, 100, 2.4e8))
  return {
    candles: mergeCandles(ohlc, chart.volumes, H), candleMs: H, openInterestUsd: 5e8, fundingPct: 0.01,
    exchanges: ['Venue A (Futures)'], priceUsd: 100, maintenanceMargin: 0.005, source: 'coingecko-pro',
  }
}

describe('getLiqHeatmap (in-process, shared with the route)', () => {
  test('returns the route body for a valid window', async () => {
    const h = createLiqHeatmapHandler({ now: () => NOW, loadMarket: async () => market() })
    const body = await getLiqHeatmap('BTC', H, NOW - 48 * H, NOW, h)
    expect(body.asset).toBe('BTC')
    expect(body.times.length).toBe(48)
    expect(body.cells.length).toBe(48)
  })

  test('refusals carry the route status and code', async () => {
    const h = createLiqHeatmapHandler({ now: () => NOW, loadMarket: async () => market() })
    const bad = await getLiqHeatmap('BTC', 1000, NOW - H, NOW, h).catch((e: unknown) => e)
    expect(bad).toBeInstanceOf(LiqServiceError)
    expect((bad as LiqServiceError).status).toBe(400)
    expect((bad as LiqServiceError).code).toBe('bad_tf')

    const limited = createLiqHeatmapHandler({ now: () => NOW, loadMarket: async () => { throw new CgApiError('cg_rate_limited', 429, '/x') } })
    const err = await getLiqHeatmap('ETH', H, NOW - 4 * H, NOW, limited).catch((e: unknown) => e)
    expect((err as LiqServiceError).status).toBe(429)
    expect((err as LiqServiceError).code).toBe('rate_limited')
  })
})
