import { describe, expect, test } from 'bun:test'
import { aggregateBars, bucketStart, fillGaps, isChartTimeframe, nativeFor, nextBucketStart, pointsToBars } from './timeframes'

const M = 60_000
const bar = (time: number, o: number, h: number, l: number, c: number, v = 1) => ({ time, open: o, high: h, low: l, close: c, volume: v })

describe('timeframes', () => {
  test('strict ids: 1M is a month, 1m a minute, junk rejected', () => {
    expect(isChartTimeframe('1M')).toBe(true)
    expect(isChartTimeframe('1m')).toBe(true)
    expect(isChartTimeframe('1d')).toBe(false)
    expect(isChartTimeframe('7m')).toBe(false)
  })

  test('native source of built timeframes', () => {
    expect(nativeFor('3m')).toEqual({ native: '1m', perBucket: 3 })
    expect(nativeFor('6h')).toEqual({ native: '1h', perBucket: 6 })
    expect(nativeFor('4h')).toEqual({ native: '4h', perBucket: 1 })
  })

  test('weeks start Monday 00:00 UTC, months on the 1st', () => {
    const wed = Date.UTC(2026, 11, 16, 15) // Wednesday 16-Dec-2026
    expect(new Date(bucketStart('1W', wed)).toISOString()).toBe('2026-12-14T00:00:00.000Z')
    expect(new Date(bucketStart('1M', wed)).toISOString()).toBe('2026-12-01T00:00:00.000Z')
    expect(new Date(nextBucketStart('1M', Date.UTC(2026, 11, 1))).toISOString()).toBe('2027-01-01T00:00:00.000Z')
  })

  test('aggregate 1m ⇒ 3m: first open, last close, extremes, summed volume', () => {
    const t0 = Date.UTC(2026, 0, 1)
    const out = aggregateBars([
      bar(t0, 1, 2, 0.5, 1.5), bar(t0 + M, 1.5, 3, 1, 2), bar(t0 + 2 * M, 2, 2.2, 0.4, 1.8),
      bar(t0 + 3 * M, 1.8, 1.9, 1.7, 1.75),
    ], '3m')
    expect(out).toEqual([bar(t0, 1, 3, 0.4, 1.8, 3), bar(t0 + 3 * M, 1.8, 1.9, 1.7, 1.75, 1)])
  })

  test('fillGaps adds flat bars at the previous close', () => {
    const out = fillGaps([bar(0, 1, 1, 1, 2), bar(3 * M, 2, 2, 2, 2)], '1m')
    expect(out.map((b) => [b.time, b.open, b.close, b.volume])).toEqual([[0, 1, 2, 1], [M, 2, 2, 0], [2 * M, 2, 2, 0], [3 * M, 2, 2, 1]])
  })

  test('fillGaps leaves a huge gap alone', () => {
    expect(fillGaps([bar(0, 1, 1, 1, 1), bar(5_000 * M, 1, 1, 1, 1)], '1m', 10).length).toBe(2)
  })

  test('pointsToBars opens each bucket at the previous close', () => {
    const out = pointsToBars([[0, 10], [2 * M, 12], [5 * M, 11], [6 * M, 13]], '5m')
    expect(out).toEqual([bar(0, 10, 12, 10, 12, 0), bar(5 * M, 12, 13, 11, 13, 0)])
  })
})
