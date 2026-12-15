import type { OHLCV } from '@tp/types';
import { fracToPxX, pxToFracX, timeToFracX, fracToTimeX } from '@/lib/chartXGeometry';
import { LOG_PRICE_FLOOR } from '@/lib/logPriceScale';
import type { ChartFrame, ChartScales } from './types';
export function makeScales(frame: ChartFrame): ChartScales {
    const { sFloat, eAdj, S, N, minP, maxP, logScale, invertScale } = frame;
    const { candleAreaW, mainH, volY, volH } = frame.layout;
    const maxVol = frame.maxVol;
    const candles = frame.candles as OHLCV[];
    const rangeP = maxP - minP;
    const canUseLog = logScale && minP > 0;
    const logMin = canUseLog ? Math.log10(Math.max(minP, LOG_PRICE_FLOOR)) : 0;
    const logMax = canUseLog ? Math.log10(Math.max(maxP, LOG_PRICE_FLOOR)) : 0;
    const logRange = canUseLog ? (logMax - logMin) : 1;
    const yDegenerate = canUseLog ? !(logRange > 0) : !(rangeP > 0);
    const pToY = (p: number): number => {
        if (yDegenerate)
            return mainH / 2;
        let y: number;
        if (canUseLog) {
            const logP = Math.log10(Math.max(p, LOG_PRICE_FLOOR));
            y = mainH - ((logP - logMin) / logRange) * mainH;
        }
        else {
            y = mainH - ((p - minP) / rangeP) * mainH;
        }
        return invertScale ? mainH - y : y;
    };
    const yToP = (y: number): number => {
        const yy = invertScale ? mainH - y : y;
        if (canUseLog)
            return Math.pow(10, logMax - (yy / mainH) * logRange);
        return maxP - (yy / mainH) * rangeP;
    };
    const xOfAbs = (absIdx: number): number => fracToPxX(absIdx, sFloat, eAdj, candleAreaW);
    const xToFrac = (px: number): number => pxToFracX(px, sFloat, eAdj, candleAreaW);
    const timeToX = (timeMs: number): number => xOfAbs(timeToFracX(timeMs, candles));
    const xToTime = (px: number): number => fracToTimeX(xToFrac(px), candles);
    const vToY = (v: number): number => volY + volH - (v / (maxVol || 1)) * volH * 0.9;
    const end = S + N;
    const isVisibleIdx = (absIdx: number): boolean => absIdx >= S && absIdx < end;
    return { pToY, yToP, xOfAbs, xToFrac, timeToX, xToTime, vToY, isVisibleIdx };
}
let memoFrame: ChartFrame | null = null;
let memoScales: ChartScales | null = null;
export function scalesForFrame(frame: ChartFrame): ChartScales {
    if (memoFrame === frame && memoScales)
        return memoScales;
    memoFrame = frame;
    memoScales = makeScales(frame);
    return memoScales;
}
export function _resetScalesMemo(): void {
    memoFrame = null;
    memoScales = null;
}
