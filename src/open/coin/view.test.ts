import { describe, expect, test } from 'bun:test'
import en from './messages.en.json'
import es from './messages.es.json'
import { circulatingShare, coinIdForAsset, errorCause, formatCompactAmount, relativeAgo, retryAfterSeconds, shortDate } from './view'

const NOW = Date.parse('2026-12-15T07:00:00Z')

describe('relativeAgo', () => {
  test('coarse units in both languages', () => {
    expect(relativeAgo(NOW - 10_000, NOW, 'en')).toBe('now')
    expect(relativeAgo(NOW - 5 * 60_000, NOW, 'en')).toBe('5 min. ago')
    expect(relativeAgo(NOW - 5 * 60_000, NOW, 'es')).toBe('hace 5 min')
    expect(relativeAgo(NOW - 3 * 3_600_000, NOW, 'es')).toBe('hace 3 h')
    expect(relativeAgo(NOW - 2 * 86_400_000, NOW, 'es')).toBe('anteayer')
    expect(relativeAgo(NOW - 9 * 86_400_000, NOW, 'en')).toBe('9 days ago')
    expect(relativeAgo(null, NOW, 'en')).toBe('—')
  })
  test('a timestamp from the future reads as now', () => {
    expect(relativeAgo(NOW + 60_000, NOW, 'en')).toBe('now')
  })
})

describe('formatting', () => {
  test('shortDate in UTC', () => {
    expect(shortDate(Date.parse('2025-01-19T23:30:00Z'), 'en')).toBe('19 Jan 2025')
    expect(shortDate(Date.parse('2025-01-19T23:30:00Z'), 'es')).toBe('19 ene 2025')
    expect(shortDate(null, 'es')).toBe('—')
  })
  test('formatCompactAmount', () => {
    expect(formatCompactAmount(19_876_543, 'en')).toBe('19.9M')
    expect(formatCompactAmount(21_000_000, 'es')).toBe('21,0M')
    expect(formatCompactAmount(465_210_000, 'en')).toBe('465M')
    expect(formatCompactAmount(999_600, 'en')).toBe('1.00M')
    expect(formatCompactAmount(512.4, 'en')).toBe('512')
    expect(formatCompactAmount(null, 'en')).toBe('—')
  })
  test('circulatingShare prefers max supply, then total', () => {
    expect(circulatingShare(10, 20, 40)).toBe(50)
    expect(circulatingShare(10, null, 40)).toBe(25)
    expect(circulatingShare(10, null, null)).toBeNull()
    expect(circulatingShare(50, 40, null)).toBe(100)
  })
})

describe('coinIdForAsset', () => {
  test('wrapped chart tokens map to the native coin', () => {
    expect(coinIdForAsset('solana', 'So11111111111111111111111111111111111111112', 'wrapped-solana')).toBe('solana')
    expect(coinIdForAsset('base', '0xCBB7C0000AB88B473B1F5AFD9EF808440EED33BF', 'coinbase-wrapped-btc')).toBe('bitcoin')
    expect(coinIdForAsset('eth', '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', 'weth')).toBe('ethereum')
  })
  test('other tokens keep their own id (or none)', () => {
    expect(coinIdForAsset('solana', 'MemeMint111', 'some-meme')).toBe('some-meme')
    expect(coinIdForAsset('solana', 'MemeMint111', null)).toBeNull()
    expect(coinIdForAsset(null, null, 'ripple')).toBe('ripple')
  })
})

describe('errors', () => {
  test('errorCause', () => {
    expect(errorCause(null, null)).toBe('network')
    expect(errorCause(429, 'rate_limited')).toBe('rate_limited')
    expect(errorCause(404, 'not_found')).toBe('not_found')
    expect(errorCause(400, 'invalid_params')).toBe('unsupported')
    expect(errorCause(502, 'upstream_unavailable')).toBe('upstream')
  })
  test('retryAfterSeconds', () => {
    expect(retryAfterSeconds('20', 5_000)).toBe(20)
    expect(retryAfterSeconds(null, 4_200)).toBe(5)
    expect(retryAfterSeconds('soon', undefined)).toBeNull()
  })
})

function keys(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object') return [prefix]
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
}

describe('openCoin messages', () => {
  test('ES and EN have the same keys', () => {
    expect(keys(es).sort()).toEqual(keys(en).sort())
  })
  test('every error cause has a message', () => {
    for (const m of [en, es]) {
      for (const c of ['rate_limited', 'not_found', 'unsupported', 'upstream', 'network']) {
        expect(typeof (m.errors as Record<string, string>)[c]).toBe('string')
      }
    }
  })
  test('no forbidden product wording', () => {
    const text = JSON.stringify([en, es]).toLowerCase()
    for (const bad of ['trading platform', 'broker', 'investment advice']) expect(text).not.toContain(bad)
  })
})
