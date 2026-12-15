'use client';
import { useGridStore } from '@/stores/gridStore';
import { useChartStore, type ChartType } from '@/stores/chartStore';
import type { GridPane } from '@/lib/multichart/gridLayout';
import { useTvDrawingRail } from '@/hooks/useTvDrawingFlags';
import { paneEffectiveSymbol } from '@/lib/multichart/activeChart';
import { panePriceScaleOf } from '@/lib/multichart/gridLayout';
import type { PriceScaleMode } from '@/lib/percentPriceScale';
export function useActivePane(): number | null {
    const rail = useTvDrawingRail();
    const id = useGridStore((s) => s.activePaneId);
    return rail && typeof id === 'number' ? id : null;
}
export interface ActivePaneChart {
    index: number;
    symbol: string;
    tf: GridPane['tf'];
    chartType: ChartType;
    priceScale: PriceScaleMode;
}
export function useActivePaneChart(): ActivePaneChart | null {
    const i = useActivePane();
    const pane = useGridStore((s) => (i === null ? null : s.panes[i] ?? null));
    const main = useChartStore((s) => (i === null ? '' : s.symbol));
    if (i === null || !pane)
        return null;
    const symbol = paneEffectiveSymbol(pane, main);
    return symbol ? { index: i, symbol, tf: pane.tf, chartType: pane.chartType, priceScale: panePriceScaleOf(pane) } : null;
}
