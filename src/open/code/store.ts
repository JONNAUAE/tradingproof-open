// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the user's formula indicators (code panel state)
// One small zustand store shared by the code panel and the always-mounted runtime, persisted
// by hand to localStorage under the `tpopen_` prefix (no account, nothing on a server).
// ═══════════════════════════════════════════════════════════════════
import { create } from 'zustand'
import type { OpenIndicator } from '../contracts'
import { sanitizeIndicator } from './indicatorLink'

export const CODE_STORAGE_KEY = 'tpopen_code_indicators_v1'
export const CODE_DRAFT_KEY = 'tpopen_code_draft_v1'
/** Kept small on purpose: each one is recomputed with the chart. */
export const MAX_FORMULA_INDICATORS = 12

export interface SavedFormulaIndicator extends OpenIndicator {
  /** Stable local key → chart id `custom:tpopen_<key>`. */
  key: string
  visible: boolean
  createdAt: number
}

export interface CodeDraft extends OpenIndicator {
  /** Key of the saved indicator being edited, null for a new one. */
  editing: string | null
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function storage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    return null
  }
}

const KEY_RE = /^[a-z0-9]{6,16}$/

/** Parses the stored list; anything malformed is dropped. */
export function parseSaved(raw: string | null): SavedFormulaIndicator[] {
  if (!raw) return []
  let data: unknown
  try { data = JSON.parse(raw) } catch { return [] }
  if (!Array.isArray(data)) return []
  const out: SavedFormulaIndicator[] = []
  const seen = new Set<string>()
  for (const item of data) {
    const ind = sanitizeIndicator(item)
    const key = (item as { key?: unknown })?.key
    if (!ind || typeof key !== 'string' || !KEY_RE.test(key) || seen.has(key)) continue
    seen.add(key)
    const createdAt = Number((item as { createdAt?: unknown }).createdAt)
    out.push({ ...ind, key, visible: (item as { visible?: unknown }).visible !== false, createdAt: Number.isFinite(createdAt) ? createdAt : 0 })
    if (out.length >= MAX_FORMULA_INDICATORS) break
  }
  return out
}

export function loadSaved(s: StorageLike | null = storage()): SavedFormulaIndicator[] {
  try { return parseSaved(s?.getItem(CODE_STORAGE_KEY) ?? null) } catch { return [] }
}

export function persistSaved(list: readonly SavedFormulaIndicator[], s: StorageLike | null = storage()): void {
  try { s?.setItem(CODE_STORAGE_KEY, JSON.stringify(list)) } catch { /* quota or private mode: keep in memory */ }
}

export function loadDraft(s: StorageLike | null = storage()): CodeDraft | null {
  try {
    const raw = s?.getItem(CODE_DRAFT_KEY)
    if (!raw) return null
    const d = JSON.parse(raw) as Record<string, unknown>
    const name = typeof d.name === 'string' ? d.name.slice(0, 48) : ''
    const formula = typeof d.formula === 'string' ? d.formula.slice(0, 2000) : ''
    const color = typeof d.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(d.color) ? d.color : '#8B79D4'
    const placement = d.placement === 'overlay' ? 'overlay' : 'pane'
    const editing = typeof d.editing === 'string' && KEY_RE.test(d.editing) ? d.editing : null
    return { name, formula, color, placement, editing }
  } catch {
    return null
  }
}

export function persistDraft(d: CodeDraft, s: StorageLike | null = storage()): void {
  try { s?.setItem(CODE_DRAFT_KEY, JSON.stringify(d)) } catch { /* ignore */ }
}

export function newIndicatorKey(rand: () => number = Math.random): string {
  let k = ''
  for (let i = 0; i < 10; i++) k += Math.floor(rand() * 36).toString(36)
  return k
}

/** Same indicator already saved? (name + formula, ignoring surrounding whitespace) */
export function findSame(list: readonly SavedFormulaIndicator[], ind: OpenIndicator): SavedFormulaIndicator | undefined {
  const f = ind.formula.trim()
  return list.find((x) => x.name === ind.name && x.formula.trim() === f)
}

export interface ImportNotice {
  kind: 'imported' | 'invalid'
  name?: string
  at: number
}

interface CodeState {
  indicators: SavedFormulaIndicator[]
  hydrated: boolean
  /** Last `?ind=` import, for the panel to announce. */
  notice: ImportNotice | null
  hydrate(): void
  /** Adds or replaces (by key). Returns the key, or null when the list is full. */
  upsert(ind: OpenIndicator, key?: string | null): string | null
  setVisible(key: string, visible: boolean): void
  remove(key: string): void
  setNotice(n: ImportNotice | null): void
}

export const useCodeStore = create<CodeState>((set, get) => ({
  indicators: [],
  hydrated: false,
  notice: null,
  hydrate() {
    if (get().hydrated) return
    set({ indicators: loadSaved(), hydrated: true })
  },
  upsert(ind, key) {
    const list = get().indicators
    const clean = sanitizeIndicator(ind)
    if (!clean) return null
    if (key) {
      const idx = list.findIndex((x) => x.key === key)
      if (idx >= 0) {
        const next = list.slice()
        next[idx] = { ...list[idx]!, ...clean }
        set({ indicators: next })
        persistSaved(next)
        return key
      }
    }
    if (list.length >= MAX_FORMULA_INDICATORS) return null
    const k = key && KEY_RE.test(key) ? key : newIndicatorKey()
    const next = [...list, { ...clean, key: k, visible: true, createdAt: Date.now() }]
    set({ indicators: next })
    persistSaved(next)
    return k
  },
  setVisible(key, visible) {
    const next = get().indicators.map((x) => (x.key === key ? { ...x, visible } : x))
    set({ indicators: next })
    persistSaved(next)
  },
  remove(key) {
    const next = get().indicators.filter((x) => x.key !== key)
    set({ indicators: next })
    persistSaved(next)
  },
  setNotice(n) { set({ notice: n }) },
}))
