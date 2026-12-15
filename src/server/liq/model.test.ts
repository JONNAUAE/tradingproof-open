import { describe, expect, test } from 'bun:test'
import {
  HALF_LIFE_MS,
  LEVERAGE_MIX,
  buildLiqModel,
  liquidationPrice,
  longShareFromFunding,
  modelSentence,
  niceStep,
  priceGrid,
  type LiqCandle,
} from './model'

const H = 3_600_000
const T0 = Date.UTC(2026, 0, 1)

/** Synthetic flat market: every candle trades `price ± spread`. */
function flatCandles(n: number, price: number, spread = 0.002, volumeUsd = 1_000_000): LiqCandle[] {
  return Array.from({ length: n }, (_, i) => ({
    t: T0 + i * H,
    open: price,
    high: price * (1 + spread),
    low: price * (1 - spread),
    close: price,
    volumeUsd,
  }))
}

function sum(rows: number[][], col: number): number {
  return rows[col].reduce((s, v) => s + v, 0)
}

describe('liquidationPrice', () => {
  test('long 10x with 0.5 % maintenance margin sits 9.5 % below entry', () => {
    expect(liquidationPrice(100, 10, 'long', 0.005)).toBeCloseTo(90.5, 10)
  })
  test('short 100x with 0.4 % maintenance margin sits 0.6 % above entry', () => {
    expect(liquidationPrice(100, 100, 'short', 0.004)).toBeCloseTo(100.6, 10)
  })
})

describe('longShareFromFunding', () => {
  test('neutral funding is 50/50', () => {
    expect(longShareFromFunding(0.01)).toBeCloseTo(0.5, 10)
  })
  test('positive skew means more longs, capped at 65 %', () => {
    expect(longShareFromFunding(0.02)).toBeCloseTo(0.6, 10)
    expect(longShareFromFunding(0.5)).toBeCloseTo(0.65, 10)
  })
  test('negative funding means more shorts, capped at 35 %', () => {
    expect(longShareFromFunding(-0.5)).toBeCloseTo(0.35, 10)
  })
  test('unknown funding is 50/50', () => {
    expect(longShareFromFunding(null)).toBe(0.5)
    expect(longShareFromFunding(Number.NaN)).toBe(0.5)
  })
})

describe('niceStep', () => {
  test('rounds up to 1, 2, 2.5 or 5 × 10^k', () => {
    expect(niceStep(0.7)).toBe(1)
    expect(niceStep(13)).toBe(20)
    expect(niceStep(21)).toBe(25)
    expect(niceStep(260)).toBe(500)
    expect(niceStep(0.00031)).toBe(0.0005)
  })
})

describe('LEVERAGE_MIX', () => {
  test('weights add up to 1', () => {
    expect(LEVERAGE_MIX.reduce((s, l) => s + l.weight, 0)).toBeCloseTo(1, 12)
  })
})

describe('priceGrid', () => {
  test('covers the traded range plus room for the 5x levels on each side', () => {
    const candles = flatCandles(10, 100)
    const { bucket, prices } = priceGrid(candles, T0, T0 + 10 * H, H, 100, 240)
    expect(prices[0]).toBeLessThanOrEqual(liquidationPrice(99.8, 5, 'long', 0.005))
    expect(prices[prices.length - 1] + bucket).toBeGreaterThanOrEqual(liquidationPrice(100.2, 5, 'short', 0.005))
    expect(prices.length).toBeGreaterThan(120)
    expect(prices.length).toBeLessThanOrEqual(300)
  })
})

describe('buildLiqModel', () => {
  const candles = flatCandles(24 * 10, 100)
  const from = T0 + 24 * 8 * H
  const to = from + 24 * H
  const base = {
    candles,
    candleMs: H,
    from,
    to,
    colMs: H,
    priceUsd: 100,
    refTime: to - H,
    openInterestUsd: 1_000_000_000,
    longShare: 0.5,
    maintenanceMargin: 0.005,
  }

  test('matrix shape matches times × prices', () => {
    const out = buildLiqModel(base)
    expect(out.times.length).toBe(24)
    expect(out.cells.length).toBe(24)
    for (const row of out.cells) expect(row.length).toBe(out.prices.length)
    expect(out.times[0]).toBe(from)
    for (let i = 1; i < out.prices.length; i++) expect(out.prices[i]).toBeGreaterThan(out.prices[i - 1])
  })

  test('alive levels at the reference column add up to the open interest (all inside the grid)', () => {
    const out = buildLiqModel(base)
    const total = sum(out.cells, 23)
    expect(Math.abs(total - 1_000_000_000) / 1_000_000_000).toBeLessThan(0.01)
  })

  test('long levels sit below the price, short levels above, largest first', () => {
    const out = buildLiqModel(base)
    expect(out.longLevels.length).toBeGreaterThan(0)
    expect(out.shortLevels.length).toBeGreaterThan(0)
    for (const l of out.longLevels) expect(l.price).toBeLessThan(100)
    for (const l of out.shortLevels) expect(l.price).toBeGreaterThan(100)
    for (let i = 1; i < out.longLevels.length; i++) expect(out.longLevels[i].usd).toBeLessThanOrEqual(out.longLevels[i - 1].usd)
  })

  test('long share moves money between the sides', () => {
    const out = buildLiqModel({ ...base, longShare: 0.65 })
    const longs = out.longLevels.reduce((s, l) => s + l.usd, 0)
    const shorts = out.shortLevels.reduce((s, l) => s + l.usd, 0)
    expect(longs).toBeGreaterThan(shorts)
  })

  test('a level is removed once the price trades through it', () => {
    // Flat at 100, then one candle dumps to 96: the 100x/50x/25x long levels (99.4, 98.5, 96.5) are hit.
    const dump = flatCandles(24 * 10, 100)
    const k = 24 * 8 + 12
    dump[k] = { ...dump[k], low: 96 }
    const out = buildLiqModel({ ...base, candles: dump })
    const rowOf = (p: number) => out.prices.findIndex((lo) => p >= lo && p < lo + out.bucketUsd)
    const row100x = rowOf(liquidationPrice(100, 100, 'long', 0.005))
    expect(row100x).toBeGreaterThanOrEqual(0)
    const before = out.cells[11][row100x]
    const after = out.cells[13][row100x]
    expect(before).toBeGreaterThan(0)
    expect(after).toBe(0)
    // 10x long levels (~90.5) survive the dump.
    const row10x = rowOf(liquidationPrice(100, 10, 'long', 0.005))
    expect(out.cells[13][row10x]).toBeGreaterThan(0)
  })

  test('older positions fade with the half-life', () => {
    // Volume only in one candle long before the window: its level halves every HALF_LIFE_MS.
    const quiet = flatCandles(24 * 10, 100).map((c, i) => ({ ...c, volumeUsd: i === 24 * 7 ? 1_000_000 : 0 }))
    const out = buildLiqModel({ ...base, candles: quiet })
    const row = out.prices.findIndex((lo) => {
      const p = liquidationPrice(100 * (1 - 0.002 + 0.004 * 0.5), 10, 'long', 0.005)
      return p >= lo && p < lo + out.bucketUsd
    })
    const a = out.cells[0][row]
    const b = out.cells[23][row]
    expect(a).toBeGreaterThan(0)
    const expected = 0.5 ** ((23 * H) / HALF_LIFE_MS)
    expect(b / a).toBeCloseTo(expected, 2)
  })

  test('columns after "now" keep the alive levels (projection to the right)', () => {
    const out = buildLiqModel({ ...base, to: to + 6 * H, refTime: to - H })
    expect(out.times.length).toBe(30)
    expect(sum(out.cells, 29)).toBeGreaterThan(0)
  })

  test('no candles: empty grid, no throw', () => {
    const out = buildLiqModel({ ...base, candles: [], priceUsd: Number.NaN })
    expect(out.prices.length).toBe(0)
    expect(out.longLevels).toEqual([])
  })

  test('zero open interest gives an all-zero matrix', () => {
    const out = buildLiqModel({ ...base, openInterestUsd: 0 })
    expect(out.cells.every((r) => r.every((v) => v === 0))).toBe(true)
  })
})

describe('modelSentence', () => {
  test('names the venues and says it is an estimate', () => {
    const s = modelSentence(['Binance (Futures)', 'Bybit (Futures)'])
    expect(s).toContain('Estimate')
    expect(s).toContain('Binance (Futures), Bybit (Futures)')
  })
})
