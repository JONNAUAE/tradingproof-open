import { useGridStore } from '@/stores/gridStore';
import { drawingTvRailOn } from '@/stores/drawingStore';
import { paneMenuSymbols, secondaryCountFor } from './gridLayout';
import { effectiveActivePane, paneEffectiveSymbol } from './activeChart';
import { useChartStore } from '@/stores/chartStore';
import type { GridPane } from './gridLayout';
import { setActivePaneKeys } from './activePaneKeys';
export function activePaneNow(): number | null {
    try {
        const s = useGridStore.getState();
        return effectiveActivePane(s.activePaneId, secondaryCountFor(s.layout), drawingTvRailOn());
    }
    catch {
        return null;
    }
}
export function activePaneInfoNow(): {
    index: number;
    pane: GridPane;
    symbol: string;
} | null {
    const i = activePaneNow();
    if (i === null)
        return null;
    try {
        const pane = useGridStore.getState().panes[i];
        if (!pane)
            return null;
        const symbol = paneEffectiveSymbol(pane, useChartStore.getState().symbol);
        return symbol ? { index: i, pane, symbol } : null;
    }
    catch {
        return null;
    }
}
setActivePaneKeys({
    active: () => {
        const a = activePaneInfoNow();
        return a ? { index: a.index, symbol: a.symbol, tf: a.pane.tf } : null;
    },
    setTf: (index, tf) => {
        const before = useGridStore.getState().panes[index]?.tf;
        useGridStore.getState().setPaneTf(index, tf);
        const after = useGridStore.getState().panes[index]?.tf;
        return after !== undefined && after !== before;
    },
    setSymbol: (index, symbol) => useGridStore.getState().setPaneSymbol(index, symbol.toLowerCase()),
    paneSymbols: (list) => paneMenuSymbols(list),
});
