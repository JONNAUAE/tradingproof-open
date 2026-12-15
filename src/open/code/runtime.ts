// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — formula indicators runtime
// Keeps the chart in sync with the saved list even when the code panel is closed:
// hydrate from localStorage → import a `?ind=` link once (then strip it from the URL) →
// register everything on the chart → re-sync on every list change.
// ═══════════════════════════════════════════════════════════════════
import type { OpenIndicator } from '../contracts'
import { compileOpenFormula } from './formula'
import { decodeIndicator } from './indicatorLink'
import { findSame, useCodeStore } from './store'
import type { FormulaChartBridge } from './chartLink'

export interface RuntimeEnv {
  /** Current URL search string ("?a=b"). */
  search(): string
  /** Replaces the URL search without reloading. */
  replaceSearch(next: string): void
}

const browserEnv: RuntimeEnv = {
  search: () => (typeof window !== 'undefined' ? window.location.search : ''),
  replaceSearch(next) {
    if (typeof window === 'undefined') return
    const url = `${window.location.pathname}${next}${window.location.hash}`
    window.history.replaceState(window.history.state, '', url)
  },
}

/** Reads `ind` from a search string; returns the indicator and the search without it. */
export function takeIndicatorParam(search: string): { token: string | null; rest: string } {
  const params = new URLSearchParams(search)
  const token = params.get('ind')
  if (token === null) return { token: null, rest: search }
  params.delete('ind')
  const rest = params.toString()
  return { token, rest: rest ? `?${rest}` : '' }
}

/** Adds an indicator from a link/token to the list (deduped). Returns its key or null. */
export function importIndicator(ind: OpenIndicator): { key: string | null; reason?: 'invalid' | 'full' } {
  const r = compileOpenFormula(ind.formula)
  if (!r.ok) return { key: null, reason: 'invalid' }
  const store = useCodeStore.getState()
  const same = findSame(store.indicators, ind)
  if (same) {
    if (!same.visible) store.setVisible(same.key, true)
    return { key: same.key }
  }
  const key = store.upsert(ind)
  return key ? { key } : { key: null, reason: 'full' }
}

let started = false
let stopFn: (() => void) | null = null

/** Starts once per page; returns a stop function (tests / hot reload). */
export function startFormulaRuntime(bridge: FormulaChartBridge, env: RuntimeEnv = browserEnv): () => void {
  if (started && stopFn) return stopFn
  started = true
  const store = useCodeStore.getState()
  store.hydrate()

  const { token, rest } = takeIndicatorParam(env.search())
  if (token !== null) {
    env.replaceSearch(rest)
    const ind = decodeIndicator(token)
    const res = ind ? importIndicator(ind) : { key: null, reason: 'invalid' as const }
    useCodeStore.getState().setNotice(res.key && ind
      ? { kind: 'imported', name: ind.name, at: Date.now() }
      : { kind: 'invalid', at: Date.now() })
  }

  bridge.sync(useCodeStore.getState().indicators)
  const unsub = useCodeStore.subscribe((s, prev) => {
    if (s.indicators !== prev.indicators) bridge.sync(s.indicators)
  })
  stopFn = () => { unsub(); started = false; stopFn = null }
  return stopFn
}
