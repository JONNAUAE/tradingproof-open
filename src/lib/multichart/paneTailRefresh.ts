import type { OHLCV } from '@tp/types';
import { NY_GRID_ANCHORED_TIMEFRAMES, TF_MS, isOnNyGrid, nyGridBucketEnd, nyGridBucketStart, nyGridNextBucket } from '@tp/types';
import { marketSessionFor } from '@/lib/marketDataRouting';
import { mergeFreshCandles, pageContiguous } from '@/lib/candleMerge';
import { NY_DAY_GRID, type SeriesDayGrid } from '@/lib/seriesDayGrid';
export const PANE_TD_SETTLE_MS = 60000;
export const PANE_MAX_TIMER_MS = 2147483647;
const NY_TFS: ReadonlySet<string> = new Set(NY_GRID_ANCHORED_TIMEFRAMES);
export interface PaneBucket {
    openMs: number;
    closeMs: number;
}
export function paneNextBucket(fromMs: number, timeframe: string, lastTime: number | null | undefined, grid: SeriesDayGrid | null | undefined): PaneBucket | null {
    const bucketMs = (TF_MS as Record<string, number>)[timeframe];
    if (!Number.isFinite(fromMs) || !(bucketMs > 0))
        return null;
    if (grid === NY_DAY_GRID && NY_TFS.has(timeframe)) {
        let openMs = nyGridBucketStart(fromMs, timeframe);
        let closeMs = nyGridBucketEnd(fromMs, timeframe);
        if (!(closeMs > fromMs)) {
            const next = nyGridNextBucket(fromMs, timeframe);
            if (next) {
                openMs = next.start;
                closeMs = next.end;
            }
        }
        if (Number.isFinite(openMs) && closeMs > fromMs && closeMs > openMs)
            return { openMs, closeMs };
    }
    const phase = typeof lastTime === 'number' && Number.isFinite(lastTime) ? ((lastTime % bucketMs) + bucketMs) % bucketMs : 0;
    const closeMs = phase + (Math.floor((fromMs - phase) / bucketMs) + 1) * bucketMs;
    return { openMs: closeMs - bucketMs, closeMs };
}
export function paneBucketTraded(symbol: string, openMs: number, closeMs: number): boolean {
    if (!Number.isFinite(openMs) || !Number.isFinite(closeMs))
        return false;
    const s = marketSessionFor(symbol, openMs);
    if (s.open)
        return true;
    return s.nextOpenMs != null && s.nextOpenMs < closeMs;
}
export interface PaneTailPage {
    candles?: unknown;
    source?: unknown;
    historyStatus?: unknown;
    broker?: unknown;
    dayGrid?: unknown;
    nyGridCut?: unknown;
}
export function paneTailUsable(page: PaneTailPage | null | undefined): boolean {
    return !!page && Array.isArray(page.candles) && page.candles.length > 0 &&
        page.source !== 'mock' && page.source !== 'loading' && !page.historyStatus && !page.broker;
}
export function paneCleanCandles(candles: unknown): OHLCV[] {
    const list = (Array.isArray(candles) ? candles : []) as OHLCV[];
    return list.filter(c => !!c && Number.isFinite(c.time) && Number.isFinite(c.close)).sort((a, b) => a.time - b.time);
}
const finiteNum = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
export function pageDayGrid(page: PaneTailPage | null | undefined): SeriesDayGrid | null {
    return page?.dayGrid === NY_DAY_GRID ? NY_DAY_GRID : null;
}
export function pageNyGridCut(page: PaneTailPage | null | undefined): number | undefined {
    return pageDayGrid(page) ? finiteNum(page?.nyGridCut) : undefined;
}
export function paneGridChanged(series: readonly OHLCV[], timeframe: string, seriesGrid: SeriesDayGrid | null | undefined, seriesCut: number | undefined, page: PaneTailPage | null | undefined): boolean {
    if (!NY_TFS.has(timeframe) || series.length === 0)
        return false;
    const grid = pageDayGrid(page);
    if (grid !== (seriesGrid ?? null))
        return true;
    const cut = pageNyGridCut(page);
    if (grid === null || cut === undefined || cut === seriesCut)
        return false;
    return series.some(c => c.time >= cut && !isOnNyGrid(c.time, timeframe));
}
export function mergePaneTail(series: readonly OHLCV[], tail: readonly OHLCV[], maxCandles: number, keep?: (time: number) => boolean, opts: {
    allDay?: boolean;
    timeframe?: string;
    anchorTime?: number | null;
} = {}): OHLCV[] | null {
    const fresh = paneCleanCandles(tail);
    if (fresh.length === 0)
        return series as OHLCV[];
    if (series.length === 0)
        return fresh.slice(-maxCandles);
    const lastTime = series[series.length - 1].time;
    const anchor = typeof opts.anchorTime === 'number' && Number.isFinite(opts.anchorTime) ? Math.min(opts.anchorTime, lastTime) : lastTime;
    if (fresh[0].time > anchor)
        return null;
    const dropMissing = !opts.allDay || (opts.timeframe != null && pageContiguous(fresh, opts.timeframe));
    const merged = mergeFreshCandles(series, fresh, { keep, dropMissing, ...(opts.allDay ? { volumeGrows: true } : {}) });
    return merged.length > maxCandles ? merged.slice(-maxCandles) : merged;
}
