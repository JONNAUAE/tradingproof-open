import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isOfSessionMode, type OfSessionMode } from '@tp/types';
export interface OrderFlow2Settings {
    xray: boolean;
    heat: boolean;
    bigTrades: boolean;
    profile: boolean;
    deltaStrips: boolean;
    iceberg: boolean;
    walls: boolean;
    lens: boolean;
    sessions: boolean;
    bin: number;
    imbalanceRatio: number;
    heatGain: number;
    heatContrast: number;
    heatMinFilter: number;
    heatScale: 'auto' | 'fixed';
    heatOpacity: number;
    bigTradeUsd: number | null;
}
export const ORDERFLOW2_DEFAULTS: OrderFlow2Settings = {
    xray: true, heat: true, bigTrades: true, profile: true, deltaStrips: true, iceberg: true, walls: true, lens: false, sessions: false,
    bin: 0, imbalanceRatio: 3, heatGain: 1, heatContrast: 1, heatMinFilter: 0.15, heatScale: 'auto', heatOpacity: 0.7, bigTradeUsd: null,
};
export interface OrderFlow2State {
    on: boolean;
    setOn: (on: boolean) => void;
    active: Record<string, boolean>;
    setActive: (symbol: string, active: boolean) => void;
    settings: OrderFlow2Settings;
    patchSettings: (patch: Partial<OrderFlow2Settings>) => void;
    binBySymbol: Record<string, number>;
    setBinFor: (symbol: string, bin: number) => void;
    sessionModeBySymbol: Record<string, OfSessionMode>;
    setSessionModeFor: (symbol: string, mode: OfSessionMode) => void;
}
export function sanitizeSessionModeBySymbol(raw: unknown): Record<string, OfSessionMode> {
    const out: Record<string, OfSessionMode> = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return out;
    for (const [k, m] of Object.entries(raw as Record<string, unknown>))
        if (isOfSessionMode(m))
            out[k.toUpperCase()] = m;
    return out;
}
export function sessionModeOf(s: Pick<OrderFlow2State, 'sessionModeBySymbol'>, symbol: string): OfSessionMode {
    return s.sessionModeBySymbol[String(symbol ?? '').toUpperCase()] ?? 'sessions';
}
export function sanitizeBinBySymbol(raw: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return out;
    for (const [k, b] of Object.entries(raw as Record<string, unknown>)) {
        if (typeof b === 'number' && Number.isFinite(b) && b > 0)
            out[k.toUpperCase()] = b;
    }
    return out;
}
export function mergeSavedOrderFlow2Settings(saved: Partial<OrderFlow2Settings> | null | undefined): OrderFlow2Settings {
    return { ...ORDERFLOW2_DEFAULTS, ...(saved ?? {}) };
}
export function migrateOrderFlow2Persisted(persisted: unknown, version: number): unknown {
    if (version >= 1 || !persisted || typeof persisted !== 'object')
        return persisted;
    const p = persisted as {
        settings?: Partial<OrderFlow2Settings>;
    };
    const s = p.settings;
    if (!s || s.heatContrast !== 0.7 || s.heatMinFilter !== 0.02)
        return persisted;
    const { heatContrast: _c, heatMinFilter: _f, ...rest } = s;
    return { ...p, settings: rest };
}
export const useOrderFlow2Store = create<OrderFlow2State>()(persist((set) => ({
    on: false,
    setOn: (on) => set({ on: on === true }),
    active: {},
    setActive: (symbol, active) => set((s) => ({ active: { ...s.active, [symbol.toUpperCase()]: active === true } })),
    settings: ORDERFLOW2_DEFAULTS,
    patchSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
    binBySymbol: {},
    setBinFor: (symbol, bin) => set((s) => {
        const key = symbol.toUpperCase();
        const next = { ...s.binBySymbol };
        if (Number.isFinite(bin) && bin > 0)
            next[key] = bin;
        else
            delete next[key];
        return { binBySymbol: next };
    }),
    sessionModeBySymbol: {},
    setSessionModeFor: (symbol, mode) => set((s) => {
        if (!isOfSessionMode(mode))
            return {};
        return { sessionModeBySymbol: { ...s.sessionModeBySymbol, [symbol.toUpperCase()]: mode } };
    }),
}), {
    name: 'tradingproof_orderflow2_v1',
    version: 1,
    migrate: (persisted, version) => migrateOrderFlow2Persisted(persisted, version) as OrderFlow2State,
    partialize: (s) => ({ active: s.active, settings: s.settings, binBySymbol: s.binBySymbol, sessionModeBySymbol: s.sessionModeBySymbol }),
    merge: (saved, current) => {
        const v = (saved ?? {}) as Partial<OrderFlow2State>;
        return { ...current, active: { ...(v.active ?? {}) }, settings: mergeSavedOrderFlow2Settings(v.settings), binBySymbol: sanitizeBinBySymbol(v.binBySymbol), sessionModeBySymbol: sanitizeSessionModeBySymbol(v.sessionModeBySymbol) };
    },
}));
export const selectOrderFlow2On = (s: OrderFlow2State): boolean => s.on;
export const selectOrderFlow2Active = (symbol: string) => (s: OrderFlow2State): boolean => s.on && s.active[symbol.toUpperCase()] === true;
export function orderFlow2OnNow(): boolean { return useOrderFlow2Store.getState().on === true; }
