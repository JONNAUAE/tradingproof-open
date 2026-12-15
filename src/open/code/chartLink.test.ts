// The chart store and the order flow pool are replaced with small doubles; the indicator engine
// (registerCustomIndicators + calculateIndicator, what TradingChart calls) is the real one.
import { beforeAll, describe, expect, mock, test } from 'bun:test'
import { create } from 'zustand'
import type { OfCandle, OHLCV } from '@tp/types'
import { calculateIndicator, INDICATOR_BY_ID } from '@tp/indicators'
import { encodeOpenSymbol } from '../symbols'
import type { SavedFormulaIndicator } from './store'

const TF = 60_000
const T0 = Date.UTC(2026, 0, 5)
const OC = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: 'ChartLinkTestMint1111111111111111111111111' })

interface Inst { instanceId: string; id: string; params: Record<string, unknown>; visible: boolean; color?: string; pane?: number; symbol?: string }
const chart = create<{ symbol: string; timeframe: string; activeIndicators: Inst[] }>(() => ({
  symbol: OC,
  timeframe: '1m',
  activeIndicators: [{ instanceId: 'rsi_1', id: 'rsi', params: { period: 14 }, visible: true, pane: 1, symbol: 'x' }],
}))

const sessionCandles: OfCandle[] = []
let acquired = 0
let released = 0
const session = {
  symbol: OC, tfMs: TF,
  candles: (from: number, to: number) => sessionCandles.filter((c) => c.t >= from && c.t <= to),
  events: () => [],
  ensure: () => {},
  onChange: () => () => {},
}

mock.module('@/stores/chartStore', () => ({ useChartStore: chart }))
mock.module('@/lib/customIndicatorLive', () => ({
  freeSubPane: (active: Array<{ pane?: number; visible?: boolean }>) => {
    const used = new Set(active.filter((a) => a.visible !== false && (a.pane ?? 0) > 0).map((a) => a.pane))
    for (let p = 1; p <= 9; p++) if (!used.has(p)) return p
    return 1
  },
}))
let noEngine = false
let ensured = 0
mock.module('@/lib/orderflow2/replayCursor', () => ({
  acquireChartOfSession: () => {
    if (noEngine) return null
    acquired++
    return { session, release: () => { released++ } }
  },
}))
mock.module('@/lib/orderflow2/engine', () => ({ subscribeOrderFlowEngine: () => () => {} }))
mock.module('@/lib/orderflow2/session/load', () => ({ ensureOrderFlowEngine: () => { ensured++ } }))

let link: typeof import('./chartLink')
beforeAll(async () => { link = await import('./chartLink') })

const candles: OHLCV[] = Array.from({ length: 30 }, (_, i) => ({ time: T0 + i * TF, open: 10 + i, high: 11 + i, low: 9 + i, close: 10.5 + i, volume: 100 }))
for (const c of candles) sessionCandles.push({ t: c.time, tfMs: TF, bin: 1, o: c.open, h: c.high, l: c.low, c: c.close, levels: [{ p: c.low, buy: 3, sell: 1 }], buy: 3, sell: 1, delta: 2, trades: 4, poc: c.low, live: false })

const saved = (key: string, formula: string, extra: Partial<SavedFormulaIndicator> = {}): SavedFormulaIndicator =>
  ({ key, name: `n-${key}`, formula, color: '#79C0FF', placement: 'pane', visible: true, createdAt: 0, ...extra })

describe('chartLink.sync', () => {
  test('registers a custom indicator the chart engine computes, with a global instance in its own pane', () => {
    const errors = link.syncFormulaIndicators([saved('aaaaaaaaaa', 'hl = (high + low) / 2', { placement: 'overlay' }), saved('bbbbbbbbbb', 'rsi(param("len", 14)) - 50')])
    expect(errors).toEqual({})
    const st = chart.getState().activeIndicators
    const a = st.find((i) => i.instanceId === 'tpopen_aaaaaaaaaa')!
    const b = st.find((i) => i.instanceId === 'tpopen_bbbbbbbbbb')!
    expect(a.id).toBe('custom:tpopen_aaaaaaaaaa')
    expect(a.pane).toBe(0)
    expect(a.symbol).toBeUndefined()
    expect(b.pane).toBe(2) // pane 1 is taken by the RSI
    expect(b.params).toEqual({ len: 14 })
    expect(INDICATOR_BY_ID['custom:tpopen_bbbbbbbbbb']!.name).toBe('n-bbbbbbbbbb')
    const r = calculateIndicator('custom:tpopen_aaaaaaaaaa', candles, {})
    expect(r.values.hl![3]).toBe((candles[3]!.high + candles[3]!.low) / 2)
    const r2 = calculateIndicator('custom:tpopen_bbbbbbbbbb', candles, { len: 5 })
    expect(typeof r2.values.value![29]).toBe('number')
  })

  test('order flow formula: leases the shared session and reads aligned interiors', () => {
    acquired = 0
    link.syncFormulaIndicators([saved('cccccccccc', 'of_delta() + of_trades()')])
    expect(acquired).toBe(1)
    const r = calculateIndicator('custom:tpopen_cccccccccc', candles, {})
    expect(r.values.value![10]).toBe(2 + 4)
    // the RSI instance of the user is untouched; the removed formulas are gone
    const ids = chart.getState().activeIndicators.map((i) => i.instanceId)
    expect(ids).toEqual(['rsi_1', 'tpopen_cccccccccc'])
    expect(INDICATOR_BY_ID['custom:tpopen_aaaaaaaaaa']).toBeUndefined()
  })

  test('hidden or non on-chain ⇒ lease released; broken formula ⇒ reported, off the chart', () => {
    released = 0
    link.syncFormulaIndicators([saved('cccccccccc', 'of_delta()', { visible: false })])
    expect(released).toBe(1)
    const errors = link.syncFormulaIndicators([saved('dddddddddd', 'rsx(14)')])
    expect(errors.dddddddddd).toContain('rsx')
    expect(chart.getState().activeIndicators.map((i) => i.instanceId)).toEqual(['rsi_1'])
  })

  test('editing the formula resets params to the new defaults, colour edits keep them', () => {
    link.syncFormulaIndicators([saved('eeeeeeeeee', 'ema(param("p", 9))')])
    chart.setState((s) => ({ activeIndicators: s.activeIndicators.map((i) => (i.instanceId === 'tpopen_eeeeeeeeee' ? { ...i, params: { p: 30 } } : i)) }))
    link.syncFormulaIndicators([saved('eeeeeeeeee', 'ema(param("p", 9))', { color: '#3FB950' })])
    let inst = chart.getState().activeIndicators.find((i) => i.instanceId === 'tpopen_eeeeeeeeee')!
    expect(inst.params).toEqual({ p: 30 })
    expect(inst.color).toBe('#3FB950')
    link.syncFormulaIndicators([saved('eeeeeeeeee', 'ema(param("q", 21))')])
    inst = chart.getState().activeIndicators.find((i) => i.instanceId === 'tpopen_eeeeeeeeee')!
    expect(inst.params).toEqual({ q: 21 })
  })

  test('no order flow engine loaded yet: a visible order flow formula asks for it (a ?ind= link draws without pressing «Order flow»)', () => {
    link.syncFormulaIndicators([])
    noEngine = true
    ensured = 0
    try {
      link.syncFormulaIndicators([saved('ffffffffff', 'of_delta()')])
      expect(ensured).toBe(1)
    } finally {
      noEngine = false
      link.syncFormulaIndicators([])
    }
  })

  test('alignInteriors matches by exact open time and timeframe', () => {
    const al = link.alignInteriors([sessionCandles[2]!, { ...sessionCandles[3]!, tfMs: 5 * TF }], candles.slice(0, 4), TF)
    expect(al.map((x) => (x ? x.t : null))).toEqual([null, null, candles[2]!.time, null])
  })
})
