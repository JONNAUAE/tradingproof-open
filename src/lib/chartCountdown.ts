import { CHART_TF_MS, NY_GRID_ANCHORED_TIMEFRAMES, isOnNyGrid, monthBucketStart, nyGridBucket, nyGridBucketEnd, nyGridNextBucket, tfIntervalMsAt, } from '@tp/types';
import { brokerSeriesSource } from './brokerDataFeed';
import { symbolDayGrid, type SeriesDayGrid } from './seriesDayGrid';
const DAY_MS = 86400000;
const WEEK_MS = 7 * DAY_MS;
const MONDAY_OFFSET_MS = 4 * DAY_MS;
const NY_ANCHORED: ReadonlySet<string> = new Set(NY_GRID_ANCHORED_TIMEFRAMES);
export function chartCountdownGrid(symbol: string | null | undefined, timeframe: string | null | undefined): SeriesDayGrid | null {
    return brokerSeriesSource(symbol, timeframe) ? null : symbolDayGrid(symbol);
}
export function chartCountdownEnd(timeframe: string, lastTime: number, nowMs: number, dayGrid: string | null = null): number {
    if (dayGrid === 'ny17' && NY_ANCHORED.has(timeframe)) {
        const end = isOnNyGrid(lastTime, timeframe)
            ? nyGridBucketEnd(lastTime, timeframe)
            : lastTime + (tfIntervalMsAt(timeframe, lastTime) || (CHART_TF_MS as Record<string, number>)[timeframe] || 3600000);
        if (end > nowMs)
            return end;
        const cur = nyGridBucket(nowMs, timeframe);
        if (cur && cur.inTradingWeek && cur.end > nowMs)
            return cur.end;
        return nyGridNextBucket(nowMs, timeframe)?.end ?? NaN;
    }
    const intervalMs = tfIntervalMsAt(timeframe, lastTime) || (CHART_TF_MS as Record<string, number>)[timeframe] || 3600000;
    const end = lastTime + intervalMs;
    if (end - nowMs > 0)
        return end;
    const curInterval = tfIntervalMsAt(timeframe, nowMs) || intervalMs;
    const start = timeframe === '1M'
        ? monthBucketStart(nowMs)
        : timeframe === '1W'
            ? Math.floor((nowMs - MONDAY_OFFSET_MS) / WEEK_MS) * WEEK_MS + MONDAY_OFFSET_MS
            : Math.floor(nowMs / curInterval) * curInterval;
    return start + curInterval;
}
