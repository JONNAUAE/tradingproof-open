import { describe, expect, test } from 'bun:test'
import en from './messages.en.json'
import es from './messages.es.json'
import { FORMULA_EXAMPLES } from './reference'
import type { FormulaErrorCode } from '@tp/indicators'

function keys(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object') return [prefix]
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
}

describe('openCode messages', () => {
  test('ES and EN have the same keys', () => {
    expect(keys(es).sort()).toEqual(keys(en).sort())
  })
  test('one localized title per formula example', () => {
    for (const m of [en, es]) expect(Object.keys(m.openCode.examples).length).toBe(FORMULA_EXAMPLES.length)
  })
  test('every engine error code has a localized message', () => {
    const codes: FormulaErrorCode[] = [
      'E_EMPTY', 'E_TOO_LONG', 'E_PARSE', 'E_UNKNOWN_IDENTIFIER', 'E_UNKNOWN_INDICATOR', 'E_CUSTOM_IN_FORMULA',
      'E_UNKNOWN_OUTPUT', 'E_UNKNOWN_PARAM_KEY', 'E_BAD_ARG', 'E_SOURCE_ARG_UNSUPPORTED', 'E_SHIFT_NEGATIVE',
      'E_PARAM_CONFLICT', 'E_TOO_MANY_NODES', 'E_TOO_DEEP', 'E_TOO_MANY_CALLS', 'E_TOO_MANY_PARAMS', 'E_MISSING_OUTPUT',
      'E_BAD_PARAM_VALUE', 'E_OUTPUT_NAME_INVALID', 'E_MIXED_OUTPUTS', 'E_DUPLICATE_OUTPUT', 'E_TOO_MANY_OUTPUTS',
    ]
    for (const m of [en, es]) for (const c of codes) expect(typeof (m.openCode.errors as Record<string, string>)[c]).toBe('string')
  })

  test('no forbidden product wording', () => {
    const text = JSON.stringify([en, es]).toLowerCase()
    for (const bad of ['trading platform', 'broker', 'investment advice', 'execute trades']) expect(text).not.toContain(bad)
  })
})
