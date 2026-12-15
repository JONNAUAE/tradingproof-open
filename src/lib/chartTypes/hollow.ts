import type { OHLCV } from '@tp/types';
export interface HollowClass {
    hollow: boolean;
    up: boolean;
}
export function classifyHollow(open: number, close: number, prevClose: number | null): HollowClass {
    const hollow = close > open;
    let up: boolean;
    if (prevClose !== null && close !== prevClose) {
        up = close > prevClose;
    }
    else {
        up = close >= open;
    }
    return { hollow, up };
}
export function classifyHollowSeries(candles: readonly OHLCV[]): HollowClass[] {
    const out: HollowClass[] = [];
    for (let i = 0; i < candles.length; i++) {
        const prevClose = i === 0 ? null : candles[i - 1].close;
        out.push(classifyHollow(candles[i].open, candles[i].close, prevClose));
    }
    return out;
}
