import { describe, expect, test } from 'bun:test'
import type { MarketItem } from '../contracts'
import { isSearchable, marketsUrl, normalizeQuery, rankLocalMatches, uniqueById } from './search'

function item(id: string, ticker: string, name: string, address: string | null = null): MarketItem {
  return {
    id, ticker, name, network: address ? 'solana' : null, address, coinId: null, image: null,
    priceUsd: 1, change24hPct: 0, volume24hUsd: 0, marketCapUsd: null, liquidityUsd: null, rank: null, hasOrderFlow: !!address,
  }
}

const ROWS = [
  item('a', 'BONKER', 'Bonker Inu'),
  item('b', 'WIF', 'dogwifhat', 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'),
  item('c', 'BONK', 'Bonk'),
  item('d', 'MEW', 'cat in a dogs world'),
  item('e', 'XBONK', 'Extra'),
  item('f', 'DOG', 'Dog Bonk Club'),
]

describe('normalizeQuery / isSearchable', () => {
  test('cleans the input', () => {
    expect(normalizeQuery('  $wif  ')).toBe('wif')
    expect(normalizeQuery('dog   wif  hat')).toBe('dog wif hat')
    expect(normalizeQuery('x'.repeat(100)).length).toBe(64)
  })
  test('minimum length', () => {
    expect(isSearchable('b')).toBe(false)
    expect(isSearchable(' $b ')).toBe(false)
    expect(isSearchable('bo')).toBe(true)
  })
})

describe('marketsUrl', () => {
  test('lists and encoded search', () => {
    expect(marketsUrl('trending')).toBe('/api/open/markets?list=trending')
    expect(marketsUrl('top')).toBe('/api/open/markets?list=top')
    expect(marketsUrl('search', ' $dog wif&x ')).toBe('/api/open/markets?list=search&q=dog%20wif%26x')
  })
})

describe('rankLocalMatches', () => {
  test('exact ticker, then prefix, then name, then contains', () => {
    expect(rankLocalMatches(ROWS, 'bonk').map((r) => r.id)).toEqual(['c', 'a', 'e', 'f'])
  })
  test('matches a pasted address exactly', () => {
    expect(rankLocalMatches(ROWS, 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm').map((r) => r.id)).toEqual(['b'])
  })
  test('name words and case-insensitivity', () => {
    expect(rankLocalMatches(ROWS, 'DOGS').map((r) => r.id)).toEqual(['d'])
  })
  test('limit, empty query and duplicates', () => {
    expect(rankLocalMatches(ROWS, 'bonk', 2).length).toBe(2)
    expect(rankLocalMatches(ROWS, '  ')).toEqual([])
    expect(rankLocalMatches([...ROWS, ROWS[2]], 'bonk').length).toBe(4)
  })
})

describe('uniqueById', () => {
  test('first occurrence wins', () => {
    const other = item('c', 'BONK2', 'dup')
    const out = uniqueById(ROWS.slice(0, 3), [other, ROWS[3]])
    expect(out.map((r) => r.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(out[2].ticker).toBe('BONK')
  })
})
