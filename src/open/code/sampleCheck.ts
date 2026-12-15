// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — dry run of a compiled formula on SYNTHETIC sample data (pure, no network).
// `create_indicator` uses it so a formula that compiles but draws nothing (a period longer than any
// history, 0 / 0, a condition that never holds…) is not reported as a plain "valid": the tool still
// answers valid:true — the formula is correct and may draw on a longer or different history — but adds
// a warning. The sample is the first synthetic trending token: 1-minute candles with order flow.
// ═══════════════════════════════════════════════════════════════════
import type { CompiledFormula } from '@tp/indicators'
import type { OfCandle, OHLCV } from '@tp/types'
import { candlesBody, marketsBody, orderflowBody } from '../fixtures/synthetic'
import { evaluateOpenFormula } from './formula'

export const SAMPLE_CANDLES = 300
const MINUTE = 60_000
const DAY = 86_400_000
/**
 * The sample ends at 02:00 UTC of the previous day, so its 300 minutes cross 00:00 UTC: session-anchored
 * series (of_cvd, session POC / value area) start at a session boundary and are not empty by construction.
 */
const SAMPLE_END_AFTER_MIDNIGHT_MS = 2 * 60 * MINUTE

export interface SampleCheck {
  candles: number
  /** Finite values per output over the sample. */
  valuesPerOutput: Record<string, number>
  /** Every output came out empty (no finite value). */
  empty: boolean
}

/** Runs the formula on the sample. Throws the engine's FormulaError on a runtime problem (bad parameter value). */
export function sampleCheck(formula: CompiledFormula, nowMs: number): SampleCheck {
  const now = Math.floor(nowMs / DAY) * DAY - DAY + SAMPLE_END_AFTER_MIDNIGHT_MS
  const id = marketsBody('trending', null, now).items[0]?.id
  const page = id ? candlesBody(id, '1m', { limit: SAMPLE_CANDLES }, now) : null
  const candles = (page?.candles ?? []) as OHLCV[]
  const valuesPerOutput: Record<string, number> = {}
  if (!id || candles.length === 0) {
    for (const name of formula.outputNames) valuesPerOutput[name] = 0
    return { candles: 0, valuesPerOutput, empty: true }
  }
  const flow = orderflowBody(id, candles[0]!.time, now, now)
  const byTime = new Map<number, OfCandle>()
  for (const c of flow?.candles ?? []) byTime.set(c.t, c)
  const of = candles.map((c) => byTime.get(Math.floor(c.time / MINUTE) * MINUTE) ?? null)
  const out = evaluateOpenFormula(formula, candles, { of, events: flow?.events ?? [], tfMs: MINUTE })
  let total = 0
  for (const name of formula.outputNames) {
    const series = out.values[name] ?? []
    let n = 0
    for (const v of series) if (typeof v === 'number' && Number.isFinite(v)) n++
    valuesPerOutput[name] = n
    total += n
  }
  return { candles: candles.length, valuesPerOutput, empty: total === 0 }
}
