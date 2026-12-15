import { describe, expect, test } from 'bun:test'
import {
  cleanIndicatorName,
  decodeIndicator,
  encodeIndicator,
  extractIndicatorToken,
  indicatorLink,
  INDICATOR_NAME_MAX,
  normalizeColor,
  sanitizeIndicator,
} from './indicatorLink'

const IND = { name: 'Delta ratio ñ ✓', formula: 'a = of_delta();\nb = rsi(14) - 50', color: '#8b79d4', placement: 'pane' as const }

describe('indicator link', () => {
  test('round-trips through base64url (unicode, newlines)', () => {
    const token = encodeIndicator(IND)
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(decodeIndicator(token)).toEqual({ ...IND, color: '#8B79D4' })
  })

  test('link shape and token extraction from what a user may paste', () => {
    const link = indicatorLink('https://open.example.app/', IND)
    expect(link.startsWith('https://open.example.app/?ind=')).toBe(true)
    const token = encodeIndicator(IND)
    expect(extractIndicatorToken(link)).toBe(token)
    expect(extractIndicatorToken(`https://x.app/?lang=en&ind=${token}#c`)).toBe(token)
    expect(extractIndicatorToken(`?ind=${token}`)).toBe(token)
    expect(extractIndicatorToken(`  ${token}  `)).toBe(token)
    expect(extractIndicatorToken('not a token!')).toBeNull()
    expect(extractIndicatorToken(undefined)).toBeNull()
  })

  test('rejects garbage tokens', () => {
    expect(decodeIndicator('')).toBeNull()
    expect(decodeIndicator('###')).toBeNull()
    expect(decodeIndicator('e30')).toBeNull() // "{}"
    expect(decodeIndicator('a'.repeat(5000))).toBeNull()
    expect(decodeIndicator(btoa('{"name":"x","formula":""}').replace(/=+$/, ''))).toBeNull()
  })

  test('sanitizes untrusted fields', () => {
    const s = sanitizeIndicator({ name: '  a\u0000b \n c ' + 'x'.repeat(100), formula: 'close\r\n+1', color: 'red', placement: 'weird' })
    expect(s).not.toBeNull()
    expect(s!.name.length).toBeLessThanOrEqual(INDICATOR_NAME_MAX)
    expect(s!.name.startsWith('a b c')).toBe(true)
    expect(s!.formula).toBe('close\n+1')
    expect(s!.color).toBe('#8B79D4')
    expect(s!.placement).toBe('pane')
    expect(sanitizeIndicator({ name: 'x', formula: 'c'.repeat(2001) })).toBeNull()
    expect(sanitizeIndicator(null)).toBeNull()
  })

  test('colours', () => {
    expect(normalizeColor('#abc')).toBe('#AABBCC')
    expect(normalizeColor('#79c0ff')).toBe('#79C0FF')
    expect(normalizeColor('rgb(1,2,3)')).toBeNull()
  })

  test('encode refuses an invalid indicator', () => {
    expect(() => encodeIndicator({ name: '', formula: 'close', color: '#fff', placement: 'pane' })).toThrow()
  })
})

describe('indicator names (untrusted: MCP arguments and shared links)', () => {
  test('zero-width characters and bidi overrides are removed', () => {
    expect(cleanIndicatorName('Del​ta‌ ‍ratio﻿')).toBe('Delta ratio')
    expect(cleanIndicatorName('‮evil‬ name')).toBe('evil name')
    expect(cleanIndicatorName('a⁦b⁩c ؜‎‏d')).toBe('abc d')
    expect(cleanIndicatorName('­soft⁠')).toBe('soft')
    expect(cleanIndicatorName('​‮​')).toBe('')
  })
  test('the same cleaning applies to a decoded link', () => {
    expect(sanitizeIndicator({ name: '‮gnp.exe​', formula: 'close' })?.name).toBe('gnp.exe')
    expect(sanitizeIndicator({ name: '​​', formula: 'close' })).toBeNull()
  })
  test('the length cap never splits an emoji', () => {
    const out = cleanIndicatorName('x'.repeat(INDICATOR_NAME_MAX - 1) + '\u{1F680}\u{1F680}')
    expect(Array.from(out).length).toBe(INDICATOR_NAME_MAX)
    expect(out.endsWith('\u{1F680}')).toBe(true)
  })
  test('ordinary text, accents and symbols stay', () => {
    expect(cleanIndicatorName('  Delta ratio ñ ✓  ')).toBe('Delta ratio ñ ✓')
  })
})
