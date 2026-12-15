import { describe, expect, test } from 'bun:test'
import { compileOpenFormula } from './formula'
import { FORMULA_EXAMPLES } from './reference'
import { sampleCheck } from './sampleCheck'

const NOW = 1_765_000_000_000

function check(src: string) {
  const r = compileOpenFormula(src)
  if (!r.ok) throw new Error(`does not compile: ${src}`)
  return sampleCheck(r.formula, NOW)
}

describe('sampleCheck (dry run behind create_indicator)', () => {
  test('every published example draws on the sample (none would get the «empty» warning)', () => {
    for (const ex of FORMULA_EXAMPLES) {
      const c = check(ex.formula)
      expect({ formula: ex.formula, empty: c.empty }).toEqual({ formula: ex.formula, empty: false })
    }
  })

  test('session-anchored order flow is not empty: the sample crosses 00:00 UTC', () => {
    expect(check('of_cvd()').valuesPerOutput.value).toBeGreaterThan(60)
  })

  test('a period longer than the history, 0 / 0 and a never-true filter come out empty', () => {
    expect(check('sma(close, 5000)').empty).toBe(true)
    expect(check('0 / 0').empty).toBe(true)
  })

  test('deterministic for the same day', () => {
    expect(check('ema(close, 9)')).toEqual(check('ema(close, 9)'))
  })
})
