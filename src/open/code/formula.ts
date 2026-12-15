// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — formula indicators on top of the TradingProof formula engine
// (packages/indicators/src/formulaEngine.ts). Shared by the MCP server and the code panel.
//
// The engine compiles a formula against an INJECTED registry snapshot and evaluates it with
// an INJECTED indicator calculator. Order flow series are added purely additively, with no
// change to the engine: the snapshot is the public registry PLUS the real order flow
// indicators of packages/indicators/src/orderflow.ts (of_delta, of_cvd, of_volume, of_ratio,
// of_poc, of_value_area, of_stacked_imbalance) and two Open extras computed here (of_trades,
// of_big). The calculator routes those ids to the order flow math over the candle interiors
// (OfCandle aligned 1:1 with the candles) and every other id to the regular engine.
// Missing order flow (a coin without on-chain trades, or data still loading) ⇒ null, never
// an invented number.
// Pure: no React, no network, no storage.
// ═══════════════════════════════════════════════════════════════════
import type { OfCandle, OfEvent, OHLCV } from '@tp/types'
import {
  PUBLIC_REGISTRY,
  calculateIndicator,
  compileFormula,
  defaultIndicatorPane,
  evaluateFormula,
  type CompiledFormula,
  type FormulaErrorInfo,
  type FormulaIndicatorMeta,
  type FormulaNode,
  type FormulaResult,
} from '@tp/indicators'
import {
  ORDERFLOW_INDICATOR_METAS,
  ORDERFLOW_PRICE_PANE_IDS,
  calculateOrderflowIndicator,
  isOrderflowIndicatorId,
} from '../../../packages/indicators/src/orderflow'

// ── Open extras (order flow series the engine does not have) ─────

export const OPEN_OF_EXTRA_METAS: readonly FormulaIndicatorMeta[] = Object.freeze([
  {
    id: 'of_trades',
    name: 'Order Flow Trade Count',
    description: 'Number of on-chain trades inside each candle (order flow)',
    outputs: ['trades'],
    params: [],
  },
  {
    id: 'of_big',
    name: 'Order Flow Large Trades',
    description: 'Large on-chain trades inside each candle: buy and sell US$ and count (order flow bubbles)',
    outputs: ['buy_usd', 'sell_usd', 'count'],
    params: [{ key: 'min_usd', type: 'number', default: 0, min: 0, max: 1_000_000_000 }],
  },
])

const EXTRA_IDS = new Set(OPEN_OF_EXTRA_METAS.map((m) => m.id))

/** Every order flow id a formula may call (real ones + Open extras). */
export const OPEN_OF_IDS: readonly string[] = Object.freeze([
  ...ORDERFLOW_INDICATOR_METAS.map((m) => m.id),
  ...OPEN_OF_EXTRA_METAS.map((m) => m.id),
])

/** True for an order flow series id (needs candle interiors, not just OHLCV). */
export function isOpenOrderflowId(id: string): boolean {
  return isOrderflowIndicatorId(id) || EXTRA_IDS.has(id)
}

/** Registry snapshot used to compile Open formulas: public catalog + order flow. */
export const OPEN_FORMULA_REGISTRY: readonly FormulaIndicatorMeta[] = Object.freeze([
  ...PUBLIC_REGISTRY,
  ...ORDERFLOW_INDICATOR_METAS,
  ...OPEN_OF_EXTRA_METAS,
])

// ── Compile ───────────────────────────────────────────────────────

export interface OpenFormulaError extends FormulaErrorInfo {
  /** 1-based line and column of `position`. */
  line: number
  column: number
  /** One line, ready to show: "Line 2, col 5: Unknown indicator 'rsx'. Did you mean: rsi?" */
  message: string
}

export type OpenCompileResult =
  | { ok: true; formula: CompiledFormula; orderflow: boolean; placement: 'overlay' | 'pane' }
  | { ok: false; error: OpenFormulaError }

/** 1-based line/column of a 0-based char offset. */
export function lineColOf(source: string, position: number): { line: number; column: number } {
  const p = Math.max(0, Math.min(Number.isFinite(position) ? position : 0, source.length))
  let line = 1
  let lastNl = -1
  for (let i = 0; i < p; i++) {
    if (source.charCodeAt(i) === 10) { line++; lastNl = i }
  }
  return { line, column: p - lastNl }
}

function decorateError(source: string, info: FormulaErrorInfo): OpenFormulaError {
  // The engine's hint names the private MCP tool; here the catalog lives in formula_reference.
  const hint = info.hint.replace('Use list_indicators to browse the catalog.', 'See formula_reference for the catalog.')
  const { line, column } = lineColOf(source, info.position)
  const sugg = Array.isArray(info.suggestions) && info.suggestions.length > 0
    ? ` Did you mean: ${info.suggestions.join(', ')}?`
    : ''
  const expected = info.expected && !hint.startsWith('Expected') ? ` Expected ${info.expected}.` : ''
  return { ...info, hint, line, column, message: `Line ${line}, col ${column}: ${hint}${expected}${sugg}` }
}

/** Compiles a formula with the Open registry. Never throws. */
export function compileOpenFormula(source: unknown): OpenCompileResult {
  const src = typeof source === 'string' ? source : ''
  const r = compileFormula(src, OPEN_FORMULA_REGISTRY)
  if (!r.ok) return { ok: false, error: decorateError(src, r.error) }
  const ids = indicatorIdsOf(r.formula)
  return {
    ok: true,
    formula: r.formula,
    orderflow: [...ids].some(isOpenOrderflowId),
    placement: suggestPlacement(r.formula),
  }
}

// ── AST helpers ───────────────────────────────────────────────────

function walk(node: FormulaNode, visit: (n: FormulaNode) => void): void {
  visit(node)
  switch (node.kind) {
    case 'IndicatorCall':
      for (const b of node.baked) if (b.kind === 'param') walk(b.ref, visit)
      return
    case 'OutputAccess': walk(node.call, visit); return
    case 'BinOp': walk(node.left, visit); walk(node.right, visit); return
    case 'UnaryOp': walk(node.operand, visit); return
    case 'FnCall': for (const a of node.args) walk(a, visit); return
    default: return
  }
}

/** Distinct indicator ids a compiled formula calls. */
export function indicatorIdsOf(formula: CompiledFormula): Set<string> {
  const ids = new Set<string>()
  for (const o of formula.outputs) walk(o.ast, (n) => { if (n.kind === 'IndicatorCall') ids.add(n.id) })
  return ids
}

const META_BY_ID = new Map<string, { category?: string }>(
  (OPEN_FORMULA_REGISTRY as ReadonlyArray<FormulaIndicatorMeta & { category?: string }>).map((m) => [m.id, m]),
)
/** Categories whose outputs are signals or scores even though they draw on the price pane. */
const NON_PRICE_CATEGORIES = new Set(['patterns', 'ai', 'divergence'])

function isPriceIndicator(id: string): boolean {
  if (ORDERFLOW_PRICE_PANE_IDS.includes(id)) return true
  if (isOpenOrderflowId(id)) return false
  const category = META_BY_ID.get(id)?.category
  if (category && NON_PRICE_CATEGORIES.has(category)) return false
  return defaultIndicatorPane(id, category) === 0
}

/** Series measured in price units (a distance, not a level): price ± k·atr stays on the price scale. */
const PRICE_DISTANCE_IDS = new Set(['atr', 'stddev', 'true_range'])
const isConst = (n: FormulaNode) => n.kind === 'Literal' || n.kind === 'ParamRef'

function isPriceDistance(node: FormulaNode): boolean {
  if (node.kind === 'IndicatorCall') return PRICE_DISTANCE_IDS.has(node.id)
  if (node.kind === 'OutputAccess') return PRICE_DISTANCE_IDS.has(node.call.id)
  if (node.kind === 'BinOp' && (node.op === '*' || node.op === '/')) {
    return (isPriceDistance(node.left) && isConst(node.right)) || (node.op === '*' && isConst(node.left) && isPriceDistance(node.right))
  }
  return false
}

/** Does this expression stay on the price scale? (conservative: unsure ⇒ false) */
function onPriceScale(node: FormulaNode): boolean {
  switch (node.kind) {
    case 'Source': return node.source !== 'volume'
    case 'IndicatorCall': return isPriceIndicator(node.id)
    case 'OutputAccess': return isPriceIndicator(node.call.id)
    case 'UnaryOp': return false
    case 'BinOp': {
      const l = onPriceScale(node.left), r = onPriceScale(node.right)
      const lit = (n: FormulaNode) => isConst(n) || isPriceDistance(n)
      if (node.op === '+') return (l && r) || (l && lit(node.right)) || (r && lit(node.left))
      if (node.op === '-') return (l && lit(node.right))
      if (node.op === '*') return (l && isConst(node.right)) || (r && isConst(node.left))
      if (node.op === '/') return l && isConst(node.right)
      return false
    }
    case 'FnCall':
      if (node.fn === 'pivothigh' || node.fn === 'pivotlow') return true
      if (node.fn === 'shift' || node.fn === 'highest' || node.fn === 'lowest') return onPriceScale(node.args[0]!)
      if (node.fn === 'min' || node.fn === 'max') return node.args.every((a) => onPriceScale(a) || a.kind === 'Literal')
      return false
    default: return false
  }
}

/** 'overlay' when every output is on the price scale (e.g. ema(21), (high+low)/2), else 'pane'. */
export function suggestPlacement(formula: CompiledFormula): 'overlay' | 'pane' {
  return formula.outputs.every((o) => onPriceScale(o.ast)) ? 'overlay' : 'pane'
}

// ── Evaluate ──────────────────────────────────────────────────────

/** Order flow that goes with the candles (all optional). */
export interface OpenFormulaData {
  /** Candle interiors aligned 1:1 with the candles (null = no order flow in that candle). */
  of?: ReadonlyArray<OfCandle | null | undefined> | null
  /** Order flow events (large trades) for the candle range. */
  events?: ReadonlyArray<OfEvent> | null
  /** Candle timeframe, ms (groups events into candles). */
  tfMs?: number
}

const nulls = (n: number): (number | null)[] => new Array<number | null>(n).fill(null)

/** of_trades / of_big over the aligned data. */
function calculateOpenExtra(
  id: string,
  candles: ReadonlyArray<OHLCV>,
  params: Record<string, unknown>,
  data: OpenFormulaData,
): { id: string; values: Record<string, (number | null)[]> } {
  const n = candles.length
  const of = data.of
  if (id === 'of_trades') {
    const trades = nulls(n)
    if (Array.isArray(of)) for (let i = 0; i < n; i++) { const c = of[i]; if (c && Number.isFinite(c.trades)) trades[i] = c.trades }
    return { id, values: { trades } }
  }
  // of_big: large trades grouped by candle open time. A candle with order flow and no large
  // trade is 0; a candle without order flow is null (unknown, not zero).
  const buy = nulls(n), sell = nulls(n), count = nulls(n)
  const tf = Number(data.tfMs)
  const minUsd = typeof params.min_usd === 'number' && Number.isFinite(params.min_usd) ? params.min_usd : 0
  const known = (i: number) => Array.isArray(of) ? !!of[i] : Array.isArray(data.events)
  for (let i = 0; i < n; i++) if (known(i)) { buy[i] = 0; sell[i] = 0; count[i] = 0 }
  if (Array.isArray(data.events) && tf > 0 && n > 0) {
    const index = new Map<number, number>()
    for (let i = 0; i < n; i++) index.set(candles[i]!.time, i)
    for (const e of data.events) {
      if (!e || e.kind !== 'big_trade' || !Number.isFinite(e.t) || !Number.isFinite(e.usd) || e.usd < minUsd) continue
      const i = index.get(Math.floor(e.t / tf) * tf)
      if (i === undefined || count[i] === null) continue
      count[i] = (count[i] as number) + 1
      if (e.side === 'buy') buy[i] = (buy[i] as number) + e.usd
      else if (e.side === 'sell') sell[i] = (sell[i] as number) + e.usd
    }
  }
  return { id, values: { buy_usd: buy, sell_usd: sell, count } }
}

/** Indicator calculator for the engine: order flow ids → order flow math, the rest → engine. */
export function makeOpenCalculator(data: OpenFormulaData = {}) {
  return (id: string, candles: OHLCV[], params: Record<string, number | boolean | string | undefined>) => {
    if (EXTRA_IDS.has(id)) return calculateOpenExtra(id, candles, params, data)
    if (isOrderflowIndicatorId(id)) {
      const r = calculateOrderflowIndicator(id, candles, params, data.of ?? null)
      return { id, values: r.values as Record<string, (number | null)[]> }
    }
    const r = calculateIndicator(id, candles, params)
    return { id, values: (r?.values ?? {}) as Record<string, (number | null)[]> }
  }
}

/**
 * Evaluates a compiled Open formula over candles (+ optional order flow).
 * Throws FormulaError only on a runtime issue (bad param value); compile errors never get here.
 */
export function evaluateOpenFormula(
  formula: CompiledFormula,
  candles: OHLCV[],
  data: OpenFormulaData = {},
  paramValues?: Record<string, number>,
  id = 'formula',
): FormulaResult {
  return evaluateFormula(formula, candles, {
    calculateIndicator: makeOpenCalculator(data),
    ...(paramValues ? { paramValues } : {}),
    id,
  })
}
