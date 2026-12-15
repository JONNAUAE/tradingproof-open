// Pairs: pool selection per stablecoin, trade filter, buy/sell side, pair ids. Synthetic data only.
import { describe, expect, test } from 'bun:test'
import { decodeOpenSymbol, encodeOpenSymbol, pairLabel, pairQuoteOf, withPairQuote } from '@/open/symbols'
import { pairName, pairTrades, quoteOfSymbol, readPairPools } from './pairs'
import { parseTrades } from './parse'
import { asPairItem } from './markets'
import type { MarketItem } from '@/open/contracts'

const TOKEN = '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599' // WBTC (eth)
const USDT = '0xdac17f958d2ee523a2206206994597c13d831ec7'
const USDC = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'
const WETH = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2'

const pool = (address: string, name: string, base: string, quote: string, liq: number) => ({
  id: `eth_${address}`,
  attributes: { address, name, reserve_in_usd: String(liq), volume_usd: { h24: String(liq / 10) } },
  relationships: { base_token: { data: { id: `eth_${base}` } }, quote_token: { data: { id: `eth_${quote}` } } },
})
const tok = (address: string, symbol: string) => ({ id: `eth_${address}`, type: 'token', attributes: { address, symbol } })

const POOLS_BODY = {
  data: [
    pool('0xp1', 'WBTC / WETH 0.05%', TOKEN, WETH, 9_000_000),
    pool('0xp2', 'WBTC / USDT 0.3%', TOKEN, USDT, 2_000_000),
    pool('0xP3', 'USDT / WBTC 0.05%', USDT, TOKEN, 5_000_000),
    pool('0xp4', 'WBTC / USDC 0.3%', TOKEN.toUpperCase().replace('0X', '0x'), USDC, 3_000_000),
  ],
  included: [tok(TOKEN, 'WBTC'), tok(USDT, 'USDT'), tok(USDC, 'USDC'), tok(WETH, 'WETH')],
}

describe('pair ids', () => {
  test('old ids stay valid and mean every pool', () => {
    const id = encodeOpenSymbol({ kind: 'onchain', network: 'eth', address: TOKEN })
    expect(decodeOpenSymbol(id)).toEqual({ kind: 'onchain', network: 'eth', address: TOKEN })
    expect(pairQuoteOf(id)).toBeNull()
  })
  test('pair ids round-trip in any letter case', () => {
    const id = encodeOpenSymbol({ kind: 'onchain', network: 'eth', address: TOKEN, quote: 'USDT' })
    expect(decodeOpenSymbol(id.toLowerCase())).toEqual({ kind: 'onchain', network: 'eth', address: TOKEN, quote: 'USDT' })
    expect(id).toMatch(/^OC_[0-9A-F]+$/)
  })
  test('withPairQuote swaps USDT ⇄ USDC and back to all pools', () => {
    const usdt = encodeOpenSymbol({ kind: 'onchain', network: 'eth', address: TOKEN, quote: 'USDT' })
    const usdc = withPairQuote(usdt, 'USDC')
    expect(pairQuoteOf(usdc)).toBe('USDC')
    expect(withPairQuote(usdc, 'USDT')).toBe(usdt)
    expect(withPairQuote(usdc, null)).toBe(encodeOpenSymbol({ kind: 'onchain', network: 'eth', address: TOKEN }))
    const coin = encodeOpenSymbol({ kind: 'coin', coinId: 'ripple' })
    expect(withPairQuote(coin, 'USDC')).toBe(coin)
  })
  test('an unknown quote is not an id', () => {
    const hex = Buffer.from(`eth|${TOKEN}|DAI`).toString('hex').toUpperCase()
    expect(decodeOpenSymbol(`OC_${hex}`)).toBeNull()
  })
  test('labels', () => {
    expect(pairLabel('BTC', 'USDT')).toBe('BTC/USDT')
    expect(pairLabel('BTC/USDT', 'USDC')).toBe('BTC/USDC')
    expect(pairLabel('BTC/USDC', null)).toBe('BTC')
  })
})

describe('readPairPools', () => {
  test('keeps the pools whose other side is each stablecoin, most liquid first', () => {
    const r = readPairPools(POOLS_BODY, TOKEN)
    expect(r.tokenSymbol).toBe('WBTC')
    expect(r.pools.USDT.map((p) => p.name)).toEqual(['USDT / WBTC 0.05%', 'WBTC / USDT 0.3%'])
    expect(r.pools.USDC.map((p) => p.address)).toEqual(['0xp4'])
    expect(pairName(r.tokenSymbol, 'USDT')).toBe('WBTC/USDT')
  })
  test('no stablecoin pool ⇒ empty pair', () => {
    const r = readPairPools({ data: [POOLS_BODY.data[0]], included: POOLS_BODY.included }, TOKEN)
    expect(r.pools).toEqual({ USDT: [], USDC: [] })
  })
  test('stablecoin symbols', () => {
    expect(quoteOfSymbol('USDT0')).toBe('USDT')
    expect(quoteOfSymbol('USDC.e')).toBe('USDC')
    expect(quoteOfSymbol('USDbC')).toBe('USDC')
    expect(quoteOfSymbol('DAI')).toBeNull()
    expect(quoteOfSymbol(null)).toBeNull()
  })
})

describe('pair trades', () => {
  const trade = (id: string, poolAddr: string, from: string, to: string, fromAmt: string, toAmt: string, usd: string) => ({
    id, attributes: {
      tx_hash: `0xtx${id}`, block_timestamp: '2026-12-15T06:00:00Z', pool_address: poolAddr,
      from_token_address: from, to_token_address: to, from_token_amount: fromAmt, to_token_amount: toAmt, volume_in_usd: usd,
    },
  })
  const body = {
    data: [
      trade('a', '0xp2', USDT, TOKEN, '100000', '1', '100000'), // USDT in, WBTC out ⇒ buy
      trade('b', '0xp3', TOKEN, USDT, '0.5', '50000', '50000'), // WBTC in, USDT out ⇒ sell
      trade('c', '0xp1', WETH, TOKEN, '30', '1', '100000'), // WETH pool: not in the USDT pair
      trade('d', '0xp4', USDC, TOKEN, '20000', '0.2', '20000'), // USDC pool
    ],
  }
  const { trades } = parseTrades(body, TOKEN)
  const pp = readPairPools(POOLS_BODY, TOKEN).pools

  test('buy = the stablecoin goes in and the coin comes out; sell = the other way round', () => {
    const usdt = pairTrades(trades, pp.USDT)
    expect(usdt.map((t) => [t.id, t.side])).toEqual([['a', 'buy'], ['b', 'sell']])
  })
  test('USDC pair keeps only USDC pools (pool address case does not matter)', () => {
    expect(pairTrades(trades, pp.USDC).map((t) => t.id)).toEqual(['d'])
  })
  test('a pair with no pool has no trades', () => {
    expect(pairTrades(trades, [])).toEqual([])
  })
  test('3-token pool: only the swaps against the stablecoin count', () => {
    const tri = readPairPools({
      data: [pool('0xp5', 'USDT / WBTC / WETH', USDT, TOKEN, 1_000_000)], included: POOLS_BODY.included,
    }, TOKEN).pools.USDT
    const t3 = parseTrades({
      data: [
        trade('e', '0xp5', WETH, TOKEN, '30', '1', '100000'), // WETH → WBTC: not the USDT pair
        trade('f', '0xp5', TOKEN, USDT, '1', '100000', '100000'), // WBTC → USDT: sell of the pair
      ],
    }, TOKEN).trades
    expect(pairTrades(t3, tri).map((t) => [t.id, t.side])).toEqual([['f', 'sell']])
  })
})

describe('asPairItem', () => {
  const item: MarketItem = {
    id: encodeOpenSymbol({ kind: 'onchain', network: 'eth', address: TOKEN }), ticker: 'WBTC', name: 'Wrapped BTC',
    network: 'eth', address: TOKEN, coinId: 'wrapped-bitcoin', image: null, priceUsd: 100_000, change24hPct: 1,
    volume24hUsd: 9e9, marketCapUsd: 1e10, liquidityUsd: 9e9, rank: null, hasOrderFlow: true,
  }
  test('pair id, label, coinId kept, pair liquidity and volume', () => {
    const pp = readPairPools(POOLS_BODY, TOKEN).pools
    const p = asPairItem(item, 'USDC', pp)
    expect(pairQuoteOf(p.id)).toBe('USDC')
    expect(p.ticker).toBe('WBTC/USDC')
    expect(p.coinId).toBe('wrapped-bitcoin')
    expect(p.liquidityUsd).toBe(3_000_000)
    expect(p.hasOrderFlow).toBe(true)
    expect(asPairItem(item, 'USDT', { USDT: [], USDC: [] }).hasOrderFlow).toBe(false)
  })
})
