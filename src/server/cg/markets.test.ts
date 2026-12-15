import { describe, expect, test } from 'bun:test'
import { decodeOpenSymbol } from '@/open/symbols'
import {
  coinCandidates, isExcludedTrendingToken, pickCandidate, poolsToItems, readCoinMarkets, readMultiLiquidity,
  nativeCoinFor, readNetworks, readPoolsPage, readTokenAsset, topList, trendingList,
} from './markets'
import { fakeClient } from './testkit'

const WSOL = 'So11111111111111111111111111111111111111112'

function pool(base: string, quote: string, liq: number, vol: number, change = 5) {
  return {
    attributes: {
      base_token_price_usd: '2', quote_token_price_usd: '150', reserve_in_usd: String(liq), market_cap_usd: null, fdv_usd: '1000000',
      price_change_percentage: { h24: String(change) }, volume_usd: { h24: String(vol) },
    },
    relationships: { base_token: { data: { id: `solana_${base}` } }, quote_token: { data: { id: `solana_${quote}` } } },
  }
}
const tok = (address: string, symbol: string) => ({ attributes: { address, symbol, name: `${symbol} name`, image_url: 'missing.png', coingecko_coin_id: null } })

describe('trending pools ⇒ items', () => {
  test('unique tokens, quote fallback, stables / wSOL out, sums volume and liquidity', () => {
    const page = readPoolsPage({
      data: [pool('MEME1', WSOL, 100, 10), pool(WSOL, 'MEME2', 50, 5), pool('MEME1', 'USDCmint', 300, 20, 7), pool('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', WSOL, 999, 1)],
      included: [tok('MEME1', 'M1'), tok('MEME2', 'M2'), tok(WSOL, 'SOL')],
    }, 'solana')
    const items = poolsToItems([page], 'solana', 100, isExcludedTrendingToken)
    expect(items.map((i) => i.ticker)).toEqual(['M1', 'M2'])
    const m1 = items[0]
    expect([m1.volume24hUsd, m1.liquidityUsd, m1.change24hPct, m1.rank, m1.hasOrderFlow, m1.image]).toEqual([30, 400, 7, 1, true, null])
    expect(items[1].priceUsd).toBe(150) // MEME2 was the quote side
    expect(decodeOpenSymbol(m1.id)).toEqual({ kind: 'onchain', network: 'solana', address: 'MEME1' })
  })

  test('trendingList walks the feeds until 100 tokens', async () => {
    const pageOf = (p: number) => ({ data: Array.from({ length: 20 }, (_, i) => pool(`T${p}_${i}`, WSOL, 10, 1)), included: [] })
    const client = fakeClient([[/trending_pools\?.*page=(\d)/, (path: string) => pageOf(Number(/page=(\d)/.exec(path)![1]))]])
    const items = await trendingList(client)
    expect(items.length).toBe(100)
    expect(client.calls.length).toBe(5)
  })
})

describe('top 100 mapping', () => {
  test('candidates: overrides, XRP stays a coin, known networks only', () => {
    const nets = readNetworks([{ data: [{ id: 'eth', attributes: { coingecko_asset_platform_id: 'ethereum' } }] }])
    expect(coinCandidates('ripple', {}, nets)).toEqual([])
    expect(coinCandidates('bitcoin', {}, nets)[0].network).toBe('base')
    expect(coinCandidates('pepe', { ethereum: '0xABC', 'some-chain': 'x' }, nets)).toEqual([{ network: 'eth', address: '0xabc' }])
  })

  test('pick the most liquid candidate above the floor', () => {
    const liq = new Map([['eth|a', 5_000_000], ['base|b', 9_000_000], ['bsc|c', 10]])
    const pick = pickCandidate([{ network: 'eth', address: 'a' }, { network: 'base', address: 'b' }, { network: 'bsc', address: 'c' }], (n, a) => liq.get(`${n}|${a}`))
    expect(pick).toEqual({ network: 'base', address: 'b', liquidityUsd: 9_000_000 })
    expect(pickCandidate([{ network: 'bsc', address: 'c' }], (n, a) => liq.get(`${n}|${a}`))).toBeNull()
  })

  test('readMultiLiquidity lower-cases EVM addresses', () => {
    expect([...readMultiLiquidity({ data: [{ attributes: { address: '0xAbC', total_reserve_in_usd: '12.5' } }] })]).toEqual([['0xabc', 12.5]])
  })

  test('topList: BTC → BTC/USDT pair of the on-chain wrapped token, XRP → CG_ coin', async () => {
    const client = fakeClient([
      ['/coins/markets', [
        { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', image: 'i', current_price: 90_000, market_cap: 1, market_cap_rank: 1, total_volume: 2, price_change_percentage_24h: 1 },
        { id: 'ripple', symbol: 'xrp', name: 'XRP', image: 'j', current_price: 2, market_cap: 1, market_cap_rank: 4, total_volume: 2, price_change_percentage_24h: -1 },
      ]],
      ['/coins/list', []],
      ['/networks?page=', { data: [] }],
      [/\/networks\/base\/tokens\/multi/, { data: [{ attributes: { address: '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf', total_reserve_in_usd: '50000000' } }] }],
      [/\/networks\/eth\/tokens\/multi/, { data: [] }],
    ])
    const [btc, xrp] = await topList(client)
    expect(decodeOpenSymbol(btc.id)).toEqual({ kind: 'onchain', network: 'base', address: '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf', quote: 'USDT' })
    expect([btc.ticker, btc.baseTicker, btc.quote, btc.hasOrderFlow, btc.coinId]).toEqual(['BTC/USDT', 'BTC', 'USDT', true, 'bitcoin'])
    expect(decodeOpenSymbol(xrp.id)).toEqual({ kind: 'coin', coinId: 'ripple' })
    expect([xrp.ticker, xrp.quote]).toEqual(['XRP', undefined])
    expect(xrp.hasOrderFlow).toBe(false)
  })
})

describe('readers', () => {
  test('readCoinMarkets skips rows without id', () => {
    expect(readCoinMarkets([{ id: 'a', symbol: 'a', name: 'A' }, { symbol: 'x' }]).length).toBe(1)
  })

  test('readTokenAsset', () => {
    const item = readTokenAsset({
      data: { attributes: { name: 'Meme', symbol: 'mm', price_usd: '0.1', total_reserve_in_usd: '5', volume_usd: { h24: '7' }, fdv_usd: '9', image_url: 'https://x/y.png', coingecko_coin_id: 'meme' } },
      included: [{ attributes: { price_change_percentage: { h24: '-3.5' } } }],
    }, 'solana', 'MEME1')!
    expect([item.ticker, item.priceUsd, item.change24hPct, item.liquidityUsd, item.marketCapUsd, item.coinId]).toEqual(['MM', 0.1, -3.5, 5, 9, 'meme'])
  })
})

describe("wrapped tokens read as their coin", () => {
  test("WBTC on Ethereum maps to bitcoin; an unknown token maps to nothing", () => {
    expect(nativeCoinFor("eth", "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599")).toBe("bitcoin")
    expect(nativeCoinFor("solana", "So11111111111111111111111111111111111111112")).toBe("solana")
    expect(nativeCoinFor("eth", "0x0000000000000000000000000000000000000001")).toBeNull()
  })
  test("readTokenAsset labels WBTC as BTC with the bitcoin coin id", () => {
    const body = { data: { attributes: { symbol: "WBTC", name: "Wrapped BTC", coingecko_coin_id: "wrapped-bitcoin", price_usd: "44000" } } }
    const item = readTokenAsset(body, "eth", "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599")
    expect(item?.ticker).toBe("BTC")
    expect(item?.name).toBe("Bitcoin")
    expect(item?.coinId).toBe("bitcoin")
  })
})
