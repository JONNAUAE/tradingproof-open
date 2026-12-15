import type { OHLCV } from '@tp/types';
import { TIER_LIMITS, type Tier } from './tierLimits';
export const SPEED_MIN_MS = 50;
export const SPEED_MAX_MS = 2000;
export const SPEED_DEFAULT_MS = 1000;
export function clampSpeedMs(ms: number): number {
    if (!Number.isFinite(ms))
        return SPEED_DEFAULT_MS;
    return Math.min(SPEED_MAX_MS, Math.max(SPEED_MIN_MS, Math.round(ms)));
}
export function clampCursor(idx: number, total: number): number {
    if (total <= 0)
        return 0;
    if (!Number.isFinite(idx))
        return 0;
    return Math.min(total - 1, Math.max(0, Math.floor(idx)));
}
export function cursorIdxForTs(candles: readonly OHLCV[], ts: number): number {
    const n = candles.length;
    if (n === 0)
        return -1;
    if (ts <= candles[0].time)
        return 0;
    if (ts >= candles[n - 1].time)
        return n - 1;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (candles[mid].time <= ts)
            lo = mid;
        else
            hi = mid - 1;
    }
    return lo;
}
export interface ReplaySelectorState {
    active: boolean;
    cursorIdx: number;
}
export function selectReplayCandles(candles: OHLCV[], replay: ReplaySelectorState): OHLCV[] {
    if (!replay.active)
        return candles;
    if (candles.length === 0)
        return candles;
    return candles.slice(0, clampCursor(replay.cursorIdx, candles.length) + 1);
}
export interface ReplaySlice {
    visible: OHLCV[];
    current: OHLCV | null;
}
export function sliceForReplay(candles: OHLCV[], cursorIdx: number): ReplaySlice {
    if (candles.length === 0)
        return { visible: [], current: null };
    const idx = clampCursor(cursorIdx, candles.length);
    const visible = candles.slice(0, idx + 1);
    return { visible, current: visible[visible.length - 1] ?? null };
}
const DAY_MS = 86400000;
export function replayHistoryDays(tier: Tier): number {
    return TIER_LIMITS[tier].backtest_days;
}
export function earliestReplayTs(tier: Tier, nowMs: number): number {
    const days = replayHistoryDays(tier);
    if (!isFinite(days))
        return -Infinity;
    return nowMs - days * DAY_MS;
}
export function isReplayTsAllowed(tier: Tier, ts: number, nowMs: number): boolean {
    return ts >= earliestReplayTs(tier, nowMs);
}
export function clampReplayTs(tier: Tier, ts: number, nowMs: number): number {
    return Math.max(ts, earliestReplayTs(tier, nowMs));
}
export function replayUpgradeFeature(tier: Tier): 'backtest_extended' | 'full_history' {
    return replayHistoryDays(tier) === 92 ? 'backtest_extended' : 'full_history';
}
