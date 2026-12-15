import type { IndicatorCategory } from './registry';
export const DEFAULT_PANE_BY_CATEGORY: Readonly<Partial<Record<IndicatorCategory, number>>> = Object.freeze({
    trend: 0, volatility: 0, levels: 0, patterns: 0, mtf: 0, ai: 0,
    momentum: 1, statistical: 1, divergence: 2, volume: 3,
});
export const PRICE_PANE_INDICATOR_IDS: readonly string[] = Object.freeze([
    'volume_profile', 'vpoc', 'session_volume_profile', 'tpo',
]);
export const OWN_SCALE_PANE = 1;
export const OWN_SCALE_INDICATOR_IDS: readonly string[] = Object.freeze([
    'adx', 'aroon',
    'atr', 'natr', 'stddev', 'historical_vol', 'vix_proxy', 'bb_width',
    'chaikin_vol', 'ulcer_index', 'mass_index', 'rvi_vol', 'garman_klass',
    'yang_zhang', 'volatility_regime', 'choppiness', 'hv_ratio', 'true_range',
    'pkr', 'bbtrend',
    'mtf_trend', 'mtf_rsi', 'mtf_ema', 'mtf_structure', 'mtf_sr', 'mtf_confluence',
    'ai_confluence',
]);
const PRICE_PANE = new Set(PRICE_PANE_INDICATOR_IDS);
const OWN_SCALE = new Set(OWN_SCALE_INDICATOR_IDS);
export function hasOwnScale(id: string): boolean {
    return OWN_SCALE.has(id);
}
export const SUB_PANE_MAX = 32;
export interface PaneOccupant {
    readonly id: string;
    readonly pane?: number | null;
}
export function scalesClash(id: string, other: string): boolean {
    return id !== other && (OWN_SCALE.has(id) || OWN_SCALE.has(other));
}
export function nextFreeSubPane(inUse: readonly number[]): number | null {
    const max = inUse.reduce((m, p) => (p > m ? p : m), 0);
    if (max < SUB_PANE_MAX)
        return max + 1;
    for (let p = 1; p <= SUB_PANE_MAX; p++)
        if (!inUse.includes(p))
            return p;
    return null;
}
const isSubPane = (p: unknown): p is number => typeof p === 'number' && Number.isInteger(p) && p > 0 && p <= SUB_PANE_MAX;
const CATEGORY_SUB_PANES: readonly number[] = Object.freeze([...new Set([OWN_SCALE_PANE, ...Object.values(DEFAULT_PANE_BY_CATEGORY)])]
    .filter((p): p is number => isSubPane(p)));
export function paneAvoidingScaleClash(id: string, preferred: number, occupants: readonly PaneOccupant[]): number {
    if (!isSubPane(preferred))
        return preferred;
    let clash = false;
    const inUse: number[] = [];
    const onlySelf = new Map<number, boolean>();
    for (const o of occupants) {
        if (!o || !isSubPane(o.pane) || typeof o.id !== 'string')
            continue;
        inUse.push(o.pane);
        onlySelf.set(o.pane, (onlySelf.get(o.pane) ?? true) && o.id === id);
        if (o.pane === preferred && scalesClash(id, o.id))
            clash = true;
    }
    if (!clash)
        return preferred;
    const own = [...onlySelf].filter(([, self]) => self).map(([p]) => p).sort((a, b) => a - b);
    if (own.length > 0)
        return own[0];
    return nextFreeSubPane([...inUse, ...CATEGORY_SUB_PANES]) ?? nextFreeSubPane(inUse) ?? preferred;
}
export function defaultIndicatorPane(id: string, category: string | undefined, occupants?: readonly PaneOccupant[]): number {
    const base = basePane(id, category);
    return occupants ? paneAvoidingScaleClash(id, base, occupants) : base;
}
function basePane(id: string, category: string | undefined): number {
    if (PRICE_PANE.has(id))
        return 0;
    if (OWN_SCALE.has(id))
        return OWN_SCALE_PANE;
    if (category !== undefined && Object.prototype.hasOwnProperty.call(DEFAULT_PANE_BY_CATEGORY, category)) {
        const p = DEFAULT_PANE_BY_CATEGORY[category as IndicatorCategory];
        if (typeof p === 'number')
            return p;
    }
    return 1;
}
