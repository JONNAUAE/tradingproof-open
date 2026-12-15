import { describe, expect, test } from 'bun:test'
import { LIQ_VENUES, LiqDataError, candleSpacing, loadLiqMarket, mergeCandles, parseMarketChart, parseOhlc, parseVenueTickers } from './data'
import { fakeClient } from '@/server/cg/testkit'
import type { CgPlan } from '@/server/cg/client'
import { H, marketChartBody, ohlcRows, venueBody } from './testFixtures'

const END = Date.UTC(2026, 5, 1)

describe('parseVenueTickers', () => {
  test('keeps USDT perpetuals only, sums OI and weights funding by OI', () => {
    const body = venueBody('Venue A (Futures)', [
      { base: 'BTC', oi: 3e9, funding: 0.01, index: 50_000 },
      { base: 'BTC', oi: 1e9, funding: 0.03, index: 50_010 },
      { base: 'SOL', oi: 2e8, funding: -0.004, index: 60 },
    ])
    const s = parseVenueTickers(body)!
    expect(s.exchange).toBe('Venue A (Futures)')
    expect(s.assets.BTC!.openInterestUsd).toBe(4e9)
    expect(s.assets.BTC!.fundingPct).toBeCloseTo(0.015, 10)
    expect(s.assets.BTC!.indexPrice).toBe(50_000)
    expect(s.assets.SOL!.openInterestUsd).toBe(2e8)
    expect(s.assets.XRP).toBeUndefined()
  })
  test('rejects bodies without a name or tickers', () => {
    expect(parseVenueTickers(null)).toBeNull()
    expect(parseVenueTickers({ tickers: [] })).toBeNull()
    expect(parseVenueTickers({ name: 'x' })).toBeNull()
  })
})

describe('candles', () => {
  test('ohlc rows are stamped at the candle end; the start is end - spacing', () => {
    const rows = parseOhlc(ohlcRows(END, 48, 100))
    expect(rows.length).toBe(48)
    expect(candleSpacing(rows)).toBe(H)
    const chart = parseMarketChart(marketChartBody(END, 48, 100, 24_000_000))
    const candles = mergeCandles(rows, chart.volumes, H)
    expect(candles[candles.length - 1].t).toBe(END - H)
    // A 1 h candle gets 1/24 of the rolling day volume.
    expect(candles[0].volumeUsd).toBeCloseTo(1_000_000, 6)
  })
  test('bad rows are dropped', () => {
    expect(parseOhlc([[1, 2, 3], 'x', [1, 'a', 2, 1, 2], [2, 1, 1, 2, 1]]).length).toBe(0)
    expect(parseOhlc({})).toEqual([])
  })
  test('market_chart: last price and sorted volumes', () => {
    const out = parseMarketChart({ prices: [[1, 5], [2, 7]], total_volumes: [[2, 10], [1, 9]] })
    expect(out.lastPrice).toBe(7)
    expect(out.volumes).toEqual([[1, 9], [2, 10]])
  })
})

/** The shared client's test double (src/server/cg/testkit.ts), answering every path through `byPath`. */
function client(plan: CgPlan, byPath: (path: string) => unknown) {
  return fakeClient([[/^/, byPath]], plan)
}

describe('loadLiqMarket', () => {
  const venues: Record<string, unknown> = {
    binance_futures: venueBody('Binance (Futures)', [{ base: 'ETH', oi: 3e9, funding: 0.01, index: 2000 }]),
    bybit: venueBody('Bybit (Futures)', [{ base: 'ETH', oi: 1e9, funding: 0.02, index: 2001 }]),
    okex_swap: new Error('down'),
    gate_futures: venueBody('Gate (Futures)', [{ base: 'BTC', oi: 1e9, funding: 0.01, index: 1 }]),
    bitget_futures: venueBody('Bitget Futures', [{ base: 'ETH', oi: 5e8, funding: 0.01, index: 2000 }]),
  }
  const route = (path: string) => {
    const m = path.match(/^\/derivatives\/exchanges\/([^?]+)/)
    if (m) return venues[m[1]]
    if (path.startsWith('/coins/ethereum/ohlc')) return ohlcRows(END, 24 * 30, 2000)
    if (path.startsWith('/coins/ethereum/market_chart')) return marketChartBody(END, 24 * 30, 2000, 1e10)
    return new Error('unexpected ' + path)
  }

  test('sums venues that carry the asset, largest first; one failed venue does not break it', async () => {
    const c = client('pro', route)
    const m = await loadLiqMarket(c, 'ETH')
    expect(m.exchanges).toEqual(['Binance (Futures)', 'Bybit (Futures)', 'Bitget Futures'])
    expect(m.openInterestUsd).toBe(4.5e9)
    expect(m.fundingPct).toBeCloseTo((0.01 * 3 + 0.02 * 1 + 0.01 * 0.5) / 4.5, 10)
    expect(m.priceUsd).toBe(2000)
    expect(m.candleMs).toBe(H)
    expect(m.source).toBe('coingecko-pro')
    expect(c.calls.filter((p) => p.startsWith('/derivatives')).length).toBe(LIQ_VENUES.length)
    expect(c.calls.some((p) => p.includes('interval=hourly'))).toBe(true)
  })

  test('hourly candles only on the paid plan; the source is the shared client\'s', async () => {
    for (const plan of ['demo', 'public'] as const) {
      const c = client(plan, route)
      const m = await loadLiqMarket(c, 'ETH')
      expect(c.calls.some((p) => p.includes('interval=hourly'))).toBe(false)
      expect(m.source).toBe(c.source())
    }
  })

  test('no venue carries the asset → no_derivatives', async () => {
    const err = await loadLiqMarket(client('pro', route), 'XRP').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(LiqDataError)
    expect((err as LiqDataError).code).toBe('no_derivatives')
  })
})
