import { describe, expect, test } from 'bun:test'
import { bigTradeEvents, bigTradeFloorUsd, binOf, buildOfCandles, defaultBin, tapeBar } from './footprint'
import { trade } from './testkit'

const M = 60_000
const T0 = 1_765_000_020_000 - (1_765_000_020_000 % M)

describe('bins', () => {
  test('defaultBin = the chart step: ≈ 10 bps on a 1-2-5 step (src/open/bins.ts)', () => {
    expect(defaultBin(100_000)).toBe(100)
    expect(defaultBin(150)).toBe(0.2)
    expect(defaultBin(0.00002)).toBe(2e-8)
  })

  test('binOf is float-safe', () => {
    expect(binOf(0.3, 0.1)).toBe(0.3)
    expect(binOf(150.049, 0.05)).toBe(150)
    expect(binOf(150.05, 0.05)).toBe(150.05)
  })
})

describe('buildOfCandles', () => {
  test('levels, delta, POC and OHLC from the trades', () => {
    const trades = [
      trade(T0 + 1_000, 100.02, { side: 'buy', qty: 2 }),
      trade(T0 + 2_000, 100.07, { side: 'sell', qty: 1 }),
      trade(T0 + 3_000, 100.03, { side: 'buy', qty: 3 }),
      trade(T0 + M + 1_000, 100.11, { side: 'sell', qty: 4 }),
    ]
    const [a, b] = buildOfCandles(trades, 0.05, T0 + M + 30_000)
    expect([a.t, a.o, a.h, a.l, a.c]).toEqual([T0, 100.02, 100.07, 100.02, 100.03])
    expect(a.levels).toEqual([{ p: 100, sell: 0, buy: 5 }, { p: 100.05, sell: 1, buy: 0 }])
    expect([a.buy, a.sell, a.delta, a.trades, a.poc, a.live]).toEqual([5, 1, 4, 3, 100, false])
    expect([b.t, b.delta, b.live, b.tfMs, b.bin]).toEqual([T0 + M, -4, true, M, 0.05])
  })
})

describe('big trades', () => {
  test('floor = p98 kept within [1k, 250k]', () => {
    const small = Array.from({ length: 100 }, () => ({ usd: 10 }))
    expect(bigTradeFloorUsd(small)).toBe(1_000)
    const big = Array.from({ length: 100 }, (_, i) => ({ usd: (i + 1) * 1_000 }))
    expect(bigTradeFloorUsd(big)).toBe(99_000)
  })

  test('events: largest first, tape basis', () => {
    const xs = [trade(T0, 1, { usd: 5_000 }), trade(T0 + 1, 1, { usd: 500 }), trade(T0 + 2, 1, { usd: 9_000, side: 'sell' })]
    const ev = bigTradeEvents(xs, 1_000)
    expect(ev.map((e) => [e.usd, e.side, e.basis, e.kind])).toEqual([[9_000, 'sell', 'tape', 'big_trade'], [5_000, 'buy', 'tape', 'big_trade']])
  })
})

describe('tapeBar', () => {
  test('OHLC + US$ volume of the trades inside the bucket', () => {
    const xs = [trade(T0 - 1, 5, { usd: 1 }), trade(T0 + 10, 2, { usd: 3 }), trade(T0 + 20, 4, { usd: 4 }), trade(T0 + 30, 3, { usd: 5 })]
    expect(tapeBar(xs, T0, T0 + M)).toEqual({ time: T0, open: 2, high: 4, low: 2, close: 3, volume: 12 })
    expect(tapeBar(xs, T0 + M, T0 + 2 * M)).toBeNull()
  })
})
