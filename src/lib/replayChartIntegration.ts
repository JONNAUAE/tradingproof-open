import type { OHLCV } from '@tp/types';
import { cursorIdxForTs } from './replayEngine';
export function reanchorReplayCursor(prevCandles: readonly OHLCV[] | undefined, nextCandles: readonly OHLCV[], cursorIdx: number, startTs: number | null): number | null {
    if (!Array.isArray(prevCandles) || prevCandles.length === 0)
        return null;
    if (!Array.isArray(nextCandles) || nextCandles.length === 0)
        return null;
    const prevFirst = prevCandles[0].time;
    const nextFirst = nextCandles[0].time;
    if (prevFirst === nextFirst)
        return null;
    const clamped = Math.min(Math.max(0, Math.floor(cursorIdx)), prevCandles.length - 1);
    const anchorTs = (clamped === 0 && startTs !== null && startTs < prevFirst)
        ? startTs
        : prevCandles[clamped].time;
    const idx = cursorIdxForTs(nextCandles, anchorTs);
    return idx >= 0 ? idx : null;
}
export function cutIdxFromClick(ci: number, totalCandles: number): number {
    if (totalCandles <= 0)
        return -1;
    if (!Number.isFinite(ci))
        return -1;
    return Math.min(Math.max(0, Math.floor(ci)), totalCandles - 1);
}
