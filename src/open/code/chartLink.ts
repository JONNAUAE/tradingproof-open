// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — formula indicators → the TradingProof chart (no chart file changes)
//
// How the copied chart draws them: packages/indicators `registerCustomIndicators` puts a
// `custom:<id>` meta in the registry and a compute in the map that calculateIndicator's
// default case reads; TradingChart computes every instance of `chartStore.activeIndicators`
// with it and draws the outputs with the generic renderer (overlay or sub-pane, colour, width).
// Each Open formula is registered as kind 'code' with OUR synchronous series provider: the
// chart hands it the candles, we evaluate the formula with the Open registry (public catalog +
// order flow, ./formula.ts) and return one series per output. That is what lets a formula use
// order flow, which the chart's own formula path (compiled against PUBLIC_REGISTRY only) cannot.
//
// Order flow: while a visible formula uses of_* series and the chart shows an on-chain asset,
// we hold a lease on the SHARED order flow session of the chart (lib/orderflow2/pool via
// acquireChartOfSession — the same session the footprint uses, so no extra network) and read
// its candle interiors and events. When the session changes we ask the chart to recompute,
// at most once every OF_RECOMPUTE_MS.
// Browser only (imports the chart store).
// ═══════════════════════════════════════════════════════════════════
import type { OfCandle, OfEvent, OHLCV } from '@tp/types'
import { TF_MS } from '@tp/types'
import {
  customIndicatorId,
  registerCustomIndicators,
  unregisterCustomIndicator,
  type CompiledFormula,
  type CustomCodeSeriesProvider,
} from '@tp/indicators'
import { useChartStore, type ActiveIndicator } from '@/stores/chartStore'
import { freeSubPane } from '@/lib/customIndicatorLive'
import { acquireChartOfSession } from '@/lib/orderflow2/replayCursor'
import { subscribeOrderFlowEngine } from '@/lib/orderflow2/engine'
import { ensureOrderFlowEngine } from '@/lib/orderflow2/session/load'
import type { OfSessionLease } from '@/lib/orderflow2/pool'
import { isOnchainSymbol } from '../symbols'
import { compileOpenFormula, evaluateOpenFormula, type OpenFormulaData } from './formula'
import type { SavedFormulaIndicator } from './store'

export const OPEN_INSTANCE_PREFIX = 'tpopen_'
/** Candles of order flow read per compute (the most recent). */
export const OF_MAX_CANDLES = 2000
/** Recompute brake when the order flow session changes. */
export const OF_RECOMPUTE_MS = 1500

export const instanceIdOf = (key: string) => `${OPEN_INSTANCE_PREFIX}${key}`
export const fullIdOf = (key: string) => customIndicatorId(`${OPEN_INSTANCE_PREFIX}${key}`)

export interface FormulaChartContext {
  symbol: string | null
  timeframe: string | null
  /** The chart asset has on-chain order flow (OC_ id). */
  hasOrderflow: boolean
}

/** What the code panel and the runtime need from the chart (faked in the visual harness). */
export interface FormulaChartBridge {
  /** Registers the list and makes the chart instances match it. Returns key → error for the ones that do not compile. */
  sync(list: readonly SavedFormulaIndicator[]): Record<string, string>
  context(): FormulaChartContext
  subscribe(cb: () => void): () => void
}

// ── Registry of what we registered ────────────────────────────────

interface Entry { compiled: CompiledFormula; orderflow: boolean; signature: string; formula: string }
const entries = new Map<string, Entry>() // by full id

function readParams(compiled: CompiledFormula, params: Readonly<Record<string, unknown>> | null | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of compiled.params) {
    const v = params?.[p.name]
    out[p.name] = typeof v === 'number' && Number.isFinite(v) ? v : p.default
  }
  return out
}

/** Candle interiors aligned to the chart candles by exact open time. */
export function alignInteriors(of: ReadonlyArray<OfCandle>, candles: ReadonlyArray<Pick<OHLCV, 'time'>>, tfMs: number): (OfCandle | null)[] {
  const byT = new Map<number, OfCandle>()
  for (const c of of) if (c && Number.isFinite(c.t) && c.tfMs === tfMs) byT.set(c.t, c)
  return candles.map((c) => byT.get(c.time) ?? null)
}

// ── Order flow lease ──────────────────────────────────────────────

let lease: { key: string; held: OfSessionLease | null; unsub: (() => void) | null } | null = null
let engineUnsub: (() => void) | null = null
let bumpTimer: ReturnType<typeof setTimeout> | null = null
let lastBump = 0
let lastEnsure = ''

/** Asks the chart to recompute its indicators (new array identity), braked. */
function scheduleRecompute(): void {
  if (bumpTimer !== null) return
  const wait = Math.max(0, lastBump + OF_RECOMPUTE_MS - Date.now())
  bumpTimer = setTimeout(() => {
    bumpTimer = null
    lastBump = Date.now()
    useChartStore.setState((s) => ({ activeIndicators: [...s.activeIndicators] }))
  }, wait)
}

function chartTfMs(): { symbol: string; tfMs: number } {
  const { symbol, timeframe } = useChartStore.getState()
  const tfMs = (TF_MS as Record<string, number>)[timeframe as string] ?? 0
  return { symbol: String(symbol ?? ''), tfMs }
}

function releaseLease(): void {
  if (!lease) return
  lease.unsub?.()
  lease.held?.release()
  lease = null
  lastEnsure = ''
}

/** Holds the order flow session only while a visible formula needs it on an on-chain asset. */
function updateLease(): void {
  const visible = new Set(useChartStore.getState().activeIndicators.filter((i) => i.visible).map((i) => i.id))
  const wants = [...entries.entries()].some(([id, e]) => e.orderflow && visible.has(id))
  const { symbol, tfMs } = chartTfMs()
  const key = wants && tfMs > 0 && isOnchainSymbol(symbol) ? `${symbol.toUpperCase()}|${tfMs}` : null
  if (lease && lease.key === key && lease.held) return
  releaseLease()
  if (!key) return
  const held = acquireChartOfSession(symbol, tfMs)
  lease = { key, held, unsub: held ? held.session.onChange(scheduleRecompute) : null }
  if (held) scheduleRecompute()
  else {
    // The order flow engine loads lazily (only once something needs it): listen for it, then ask for it — a formula
    // opened from a ?ind= link must draw without the user first pressing «Order flow».
    if (!engineUnsub) engineUnsub = subscribeOrderFlowEngine(() => { if (lease && !lease.held) { lease = null; updateLease() } })
    ensureOrderFlowEngine()
  }
}

function orderflowFor(candles: ReadonlyArray<OHLCV>): OpenFormulaData {
  const session = lease?.held?.session
  const n = candles.length
  const { tfMs } = chartTfMs()
  if (!session || n === 0 || session.tfMs !== tfMs) return {}
  const from = candles[Math.max(0, n - OF_MAX_CANDLES)]!.time
  const to = candles[n - 1]!.time
  const ensureKey = `${session.symbol}|${tfMs}|${from}|${to}`
  if (ensureKey !== lastEnsure) {
    lastEnsure = ensureKey
    try { session.ensure(from, to + tfMs) } catch { /* the engine reports through onChange */ }
  }
  return {
    of: alignInteriors(session.candles(from, to + tfMs), candles, tfMs),
    events: session.events(from, to + tfMs),
    tfMs,
  }
}

/** The series provider the chart calls while computing an Open formula instance. */
export const openFormulaProvider: CustomCodeSeriesProvider = (fullId, candles, params) => {
  const e = entries.get(fullId)
  if (!e) return null
  const cs = candles as unknown as OHLCV[]
  try {
    return evaluateOpenFormula(e.compiled, cs, e.orderflow ? orderflowFor(cs) : {}, readParams(e.compiled, params), fullId).values
  } catch {
    return null
  }
}

// ── Sync with the chart ───────────────────────────────────────────

function signatureOf(s: SavedFormulaIndicator): string {
  return `${s.name}\u0001${s.formula}\u0001${s.color}\u0001${s.placement}`
}

/** Registers the list, aligns the chart instances, drops the ones no longer listed. */
export function syncFormulaIndicators(list: readonly SavedFormulaIndicator[]): Record<string, string> {
  const errors: Record<string, string> = {}
  const keep = new Set<string>()
  /** Full ids whose formula text changed in this sync (their instance params reset to the new defaults). */
  const newFormula = new Set<string>()
  const defs: Parameters<typeof registerCustomIndicators>[0][number][] = []
  for (const s of list) {
    const fullId = fullIdOf(s.key)
    const r = compileOpenFormula(s.formula)
    if (!r.ok) { errors[s.key] = r.error.message; continue }
    keep.add(fullId)
    const signature = signatureOf(s)
    const prev = entries.get(fullId)
    if (prev && prev.formula !== s.formula) newFormula.add(fullId)
    entries.set(fullId, { compiled: r.formula, orderflow: r.orderflow, signature, formula: s.formula })
    if (prev?.signature === signature) continue
    const defaults: Record<string, number> = {}
    for (const p of r.formula.params) defaults[p.name] = p.default
    defs.push({
      id: `${OPEN_INSTANCE_PREFIX}${s.key}`,
      name: s.name,
      formula: s.formula,
      kind: 'code',
      outputs: r.formula.outputNames,
      params: defaults,
      style: { color: s.color, display: s.placement },
      origin: 'open',
    })
  }
  if (defs.length > 0) registerCustomIndicators(defs, { getCodeSeries: openFormulaProvider })
  for (const id of [...entries.keys()]) {
    if (!keep.has(id)) { entries.delete(id); unregisterCustomIndicator(id) }
  }

  // Chart instances: one global (no `symbol`) instance per indicator, stable instanceId.
  useChartStore.setState((st) => {
    const current = st.activeIndicators
    const byKey = new Map(list.map((s) => [instanceIdOf(s.key), s]))
    const next: ActiveIndicator[] = []
    for (const inst of current) {
      if (!inst.instanceId.startsWith(OPEN_INSTANCE_PREFIX)) { next.push(inst); continue }
      const s = byKey.get(inst.instanceId)
      if (!s || errors[s.key] !== undefined) continue // removed or broken: off the chart
      byKey.delete(inst.instanceId)
      const formulaChanged = inst.id !== fullIdOf(s.key) || newFormula.has(fullIdOf(s.key))
      const pane = s.placement === 'overlay' ? 0 : (inst.pane ?? 0) > 0 ? inst.pane! : freeSubPane(current.filter((i) => i !== inst))
      const e = entries.get(fullIdOf(s.key))!
      next.push({ ...inst, id: fullIdOf(s.key), color: s.color, visible: s.visible, pane, ...(formulaChanged ? { params: { ...readParams(e.compiled, inst.params) } } : {}) })
    }
    for (const [instanceId, s] of byKey) {
      if (errors[s.key] !== undefined) continue
      const e = entries.get(fullIdOf(s.key))!
      next.push({
        instanceId,
        id: fullIdOf(s.key),
        params: readParams(e.compiled, null),
        visible: s.visible,
        color: s.color,
        pane: s.placement === 'overlay' ? 0 : freeSubPane(next),
      })
    }
    return { activeIndicators: next }
  })
  updateLease()
  return errors
}

let chartUnsub: (() => void) | null = null

function watchChart(): void {
  if (chartUnsub) return
  chartUnsub = useChartStore.subscribe((s, prev) => {
    if (s.symbol !== prev.symbol || s.timeframe !== prev.timeframe || s.activeIndicators !== prev.activeIndicators) updateLease()
  })
}

export function chartContext(): FormulaChartContext {
  const { symbol, timeframe } = useChartStore.getState()
  const sym = typeof symbol === 'string' && symbol ? symbol : null
  return { symbol: sym, timeframe: typeof timeframe === 'string' ? timeframe : null, hasOrderflow: isOnchainSymbol(sym) }
}

/** The real bridge to the TradingProof chart. */
export const chartFormulaBridge: FormulaChartBridge = {
  sync(list) {
    watchChart()
    return syncFormulaIndicators(list)
  },
  context: chartContext,
  subscribe(cb) {
    return useChartStore.subscribe((s, prev) => { if (s.symbol !== prev.symbol || s.timeframe !== prev.timeframe) cb() })
  },
}
