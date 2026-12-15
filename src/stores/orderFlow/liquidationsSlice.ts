import { defineOrderFlowSlice } from './types';
export const LIQ_OPACITY_MIN = 0.2;
export const LIQ_OPACITY_MAX = 1;
export const LIQ_OPACITY_DEFAULT = 0.9;
export type LiqMinMode = 'auto' | 'usd';
export type LiqStyle = 'circle' | 'marks';
export interface LiquidationsSettings {
    enabled: boolean;
    showShorts: boolean;
    showLongs: boolean;
    minMode: LiqMinMode;
    minUsd: number;
    style: LiqStyle;
    showRange: boolean;
    opacity: number;
}
export interface LiquidationsSlice {
    liquidations: LiquidationsSettings;
    setLiquidations: (patch: Partial<LiquidationsSettings>) => void;
    setLiquidationsEnabled: (enabled: boolean) => void;
    resetLiquidations: () => void;
}
export const LIQUIDATIONS_DEFAULTS: LiquidationsSettings = {
    enabled: false,
    showShorts: true,
    showLongs: true,
    minMode: 'auto',
    minUsd: 0,
    style: 'circle',
    showRange: true,
    opacity: LIQ_OPACITY_DEFAULT,
};
export function sanitizeLiquidations(base: LiquidationsSettings, patch: Partial<LiquidationsSettings>): LiquidationsSettings {
    const next: LiquidationsSettings = { ...base };
    if (patch.enabled !== undefined)
        next.enabled = !!patch.enabled;
    if (patch.showShorts !== undefined)
        next.showShorts = !!patch.showShorts;
    if (patch.showLongs !== undefined)
        next.showLongs = !!patch.showLongs;
    if (patch.minMode !== undefined)
        next.minMode = patch.minMode === 'usd' ? 'usd' : 'auto';
    if (patch.minUsd !== undefined) {
        const v = Number(patch.minUsd);
        next.minUsd = Number.isFinite(v) && v >= 0 ? v : base.minUsd;
    }
    if (patch.style !== undefined)
        next.style = patch.style === 'marks' ? 'marks' : 'circle';
    if (patch.showRange !== undefined)
        next.showRange = !!patch.showRange;
    if (patch.opacity !== undefined) {
        const o = Number(patch.opacity);
        next.opacity = Number.isFinite(o)
            ? Math.min(LIQ_OPACITY_MAX, Math.max(LIQ_OPACITY_MIN, o))
            : base.opacity;
    }
    return next;
}
export const liquidationsSlice = defineOrderFlowSlice<LiquidationsSlice>({
    id: 'liquidations',
    create: (set, get) => ({
        liquidations: { ...LIQUIDATIONS_DEFAULTS },
        setLiquidations: (patch) => set({ liquidations: sanitizeLiquidations(get().liquidations, patch) }),
        setLiquidationsEnabled: (enabled) => set({ liquidations: sanitizeLiquidations(get().liquidations, { enabled }) }),
        resetLiquidations: () => set({ liquidations: { ...LIQUIDATIONS_DEFAULTS } }),
    }),
    persistKeys: ['liquidations'],
});
