import { defineOrderFlowSlice } from './types';
export const STOP_RUN_OPACITY_MIN = 0.2;
export const STOP_RUN_OPACITY_MAX = 1;
export const STOP_RUN_OPACITY_DEFAULT = 0.85;
export type StopRunMinMode = 'auto' | 'usd';
export interface StopRunSettings {
    enabled: boolean;
    showSell: boolean;
    showBuy: boolean;
    minMode: StopRunMinMode;
    minUsd: number;
    minRangeBins: number;
    requireLiq: boolean;
    showLabels: boolean;
    opacity: number;
}
export interface StopRunSlice {
    stopRun: StopRunSettings;
    setStopRun: (patch: Partial<StopRunSettings>) => void;
    setStopRunEnabled: (enabled: boolean) => void;
    resetStopRun: () => void;
}
export const STOP_RUN_MIN_RANGE_BINS_DEFAULT = 2;
export const STOP_RUN_DEFAULTS: StopRunSettings = {
    enabled: false,
    showSell: true,
    showBuy: true,
    minMode: 'auto',
    minUsd: 0,
    minRangeBins: STOP_RUN_MIN_RANGE_BINS_DEFAULT,
    requireLiq: false,
    showLabels: true,
    opacity: STOP_RUN_OPACITY_DEFAULT,
};
export function sanitizeStopRun(base: StopRunSettings, patch: Partial<StopRunSettings>): StopRunSettings {
    const next: StopRunSettings = { ...base };
    if (patch.enabled !== undefined)
        next.enabled = !!patch.enabled;
    if (patch.showSell !== undefined)
        next.showSell = !!patch.showSell;
    if (patch.showBuy !== undefined)
        next.showBuy = !!patch.showBuy;
    if (patch.minMode !== undefined)
        next.minMode = patch.minMode === 'usd' ? 'usd' : 'auto';
    if (patch.minUsd !== undefined) {
        const v = Number(patch.minUsd);
        next.minUsd = Number.isFinite(v) && v >= 0 ? v : base.minUsd;
    }
    if (patch.minRangeBins !== undefined) {
        const v = Math.floor(Number(patch.minRangeBins));
        next.minRangeBins = Number.isFinite(v) && v >= 1 ? Math.min(1000, v) : base.minRangeBins;
    }
    if (patch.requireLiq !== undefined)
        next.requireLiq = !!patch.requireLiq;
    if (patch.showLabels !== undefined)
        next.showLabels = !!patch.showLabels;
    if (patch.opacity !== undefined) {
        const o = Number(patch.opacity);
        next.opacity = Number.isFinite(o)
            ? Math.min(STOP_RUN_OPACITY_MAX, Math.max(STOP_RUN_OPACITY_MIN, o))
            : base.opacity;
    }
    return next;
}
export const stopRunSlice = defineOrderFlowSlice<StopRunSlice>({
    id: 'stopRun',
    create: (set, get) => ({
        stopRun: { ...STOP_RUN_DEFAULTS },
        setStopRun: (patch) => set({ stopRun: sanitizeStopRun(get().stopRun, patch) }),
        setStopRunEnabled: (enabled) => set({ stopRun: sanitizeStopRun(get().stopRun, { enabled }) }),
        resetStopRun: () => set({ stopRun: { ...STOP_RUN_DEFAULTS } }),
    }),
    persistKeys: ['stopRun'],
});
