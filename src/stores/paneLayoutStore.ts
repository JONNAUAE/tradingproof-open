import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { LayerPlacement, PaneLayoutState, PlacementState } from '@tp/types';
import { createSingleWriterStorage, useChartStore } from '@/stores/chartStore';
import { useOrderFlowStore } from '@/stores/orderFlowStore';
import { isSecondarySyncWindow } from '@/lib/syncWindowRole';
import { applyPaneLayoutInput, enforceUniqueLayerZ, isPlaceableChartLayer, orphanPlacementKeys, placementPaneKey, sameLayerPlacement, samePaneLayout, sanitizePaneLayout, sanitizePlacementEntry, sanitizePlacements, sanitizePlacementState, PLACEMENT_KEY_RE, PLACEMENTS_MAX, type PaneApplyResult, } from '@/lib/paneLayout';
export const PANE_LAYOUT_STORAGE_KEY = 'tradingproof_pane_layout';
export interface PaneLayoutStoreState {
    paneLayout: PaneLayoutState | null;
    placements: Record<string, LayerPlacement>;
    setPaneLayout: (next: PaneLayoutState | null) => void;
    setPlacement: (key: string, placement: LayerPlacement | null) => void;
    resetPaneLayout: () => void;
    resetPlacements: () => void;
    replacePlacementState: (state: PlacementState | null) => void;
}
type Persisted = Pick<PaneLayoutStoreState, 'paneLayout' | 'placements'>;
export function partializePaneLayoutState(s: Persisted): Persisted {
    return { paneLayout: s.paneLayout, placements: s.placements };
}
export function mergePersistedPaneLayout<S extends Persisted>(persisted: unknown, current: S): S {
    const p = (persisted !== null && typeof persisted === 'object' ? persisted : {}) as Partial<Record<keyof Persisted, unknown>>;
    return {
        ...current,
        paneLayout: p.paneLayout == null ? null : sanitizePaneLayout(p.paneLayout),
        placements: sanitizePlacements(p.placements),
    };
}
export const usePaneLayoutStore = create<PaneLayoutStoreState>()(persist((set, get) => ({
    paneLayout: null,
    placements: {},
    setPaneLayout: (next) => {
        if (next === null) {
            if (get().paneLayout !== null)
                set({ paneLayout: null });
            return;
        }
        const clean = sanitizePaneLayout(next);
        if (!clean)
            return;
        if (samePaneLayout(get().paneLayout, clean))
            return;
        set({ paneLayout: clean });
    },
    setPlacement: (key, placement) => {
        if (typeof key !== 'string' || key === '__proto__' || !PLACEMENT_KEY_RE.test(key))
            return;
        const cur = get().placements;
        const has = Object.prototype.hasOwnProperty.call(cur, key);
        if (placement === null) {
            if (!has)
                return;
            const next: Record<string, LayerPlacement> = { ...cur };
            delete next[key];
            set({ placements: isPlaceableChartLayer(key) ? { ...enforceUniqueLayerZ(next) } : next });
            return;
        }
        const clean = sanitizePlacementEntry(key, placement);
        if (!clean)
            return;
        if (has && sameLayerPlacement(cur[key], clean))
            return;
        if (!has && Object.keys(cur).length >= PLACEMENTS_MAX)
            return;
        const next: Record<string, LayerPlacement> = { ...cur, [key]: clean };
        set({ placements: isPlaceableChartLayer(key) ? { ...enforceUniqueLayerZ(next, [key]) } : next });
    },
    resetPaneLayout: () => {
        if (get().paneLayout !== null)
            set({ paneLayout: null });
    },
    resetPlacements: () => {
        if (Object.keys(get().placements).length > 0)
            set({ placements: {} });
    },
    replacePlacementState: (state) => {
        const clean = sanitizePlacementState(state);
        if (!clean)
            return;
        if (clean.paneLayout)
            get().setPaneLayout(clean.paneLayout);
        const cur = get().placements;
        const incoming = Object.keys(clean.layers);
        const active = useChartStore.getState().activeIndicators;
        const drop = new Set(orphanPlacementKeys(cur, Array.isArray(active) ? active : []).filter((k) => !incoming.includes(k)));
        const merged: Record<string, LayerPlacement> = {};
        for (const [k, v] of Object.entries(cur))
            if (!drop.has(k))
                merged[k] = v;
        for (const [k, v] of Object.entries(clean.layers)) {
            const had = Object.prototype.hasOwnProperty.call(merged, k);
            if (!had && Object.keys(merged).length >= PLACEMENTS_MAX)
                continue;
            merged[k] = had && sameLayerPlacement(merged[k], v) ? merged[k] : v;
        }
        const next = enforceUniqueLayerZ(merged, incoming);
        const keys = Object.keys(next);
        const same = keys.length === Object.keys(cur).length
            && keys.every((k) => Object.prototype.hasOwnProperty.call(cur, k) && next[k] === cur[k]);
        if (same)
            return;
        set({ placements: { ...next } });
    },
}), {
    name: PANE_LAYOUT_STORAGE_KEY,
    version: 1,
    storage: createJSONStorage(() => createSingleWriterStorage(localStorage, isSecondarySyncWindow)),
    partialize: (s: PaneLayoutStoreState): Persisted => partializePaneLayoutState(s),
    merge: (persisted: unknown, current: PaneLayoutStoreState): PaneLayoutStoreState => mergePersistedPaneLayout(persisted, current),
}));
export function applyPaneHeights(patch: Record<string, number | null>): PaneApplyResult {
    return applyPaneLayoutInput({ heights: patch }, usePaneLayoutStore.getState(), useChartStore.getState());
}
export { buildPlacementState } from '@/lib/paneLayout';
export function usePlacementPaneKey(): string {
    const placements = usePaneLayoutStore((s) => s.placements);
    const liquidations = useOrderFlowStore((s) => s.liquidations.enabled);
    const tradeBubbles = useOrderFlowStore((s) => s.tradeBubbles.enabled);
    const sweeps = useOrderFlowStore((s) => s.sweeps.enabled);
    const stopRun = useOrderFlowStore((s) => s.stopRun.enabled);
    return useMemo(() => placementPaneKey(placements, { liquidations, trade_bubbles: tradeBubbles, sweeps, stop_run: stopRun }), [placements, liquidations, tradeBubbles, sweeps, stopRun]);
}
export function _resetPaneLayoutStoreForTests(): void {
    usePaneLayoutStore.setState({ paneLayout: null, placements: {} });
}
