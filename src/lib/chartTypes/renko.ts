import type { OHLCV } from '@tp/types';
export const RENKO_ATR_PERIOD = 14;
export type RenkoBrick = OHLCV;
export function wilderAtrLast(candles: readonly OHLCV[], period: number = RENKO_ATR_PERIOD): number {
    if (period <= 0 || candles.length < 2)
        return 0;
    const trs: number[] = [];
    for (let i = 1; i < candles.length; i++) {
        const c = candles[i], p = candles[i - 1];
        trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
    }
    const seedLen = Math.min(period, trs.length);
    let atr = 0;
    for (let i = 0; i < seedLen; i++)
        atr += trs[i];
    atr /= seedLen;
    for (let i = seedLen; i < trs.length; i++)
        atr = (atr * (period - 1) + trs[i]) / period;
    return atr;
}
export function roundBrickSize(raw: number): number {
    if (!Number.isFinite(raw) || raw <= 0)
        return 0;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const candidates = [1, 2, 2.5, 5, 10].map((f) => f * mag);
    let best = candidates[0];
    for (const c of candidates) {
        if (Math.abs(Math.log(raw / c)) < Math.abs(Math.log(raw / best)))
            best = c;
    }
    return best;
}
export function autoBrickSize(candles: readonly OHLCV[], period: number = RENKO_ATR_PERIOD): number {
    return roundBrickSize(wilderAtrLast(candles, period));
}
export function renkoBricks(candles: readonly OHLCV[], brickSize: number): RenkoBrick[] {
    if (!Number.isFinite(brickSize) || brickSize <= 0 || candles.length === 0)
        return [];
    const bricks: RenkoBrick[] = [];
    const anchor = candles[0].close;
    let lastClose = anchor;
    let dir: -1 | 0 | 1 = 0;
    let pendingVolume = candles[0].volume;
    const countBricks = (delta: number) => Math.floor(delta / brickSize + 1e-9);
    const emit = (time: number, count: number, up: boolean, volEach: number) => {
        for (let k = 0; k < count; k++) {
            const open = lastClose;
            const close = up ? open + brickSize : open - brickSize;
            bricks.push({
                time,
                open,
                close,
                high: Math.max(open, close),
                low: Math.min(open, close),
                volume: volEach,
            });
            lastClose = close;
        }
        dir = up ? 1 : -1;
    };
    for (let i = 1; i < candles.length; i++) {
        const c = candles[i];
        pendingVolume += c.volume;
        const px = c.close;
        let upCount = 0;
        let downCount = 0;
        if (dir === 0) {
            if (px >= anchor + brickSize)
                upCount = countBricks(px - anchor);
            else if (px <= anchor - brickSize)
                downCount = countBricks(anchor - px);
        }
        else if (dir === 1) {
            if (px >= lastClose + brickSize) {
                upCount = countBricks(px - lastClose);
            }
            else if (px <= lastClose - 2 * brickSize) {
                lastClose -= brickSize;
                downCount = countBricks(lastClose - px);
            }
        }
        else {
            if (px <= lastClose - brickSize) {
                downCount = countBricks(lastClose - px);
            }
            else if (px >= lastClose + 2 * brickSize) {
                lastClose += brickSize;
                upCount = countBricks(px - lastClose);
            }
        }
        const total = upCount + downCount;
        if (total > 0) {
            const volEach = pendingVolume / total;
            if (upCount > 0)
                emit(c.time, upCount, true, volEach);
            if (downCount > 0)
                emit(c.time, downCount, false, volEach);
            pendingVolume = 0;
        }
    }
    return bricks;
}
