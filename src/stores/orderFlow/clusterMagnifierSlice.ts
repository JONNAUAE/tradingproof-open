import { defineOrderFlowSlice } from './types';
import { CLUSTER_RADII, type ClusterRadius, type ClusterMode } from '@/lib/footprint/clusterLod';
export const MAGNIFIER_IMBALANCE_MIN = 1.5;
export const MAGNIFIER_IMBALANCE_MAX = 5;
export const MAGNIFIER_IMBALANCE_DEFAULT = 3;
export const MAGNIFIER_COLUMN_MIN = 40;
export const MAGNIFIER_COLUMN_MAX = 140;
export const MAGNIFIER_COLUMN_DEFAULT = 68;
const MODES: readonly ClusterMode[] = ['bidask', 'delta', 'volume'];
export interface ClusterMagnifierSettings {
    enabled: boolean;
    radius: ClusterRadius;
    mode: ClusterMode;
    imbalanceRatio: number;
    showNumbers: boolean;
    columnWidthPx: number;
}
export interface ClusterMagnifierSlice {
    clusterMagnifier: ClusterMagnifierSettings;
    setClusterMagnifier: (patch: Partial<ClusterMagnifierSettings>) => void;
    toggleClusterMagnifier: () => void;
    resetClusterMagnifier: () => void;
}
export const CLUSTER_MAGNIFIER_DEFAULTS: ClusterMagnifierSettings = {
    enabled: false,
    radius: 3,
    mode: 'bidask',
    imbalanceRatio: MAGNIFIER_IMBALANCE_DEFAULT,
    showNumbers: true,
    columnWidthPx: MAGNIFIER_COLUMN_DEFAULT,
};
const clampRange = (v: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
export function sanitizeClusterMagnifier(base: ClusterMagnifierSettings, patch: Partial<ClusterMagnifierSettings>): ClusterMagnifierSettings {
    const next: ClusterMagnifierSettings = { ...base };
    if (patch.enabled !== undefined)
        next.enabled = !!patch.enabled;
    if (patch.radius !== undefined) {
        next.radius = (CLUSTER_RADII as readonly number[]).includes(Number(patch.radius))
            ? (Number(patch.radius) as ClusterRadius)
            : base.radius;
    }
    if (patch.mode !== undefined) {
        next.mode = MODES.includes(patch.mode as ClusterMode) ? (patch.mode as ClusterMode) : base.mode;
    }
    if (patch.imbalanceRatio !== undefined) {
        next.imbalanceRatio = clampRange(patch.imbalanceRatio, MAGNIFIER_IMBALANCE_MIN, MAGNIFIER_IMBALANCE_MAX, base.imbalanceRatio);
    }
    if (patch.showNumbers !== undefined)
        next.showNumbers = !!patch.showNumbers;
    if (patch.columnWidthPx !== undefined) {
        next.columnWidthPx = Math.round(clampRange(patch.columnWidthPx, MAGNIFIER_COLUMN_MIN, MAGNIFIER_COLUMN_MAX, base.columnWidthPx));
    }
    return next;
}
export const clusterMagnifierSlice = defineOrderFlowSlice<ClusterMagnifierSlice>({
    id: 'clusterMagnifier',
    create: (set, get) => ({
        clusterMagnifier: { ...CLUSTER_MAGNIFIER_DEFAULTS },
        setClusterMagnifier: (patch) => set({ clusterMagnifier: sanitizeClusterMagnifier(get().clusterMagnifier, patch) }),
        toggleClusterMagnifier: () => set({ clusterMagnifier: sanitizeClusterMagnifier(get().clusterMagnifier, { enabled: !get().clusterMagnifier.enabled }) }),
        resetClusterMagnifier: () => set({ clusterMagnifier: { ...CLUSTER_MAGNIFIER_DEFAULTS } }),
    }),
    persistKeys: ['clusterMagnifier'],
});
