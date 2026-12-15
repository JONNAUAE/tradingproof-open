// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — tiny localStorage wrapper for shell preferences.
// Every key carries the `tpopen_` prefix; storage failures (private mode,
// quota, SSR) fall back to the default without throwing.
// ═══════════════════════════════════════════════════════════════════

export const PREF_PREFIX = 'tpopen_'

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

function storage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    return null
  }
}

/** Reads a string preference; returns `fallback` unless the stored value is one of `allowed`. */
export function readPref<T extends string>(key: string, fallback: T, allowed: readonly T[], store: StorageLike | null = storage()): T {
  try {
    const v = store?.getItem(PREF_PREFIX + key)
    return v !== null && v !== undefined && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
  } catch {
    return fallback
  }
}

export function writePref(key: string, value: string, store: StorageLike | null = storage()): void {
  try {
    store?.setItem(PREF_PREFIX + key, value)
  } catch {
    /* storage full or blocked: the preference just isn't remembered */
  }
}
