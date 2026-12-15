import { beforeEach, describe, expect, test } from 'bun:test'
import { encodeIndicator } from './indicatorLink'
import { importIndicator, startFormulaRuntime, takeIndicatorParam } from './runtime'
import { MAX_FORMULA_INDICATORS, newIndicatorKey, parseSaved, useCodeStore, type SavedFormulaIndicator } from './store'
import type { FormulaChartBridge } from './chartLink'

function fakeBridge() {
  const synced: SavedFormulaIndicator[][] = []
  const bridge: FormulaChartBridge = {
    sync(list) { synced.push(list.slice()); return {} },
    context: () => ({ symbol: null, timeframe: null, hasOrderflow: false }),
    subscribe: () => () => {},
  }
  return { bridge, synced }
}

beforeEach(() => useCodeStore.setState({ indicators: [], hydrated: true, notice: null }))

describe('store', () => {
  test('parseSaved drops malformed entries, duplicates and caps the list', () => {
    const good = { key: 'abcdefgh12', name: 'A', formula: 'close', color: '#8B79D4', placement: 'overlay', visible: false, createdAt: 5 }
    const list = parseSaved(JSON.stringify([good, good, { key: 'BAD KEY', name: 'x', formula: 'close' }, { key: 'zzzzzzzzzz', name: '', formula: 'close' }, 42]))
    expect(list).toEqual([{ ...good, placement: 'overlay' }] as SavedFormulaIndicator[])
    expect(parseSaved('not json')).toEqual([])
    const many = Array.from({ length: 30 }, (_, i) => ({ ...good, key: `key${String(i).padStart(4, '0')}x` }))
    expect(parseSaved(JSON.stringify(many)).length).toBe(MAX_FORMULA_INDICATORS)
  })

  test('newIndicatorKey is 10 base36 chars', () => {
    expect(newIndicatorKey()).toMatch(/^[a-z0-9]{10}$/)
  })

  test('upsert adds, replaces by key, refuses when full', () => {
    const s = useCodeStore.getState()
    const k = s.upsert({ name: 'A', formula: 'close', color: '#8B79D4', placement: 'pane' })!
    expect(useCodeStore.getState().indicators.length).toBe(1)
    expect(s.upsert({ name: 'B', formula: 'open', color: '#3FB950', placement: 'overlay' }, k)).toBe(k)
    expect(useCodeStore.getState().indicators[0]!.name).toBe('B')
    for (let i = 0; i < MAX_FORMULA_INDICATORS; i++) s.upsert({ name: `x${i}`, formula: 'close', color: '#8B79D4', placement: 'pane' })
    expect(useCodeStore.getState().indicators.length).toBe(MAX_FORMULA_INDICATORS)
    expect(s.upsert({ name: 'over', formula: 'close', color: '#8B79D4', placement: 'pane' })).toBeNull()
  })
})

describe('runtime', () => {
  test('takeIndicatorParam strips only ind', () => {
    expect(takeIndicatorParam('?lang=es&ind=abc&x=1')).toEqual({ token: 'abc', rest: '?lang=es&x=1' })
    expect(takeIndicatorParam('?ind=abc')).toEqual({ token: 'abc', rest: '' })
    expect(takeIndicatorParam('?a=1')).toEqual({ token: null, rest: '?a=1' })
  })

  test('importIndicator dedupes and refuses formulas that do not compile', () => {
    const ind = { name: 'Delta', formula: 'of_delta()', color: '#8B79D4', placement: 'pane' as const }
    const a = importIndicator(ind)
    const b = importIndicator({ ...ind, formula: '  of_delta()  ' })
    expect(a.key).not.toBeNull()
    expect(b.key).toBe(a.key)
    expect(useCodeStore.getState().indicators.length).toBe(1)
    expect(importIndicator({ ...ind, formula: 'nope(' }).reason).toBe('invalid')
  })

  test('a ?ind= link is imported once, stripped from the URL and synced to the chart', () => {
    const { bridge, synced } = fakeBridge()
    let search = `?lang=en&ind=${encodeIndicator({ name: 'From AI', formula: 'rsi(14) - 50', color: '#79C0FF', placement: 'pane' })}`
    const stop = startFormulaRuntime(bridge, { search: () => search, replaceSearch: (n) => { search = n } })
    expect(search).toBe('?lang=en')
    expect(useCodeStore.getState().notice?.kind).toBe('imported')
    expect(synced.at(-1)!.map((s) => s.name)).toEqual(['From AI'])
    useCodeStore.getState().upsert({ name: 'Second', formula: 'close', color: '#8B79D4', placement: 'overlay' })
    expect(synced.at(-1)!.length).toBe(2)
    stop()
  })

  test('a broken ?ind= link raises an invalid notice and adds nothing', () => {
    const { bridge } = fakeBridge()
    let search = '?ind=%%%'
    const stop = startFormulaRuntime(bridge, { search: () => search, replaceSearch: (n) => { search = n } })
    expect(useCodeStore.getState().notice?.kind).toBe('invalid')
    expect(useCodeStore.getState().indicators.length).toBe(0)
    expect(search).toBe('')
    stop()
  })
})
