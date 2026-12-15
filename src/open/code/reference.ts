// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — reference of the formula language (MCP `formula_reference` + code panel)
// Written for a language model: short, exact, with examples that compile (guarded by tests).
// ═══════════════════════════════════════════════════════════════════
import {
  FORMULA_MAX_DEPTH,
  FORMULA_MAX_INDICATOR_CALLS,
  FORMULA_MAX_LENGTH,
  FORMULA_MAX_NODES,
  FORMULA_MAX_OUTPUTS,
  FORMULA_MAX_PARAMS,
  FORMULA_MAX_WINDOW,
  FORMULA_SOURCES,
  PUBLIC_REGISTRY,
} from '@tp/indicators'
import { OPEN_FORMULA_REGISTRY, OPEN_OF_IDS } from './formula'

export interface FormulaExample {
  title: string
  formula: string
  placement: 'overlay' | 'pane'
}

/** Examples shown to the model and in the panel. Every one compiles (formula.test.ts). */
export const FORMULA_EXAMPLES: readonly FormulaExample[] = Object.freeze([
  { title: 'Order flow delta as a share of volume (-1..1)', formula: 'of_delta() / max(of_volume().buy + of_volume().sell, 1)', placement: 'pane' },
  { title: 'Session CVD minus its 3-candle average (flow momentum)', formula: 'of_cvd() - (shift(of_cvd(), 1) + shift(of_cvd(), 2) + shift(of_cvd(), 3)) / 3', placement: 'pane' },
  { title: 'Buy/sell pressure ratio above 1.5 (1 = yes)', formula: 'of_ratio() > 1.5', placement: 'pane' },
  { title: 'Distance of the close from the session POC, %', formula: '(close - of_poc().session_poc) / of_poc().session_poc * 100', placement: 'pane' },
  { title: 'Session value area as two lines', formula: 'vah = of_value_area().session_vah; val = of_value_area().session_val', placement: 'overlay' },
  { title: 'Large-trade imbalance in US$', formula: 'of_big().buy_usd - of_big().sell_usd', placement: 'pane' },
  { title: 'Bullish delta divergence: new 20-candle high with negative delta', formula: '(high >= highest(high, 20)) and (of_delta() < 0)', placement: 'pane' },
  { title: 'RSI centred on zero', formula: 'rsi(14) - 50', placement: 'pane' },
  { title: 'EMA ribbon (fast/slow)', formula: 'fast = ema(param("fast", 9)); slow = ema(param("slow", 21))', placement: 'overlay' },
  { title: 'Keltner-style band from ATR', formula: 'mid = ema(20); upper = ema(20) + atr(14) * 2; lower = ema(20) - atr(14) * 2', placement: 'overlay' },
  { title: 'MACD histogram turning up', formula: 'crossover(macd(12, 26, 9).histogram, 0)', placement: 'pane' },
  { title: 'Volume spike vs 20-candle average', formula: 'volume / volume_ma(20)', placement: 'pane' },
])

export interface IndicatorCatalogEntry {
  id: string
  name: string
  /** Output names (read with `.name`; without it, the default output is used). */
  outputs: string[]
  /** Numeric params in positional order, `key=default`. */
  params: string[]
}

function catalogOf(list: ReadonlyArray<{ id: string; name: string; outputs: string[]; params: ReadonlyArray<{ key: string; type: string; default: unknown }> }>): IndicatorCatalogEntry[] {
  return list.map((m) => ({
    id: m.id,
    name: m.name,
    outputs: m.outputs.slice(),
    params: m.params.filter((p) => p.type === 'number').map((p) => `${p.key}=${String(p.default)}`),
  }))
}

/** The full reference object returned by the MCP tool (≈ 14 KB of JSON). */
export function buildFormulaReference() {
  const of = OPEN_FORMULA_REGISTRY.filter((m) => OPEN_OF_IDS.includes(m.id))
  return {
    language: 'TradingProof formula language (data, never code: allowlisted parser, no loops, no lookahead)',
    syntax: {
      program: 'A single expression (one series named `value`) OR up to ' + FORMULA_MAX_OUTPUTS + ' named outputs `name = expr; name2 = expr`. Every statement must be named when there is more than one.',
      sources: [...FORMULA_SOURCES],
      arithmetic: '+ - * / %  (division or modulo by 0 gives null)',
      comparison: '> < >= <= == !=  (1 or 0; null if an operand is null)',
      logical: 'and or not  (null counts as false; result 1 or 0)',
      indicatorCall: 'id(positional numeric params in catalog order) or id(key=value). Read another output with a dot: macd(12,26,9).signal. An optional leading `close` source arg is accepted: ema(close, 21). Other source args are not supported.',
      params: 'param("name", default) declares a user-editable number, usable as a value, a window or an indicator param. Max ' + FORMULA_MAX_PARAMS + '.',
      nulls: 'Warm-up bars and missing data are null and propagate through arithmetic. The chart draws a gap there.',
    },
    functions: {
      'shift(x, n)': 'x n candles ago (n >= 0 only: no lookahead)',
      'highest(x, n) / lowest(x, n)': 'highest / lowest of x over the last n candles (incl. current)',
      'crossover(a, b) / crossunder(a, b)': '1 on the candle where a crosses above / below b, else 0',
      'abs(x) sqrt(x) log(x) pow(x, y)': 'math (invalid input ⇒ null)',
      'min(a, b, ...) max(a, b, ...)': '2 to 8 args, candle by candle',
      'pivothigh(left, right) / pivotlow(left, right)': 'confirmed swing pivot price, reported `right` candles after the pivot (no lookahead)',
    },
    windowsAndLimits: {
      maxWindow: FORMULA_MAX_WINDOW,
      maxLength: FORMULA_MAX_LENGTH,
      maxNodes: FORMULA_MAX_NODES,
      maxDepth: FORMULA_MAX_DEPTH,
      maxIndicatorCalls: FORMULA_MAX_INDICATOR_CALLS,
      maxOutputs: FORMULA_MAX_OUTPUTS,
      note: 'Order flow series count as indicator calls; repeated identical calls are computed once.',
    },
    orderflow: {
      what: 'Real order flow built from on-chain trades of ALL pools of the token (CoinGecko), with off-market prints filtered. Only assets with the OF badge (ids starting OC_) have it; elsewhere these series are null.',
      series: catalogOf(of as never).map((e) => ({ ...e, description: of.find((m) => m.id === e.id)?.description ?? '' })),
      notes: [
        'Volumes in of_volume/of_delta are in token units; of_big is in US$.',
        'of_cvd resets at 00:00 UTC on intraday timeframes (its select param `anchor` keeps the default).',
        'of_poc/of_value_area return prices (lower edge of the price row): draw them as overlay.',
        'The estimated volume indicators `delta_volume` and `cvd` of the catalog are computed from the candle shape, not from trades. Prefer of_delta / of_cvd.',
      ],
    },
    placement: "'overlay' draws on the price pane (use it only for price-scale series), 'pane' in its own pane below.",
    examples: FORMULA_EXAMPLES,
    indicators: catalogOf(PUBLIC_REGISTRY as never),
  }
}
