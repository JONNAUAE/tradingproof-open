import { defineOrderFlowSlice } from './types';
export const SWEEP_OPACITY_MIN = 0.2;
export const SWEEP_OPACITY_MAX = 1;
export const SWEEP_OPACITY_DEFAULT = 0.85;
export type SweepMinMode = 'auto' | 'usd';
export interface SweepsSettings {
    enabled: boolean;
    showBuy: boolean;
    showSell: boolean;
    minMode: SweepMinMode;
    minUsd: number;
    minLevels: number;
    showLabels: boolean;
    opacity: number;
}
export interface SweepsSlice {
    sweeps: SweepsSettings;
    setSweeps: (patch: Partial<SweepsSettings>) => void;
    setSweepsEnabled: (enabled: boolean) => void;
    resetSweeps: () => void;
}
export const SWEEP_MIN_LEVELS_DEFAULT = 3;
export const SWEEPS_DEFAULTS: SweepsSettings = {
    enabled: false,
    showBuy: true,
    showSell: true,
    minMode: 'auto',
    minUsd: 0,
    minLevels: SWEEP_MIN_LEVELS_DEFAULT,
    showLabels: true,
    opacity: SWEEP_OPACITY_DEFAULT,
};
export function sanitizeSweeps(base: SweepsSettings, patch: Partial<SweepsSettings>): SweepsSettings {
    const next: SweepsSettings = { ...base };
    if (patch.enabled !== undefined)
        next.enabled = !!patch.enabled;
    if (patch.showBuy !== undefined)
        next.showBuy = !!patch.showBuy;
    if (patch.showSell !== undefined)
        next.showSell = !!patch.showSell;
    if (patch.minMode !== undefined)
        next.minMode = patch.minMode === 'usd' ? 'usd' : 'auto';
    if (patch.minUsd !== undefined) {
        const v = Number(patch.minUsd);
        next.minUsd = Number.isFinite(v) && v >= 0 ? v : base.minUsd;
    }
    if (patch.minLevels !== undefined) {
        const v = Math.floor(Number(patch.minLevels));
        next.minLevels = Number.isFinite(v) && v >= 1 ? Math.min(1000, v) : base.minLevels;
    }
    if (patch.showLabels !== undefined)
        next.showLabels = !!patch.showLabels;
    if (patch.opacity !== undefined) {
        const o = Number(patch.opacity);
        next.opacity = Number.isFinite(o)
            ? Math.min(SWEEP_OPACITY_MAX, Math.max(SWEEP_OPACITY_MIN, o))
            : base.opacity;
    }
    return next;
}
export const sweepsSlice = defineOrderFlowSlice<SweepsSlice>({
    id: 'sweeps',
    create: (set, get) => ({
        sweeps: { ...SWEEPS_DEFAULTS },
        setSweeps: (patch) => set({ sweeps: sanitizeSweeps(get().sweeps, patch) }),
        setSweepsEnabled: (enabled) => set({ sweeps: sanitizeSweeps(get().sweeps, { enabled }) }),
        resetSweeps: () => set({ sweeps: { ...SWEEPS_DEFAULTS } }),
    }),
    persistKeys: ['sweeps'],
});
