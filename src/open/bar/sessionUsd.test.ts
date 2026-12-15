import { describe, expect, test } from 'bun:test'
import { fmtUsdCompact, getSessionUsd, sessionUsd, setSessionUsd } from './sessionUsd'

const k = (c: number, buy: number, sell: number) => ({ c, buy, sell })

describe('sessionUsd', () => {
  test('sums buy and sell volume times each close over the range', () => {
    const candles = [k(100, 1, 2), k(110, 3, 0), k(90, 0, 4), k(50, 10, 10)]
    expect(sessionUsd(candles, 0, 2)).toEqual({ buyUsd: 100 + 330, sellUsd: 200 + 360 })
  })
  test('clamps the range to the candles and ignores bad numbers', () => {
    const candles = [k(10, 1, 1), k(Number.NaN, 5, 5), k(20, -3, Number.POSITIVE_INFINITY)]
    expect(sessionUsd(candles, -4, 99)).toEqual({ buyUsd: 10, sellUsd: 10 })
  })
  test('an empty or inverted range is zero', () => {
    expect(sessionUsd([], 0, 3)).toEqual({ buyUsd: 0, sellUsd: 0 })
    expect(sessionUsd([k(1, 1, 1)], 2, 1)).toEqual({ buyUsd: 0, sellUsd: 0 })
  })
})

describe('fmtUsdCompact', () => {
  test('uses K / M / B with one decimal and the locale separator', () => {
    expect(fmtUsdCompact(1_234_567, 'en')).toBe('$1.2M')
    expect(fmtUsdCompact(1_534_567, 'es')).toBe('$1,5M')
    expect(fmtUsdCompact(12_340, 'en')).toBe('$12.3K')
    expect(fmtUsdCompact(250_000_000, 'en')).toBe('$250M')
    expect(fmtUsdCompact(3_400_000_000, 'en')).toBe('$3.4B')
    expect(fmtUsdCompact(950, 'en')).toBe('$950')
  })
})

describe('session store', () => {
  test('publishes a new object only when a number changes', () => {
    setSessionUsd({ symbol: 'A', buyUsd: 1, sellUsd: 2 })
    const first = getSessionUsd()
    setSessionUsd({ symbol: 'A', buyUsd: 1, sellUsd: 2 })
    expect(getSessionUsd()).toBe(first)
    setSessionUsd({ symbol: 'A', buyUsd: 1, sellUsd: 3 })
    expect(getSessionUsd().sellUsd).toBe(3)
  })
})
