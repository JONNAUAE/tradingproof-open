import { createStore } from 'zustand/vanilla';
import { getSymbolMeta, isOnNyGrid } from '@tp/types';
export const NY_DAY_GRID = 'ny17' as const;
export type SeriesDayGrid = typeof NY_DAY_GRID;
export function parseDayGrid(data: unknown): SeriesDayGrid | null {
    if (!data || typeof data !== 'object' || Array.isArray(data))
        return null;
    return (data as {
        dayGrid?: unknown;
    }).dayGrid === NY_DAY_GRID ? NY_DAY_GRID : null;
}
export const seriesDayGridStore = createStore<{
    tdGrid: SeriesDayGrid | null;
}>(() => ({ tdGrid: null }));
function isTwelveDataSymbol(symbol: string | null | undefined): boolean {
    return !!symbol && getSymbolMeta(symbol)?.source === 'twelvedata';
}
export function noteTdDayGrid(symbol: string | null | undefined, data: unknown): SeriesDayGrid | null {
    const grid = parseDayGrid(data);
    if (!isTwelveDataSymbol(symbol))
        return grid;
    const candles = data && typeof data === 'object' && !Array.isArray(data) ? (data as {
        candles?: unknown;
    }).candles : data;
    if (Array.isArray(candles) && candles.length > 0 && seriesDayGridStore.getState().tdGrid !== grid)
        seriesDayGridStore.setState({ tdGrid: grid });
    return grid;
}
export function tdDayGrid(): SeriesDayGrid | null {
    return seriesDayGridStore.getState().tdGrid;
}
export function symbolDayGridWith(tdGrid: SeriesDayGrid | null, symbol: string | null | undefined): SeriesDayGrid | null {
    return tdGrid !== null && isTwelveDataSymbol(symbol) ? tdGrid : null;
}
export function symbolDayGrid(symbol: string | null | undefined): SeriesDayGrid | null {
    return symbolDayGridWith(seriesDayGridStore.getState().tdGrid, symbol);
}
export function symbolDayGridAt(symbol: string | null | undefined, timeframe: string, openMs: number): SeriesDayGrid | null {
    const known = symbolDayGrid(symbol);
    if (known !== null || !isTwelveDataSymbol(symbol))
        return known;
    return Number.isFinite(openMs) && isOnNyGrid(openMs, timeframe) ? NY_DAY_GRID : null;
}
export function seriesLabelGrid(symbol: string | null | undefined, opts: {
    broker?: boolean;
} = {}): SeriesDayGrid | null {
    return opts.broker ? NY_DAY_GRID : symbolDayGrid(symbol);
}
export function _resetSeriesDayGridForTests(): void {
    seriesDayGridStore.setState({ tdGrid: null });
}
