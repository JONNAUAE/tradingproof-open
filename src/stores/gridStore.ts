import { create } from 'zustand';
import { devtools, persist, createJSONStorage, subscribeWithSelector } from 'zustand/middleware';
import { createSingleWriterStorage } from './chartStore';
import type { TimeframeId as Timeframe } from '@tp/types';
import { useReplayStore } from './replayStore';
import { isSecondarySyncWindow } from '../lib/syncWindowRole';
import { normalizeTfParam } from '../lib/deepLink';
import { DEFAULT_PANES, GRID_LAYOUTS, MAX_SECONDARY_PANES, clampLayoutForCap, isLayoutAllowed, normalizeChartTypeParam, normalizePanePriceScale, normalizePaneSymbol, sanitizePersistedGrid, secondaryCountFor, type GridLayout, type GridPane, } from '../lib/multichart/gridLayout';
import { activeChartSymbol, isActivePaneIndex } from '../lib/multichart/activeChart';
export interface AppliedGrid {
    layout: GridLayout;
    panes: GridPane[];
    syncCrosshair: boolean;
    syncCrosshairPrice: boolean;
}
export interface GridState {
    layout: GridLayout;
    panes: GridPane[];
    layoutBeforeReplay: GridLayout | null;
    syncCrosshair: boolean;
    syncCrosshairPrice: boolean;
    activePaneId: number | null;
    setActivePane: (id: number | null) => void;
    setLayout: (layout: GridLayout, maxPanes: number) => void;
    setPaneSymbol: (i: number, symbol: string) => void;
    setPaneTf: (i: number, tf: string) => void;
    setPaneChartType: (i: number, chartType: string) => void;
    setPanePriceScale: (i: number, mode: string) => void;
    togglePaneLink: (i: number) => void;
    promotePane: (i: number, primary: {
        symbol: string;
        tf: Timeframe;
    }) => {
        symbol: string;
        tf: Timeframe;
    } | null;
    setSyncCrosshair: (on: boolean) => void;
    setSyncCrosshairPrice: (on: boolean) => void;
    applyGrid: (grid: AppliedGrid | null | undefined, maxPanes: number) => void;
    _onReplayActive: (active: boolean) => void;
}
export function partializeGridState(state: Pick<GridState, 'layout' | 'panes' | 'layoutBeforeReplay' | 'syncCrosshair' | 'syncCrosshairPrice'>): {
    layout: GridLayout;
    panes: GridPane[];
    syncCrosshair: boolean;
    syncCrosshairPrice: boolean;
} {
    return {
        layout: state.layoutBeforeReplay ?? state.layout,
        panes: state.panes,
        syncCrosshair: state.syncCrosshair,
        syncCrosshairPrice: state.syncCrosshairPrice,
    };
}
const clonePanes = (panes: readonly GridPane[]): GridPane[] => panes.map(p => ({ ...p }));
export const useGridStore = create<GridState>()(devtools(persist(subscribeWithSelector((set, get) => ({
    layout: '1' as GridLayout,
    panes: clonePanes(DEFAULT_PANES),
    layoutBeforeReplay: null,
    syncCrosshair: true,
    syncCrosshairPrice: true,
    activePaneId: null,
    setActivePane: (id) => {
        const s = get();
        if (id !== null && !isActivePaneIndex(id, secondaryCountFor(s.layout)))
            return;
        if (s.activePaneId === id)
            return;
        set({ activePaneId: id });
    },
    setLayout: (layout, maxPanes) => {
        if (!GRID_LAYOUTS.includes(layout))
            return;
        if (!isLayoutAllowed(layout, maxPanes))
            return;
        if (useReplayStore.getState().active)
            return;
        set({ layout, layoutBeforeReplay: null, activePaneId: null });
    },
    setPaneSymbol: (i, symbol) => {
        if (i < 0 || i >= MAX_SECONDARY_PANES)
            return;
        const valid = normalizePaneSymbol(symbol);
        if (valid === null)
            return;
        set((s) => ({
            panes: s.panes.map((p, idx) => idx === i ? { ...p, symbol: valid, linked: false } : p),
        }));
    },
    setPaneTf: (i, tf) => {
        if (i < 0 || i >= MAX_SECONDARY_PANES)
            return;
        const valid = normalizeTfParam(tf);
        if (valid === null)
            return;
        set((s) => ({
            panes: s.panes.map((p, idx) => (idx === i ? { ...p, tf: valid } : p)),
        }));
    },
    setPaneChartType: (i, chartType) => {
        if (i < 0 || i >= MAX_SECONDARY_PANES)
            return;
        const valid = normalizeChartTypeParam(chartType);
        if (valid === null)
            return;
        set((s) => ({
            panes: s.panes.map((p, idx) => (idx === i ? { ...p, chartType: valid } : p)),
        }));
    },
    setPanePriceScale: (i, mode) => {
        if (i < 0 || i >= MAX_SECONDARY_PANES)
            return;
        const valid = normalizePanePriceScale(mode);
        if (valid === null)
            return;
        set((s) => ({
            panes: s.panes.map((p, idx) => {
                if (idx !== i)
                    return p;
                const { priceScale: _prev, ...rest } = p;
                return valid === 'linear' ? rest : { ...rest, priceScale: valid };
            }),
        }));
    },
    togglePaneLink: (i) => {
        if (i < 0 || i >= MAX_SECONDARY_PANES)
            return;
        set((s) => ({
            panes: s.panes.map((p, idx) => (idx === i ? { ...p, linked: !p.linked } : p)),
        }));
    },
    promotePane: (i, primary) => {
        if (i < 0 || i >= MAX_SECONDARY_PANES)
            return null;
        if (useReplayStore.getState().active)
            return null;
        const primarySymbol = (primary.symbol ?? '').trim().toLowerCase();
        if (!primarySymbol)
            return null;
        const s = get();
        if (i >= secondaryCountFor(s.layout))
            return null;
        const pane = s.panes[i];
        const target = { symbol: pane.linked ? primarySymbol : pane.symbol, tf: pane.tf };
        set({
            layout: '1',
            layoutBeforeReplay: null,
            activePaneId: null,
            panes: s.panes.map((p, idx) => idx === i
                ? { symbol: primarySymbol, tf: primary.tf, linked: false, chartType: p.chartType, ...(p.priceScale ? { priceScale: p.priceScale } : {}) }
                : p),
        });
        return target;
    },
    setSyncCrosshair: (on) => set({ syncCrosshair: on === true }),
    setSyncCrosshairPrice: (on) => set({ syncCrosshairPrice: on === true }),
    applyGrid: (grid, maxPanes) => {
        if (!grid)
            return;
        if (useReplayStore.getState().active)
            return;
        const clean = sanitizePersistedGrid(grid);
        const layout = clampLayoutForCap(clean.layout, maxPanes);
        set({
            layout,
            panes: clean.panes,
            syncCrosshair: clean.syncCrosshair,
            syncCrosshairPrice: clean.syncCrosshairPrice,
            layoutBeforeReplay: null,
            activePaneId: null,
        });
    },
    _onReplayActive: (active) => {
        const s = get();
        if (active) {
            if (s.layout !== '1')
                set({ layoutBeforeReplay: s.layout, layout: '1', activePaneId: null });
        }
        else if (s.layoutBeforeReplay) {
            set({ layout: s.layoutBeforeReplay, layoutBeforeReplay: null });
        }
    },
})), {
    name: 'tpopen_grid_store',
    version: 1,
    storage: createJSONStorage(() => createSingleWriterStorage(localStorage, isSecondarySyncWindow)),
    partialize: (state) => partializeGridState(state),
    merge: (persisted, current) => ({ ...current, ...sanitizePersistedGrid(persisted) }),
}), { name: 'TradingProofGridStore' }));
export function activeChartSymbolNow(primarySymbol: string | null | undefined, railOn: boolean): string | null {
    const s = useGridStore.getState();
    return activeChartSymbol({ railOn, activePaneId: s.activePaneId, layout: s.layout, panes: s.panes, primarySymbol });
}
if (typeof window !== 'undefined') {
    useReplayStore.subscribe((s) => s.active, (active) => useGridStore.getState()._onReplayActive(active));
}
