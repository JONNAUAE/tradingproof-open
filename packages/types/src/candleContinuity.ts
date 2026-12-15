export interface ContinuityCandle {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
}
export interface ContinuityCalendar {
    bucketMs: number;
    isOpen: (ts: number) => boolean;
    closedBetween: (fromMs: number, toMs: number) => number;
}
export interface ContinuitySeed {
    time: number;
    close: number;
}
export interface StitchOptions extends ContinuityCalendar {
    seed?: ContinuitySeed | null;
}
export function canStitch(prevTime: number, time: number, cal: ContinuityCalendar): boolean {
    if (!(cal.bucketMs > 0) || !Number.isFinite(prevTime) || !Number.isFinite(time))
        return false;
    if (time - prevTime !== cal.bucketMs)
        return false;
    if (!cal.isOpen(prevTime) || !cal.isOpen(time))
        return false;
    return cal.closedBetween(prevTime, time) === 0;
}
export function stitchCandle<T extends ContinuityCandle>(candle: T, prev: ContinuitySeed | null | undefined, cal: ContinuityCalendar): T {
    if (!candle || !prev)
        return candle;
    const prevClose = Number(prev.close);
    if (!Number.isFinite(prevClose))
        return candle;
    if (!canStitch(Number(prev.time), Number(candle.time), cal))
        return candle;
    const high = Number(candle.high);
    const low = Number(candle.low);
    if (!Number.isFinite(high) || !Number.isFinite(low))
        return candle;
    if (Number(candle.open) === prevClose)
        return candle;
    return { ...candle, open: prevClose, high: Math.max(high, prevClose), low: Math.min(low, prevClose) };
}
export function stitchContinuity<T extends ContinuityCandle>(candles: readonly T[], opts: StitchOptions): T[] {
    const out = new Array<T>(candles.length);
    let prev: ContinuitySeed | null | undefined = opts.seed;
    for (let i = 0; i < candles.length; i++) {
        const c = candles[i];
        out[i] = stitchCandle(c, prev, opts);
        prev = c;
    }
    return out;
}
export function dropClosedSessionCandles<T extends {
    time: number;
}>(candles: readonly T[], cal: Pick<ContinuityCalendar, 'bucketMs' | 'closedBetween'>): T[] {
    if (!(cal.bucketMs > 0))
        return [...candles];
    return candles.filter(c => !isClosedSessionCandle(Number(c.time), cal));
}
export function isClosedSessionCandle(time: number, cal: Pick<ContinuityCalendar, 'bucketMs' | 'closedBetween'>): boolean {
    if (!(cal.bucketMs > 0) || !Number.isFinite(time))
        return false;
    return cal.closedBetween(time, time + cal.bucketMs) >= cal.bucketMs;
}
