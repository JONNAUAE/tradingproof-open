import { describe, expect, test } from 'bun:test'
import { getSymbolMeta, hasOrderFlow, ofCgSpecFor, cgPairSymbolMeta } from '@tp/types'
import { usesBinanceFallback } from '@/lib/marketDataRouting'
import { encodeOpenSymbol } from './symbols'
import {
  bigTradeUsdFor,
  fallbackTicker,
  footprintBin,
  niceStep,
  ofSpecFor,
  priceDecimals,
  priceStep,
  registerOpenAsset,
  symbolMetaFor,
  TICKER_MAX,
} from './registry'
import type { MarketItem } from './contracts'

const OC = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: 'So11111111111111111111111111111111111111112' })
const CG = encodeOpenSymbol({ kind: 'coin', coinId: 'bitcoin' })

function item(over: Partial<MarketItem>): MarketItem {
  return {
    id: OC, ticker: 'TEST', name: 'Test token', network: 'solana', address: 'x', coinId: null, image: null,
    priceUsd: 1, change24hPct: null, volume24hUsd: null, marketCapUsd: null, liquidityUsd: null, rank: null,
    hasOrderFlow: true, ...over,
  }
}

describe('sizing rules', () => {
  test('price decimals keep ~5 significant digits within 2…12', () => {
    expect(priceDecimals(65_000)).toBe(2)
    expect(priceDecimals(150)).toBe(2)
    expect(priceDecimals(1.23)).toBe(4)
    expect(priceDecimals(0.0000245)).toBe(9)
    expect(priceDecimals(1e-12)).toBe(12)
    expect(priceDecimals(null)).toBe(6)
    expect(priceDecimals(-1)).toBe(6)
  })

  test('price step is 10^-decimals without float noise', () => {
    expect(priceStep(2)).toBe(0.01)
    expect(priceStep(9)).toBe(0.000000001)
  })

  test('nice step rounds up to 1/2/5 × 10^k', () => {
    expect(niceStep(0.15)).toBe(0.2)
    expect(niceStep(0.3)).toBe(0.5)
    expect(niceStep(7)).toBe(10)
    expect(niceStep(1)).toBe(1)
  })

  test('footprint row ≈ 10 bps, a multiple of the tick', () => {
    expect(footprintBin(150)).toBe(0.2)
    expect(footprintBin(65_000)).toBe(100)
    const bin = footprintBin(0.0000245)
    const tick = priceStep(priceDecimals(0.0000245))
    expect(bin).toBeGreaterThanOrEqual(tick)
    expect(Math.abs(Math.round(bin / tick) - bin / tick)).toBeLessThan(1e-6)
  })

  test('big trade threshold follows liquidity, then volume, clamped', () => {
    expect(bigTradeUsdFor(20_000_000, null)).toBe(10_000)
    expect(bigTradeUsdFor(100_000, null)).toBe(250)
    expect(bigTradeUsdFor(1e12, null)).toBe(100_000)
    expect(bigTradeUsdFor(null, 10_000_000)).toBe(2_000)
    expect(bigTradeUsdFor(null, null)).toBe(5_000)
  })

  test('fallback label is never the hex id', () => {
    expect(fallbackTicker(OC)).toBe('So11…1112')
    expect(fallbackTicker(CG)).toBe('BITCOIN')
  })
})

describe('meta and spec', () => {
  test('meta shows the ticker and CoinGecko attribution', () => {
    const m = symbolMetaFor(OC, item({ ticker: 'wif', priceUsd: 2.5 }))
    expect(m.display).toBe('WIF')
    expect(m.source).toBe('coingecko')
    expect(m.quotePrecision).toBe(4)
    expect(m.attribution).toBe('Data by CoinGecko API')
  })

  test('a very long ticker or name is cut with an ellipsis everywhere the chart shows it', () => {
    const m = symbolMetaFor(OC, item({ ticker: 'q'.repeat(40) + '🚀', name: 'N'.repeat(300), priceUsd: 1 }))
    expect(Array.from(m.display).length).toBeLessThanOrEqual(TICKER_MAX)
    expect(m.display.endsWith('…')).toBe(true)
    expect(m.providerSymbol).toBe(`${m.display}/USD`)
    expect(Array.from(m.name ?? '').length).toBeLessThanOrEqual(48)
    expect(ofSpecFor(OC, item({ ticker: 'x', name: 'N'.repeat(300), priceUsd: 1 }))!.name.en.length).toBeLessThanOrEqual(48)
  })

  test('on-chain ids get a tape-only spec, coins none', () => {
    const s = ofSpecFor(OC, item({ priceUsd: 150, liquidityUsd: 20_000_000 }))
    expect(s).not.toBeNull()
    expect(s!.wallUsd).toBe(0)
    expect(s!.bin).toBe(0.2)
    expect(s!.bigTradeUsd).toBe(10_000)
    expect(ofSpecFor(CG, null)).toBeNull()
  })
})

describe('registration drives the chart lookups', () => {
  test('a registered on-chain token is a tape-only CoinGecko pair with order flow', () => {
    registerOpenAsset(item({ ticker: 'BONK', priceUsd: 0.0000245, liquidityUsd: 8_000_000 }))
    expect(getSymbolMeta(OC)?.display).toBe('BONK')
    expect(getSymbolMeta(OC.toLowerCase())?.display).toBe('BONK')
    expect(cgPairSymbolMeta(OC)).not.toBeNull()
    expect(ofCgSpecFor(OC)?.wallUsd).toBe(0)
    expect(hasOrderFlow(OC)).toBe(true)
    expect(usesBinanceFallback(OC)).toBe(false)
  })

  test('a coin id is candles only', () => {
    registerOpenAsset(item({ id: CG, ticker: 'BTC', network: null, address: null, coinId: 'bitcoin', hasOrderFlow: false, priceUsd: 65_000 }))
    expect(getSymbolMeta(CG)?.display).toBe('BTC')
    expect(ofCgSpecFor(CG)).toBeNull()
    expect(hasOrderFlow(CG)).toBe(false)
    expect(usesBinanceFallback(CG)).toBe(false)
  })

  test('unknown ids are left to the static tables', () => {
    expect(getSymbolMeta('BTCUSDT')?.source).toBe('binance')
    expect(getSymbolMeta('OC_ZZ')).toBeNull()
  })
})
