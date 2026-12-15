import { beforeEach, describe, expect, test } from 'bun:test'
import { coinCandles, onchainCandles, readCoinOhlc, withLiveTail } from './candles'
import { __clearTapes } from './tape'
import { fakeClient, ohlcvBody, tradesPage } from './testkit'

const TOKEN = 'MemeMint111'
const SYM = { kind: 'onchain' as const, network: 'solana', address: TOKEN }
const M = 60_000
const T0 = Date.UTC(2026, 11, 14, 12, 0)

const bars = (n: number, start: number, step: number, price = 1) =>
  Array.from({ length: n }, (_, i) => ({ time: start + i * step, open: price, high: price * 1.01, low: price * 0.99, close: price, volume: 10 }))

beforeEach(() => __clearTapes())

describe('withLiveTail', () => {
  const b = (time: number, o: number, h: number, l: number, c: number, v = 1) => ({ time, open: o, high: h, low: l, close: c, volume: v })
  test('same bucket: keeps open, widens, takes the close', () => {
    expect(withLiveTail([b(0, 1, 2, 0.5, 1.5)], b(0, 1.4, 2.5, 1.2, 2.2, 3))).toEqual([b(0, 1, 2.5, 0.5, 2.2, 3)])
  })
  test('newer bucket: appended, opening at the last close', () => {
    expect(withLiveTail([b(0, 1, 2, 0.5, 1.5)], b(M, 1.6, 1.7, 1.55, 1.65))).toEqual([b(0, 1, 2, 0.5, 1.5), b(M, 1.5, 1.7, 1.5, 1.65)])
  })
})

describe('onchainCandles', () => {
  test('1h from token OHLCV; built 2h aggregates 1h; the live bar follows the tape', async () => {
    const now = T0 + 10 * 3_600_000 + 30 * M
    const client = fakeClient([
      [/\/tokens\/MemeMint111\/ohlcv\/hour\?aggregate=1/, ohlcvBody(bars(11, T0, 3_600_000))],
      [/\/tokens\/MemeMint111\/trades/, tradesPage(TOKEN, Array.from({ length: 30 }, (_, i) => ({ id: `x${i}`, t: now - 30 * M + i * M, side: 'buy' as const, qty: 10, usd: 10 * (i === 29 ? 1.003 : 1) })))],
    ])
    const one = await onchainCandles(client, 'OC_X', SYM, '1h', { limit: 5 }, now)
    expect(one.count).toBe(5)
    expect(one.source).toBe('coingecko')
    expect(one.timezone).toBe('UTC')
    expect(one.candles[4].time).toBe(T0 + 10 * 3_600_000)
    expect(one.candles[4].close).toBeCloseTo(1.003, 6) // close from the newest accepted trade
    expect(client.calls[0]).toContain('currency=usd')

    const two = await onchainCandles(client, 'OC_X', SYM, '2h', { limit: 3 }, now)
    expect(two.candles.map((c) => c.time)).toEqual([T0 + 4 * 3_600_000, T0 + 6 * 3_600_000, T0 + 8 * 3_600_000, T0 + 10 * 3_600_000].slice(-3))
    expect(two.candles[0].volume).toBe(20)
  })

  test('history page: before is exclusive and goes to the API in seconds; short history ⇒ hasMore false', async () => {
    const client = fakeClient([[/ohlcv\/minute/, ohlcvBody(bars(10, T0, M))]])
    const r = await onchainCandles(client, 'OC_X', SYM, '1m', { limit: 100, before: T0 + 5 * M }, T0 + 60 * M)
    expect(r.candles.map((c) => c.time)).toEqual([0, 1, 2, 3, 4].map((i) => T0 + i * M))
    expect(r.hasMore).toBe(false)
    expect(r.oldestAvailable).toBe(T0)
    expect(client.calls[0]).toContain(`before_timestamp=${Math.floor((T0 + 5 * M - 1) / 1000)}`)
    expect(client.calls.some((c) => c.includes('/trades'))).toBe(false) // history pages never touch the tape
  })

  test('a slow cold tape does not hold the head: history first, the tape refines the next read', async () => {
    const now = T0 + 10 * 3_600_000 + 30 * M
    let release: (v: unknown) => void = () => {}
    const slowPage = new Promise((r) => { release = r })
    const client = fakeClient([
      [/\/tokens\/MemeMint111\/ohlcv\/hour\?aggregate=1/, ohlcvBody(bars(11, T0, 3_600_000))],
      [/\/tokens\/MemeMint111\/trades/, () => slowPage],
    ])
    const started = performance.now()
    const first = await onchainCandles(client, 'OC_X', SYM, '1h', { limit: 5 }, now, { tapeWaitMs: 30 })
    expect(performance.now() - started).toBeLessThan(1_000)
    expect(first.count).toBe(5)
    expect(first.candles[4].close).toBe(1) // history alone
    release(tradesPage(TOKEN, Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, t: now - 30 * M + i * M, side: 'buy' as const, qty: 10, usd: 10 * (i === 29 ? 1.003 : 1) }))))
    await Bun.sleep(5)
    const next = await onchainCandles(client, 'OC_X', SYM, '1h', { limit: 5 }, now, { tapeWaitMs: 30 })
    expect(next.candles[4].close).toBeCloseTo(1.003, 6)
  })

  test('a tape that fails after the wait leaves the answer intact', async () => {
    const client = fakeClient([
      [/ohlcv\/minute/, ohlcvBody(bars(3, T0, M))],
      [/\/trades/, () => new Promise((_, reject) => setTimeout(() => reject(new Error('upstream down')), 15))],
    ])
    const r = await onchainCandles(client, 'OC_X', SYM, '1m', { limit: 3 }, T0 + 3 * M, { tapeWaitMs: 1 })
    expect(r.count).toBe(3)
    await Bun.sleep(40) // the late rejection lands here without breaking anything
  })

  test('no key: the most liquid pool OHLCV with token= param', async () => {
    const client = fakeClient([
      [/\/tokens\/MemeMint111\/pools/, { data: [{ attributes: { address: 'BIG', reserve_in_usd: '900' } }] }],
      [/\/pools\/BIG\/ohlcv\/minute/, ohlcvBody(bars(3, T0, M))],
      [/\/pools\/BIG\/trades/, tradesPage(TOKEN, [])],
    ], 'public')
    const r = await onchainCandles(client, 'OC_X', SYM, '1m', { limit: 3 }, T0 + 3 * M)
    expect(r.count).toBe(3)
    expect(client.calls.find((c) => c.includes('/ohlcv/'))).toContain(`token=${TOKEN}`)
  })
})

describe('coinCandles', () => {
  test('1m is not available for a coin without on-chain data', async () => {
    const r = await coinCandles(fakeClient([]), 'CG_X', 'ripple', '1m', { limit: 10 })
    expect([r.source, r.historyStatus, r.reason, r.count]).toEqual(['unavailable', 'unavailable', 'timeframe_unavailable', 0])
  })

  test('pro hourly OHLC: CoinGecko stamps the close, bars open one interval earlier', async () => {
    const H = 3_600_000
    const rows = [[T0 + H, 1, 2, 0.5, 1.5], [T0 + 2 * H, 1.5, 1.8, 1.4, 1.6]]
    expect(readCoinOhlc(rows, H).map((b) => b.time)).toEqual([T0, T0 + H])
    const client = fakeClient([[/\/coins\/ripple\/ohlc\/range/, rows]])
    const r = await coinCandles(client, 'CG_X', 'ripple', '1h', { limit: 10 }, T0 + 3 * H)
    expect(r.candles.length).toBe(2)
    expect(client.calls[0]).toContain('interval=hourly')
  })
})
