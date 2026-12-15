import { describe, expect, test } from 'bun:test'
import type { OfCandle, OfEvent, OHLCV } from '@tp/types'
import { compileOpenFormula, evaluateOpenFormula, lineColOf, OPEN_FORMULA_REGISTRY } from './formula'
import { FORMULA_EXAMPLES, buildFormulaReference } from './reference'

// Synthetic data only (no real market data in the repo).
const TF = 60_000
const T0 = Date.UTC(2026, 0, 5, 0, 0)

function candles(n: number): OHLCV[] {
  const out: OHLCV[] = []
  let p = 100
  for (let i = 0; i < n; i++) {
    const o = p
    p = p + Math.sin(i / 3) * 2
    out.push({ time: T0 + i * TF, open: o, high: Math.max(o, p) + 1, low: Math.min(o, p) - 1, close: p, volume: 10 + i })
  }
  return out
}

function interiors(cs: OHLCV[]): OfCandle[] {
  return cs.map((c, i) => ({
    t: c.time, tfMs: TF, bin: 1, o: c.open, h: c.high, l: c.low, c: c.close,
    levels: [{ p: Math.floor(c.low), buy: 3 + i, sell: 2 }, { p: Math.floor(c.low) + 1, buy: 1, sell: 4 }],
    buy: 4 + i, sell: 6, delta: i - 2, trades: 5 + i, poc: Math.floor(c.low), live: false,
  }))
}

describe('compileOpenFormula', () => {
  test('every reference example compiles', () => {
    for (const ex of FORMULA_EXAMPLES) {
      const r = compileOpenFormula(ex.formula)
      if (!r.ok) throw new Error(`${ex.formula} → ${r.error.message}`)
      expect(r.ok).toBe(true)
    }
  })

  test('placement suggestion matches the examples', () => {
    for (const ex of FORMULA_EXAMPLES) {
      const r = compileOpenFormula(ex.formula)
      if (r.ok) expect(`${ex.formula} → ${r.placement}`).toBe(`${ex.formula} → ${ex.placement}`)
    }
  })

  test('flags order flow formulas', () => {
    const a = compileOpenFormula('of_delta()')
    const b = compileOpenFormula('rsi(14)')
    expect(a.ok && a.orderflow).toBe(true)
    expect(b.ok && b.orderflow).toBe(false)
  })

  test('unknown indicator: code, position, line/col and suggestions', () => {
    const src = 'a = close;\nb = rsx(14)'
    const r = compileOpenFormula(src)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.error.code).toBe('E_UNKNOWN_INDICATOR')
    expect(r.error.position).toBe(src.indexOf('rsx'))
    expect(r.error.line).toBe(2)
    expect(r.error.column).toBe(5)
    expect(r.error.message).toContain('Line 2, col 5')
    expect(r.error.message).toContain('formula_reference')
  })

  test('bare order flow name suggests the call', () => {
    const r = compileOpenFormula('of_delta + 1')
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error.code).toBe('E_UNKNOWN_IDENTIFIER')
      expect(r.error.suggestions).toContain('of_delta')
    }
  })

  test('empty, too long, negative shift', () => {
    const e = compileOpenFormula('   ')
    expect(!e.ok && e.error.code).toBe('E_EMPTY')
    const l = compileOpenFormula('1+'.repeat(1001) + '1')
    expect(!l.ok && l.error.code).toBe('E_TOO_LONG')
    const s = compileOpenFormula('shift(close, -1)')
    expect(!s.ok && s.error.code).toBe('E_SHIFT_NEGATIVE')
  })

  test('non-string input never throws', () => {
    expect(compileOpenFormula(undefined).ok).toBe(false)
    expect(compileOpenFormula(42 as unknown).ok).toBe(false)
  })

  test('lineColOf', () => {
    expect(lineColOf('abc', 0)).toEqual({ line: 1, column: 1 })
    expect(lineColOf('ab\ncd', 3)).toEqual({ line: 2, column: 1 })
    expect(lineColOf('ab\ncd', 99)).toEqual({ line: 2, column: 3 })
  })
})

describe('evaluateOpenFormula', () => {
  const cs = candles(40)
  const of = interiors(cs)

  test('of_delta and of_trades read the aligned interiors', () => {
    const r = compileOpenFormula('d = of_delta(); n = of_trades()')
    if (!r.ok) throw new Error(r.error.message)
    const out = evaluateOpenFormula(r.formula, cs, { of, tfMs: TF })
    expect(out.values.d![0]).toBe(4 - 6)
    expect(out.values.d![10]).toBe(14 - 6)
    expect(out.values.n![3]).toBe(8)
  })

  test('without order flow the series is null, never invented', () => {
    const r = compileOpenFormula('of_delta() + close')
    if (!r.ok) throw new Error(r.error.message)
    const out = evaluateOpenFormula(r.formula, cs, {})
    expect(out.values.value!.every((v) => v === null)).toBe(true)
  })

  test('of_big groups large trades by candle and filters by min_usd', () => {
    const events: OfEvent[] = [
      { kind: 'big_trade', t: T0 + 5 * TF + 1000, price: 100, side: 'buy', qty: 1, usd: 5000, basis: 'tape' },
      { kind: 'big_trade', t: T0 + 5 * TF + 2000, price: 100, side: 'sell', qty: 1, usd: 2000, basis: 'tape' },
      { kind: 'big_trade', t: T0 + 6 * TF, price: 100, side: 'buy', qty: 1, usd: 100, basis: 'tape' },
    ]
    const r = compileOpenFormula('b = of_big().buy_usd; s = of_big().sell_usd; n = of_big(min_usd=1000).count')
    if (!r.ok) throw new Error(r.error.message)
    const out = evaluateOpenFormula(r.formula, cs, { of, events, tfMs: TF })
    expect(out.values.b![5]).toBe(5000)
    expect(out.values.s![5]).toBe(2000)
    expect(out.values.n![5]).toBe(2)
    expect(out.values.n![6]).toBe(0)
    expect(out.values.b![6]).toBe(100)
    expect(out.values.b![4]).toBe(0)
  })

  test('regular indicators still go through the engine', () => {
    const r = compileOpenFormula('rsi(14) - 50')
    if (!r.ok) throw new Error(r.error.message)
    const out = evaluateOpenFormula(r.formula, cs)
    expect(out.values.value![0]).toBeNull()
    const last = out.values.value![39]
    expect(typeof last).toBe('number')
    expect(Math.abs(last as number)).toBeLessThanOrEqual(50)
  })
})

describe('reference', () => {
  test('lists the order flow series and the catalog', () => {
    const ref = buildFormulaReference()
    const ids = ref.orderflow.series.map((s) => s.id)
    expect(ids).toContain('of_delta')
    expect(ids).toContain('of_cvd')
    expect(ids).toContain('of_big')
    expect(ref.indicators.length).toBeGreaterThan(100)
    expect(JSON.stringify(ref).length).toBeLessThan(40_000)
    expect(OPEN_FORMULA_REGISTRY.length).toBe(ref.indicators.length + ids.length)
  })
})
