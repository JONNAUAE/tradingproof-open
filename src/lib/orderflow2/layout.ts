import { ORDERFLOW2_DEFAULTS, useOrderFlow2Store, type OrderFlow2Settings } from '@/stores/orderFlow2Store';
export interface LayoutOrderFlow2 {
    active: boolean;
    settings: OrderFlow2Settings;
}
const BOOL_KEYS = ['xray', 'heat', 'bigTrades', 'profile', 'deltaStrips', 'iceberg', 'walls', 'lens', 'sessions'] as const;
const RANGES = {
    bin: { min: 0.0001, max: 1000000 },
    imbalanceRatio: { min: 1.5, max: 10 },
    heatGain: { min: 0.1, max: 10 },
    heatContrast: { min: 0.3, max: 2 },
    heatMinFilter: { min: 0, max: 0.5 },
    bigTradeUsd: { min: 1000, max: 1000000000 },
} as const;
function isPlainObject(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function inRange(v: unknown, r: {
    min: number;
    max: number;
}): v is number {
    return typeof v === 'number' && Number.isFinite(v) && v >= r.min && v <= r.max;
}
export function sanitizeOrderFlow2Settings(raw: unknown): OrderFlow2Settings {
    const s = isPlainObject(raw) ? raw : {};
    const out: OrderFlow2Settings = { ...ORDERFLOW2_DEFAULTS };
    for (const k of BOOL_KEYS)
        if (typeof s[k] === 'boolean')
            out[k] = s[k] as boolean;
    if (s.bin === 0 || inRange(s.bin, RANGES.bin))
        out.bin = s.bin as number;
    if (inRange(s.imbalanceRatio, RANGES.imbalanceRatio))
        out.imbalanceRatio = s.imbalanceRatio;
    if (inRange(s.heatGain, RANGES.heatGain))
        out.heatGain = s.heatGain;
    if (inRange(s.heatContrast, RANGES.heatContrast))
        out.heatContrast = s.heatContrast;
    if (inRange(s.heatMinFilter, RANGES.heatMinFilter))
        out.heatMinFilter = s.heatMinFilter;
    if (s.heatScale === 'auto' || s.heatScale === 'fixed')
        out.heatScale = s.heatScale;
    if (s.bigTradeUsd === null)
        out.bigTradeUsd = null;
    else if (inRange(s.bigTradeUsd, RANGES.bigTradeUsd))
        out.bigTradeUsd = s.bigTradeUsd;
    return out;
}
export function sanitizeLayoutOrderFlow2(raw: unknown): LayoutOrderFlow2 | null {
    if (!isPlainObject(raw) || typeof raw.active !== 'boolean')
        return null;
    return { active: raw.active, settings: sanitizeOrderFlow2Settings(raw.settings) };
}
export function layoutOrderFlow2FromBlob(raw: unknown): LayoutOrderFlow2 | null {
    if (useOrderFlow2Store.getState().on !== true)
        return null;
    return sanitizeLayoutOrderFlow2(raw);
}
export function captureLayoutOrderFlow2(symbol: string): LayoutOrderFlow2 | undefined {
    const s = useOrderFlow2Store.getState();
    if (s.on !== true)
        return undefined;
    return {
        active: s.active[String(symbol ?? '').toUpperCase()] === true,
        settings: sanitizeOrderFlow2Settings(s.settings),
    };
}
export function applyLayoutOrderFlow2(of2: LayoutOrderFlow2 | undefined, symbol: string): boolean {
    if (!of2)
        return false;
    const st = useOrderFlow2Store.getState();
    if (st.on !== true)
        return false;
    const clean = sanitizeLayoutOrderFlow2(of2);
    if (!clean || !symbol)
        return false;
    st.patchSettings(clean.settings);
    st.setActive(symbol, clean.active);
    return true;
}
