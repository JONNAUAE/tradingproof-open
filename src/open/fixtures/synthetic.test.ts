import { describe, expect, test } from 'bun:test'
import { assetBody, candlesBody, FIXTURE_FIRST_ID, latestBody, marketsBody, orderflowBody } from './synthetic'
import { decodeOpenSymbol } from '../symbols'

const NOW = Date.UTC(2026, 11, 15, 12, 34, 56)
const HOUR = 3_600_000

describe('synthetic fixtures', () => {
  test('candle pages are deterministic, ordered and consistent', () => {
    const a = candlesBody(FIXTURE_FIRST_ID, '1h', { limit: 200 }, NOW)!
    const b = candlesBody(FIXTURE_FIRST_ID.toLowerCase(), '1h', { limit: 200 }, NOW)!
    expect(a.candles.length).toBe(200)
    expect(a.candles).toEqual(b.candles)
    for (let i = 1; i < a.candles.length; i++) expect(a.candles[i].time - a.candles[i - 1].time).toBe(HOUR)
    for (const c of a.candles) {
      expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close))
      expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close))
      expect(c.low).toBeGreaterThan(0)
      expect(c.volume).toBeGreaterThan(0)
    }
    expect(a.candles.at(-1)!.time).toBe(Math.floor(NOW / HOUR) * HOUR)
  })

  test('history (`before`) continues the same series', () => {
    const page = candlesBody(FIXTURE_FIRST_ID, '1h', { limit: 50 }, NOW)!
    const older = candlesBody(FIXTURE_FIRST_ID, '1h', { limit: 50, before: page.candles[0].time }, NOW)!
    expect(older.candles.at(-1)!.time).toBe(page.candles[0].time - HOUR)
  })

  test('latest equals the open candle of the page', () => {
    const page = candlesBody(FIXTURE_FIRST_ID, '15m', { limit: 5 }, NOW)!
    expect(latestBody(FIXTURE_FIRST_ID, '15m', NOW)!.candle).toEqual(page.candles.at(-1)!)
  })

  test('order flow: 1-min candles with levels, delta and big trades', () => {
    const of = orderflowBody(FIXTURE_FIRST_ID, NOW - HOUR, NOW, NOW)!
    expect(of.candles.length).toBeGreaterThan(50)
    for (const c of of.candles) {
      expect(c.tfMs).toBe(60_000)
      expect(c.levels.length).toBeGreaterThan(0)
      const buy = c.levels.reduce((s, l) => s + l.buy, 0)
      expect(Math.abs(buy - c.buy)).toBeLessThan(1e-3 * Math.max(1, c.buy))
      expect(c.delta).toBeCloseTo(c.buy - c.sell, 4)
    }
    expect(of.candles.at(-1)!.live).toBe(true)
    expect(of.events.every((e) => e.kind === 'big_trade' && e.basis === 'tape')).toBe(true)
    expect(of.freshness.stale).toBe(false)
  })

  test('coins (CG_) have no order flow; unknown ids are null', () => {
    const top = marketsBody('top', null, NOW)
    expect(top.items.length).toBeGreaterThan(0)
    expect(top.items.every((i) => !i.hasOrderFlow && decodeOpenSymbol(i.id)?.kind === 'coin')).toBe(true)
    expect(orderflowBody(top.items[0].id, NOW - HOUR, NOW, NOW)).toBeNull()
    expect(candlesBody('BTCUSDT', '1h', {}, NOW)).toBeNull()
    expect(assetBody('nope', NOW)).toBeNull()
  })

  test('trending starts with the first fixture and search filters by ticker', () => {
    const tr = marketsBody('trending', null, NOW)
    expect(tr.items[0].id).toBe(FIXTURE_FIRST_ID)
    expect(marketsBody('search', 'fixb', NOW).items.map((i) => i.ticker)).toEqual(['FIXB'])
    expect(marketsBody('search', '', NOW).items).toEqual([])
  })
})
