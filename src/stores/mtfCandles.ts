import type { OHLCV } from '@tp/types';
export function nextMtfCandles(prev: Record<string, OHLCV[]>, key: string, candles: OHLCV[]): Record<string, OHLCV[]> {
    if (prev[key] === candles)
        return prev;
    return { ...prev, [key]: candles };
}
