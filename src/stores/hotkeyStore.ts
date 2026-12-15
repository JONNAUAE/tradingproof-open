import { create } from 'zustand';
import { createJSONStorage, devtools, persist, subscribeWithSelector } from 'zustand/middleware';
import type { ComboString, HotkeyBindings, HotkeyFlags, ValidateResult } from '@/lib/hotkeys/types';
import { currentDefaultBindings } from '@/lib/hotkeys/defaults';
import { YIELDING_ACTIONS, getAction, isActionAvailable, isRemappable, registryDefaultCombo } from '@/lib/hotkeys/registry';
import { normalizeCombo, validateCombo } from '@/lib/hotkeys/resolve';
export const HOTKEY_STORE_KEY = 'tp_hotkey_store';
export const HOTKEY_STORE_VERSION = 1;
export const HOTKEY_EXPORT_SCHEMA = 'tradingproof.hotkeys';
export const HOTKEY_IMPORT_MAX_BYTES = 256 * 1024;
export const DEFAULT_HOTKEY_FLAGS: Readonly<HotkeyFlags> = Object.freeze({
    enabled: true,
    freeLetterSearch: true,
    digitTimeframes: true,
});
export type HotkeyOverrides = Record<string, ComboString | null>;
export interface HotkeyPersisted {
    overrides: HotkeyOverrides;
    flags: HotkeyFlags;
}
export type ImportResult = {
    ok: true;
    count: number;
    dropped: number;
} | {
    ok: false;
    reason: 'invalid_json' | 'invalid_shape';
};
export interface HotkeyState extends HotkeyPersisted {
    captureActive: boolean;
    setBinding: (actionId: string, combo: ComboString | null, opts?: {
        replace?: boolean;
    }) => ValidateResult;
    resetBinding: (actionId: string) => {
        displaced: string | null;
    };
    resetAll: () => void;
    effectiveBindings: () => HotkeyBindings;
    importOverrides: (input: string | unknown) => ImportResult;
    exportOverrides: () => string;
    setFlag: <K extends keyof HotkeyFlags>(key: K, value: HotkeyFlags[K]) => void;
    setCaptureActive: (active: boolean) => void;
}
function isPlainObject(v: unknown): v is Record<string, unknown> {
    return !!v && typeof v === 'object' && !Array.isArray(v);
}
const YIELDING_IDS: ReadonlySet<string> = new Set(YIELDING_ACTIONS.map(a => a.id));
type Defaults = Readonly<Record<string, ComboString | null>>;
function runtimeGated(id: string): boolean {
    return getAction(id)?.gate === 'drawingTvRail';
}
function baselineDefault(id: string, defaults: Defaults): ComboString | null {
    return runtimeGated(id) ? registryDefaultCombo(id) : (defaults[id] ?? null);
}
export function sanitizeOverrides(raw: unknown, defaults: Defaults = currentDefaultBindings()): HotkeyOverrides {
    if (!isPlainObject(raw))
        return {};
    const candidates: Array<[
        string,
        ComboString | null
    ]> = [];
    for (const id of Object.keys(raw).sort()) {
        if (!isRemappable(id))
            continue;
        const v = raw[id];
        const def = baselineDefault(id, defaults);
        if (v === null) {
            if (def !== null)
                candidates.push([id, null]);
            continue;
        }
        const norm = normalizeCombo(v);
        if (!norm)
            continue;
        if (!validateCombo(norm).ok)
            continue;
        if (norm === def)
            continue;
        candidates.push([id, norm]);
    }
    candidates.sort(([a], [b]) => Number(YIELDING_IDS.has(a)) - Number(YIELDING_IDS.has(b)));
    const overridden = new Set(candidates.map(([id]) => id));
    const taken = new Set<ComboString>();
    for (const [id, def] of Object.entries(defaults)) {
        if (def && !overridden.has(id) && !YIELDING_IDS.has(id))
            taken.add(def);
    }
    const out: HotkeyOverrides = {};
    for (const [id, combo] of candidates) {
        if (combo === null) {
            out[id] = null;
            continue;
        }
        if (taken.has(combo))
            continue;
        taken.add(combo);
        out[id] = combo;
    }
    return out;
}
export function sanitizeFlags(raw: unknown): HotkeyFlags {
    const out: HotkeyFlags = { ...DEFAULT_HOTKEY_FLAGS };
    if (!isPlainObject(raw))
        return out;
    for (const k of Object.keys(DEFAULT_HOTKEY_FLAGS) as Array<keyof HotkeyFlags>) {
        if (typeof raw[k] === 'boolean')
            out[k] = raw[k] as boolean;
    }
    return out;
}
export function partializeHotkeys(state: HotkeyState): HotkeyPersisted {
    return { overrides: state.overrides, flags: state.flags };
}
export function mergeHotkeyPersisted(persisted: unknown, current: HotkeyState): HotkeyState {
    const p = isPlainObject(persisted) ? persisted : {};
    return {
        ...current,
        overrides: sanitizeOverrides(p.overrides),
        flags: sanitizeFlags(p.flags),
        captureActive: false,
    };
}
export function composeEffectiveBindings(overrides: HotkeyOverrides, defaults: Defaults = currentDefaultBindings()): HotkeyBindings {
    const out: Record<string, ComboString | null> = { ...defaults };
    for (const [id, combo] of Object.entries(overrides)) {
        if (!isRemappable(id) || YIELDING_IDS.has(id))
            continue;
        if (runtimeGated(id) && !isActionAvailable(id))
            continue;
        out[id] = combo;
    }
    const live = YIELDING_ACTIONS.filter((a) => isRemappable(a.id) && isActionAvailable(a.id));
    for (const a of YIELDING_ACTIONS)
        out[a.id] = null;
    const usedByOther = (self: string, c: ComboString) => Object.entries(out).some(([id, x]) => id !== self && x === c);
    for (const a of live) {
        const mine = a.id in overrides ? overrides[a.id] : null;
        if (mine && !usedByOther(a.id, mine))
            out[a.id] = mine;
    }
    for (const a of live) {
        if (out[a.id])
            continue;
        if (a.id in overrides && overrides[a.id] === null)
            continue;
        const def = defaults[a.id] ?? null;
        if (def && !usedByOther(a.id, def))
            out[a.id] = def;
    }
    return out;
}
let effectiveCache: {
    overrides: HotkeyOverrides;
    defaults: Readonly<Record<string, ComboString | null>>;
    bindings: HotkeyBindings;
} | null = null;
export const useHotkeyStore = create<HotkeyState>()(devtools(subscribeWithSelector(persist((set, get) => ({
    overrides: {},
    flags: { ...DEFAULT_HOTKEY_FLAGS },
    captureActive: false,
    effectiveBindings: () => {
        const { overrides } = get();
        const defaults = currentDefaultBindings();
        if (effectiveCache && effectiveCache.overrides === overrides && effectiveCache.defaults === defaults)
            return effectiveCache.bindings;
        const bindings = composeEffectiveBindings(overrides, defaults);
        effectiveCache = { overrides, defaults, bindings };
        return bindings;
    },
    setBinding: (actionId, combo, opts = {}) => {
        if (!isRemappable(actionId))
            return { ok: false, reason: 'reserved' };
        const def = baselineDefault(actionId, currentDefaultBindings());
        const next: HotkeyOverrides = { ...get().overrides };
        if (combo === null) {
            if (def === null)
                delete next[actionId];
            else
                next[actionId] = null;
            set({ overrides: next });
            return { ok: true };
        }
        const norm = normalizeCombo(combo);
        if (!norm)
            return { ok: false, reason: 'bare_modifier' };
        const v = validateCombo(norm, { bindings: get().effectiveBindings(), forActionId: actionId });
        if (!v.ok) {
            if (v.reason !== 'conflict' || !opts.replace || !v.conflictWith)
                return v;
            if (!isRemappable(v.conflictWith))
                return v;
            next[v.conflictWith] = null;
        }
        if (norm === def)
            delete next[actionId];
        else
            next[actionId] = norm;
        for (const a of YIELDING_ACTIONS)
            if (a.id !== actionId && next[a.id] === norm)
                delete next[a.id];
        set({ overrides: next });
        return { ok: true };
    },
    resetBinding: (actionId) => {
        if (!(actionId in get().overrides))
            return { displaced: null };
        const defaults = currentDefaultBindings();
        const before = composeEffectiveBindings(get().overrides, defaults);
        const next = { ...get().overrides };
        delete next[actionId];
        let displaced: string | null = null;
        const def = defaults[actionId] ?? null;
        if (def !== null) {
            for (const [other, combo] of Object.entries(composeEffectiveBindings(next, defaults))) {
                if (other === actionId || combo !== def || !isRemappable(other))
                    continue;
                if (baselineDefault(other, defaults) === null)
                    delete next[other];
                else
                    next[other] = null;
                displaced = other;
                break;
            }
            for (const a of YIELDING_ACTIONS) {
                if (a.id === actionId || next[a.id] !== def)
                    continue;
                if (before[a.id] === def) {
                    next[a.id] = null;
                    displaced = displaced ?? a.id;
                }
                else {
                    delete next[a.id];
                }
            }
        }
        set({ overrides: next });
        return { displaced };
    },
    resetAll: () => set({ overrides: {} }),
    importOverrides: (input) => {
        let obj: unknown = input;
        if (typeof input === 'string') {
            if (input.length > HOTKEY_IMPORT_MAX_BYTES)
                return { ok: false, reason: 'invalid_shape' };
            try {
                obj = JSON.parse(input);
            }
            catch {
                return { ok: false, reason: 'invalid_json' };
            }
        }
        if (!isPlainObject(obj))
            return { ok: false, reason: 'invalid_shape' };
        if ('schema' in obj && obj.schema !== HOTKEY_EXPORT_SCHEMA)
            return { ok: false, reason: 'invalid_shape' };
        if (typeof obj.version === 'number' && obj.version > HOTKEY_STORE_VERSION)
            return { ok: false, reason: 'invalid_shape' };
        let rawOverrides: Record<string, unknown>;
        if ('overrides' in obj) {
            if (!isPlainObject(obj.overrides))
                return { ok: false, reason: 'invalid_shape' };
            rawOverrides = obj.overrides;
        }
        else if ('schema' in obj || 'version' in obj) {
            return { ok: false, reason: 'invalid_shape' };
        }
        else {
            rawOverrides = obj;
        }
        const keys = Object.keys(rawOverrides);
        if (keys.length > 0 && !keys.some(isRemappable))
            return { ok: false, reason: 'invalid_shape' };
        const clean = sanitizeOverrides(rawOverrides);
        set({ overrides: clean });
        const count = Object.keys(clean).length;
        return { ok: true, count, dropped: keys.length - count };
    },
    exportOverrides: () => JSON.stringify({
        schema: HOTKEY_EXPORT_SCHEMA,
        version: HOTKEY_STORE_VERSION,
        exportedAt: new Date().toISOString(),
        overrides: get().overrides,
    }, null, 2),
    setFlag: (key, value) => set({ flags: { ...get().flags, [key]: value } }),
    setCaptureActive: (captureActive) => set({ captureActive }),
}), {
    name: HOTKEY_STORE_KEY,
    version: HOTKEY_STORE_VERSION,
    storage: createJSONStorage(() => localStorage),
    partialize: (state) => partializeHotkeys(state) as unknown as HotkeyState,
    merge: (persisted, current) => mergeHotkeyPersisted(persisted, current),
    onRehydrateStorage: () => (_state, error) => {
        if (error)
            console.warn('[TradingProof] hotkey store rehydration failed:', error);
    },
})), { name: 'TpHotkeyStore' }));
