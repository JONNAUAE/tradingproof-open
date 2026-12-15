import type { OHLCV } from '@tp/types';
import { TF_MS, getSymbolMeta, stitchCandle } from '@tp/types';
import { isSessionOpen, closedMsBetween } from '@/lib/marketHours';
export function stitchLiveCandle<T extends OHLCV>(symbol: string, timeframe: string, candle: T, candles: readonly OHLCV[]): T {
    const session = getSymbolMeta(symbol)?.session;
    const bucketMs = (TF_MS as Record<string, number>)[timeframe];
    if (!session || session === '24/7' || !(bucketMs > 0))
        return candle;
    let i = candles.length - 1;
    if (i >= 0 && candles[i].time >= candle.time)
        i--;
    if (i < 0 || candles[i].time >= candle.time)
        return candle;
    return stitchCandle(candle, candles[i], {
        bucketMs,
        isOpen: (ts) => isSessionOpen(session, ts),
        closedBetween: (from, to) => closedMsBetween(session, from, to),
    });
}
