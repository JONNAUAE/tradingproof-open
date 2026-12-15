import { describe, expect, test } from 'bun:test'
import type { MarketItem } from '../contracts'
import { encodeOpenSymbol, pairQuoteOf } from '../symbols'
import { applyQuote, itemWithQuote, nextVolumeSort, pairState, sortByVolume } from './logic'

const ADDR = '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599'
const mk = (ticker: string, volume: number | null, quote?: 'USDT' | 'USDC'): MarketItem => ({
  id: quote ? encodeOpenSymbol({ kind: 'onchain', network: 'eth', address: ADDR, quote }) : encodeOpenSymbol({ kind: 'coin', coinId: ticker.toLowerCase() }),
  ticker: quote ? `${ticker}/${quote}` : ticker, name: ticker, network: quote ? 'eth' : null, address: quote ? ADDR : null,
  coinId: ticker.toLowerCase(), image: null, priceUsd: 1, change24hPct: 0, volume24hUsd: volume, marketCapUsd: null,
  liquidityUsd: null, rank: null, hasOrderFlow: !!quote, ...(quote ? { quote, baseTicker: ticker } : {}),
})

describe('sortByVolume', () => {
  const rows = [mk('A', 5), mk('B', null), mk('C', 50), mk('D', 5), mk('E', 1)]
  test('most traded first, ties keep the list order, no volume last', () => {
    expect(sortByVolume(rows, 'desc').map((r) => r.ticker)).toEqual(['C', 'A', 'D', 'E', 'B'])
  })
  test('least traded first, no volume still last', () => {
    expect(sortByVolume(rows, 'asc').map((r) => r.ticker)).toEqual(['E', 'A', 'D', 'C', 'B'])
  })
  test('rank keeps the order and never mutates', () => {
    const copy = rows.slice()
    expect(sortByVolume(rows, 'rank')).toEqual(rows)
    sortByVolume(rows, 'desc')
    expect(rows).toEqual(copy)
  })
  test('the control cycles', () => {
    expect([nextVolumeSort('rank'), nextVolumeSort('desc'), nextVolumeSort('asc')]).toEqual(['desc', 'asc', 'rank'])
  })
})

describe('quotes', () => {
  test('pairs switch to USDC and back; non-pairs stay', () => {
    const btc = mk('BTC', 1, 'USDT')
    const xrp = mk('XRP', 1)
    const [b, x] = applyQuote([btc, xrp], 'USDC')
    expect([b.ticker, pairQuoteOf(b.id), b.coinId]).toEqual(['BTC/USDC', 'USDC', 'btc'])
    expect(x).toBe(xrp)
    expect(itemWithQuote(b, 'USDT').id).toBe(btc.id)
  })
  test('a stablecoin is never paired with itself', () => {
    const usdt = mk('USDT', 1, 'USDC')
    expect(itemWithQuote(usdt, 'USDT')).toBe(usdt)
    expect(itemWithQuote(mk('USDC', 1, 'USDT'), 'USDC').ticker).toBe('USDC/USDT')
  })
  test('pair buttons: loading, both, one missing ⇒ fallback', () => {
    const id = mk('BTC', 1, 'USDC').id
    expect(pairState(id, null)?.available).toEqual({ USDT: null, USDC: null })
    const pool = { address: '0x1', name: 'WBTC / USDT 0.3%', liquidityUsd: 1, volume24hUsd: 1 }
    const s = pairState(id, { USDT: [pool], USDC: [] })
    expect(s).toEqual({ quote: 'USDC', available: { USDT: true, USDC: false }, fallback: 'USDT' })
    expect(pairState(id, { USDT: [], USDC: [] })?.fallback).toBeNull()
    expect(pairState(mk('XRP', 1).id, null)).toBeNull()
  })
})
