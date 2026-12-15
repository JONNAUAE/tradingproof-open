import type { OHLCV } from '@tp/types';
export const CANDLE_CORRECTION_MEMORY_MAX = 16;
export const CANDLE_CORRECTION_MEMORY_MS = 5 * 60000;
const same = (a: OHLCV, b: OHLCV): boolean => a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;
function lowerBound(candles: readonly OHLCV[], time: number): number {
    let lo = 0;
    let hi = candles.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (candles[mid].time < time)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo;
}
export interface CandleCorrectionMergeOptions {
    before?: number | null;
}
export function mergeCandleCorrection(existing: readonly OHLCV[], corrected: readonly OHLCV[], opts: CandleCorrectionMergeOptions = {}): OHLCV[] {
    if (existing.length === 0 || corrected.length === 0)
        return existing as OHLCV[];
    const first = existing[0].time;
    const last = existing[existing.length - 1].time;
    const upTo = typeof opts.before === 'number' && Number.isFinite(opts.before) && opts.before > last ? opts.before : null;
    const inRange = corrected.filter(c => c.time >= first && (c.time <= last || (upTo !== null && c.time < upTo)));
    if (inRange.length === 0)
        return existing as OHLCV[];
    const lo = lowerBound(existing, inRange[0].time);
    const byTime = new Map<number, OHLCV>();
    for (let i = lo; i < existing.length; i++)
        byTime.set(existing[i].time, existing[i]);
    let changed = false;
    for (const c of inRange) {
        const old = byTime.get(c.time);
        if (old && same(old, c))
            continue;
        byTime.set(c.time, { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume });
        changed = true;
    }
    if (!changed)
        return existing as OHLCV[];
    const tail = [...byTime.values()].sort((a, b) => a.time - b.time);
    return lo === 0 ? tail : [...existing.slice(0, lo), ...tail];
}
