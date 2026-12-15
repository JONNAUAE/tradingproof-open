import { describe, expect, test } from 'bun:test'
import { applyTapeExtremes, cleanWicks, minuteExtremes } from './ohlcvClean'

const H = 3_600_000
const M = 60_000
const bar = (time: number, o: number, h: number, l: number, c: number) => ({ time, open: o, high: h, low: l, close: c, volume: 1 })

describe('cleanWicks', () => {
  test('a wick pinned at the same exact price in two bars is cut to the body', () => {
    const report = { highs: 0, lows: 0, ends: 0 }
    const out = cleanWicks([
      bar(0, 100, 107.142857142857, 99.5, 100.5),
      bar(H, 100.5, 101, 99.8, 100.7),
      bar(2 * H, 100.7, 107.142857142857, 100.1, 100.4),
    ], undefined, report)
    expect(out[0].high).toBe(100.5)
    expect(out[2].high).toBe(100.7)
    expect(out[1].high).toBe(101) // a unique wick stays
    expect(report.highs).toBe(2)
  })

  test('unique wicks are kept (real moves)', () => {
    const bars = [bar(0, 100, 105, 95, 101), bar(H, 101, 103, 99, 102)]
    expect(cleanWicks(bars)).toEqual(bars)
  })
})

describe('applyTapeExtremes', () => {
  test('a covered bar takes the tape extremes, clamped to CoinGecko and the body', () => {
    const b = bar(0, 100, 120, 80, 101)
    const minutes = minuteExtremes([
      { timeMs: 10_000, price: 102 }, { timeMs: M + 5, price: 99 }, { timeMs: 2 * M + 5, price: 125 },
    ])
    const [out] = applyTapeExtremes([b], 3 * M, minutes, 3 * M)
    expect(out.high).toBe(120) // tape 125 is clamped to CoinGecko's 120
    expect(out.low).toBe(99)
  })

  test('a bar the tape barely covers is left alone', () => {
    const b = bar(0, 100, 120, 80, 101)
    const minutes = minuteExtremes([{ timeMs: 10_000, price: 100.5 }])
    expect(applyTapeExtremes([b], 60 * M, minutes, 60 * M)[0]).toEqual(b)
  })
})
