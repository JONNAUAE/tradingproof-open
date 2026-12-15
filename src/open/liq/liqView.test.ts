import { describe, expect, test } from 'bun:test'
import type { LiqHeatmapResponse, MarketItem } from '@/open/contracts'
import { LIQ_LEVELS, LIQ_MIN_SHARE, LIQ_RAMP, cellAt, covers, formatPrice, heatmapUrl, levelOf, liqAssetForSymbol, rampRgba, requestWindow, scaleMax } from './liqView'

function item(ticker: string, coinId: string | null, network: string | null = null): MarketItem {
  return {
    id: 'X', ticker, name: ticker, network, address: network ? 'addr' : null, coinId, image: null, priceUsd: null,
    change24hPct: null, volume24hUsd: null, marketCapUsd: null, liquidityUsd: null, rank: null, hasOrderFlow: false,
  }
}

describe('liqAssetForSymbol', () => {
  test('maps the coins and their wrapped versions', () => {
    expect(liqAssetForSymbol(item('BTC', 'bitcoin'))).toBe('BTC')
    expect(liqAssetForSymbol(item('cbBTC', null, 'base'))).toBe('BTC')
    expect(liqAssetForSymbol(item('WBTC', 'wrapped-bitcoin', 'eth'))).toBe('BTC')
    expect(liqAssetForSymbol(item('WETH', null, 'arbitrum'))).toBe('ETH')
    expect(liqAssetForSymbol(item('wSOL', null, 'solana'))).toBe('SOL')
    expect(liqAssetForSymbol(item('WBNB', null, 'bsc'))).toBe('BNB')
    expect(liqAssetForSymbol(item('XRP', 'ripple'))).toBe('XRP')
  })
  test('nothing for other assets, null, or a lookalike token with its own coin id', () => {
    expect(liqAssetForSymbol(null)).toBeNull()
    expect(liqAssetForSymbol(item('BONK', 'bonk', 'solana'))).toBeNull()
    expect(liqAssetForSymbol(item('BTC', 'some-meme-btc', 'solana'))).toBeNull()
  })
})

describe('ramp', () => {
  test('one hue, lightness monotone: rising in dark, falling in light', () => {
    const lum = (hex: string) => {
      const n = parseInt(hex.slice(1), 16)
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const d = LIQ_RAMP.dark.map(lum)
    const l = LIQ_RAMP.light.map(lum)
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThan(d[i - 1])
    for (let i = 1; i < l.length; i++) expect(l[i]).toBeLessThan(l[i - 1])
  })
  test('never the champagne colour', () => {
    for (const s of [...LIQ_RAMP.dark, ...LIQ_RAMP.light]) expect(s.toUpperCase()).not.toBe('#C9A66B')
  })
  test('rgba ends and alpha cap', () => {
    expect(rampRgba(0, 'dark')).toBe('rgba(42,35,80,0.060)')
    expect(rampRgba(1, 'dark')).toBe('rgba(220,212,250,0.550)')
    expect(rampRgba(2, 'light')).toBe('rgba(69,48,158,0.550)')
  })
})

describe('levels', () => {
  test('scaleMax is the 99th percentile of non-zero cells', () => {
    const cells = [Array.from({ length: 100 }, (_, i) => i + 1), [0, 0, 1e9]]
    expect(scaleMax(cells)).toBe(100)
    expect(scaleMax([[0, 0]])).toBe(0)
  })
  test('levelOf: -1 for empty or under the paint floor, top step at/over max, monotone', () => {
    expect(levelOf(0, 10)).toBe(-1)
    expect(levelOf(5, 0)).toBe(-1)
    expect(levelOf(10 * LIQ_MIN_SHARE * 0.9, 10)).toBe(-1)
    expect(levelOf(10 * LIQ_MIN_SHARE, 10)).toBe(0)
    expect(levelOf(10, 10)).toBe(LIQ_LEVELS - 1)
    expect(levelOf(1e9, 10)).toBe(LIQ_LEVELS - 1)
    let prev = -1
    for (let v = 0.1; v <= 10; v += 0.1) {
      const l = levelOf(v, 10)
      expect(l).toBeGreaterThanOrEqual(prev)
      prev = l
    }
  })
})

describe('requestWindow', () => {
  const H = 3_600_000
  test('covers the visible range with slack and is stable under small pans', () => {
    const a = requestWindow(100 * H, 200 * H, H)
    expect(covers(a, 100 * H, 200 * H)).toBe(true)
    const b = requestWindow(100 * H + 60_000, 200 * H + 60_000, H)
    expect(b).toEqual(a)
    expect(a.from % (32 * H)).toBe(0)
  })
  test('never wider than 30 days', () => {
    const w = requestWindow(0, 60 * 86_400_000, H)
    expect(w.to - w.from).toBeLessThanOrEqual(30 * 86_400_000)
  })
  test('url', () => {
    expect(heatmapUrl('BTC', H, { from: 1, to: 2 })).toBe(`/api/open/liq-heatmap?asset=BTC&tf=${H}&from=1&to=2`)
  })
})

describe('cellAt', () => {
  const data = {
    times: [0, 10, 20], prices: [100, 101, 102], bucketUsd: 1,
    cells: [[0, 5, 0], [1, 2, 3], [0, 0, 9]],
  } as unknown as LiqHeatmapResponse
  test('finds the value and the row mid price', () => {
    expect(cellAt(data, 12, 102.5)).toEqual({ usd: 3, price: 102.5 })
    expect(cellAt(data, 0, 101.2)).toEqual({ usd: 5, price: 101.5 })
  })
  test('null outside the grid or on an empty cell', () => {
    expect(cellAt(data, -1, 101)).toBeNull()
    expect(cellAt(data, 35, 101)).toBeNull()
    expect(cellAt(data, 5, 99)).toBeNull()
    expect(cellAt(data, 5, 100.5)).toBeNull()
  })
})

describe('formatPrice', () => {
  test('decimals follow the size', () => {
    expect(formatPrice(46850.4, 'en')).toBe('$46,850')
    expect(formatPrice(57.019, 'en')).toBe('$57.02')
    expect(formatPrice(0.76611, 'en')).toBe('$0.7661')
  })
})
