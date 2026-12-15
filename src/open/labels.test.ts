import { beforeAll, describe, expect, test } from 'bun:test'
import { openImageFor, openNetworkName, openSymbolLabel } from './labels'
import { hasCoinLogo } from '@/lib/coinMeta'
import { encodeOpenSymbol } from './symbols'
import { installOpenRegistry, registerOpenAsset, OPEN_TEST_ASSET } from './registry'

const WBTC = encodeOpenSymbol({ kind: 'onchain', network: 'eth', address: '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599' })
const XRP = encodeOpenSymbol({ kind: 'coin', coinId: 'ripple' })
const UNKNOWN = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: '5yC9BM8KUsJTPbWPLfA2N8qH1s9V8DQ3Vcw1G6Jdpump' })

beforeAll(() => {
  installOpenRegistry()
  registerOpenAsset(OPEN_TEST_ASSET)
})

describe('Open chart labels', () => {
  test('a registered asset reads as its ticker, in any case', () => {
    expect(openSymbolLabel(OPEN_TEST_ASSET.id)).toBe('BONK')
    expect(openSymbolLabel(OPEN_TEST_ASSET.id.toLowerCase())).toBe('BONK')
  })

  test('an unregistered asset never shows the hex id', () => {
    const label = openSymbolLabel(UNKNOWN)!
    expect(label.startsWith('OC_')).toBe(false)
    expect(label.length).toBeLessThanOrEqual(12)
  })

  test('a non-Open symbol is left to the chart', () => {
    expect(openSymbolLabel('BTCUSDT')).toBeNull()
    expect(openNetworkName('BTCUSDT')).toBeNull()
  })

  test('icons: the registered image (https only); Open ids never ask for a self-hosted logo', () => {
    registerOpenAsset({ ...OPEN_TEST_ASSET, image: 'https://coin-images.example/bonk.png' })
    expect(openImageFor(OPEN_TEST_ASSET.id)).toBe('https://coin-images.example/bonk.png')
    registerOpenAsset({ ...OPEN_TEST_ASSET, image: 'javascript:alert(1)' })
    expect(openImageFor(OPEN_TEST_ASSET.id)).toBeNull()
    expect(openImageFor(UNKNOWN)).toBeNull()
    expect(openImageFor('BTCUSDT')).toBeNull()
    const btc = encodeOpenSymbol({ kind: 'onchain', network: 'eth', address: '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599' })
    registerOpenAsset({ ...OPEN_TEST_ASSET, id: btc, ticker: 'BTC', image: null })
    expect(hasCoinLogo(btc)).toBe(false)
    expect(hasCoinLogo('BTCUSDT')).toBe(true)
  })

  test('the venue follows the token network; a coin has none', () => {
    expect(openNetworkName(OPEN_TEST_ASSET.id)).toBe('Solana')
    expect(openNetworkName(WBTC)).toBe('Ethereum')
    expect(openNetworkName(encodeOpenSymbol({ kind: 'onchain', network: 'bsc', address: '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c' }))).toBe('BNB Chain')
    expect(openNetworkName(encodeOpenSymbol({ kind: 'onchain', network: 'newchain', address: '0xabc' }))).toBe('newchain')
    expect(openNetworkName(XRP)).toBeNull()
  })
})
