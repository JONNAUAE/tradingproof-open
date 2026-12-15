import { describe, expect, test } from 'bun:test'
import en from './messages.en.json'
import es from './messages.es.json'

function keys(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object') return [prefix]
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
}

describe('openShell messages', () => {
  test('ES and EN have the same keys', () => {
    expect(keys(es).sort()).toEqual(keys(en).sort())
  })
  test('same placeholders in both languages', () => {
    const get = (o: unknown, path: string) => path.split('.').reduce<unknown>((acc, k) => (acc as Record<string, unknown>)[k], o) as string
    for (const k of keys(en)) expect(placeholders(get(es, k))).toEqual(placeholders(get(en, k)))
  })
  test('no empty strings and no forbidden product wording', () => {
    const all = [...keys(en).map((k) => [k, en] as const), ...keys(es).map((k) => [k, es] as const)]
    const forbidden = /trading platform|plataforma de trading|broker|investment advice|execute trades|guaranteed|garantizad/i
    for (const [k, src] of all) {
      const v = k.split('.').reduce<unknown>((acc, p) => (acc as Record<string, unknown>)[p], src) as string
      expect(v.trim().length).toBeGreaterThan(0)
      expect(forbidden.test(v)).toBe(false)
    }
  })
})
