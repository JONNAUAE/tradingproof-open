import { describe, expect, test } from 'bun:test'
import { visibleRange } from './virtual'
import { bootFailureKey, classifyFailure, clampLabel, readMarketsItems } from './errors'
import { PREF_PREFIX, readPref, writePref } from './prefs'
import { PROJECT_DONATION, donationTargets, isBitcoinAddress, isSolanaAddress, shortAddress } from './donate'

describe('visibleRange', () => {
  test('top of the list', () => {
    expect(visibleRange({ scrollTop: 0, viewportHeight: 440, rowHeight: 44, count: 100, overscan: 4 })).toEqual({
      start: 0, end: 14, offsetTop: 0, totalHeight: 4400,
    })
  })
  test('middle of the list', () => {
    const r = visibleRange({ scrollTop: 880, viewportHeight: 440, rowHeight: 44, count: 100, overscan: 4 })
    expect(r).toEqual({ start: 16, end: 34, offsetTop: 704, totalHeight: 4400 })
  })
  test('clamps overscroll (iOS bounce) and the end', () => {
    expect(visibleRange({ scrollTop: -50, viewportHeight: 440, rowHeight: 44, count: 100, overscan: 0 }).start).toBe(0)
    const end = visibleRange({ scrollTop: 99999, viewportHeight: 440, rowHeight: 44, count: 100, overscan: 2 })
    expect(end.end).toBe(100)
    expect(end.start).toBe(88)
  })
  test('empty and unmeasured', () => {
    expect(visibleRange({ scrollTop: 0, viewportHeight: 400, rowHeight: 44, count: 0 })).toEqual({ start: 0, end: 0, offsetTop: 0, totalHeight: 0 })
    expect(visibleRange({ scrollTop: 0, viewportHeight: 0, rowHeight: 44, count: 100, overscan: 0 }).end).toBe(12)
  })
  test('fewer rows than the viewport', () => {
    expect(visibleRange({ scrollTop: 0, viewportHeight: 800, rowHeight: 44, count: 5 })).toEqual({ start: 0, end: 5, offsetTop: 0, totalHeight: 220 })
  })
})

describe('classifyFailure', () => {
  test('kinds', () => {
    expect(classifyFailure({ status: null, online: false })).toBe('offline')
    expect(classifyFailure({ status: null, online: true })).toBe('unavailable')
    expect(classifyFailure({ status: 429, online: true })).toBe('rateLimited')
    expect(classifyFailure({ status: 503, online: true })).toBe('unavailable')
    expect(classifyFailure({ status: 401, online: true })).toBe('unavailable')
    expect(classifyFailure({ status: 200, online: true })).toBe('badResponse')
  })
  test('rate limiting is recognised by status 429 or by the body code', () => {
    expect(classifyFailure({ status: 503, online: true, code: 'rate_limited' })).toBe('rateLimited')
    expect(classifyFailure({ status: 502, online: true, code: 'upstream_unavailable' })).toBe('unavailable')
  })
  test('response shape: a bad row is dropped, not the whole list', () => {
    const BTC = 'CG_626974636F696E' // "bitcoin"
    const ok = { id: BTC, ticker: 'BTC', name: 'Bitcoin' }
    expect(readMarketsItems({ list: 'top', items: [ok], updatedAt: 1 })).toEqual({ items: [ok], dropped: 0 })
    const mixed = readMarketsItems({ items: [{ id: 1 }, ok, null, { id: 'BTCUSDT', ticker: 'BTC', name: 'not an Open id' }, { ...ok, ticker: 'DUP' }, { id: BTC }] })
    expect(mixed).toEqual({ items: [ok], dropped: 5 })
    expect(readMarketsItems({ items: [] })).toEqual({ items: [], dropped: 0 })
    expect(readMarketsItems({ error: 'x' })).toBeNull()
    expect(readMarketsItems(null)).toBeNull()
  })
})

describe('boot failure text', () => {
  test('blames the key only when the deployment has none', () => {
    expect(bootFailureKey('unavailable', false)).toBe('failedBody')
    expect(bootFailureKey('badResponse', false)).toBe('failedBody')
    expect(bootFailureKey('rateLimited', false)).toBe('failedBodyRateLimited')
    expect(bootFailureKey('offline', false)).toBe('failedBodyOffline')
    expect(bootFailureKey('offline', true)).toBe('failedBodyOffline')
    expect(bootFailureKey('unavailable', true)).toBe('failedBodyNoKey')
    expect(bootFailureKey('rateLimited', true)).toBe('failedBodyNoKey')
  })
})

describe('labels', () => {
  test('clampLabel cuts long tickers with an ellipsis, by code point', () => {
    expect(clampLabel('BONK', 12)).toBe('BONK')
    expect(clampLabel('Q'.repeat(40) + '🚀', 12)).toBe('QQQQQQQQQQQ…')
    expect(clampLabel('🚀'.repeat(20), 5)).toBe('🚀🚀🚀🚀…')
    expect(clampLabel('  spaced  ', 12)).toBe('spaced')
  })
})

describe('prefs', () => {
  function memory() {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
  }
  test('prefix, allow-list and fallback', () => {
    const s = memory()
    writePref('dock_tab', 'pro', s)
    expect(s.m.get(`${PREF_PREFIX}dock_tab`)).toBe('pro')
    expect(readPref('dock_tab', 'code', ['code', 'pro', 'support'] as const, s)).toBe('pro')
    writePref('dock_tab', 'hacked', s)
    expect(readPref('dock_tab', 'code', ['code', 'pro', 'support'] as const, s)).toBe('code')
    expect(readPref('missing', 'code', ['code'] as const, null)).toBe('code')
  })
  test('throwing storage does not throw', () => {
    const bad = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('full') } }
    expect(readPref('x', 'a', ['a', 'b'] as const, bad)).toBe('a')
    expect(() => writePref('x', 'b', bad)).not.toThrow()
  })
})

describe('donation addresses', () => {
  const SOL = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU'
  const BTC = '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy'
  test('the project addresses are valid', () => {
    expect(isSolanaAddress(PROJECT_DONATION.sol)).toBe(true)
    expect(isBitcoinAddress(PROJECT_DONATION.btc)).toBe(true)
  })
  test('empty env ⇒ the project addresses, Solana first', () => {
    const official = [
      { chain: 'sol', address: PROJECT_DONATION.sol, uri: `solana:${PROJECT_DONATION.sol}` },
      { chain: 'btc', address: PROJECT_DONATION.btc, uri: `bitcoin:${PROJECT_DONATION.btc}` },
    ]
    expect(donationTargets(undefined, null)).toEqual(official)
    expect(donationTargets('', '  ')).toEqual(official)
  })
  test('env values replace the project addresses (trimmed)', () => {
    expect(donationTargets(` ${SOL} `, BTC)).toEqual([
      { chain: 'sol', address: SOL, uri: `solana:${SOL}` },
      { chain: 'btc', address: BTC, uri: `bitcoin:${BTC}` },
    ])
  })
  test('a malformed override hides that network instead of falling back', () => {
    expect(donationTargets('not-an-address', '').map((x) => x.chain)).toEqual(['btc'])
    expect(donationTargets('', 'bc1qnope').map((x) => x.chain)).toEqual(['sol'])
    expect(donationTargets('nope', 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx')).toEqual([])
  })
  test('shortAddress', () => {
    expect(shortAddress(SOL)).toBe('7xKX…gAsU')
    expect(shortAddress('abc')).toBe('abc')
  })
})
