import { describe, expect, test } from 'bun:test'
import { footprintBin, priceDecimals, priceStep } from './bins'
import { defaultBin, buildOfCandles } from '@/server/cg/footprint'
import { ofSpecFor } from './registry'
import { encodeOpenSymbol } from './symbols'
import { cgOrderflowUrl } from '@/lib/orderflow2/session/register'
import { registerOpenAsset } from './registry'
import type { CgTrade } from '@/server/cg/parse'

const PRICES = [98_765.4, 65_000, 3_456.78, 150, 23.4, 1.2345, 0.98, 0.0123, 0.000_49, 0.000_051, 0.000_049, 0.000_024_5, 0.000_003_3]

describe('one footprint step for the chart and the server', () => {
  test('~10 bps of the price on a 1-2-5 step, never below the price tick', () => {
    expect(footprintBin(150)).toBe(0.2)
    expect(footprintBin(65_000)).toBe(100)
    expect(footprintBin(0.000_024_5)).toBe(5e-8)
    expect(footprintBin(null)).toBe(priceStep(priceDecimals(null)))
    for (const p of PRICES) {
      const b = footprintBin(p)
      const m = b / 10 ** Math.floor(Math.log10(b))
      expect([1, 2, 5, 10].some((x) => Math.abs(m - x) < 1e-9)).toBe(true)
      expect(b).toBeGreaterThanOrEqual(priceStep(priceDecimals(p)))
    }
  })

  test('the server default is the same function as the chart spec', () => {
    const id = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: 'BinTestMint1111111111111111111111111111111' })
    for (const p of PRICES) {
      expect(defaultBin(p)).toBe(footprintBin(p))
      expect(ofSpecFor(id, { ticker: 'T', name: 'T', priceUsd: p, liquidityUsd: 1e6, volume24hUsd: 1e6 })!.bin).toBe(footprintBin(p))
    }
  })

  test('server levels sit exactly on the chart grid', () => {
    for (const p of PRICES) {
      const bin = footprintBin(p)
      const trades: CgTrade[] = []
      for (let i = 0; i < 50; i++) {
        const price = p * (1 + (i - 25) * 0.0007)
        trades.push({ id: `t${i}`, pool: 'pool', timeMs: 1_700_000_000_000 + i * 1000, price, qty: 1, usd: price, side: i % 2 ? 'buy' : 'sell' })
      }
      for (const c of buildOfCandles(trades, bin, 1_800_000_000_000)) {
        for (const l of c.levels) {
          const k = l.p / bin
          expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6)
        }
        expect(c.bin).toBe(bin)
      }
    }
  })

  test('the chart asks the server for its own step', () => {
    const id = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: 'BinUrlMint11111111111111111111111111111111' })
    registerOpenAsset({
      id, ticker: 'URL', name: 'Url', network: 'solana', address: 'BinUrlMint11111111111111111111111111111111', coinId: null, image: null,
      priceUsd: 0.000_049, change24hPct: null, volume24hUsd: 1e6, marketCapUsd: null, liquidityUsd: 1e6, rank: null, hasOrderFlow: true,
    })
    const url = cgOrderflowUrl(id, 1, 2)
    expect(url).toContain(`symbol=${id}`)
    expect(url).toContain('from=1&to=2')
    expect(new URL(url, 'http://x').searchParams.get('bin')).toBe(String(footprintBin(0.000_049)))
    // A symbol without an order flow spec sends no step (the server picks it).
    expect(cgOrderflowUrl('BTCUSDT', 1, 2)).not.toContain('bin=')
  })
})
