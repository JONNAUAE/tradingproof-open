import type { ChartType } from '@/stores/chartStore';
import type { TimeframeId as Timeframe } from '@tp/types';
import { CHART_SYMBOLS, DEEP_LINK_TIMEFRAMES, normalizeSymbolParam, normalizeTfParam, } from '@/lib/deepLink';
import { parsePriceScaleMode, type PriceScaleMode } from '@/lib/percentPriceScale';
export type GridLayout = '1' | '1x2' | '2x2' | '2x3' | '3x3' | '4x4';
export const GRID_LAYOUTS: readonly GridLayout[] = ['1', '1x2', '2x2', '2x3', '3x3', '4x4'];
export const GRID_DIMS: Record<GridLayout, {
    rows: number;
    cols: number;
}> = {
    '1': { rows: 1, cols: 1 },
    '1x2': { rows: 1, cols: 2 },
    '2x2': { rows: 2, cols: 2 },
    '2x3': { rows: 2, cols: 3 },
    '3x3': { rows: 3, cols: 3 },
    '4x4': { rows: 4, cols: 4 },
};
export function gridDimsFor(layout: GridLayout): {
    rows: number;
    cols: number;
} {
    return GRID_DIMS[layout];
}
export const PANES_FOR_LAYOUT: Record<GridLayout, number> = Object.fromEntries(GRID_LAYOUTS.map((l) => [l, GRID_DIMS[l].rows * GRID_DIMS[l].cols])) as Record<GridLayout, number>;
export const MAX_SECONDARY_PANES = 15;
export function layoutDisplay(layout: GridLayout): string {
    return layout === '1' ? '1' : layout.replace('x', '×');
}
export function secondaryCountFor(layout: GridLayout): number {
    return PANES_FOR_LAYOUT[layout] - 1;
}
export function isLayoutAllowed(layout: GridLayout, maxPanes: number): boolean {
    return PANES_FOR_LAYOUT[layout] <= maxPanes;
}
export function clampLayoutForCap(layout: GridLayout, maxPanes: number): GridLayout {
    if (isLayoutAllowed(layout, maxPanes))
        return layout;
    for (let i = GRID_LAYOUTS.indexOf(layout) - 1; i >= 0; i--) {
        if (isLayoutAllowed(GRID_LAYOUTS[i], maxPanes))
            return GRID_LAYOUTS[i];
    }
    return '1';
}
export interface GridPane {
    symbol: string;
    tf: Timeframe;
    linked: boolean;
    chartType: ChartType;
    priceScale?: Exclude<PriceScaleMode, 'linear'>;
}
export function normalizePanePriceScale(value: unknown): PriceScaleMode | null {
    return parsePriceScaleMode(value);
}
export function panePriceScaleOf(pane: Pick<GridPane, 'priceScale'> | null | undefined): PriceScaleMode {
    const m = normalizePanePriceScale(pane?.priceScale);
    return m ?? 'linear';
}
export const PANE_TIMEFRAMES: readonly Timeframe[] = DEEP_LINK_TIMEFRAMES;
export const PANE_SYMBOLS: readonly string[] = CHART_SYMBOLS;
export function normalizePaneSymbol(raw: unknown): string | null {
    return typeof raw === 'string' ? normalizeSymbolParam(raw, PANE_SYMBOLS) : null;
}
export function paneMenuSymbols(available: readonly string[]): string[] {
    return available.filter(s => normalizePaneSymbol(s) !== null);
}
export const PANE_CHART_TYPES: readonly ChartType[] = [
    'candlestick', 'heikin_ashi', 'hollow', 'bars', 'line', 'area', 'baseline', 'renko',
    'footprint',
];
export const DEFAULT_PANE_CHART_TYPE: ChartType = 'candlestick';
export function normalizeChartTypeParam(value: unknown): ChartType | null {
    return PANE_CHART_TYPES.includes(value as ChartType) ? (value as ChartType) : null;
}
export const DEFAULT_PANES: readonly GridPane[] = [
    { symbol: 'ethusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'solusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'bnbusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'xrpusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'adausdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'dogeusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'avaxusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'linkusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'dotusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'ltcusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'atomusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'nearusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'uniusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'arbusdt', tf: '1h', linked: false, chartType: 'candlestick' },
    { symbol: 'opusdt', tf: '1h', linked: false, chartType: 'candlestick' },
];
export function sanitizePersistedGrid(persisted: unknown): {
    layout: GridLayout;
    panes: GridPane[];
    syncCrosshair: boolean;
    syncCrosshairPrice: boolean;
} {
    const p = (persisted ?? {}) as {
        layout?: unknown;
        panes?: unknown;
        syncCrosshair?: unknown;
        syncCrosshairPrice?: unknown;
    };
    const layout = GRID_LAYOUTS.includes(p.layout as GridLayout) ? (p.layout as GridLayout) : '1';
    const rawPanes: unknown[] = Array.isArray(p.panes) ? p.panes : [];
    const panes = DEFAULT_PANES.map((def, i) => {
        const raw = (rawPanes[i] ?? {}) as {
            symbol?: unknown;
            tf?: unknown;
            linked?: unknown;
            chartType?: unknown;
            priceScale?: unknown;
        };
        const pane: GridPane = {
            symbol: normalizePaneSymbol(raw.symbol) ?? def.symbol,
            tf: normalizeTfParam(typeof raw.tf === 'string' ? raw.tf : null) ?? def.tf,
            linked: raw.linked === true,
            chartType: normalizeChartTypeParam(raw.chartType) ?? DEFAULT_PANE_CHART_TYPE,
        };
        const scale = normalizePanePriceScale(raw.priceScale);
        if (scale === 'log' || scale === 'percent')
            pane.priceScale = scale;
        return pane;
    });
    return {
        layout,
        panes,
        syncCrosshair: sanitizeSyncFlag(p.syncCrosshair),
        syncCrosshairPrice: sanitizeSyncFlag(p.syncCrosshairPrice),
    };
}
export function sanitizeSyncFlag(value: unknown): boolean {
    return value === false ? false : true;
}
export const MULTICHART_I18N_KEYS = [
    'switcherLabel',
    'title',
    'layoutSingle',
    'layout1x2',
    'layout2x2',
    'layout2x3',
    'layout3x3',
    'layout4x4',
    'locked',
    'replayBlocked',
    'syncGroupLabel',
    'syncCrosshair',
    'syncCrosshairPrice',
    'syncCrosshairPriceHint',
] as const;
export const LAYOUT_LABEL_KEY: Record<GridLayout, (typeof MULTICHART_I18N_KEYS)[number]> = {
    '1': 'layoutSingle',
    '1x2': 'layout1x2',
    '2x2': 'layout2x2',
    '2x3': 'layout2x3',
    '3x3': 'layout3x3',
    '4x4': 'layout4x4',
};
