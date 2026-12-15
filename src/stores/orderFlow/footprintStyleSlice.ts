import { defineOrderFlowSlice } from './types';
import { clampFootprintThresholdPx, FOOTPRINT_THRESHOLD_PX_DEFAULT, } from '@/lib/footprint/lod';
export const FOOTPRINT_IMBALANCE_MIN = 1.5;
export const FOOTPRINT_IMBALANCE_MAX = 5;
export const FOOTPRINT_IMBALANCE_DEFAULT = 3;
export interface FootprintStyleSettings {
    autoTransform: boolean;
    thresholdPx: number;
    imbalanceRatio: number;
    minVol: number;
    showNumbers: boolean;
    compactNumbers: boolean;
    showDeltaRow: boolean;
    stackedBorder: boolean;
    absorptionMarker: boolean;
    pocBorder: boolean;
}
export interface FootprintStyleSlice {
    footprintStyle: FootprintStyleSettings;
    setFootprintStyle: (patch: Partial<FootprintStyleSettings>) => void;
    resetFootprintStyle: () => void;
}
export const FOOTPRINT_STYLE_DEFAULTS: FootprintStyleSettings = {
    autoTransform: true,
    thresholdPx: FOOTPRINT_THRESHOLD_PX_DEFAULT,
    imbalanceRatio: FOOTPRINT_IMBALANCE_DEFAULT,
    minVol: 0,
    showNumbers: true,
    compactNumbers: true,
    showDeltaRow: true,
    stackedBorder: true,
    absorptionMarker: true,
    pocBorder: true,
};
export function sanitizeFootprintStyle(base: FootprintStyleSettings, patch: Partial<FootprintStyleSettings>): FootprintStyleSettings {
    const next: FootprintStyleSettings = { ...base };
    if (patch.autoTransform !== undefined)
        next.autoTransform = !!patch.autoTransform;
    if (patch.thresholdPx !== undefined)
        next.thresholdPx = clampFootprintThresholdPx(patch.thresholdPx);
    if (patch.imbalanceRatio !== undefined) {
        const r = Number(patch.imbalanceRatio);
        next.imbalanceRatio = Number.isFinite(r)
            ? Math.min(FOOTPRINT_IMBALANCE_MAX, Math.max(FOOTPRINT_IMBALANCE_MIN, r))
            : base.imbalanceRatio;
    }
    if (patch.minVol !== undefined) {
        const v = Number(patch.minVol);
        next.minVol = Number.isFinite(v) && v >= 0 ? v : base.minVol;
    }
    if (patch.showNumbers !== undefined)
        next.showNumbers = !!patch.showNumbers;
    if (patch.compactNumbers !== undefined)
        next.compactNumbers = !!patch.compactNumbers;
    if (patch.showDeltaRow !== undefined)
        next.showDeltaRow = !!patch.showDeltaRow;
    if (patch.stackedBorder !== undefined)
        next.stackedBorder = !!patch.stackedBorder;
    if (patch.absorptionMarker !== undefined)
        next.absorptionMarker = !!patch.absorptionMarker;
    if (patch.pocBorder !== undefined)
        next.pocBorder = !!patch.pocBorder;
    return next;
}
export const footprintStyleSlice = defineOrderFlowSlice<FootprintStyleSlice>({
    id: 'footprintStyle',
    create: (set, get) => ({
        footprintStyle: { ...FOOTPRINT_STYLE_DEFAULTS },
        setFootprintStyle: (patch) => set({ footprintStyle: sanitizeFootprintStyle(get().footprintStyle, patch) }),
        resetFootprintStyle: () => set({ footprintStyle: { ...FOOTPRINT_STYLE_DEFAULTS } }),
    }),
    persistKeys: ['footprintStyle'],
});
