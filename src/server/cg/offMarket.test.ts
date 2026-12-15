import { describe, expect, test } from 'bun:test'
import { OffMarketDetector, adaptiveThreshold, classifyOffMarket } from './offMarket'
import { trade } from './testkit'

const T0 = 1_765_000_000_000

/** A quiet market around `price` (±0.05 %), `n` trades one second apart. */
function market(n: number, price: number, startMs: number, usd = 50) {
  return Array.from({ length: n }, (_, i) => trade(startMs + i * 1_000, price * (1 + ((i % 3) - 1) * 0.0005), { usd }))
}

describe('off-market detector', () => {
  test('a dust print far from the market is rejected', () => {
    const before = market(20, 100, T0)
    const dust = trade(T0 + 20_500, 106, { usd: 0.01, qty: 0.0001 })
    const after = market(20, 100, T0 + 21_000)
    const off = classifyOffMarket([...before, dust, ...after])
    expect(off.has(dust.id)).toBe(true)
    expect(off.size).toBe(1)
  })

  test('a real fast move is confirmed by the trades that follow', () => {
    const before = market(20, 100, T0)
    const jump = market(20, 103, T0 + 20_000) // +3 % and it stays there
    const off = classifyOffMarket([...before, ...jump])
    expect(off.size).toBe(0)
  })

  test('a lone big print that the market does not follow is rejected', () => {
    const before = market(20, 100, T0)
    const spike = trade(T0 + 20_500, 110, { usd: 200 })
    const after = market(20, 100, T0 + 21_000)
    const off = classifyOffMarket([...before, spike, ...after])
    expect([...off]).toEqual([spike.id])
  })

  test('the tip of the tape waits for confirmation, then is decided after maxPendingMs', () => {
    const d = new OffMarketDetector({ maxPendingMs: 60_000 })
    const base = market(20, 100, T0)
    d.push(base, T0 + 20_000)
    const tip = trade(T0 + 21_000, 104, { usd: 50 })
    d.push([tip], T0 + 21_000)
    expect(d.status(tip.id)).toBe('pending')
    d.push([], T0 + 21_000 + 61_000)
    expect(d.status(tip.id)).toBe('off_market') // nobody followed it
  })

  test('repeated trades are ignored', () => {
    const d = new OffMarketDetector()
    const xs = market(10, 100, T0)
    expect(d.push(xs, T0)).toBe(10)
    expect(d.push(xs, T0)).toBe(0)
  })
})

describe('adaptiveThreshold', () => {
  test('quiet market ⇒ the floor; noisy meme ⇒ wider, capped', () => {
    expect(adaptiveThreshold(market(50, 100, T0))).toBe(0.004)
    const noisy = Array.from({ length: 50 }, (_, i) => trade(T0 + i * 1_000, 100 * (i % 2 ? 1.02 : 1), { usd: 50 }))
    const thr = adaptiveThreshold(noisy)
    expect(thr).toBeGreaterThan(0.05 - 1e-9) // 4 × 2 % = 8 % ⇒ capped at 5 %
    expect(thr).toBeLessThanOrEqual(0.05)
  })

  test('too few trades ⇒ floor', () => {
    expect(adaptiveThreshold(market(3, 100, T0))).toBe(0.004)
  })
})
