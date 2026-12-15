import type { OHLCV } from '@tp/types';
import { TF_MS } from '@tp/types';
import { mergeFreshCandles } from '@/lib/candleMerge';
export const ROOM_SILENCE_MS = 10000;
export const ROOM_TALK_MS = 5000;
export const ROOM_GAP_MS = 5000;
export const ROOM_TALK_MAX_MS = 60000;
export const ROOM_REOPEN_MAX_MS = 60000;
export const ROOM_WATCH_TICK_MS = 1000;
export interface RoomSilenceTiming {
    silenceMs: number;
    talkMs: number;
    gapMs: number;
    talkMaxMs: number;
    reopenMaxMs: number;
    tickMs: number;
}
const REAL: RoomSilenceTiming = {
    silenceMs: ROOM_SILENCE_MS, talkMs: ROOM_TALK_MS, gapMs: ROOM_GAP_MS,
    talkMaxMs: ROOM_TALK_MAX_MS, reopenMaxMs: ROOM_REOPEN_MAX_MS, tickMs: ROOM_WATCH_TICK_MS,
};
let _timing: RoomSilenceTiming = REAL;
export function roomSilenceTiming(): RoomSilenceTiming {
    return _timing;
}
export function _setRoomSilenceTimingForTests(next: Partial<RoomSilenceTiming> | null): void {
    _timing = next ? { ...REAL, ...next } : REAL;
}
export type RoomWatchAction = 'open' | 'close' | 'none';
export interface RoomSilenceWatch {
    subscribed(now: number): void;
    heard(now: number): void;
    wsHeard(): void;
    opened(now: number): void;
    closed(): void;
    decide(now: number, wsOpen: boolean): RoomWatchAction;
}
export function createRoomSilenceWatch(timing: RoomSilenceTiming = roomSilenceTiming()): RoomSilenceWatch {
    let since = 0;
    let heardAt = 0;
    let talkSince = 0;
    let closes = 0;
    let lastOpenAt = -Infinity;
    let deadOpens = 0;
    const talkNeeded = () => Math.min(timing.talkMs * 2 ** closes, Math.max(timing.talkMaxMs, timing.talkMs));
    const reopenWait = () => deadOpens === 0 ? 0 : Math.min(timing.silenceMs * 2 ** (deadOpens - 1), Math.max(timing.reopenMaxMs, timing.silenceMs));
    return {
        subscribed(now) {
            since = now;
            heardAt = 0;
            talkSince = 0;
        },
        heard(now) {
            if (heardAt === 0 || now - heardAt > timing.gapMs)
                talkSince = now;
            heardAt = now;
        },
        wsHeard() {
            deadOpens = 0;
        },
        opened(now) {
            lastOpenAt = now;
            deadOpens++;
        },
        closed() {
            closes++;
        },
        decide(now, wsOpen) {
            const quietFor = now - Math.max(since, heardAt);
            if (!wsOpen) {
                if (quietFor < timing.silenceMs)
                    return 'none';
                return now - lastOpenAt >= reopenWait() ? 'open' : 'none';
            }
            const talking = heardAt > 0 && now - heardAt <= timing.gapMs && now - talkSince >= talkNeeded();
            return talking ? 'close' : 'none';
        },
    };
}
let _closed: {
    series: string;
    time: number;
} = { series: '', time: -Infinity };
export function seenClose(series: string, time: number): boolean {
    return _closed.series === series && time <= _closed.time;
}
export function noteClose(series: string, time: number): void {
    if (!Number.isFinite(time))
        return;
    if (_closed.series !== series || time > _closed.time)
        _closed = { series, time };
}
export function staleLive(series: string, time: number): boolean {
    return seenClose(series, time);
}
export function _resetRoomClosesForTests(): void {
    _closed = { series: '', time: -Infinity };
}
export function nextCandleOpenMs(t: number, timeframe: string): number {
    if (!Number.isFinite(t))
        return Number.NaN;
    if (timeframe === '1M') {
        const d = new Date(t);
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    }
    const step = (TF_MS as Record<string, number>)[timeframe];
    return step > 0 ? t + step : Number.NaN;
}
export function missedCloseRange(lastTime: number | null | undefined, frameTime: number, timeframe: string, liveClosed: (time: number) => boolean): {
    fromMs: number;
    toMs: number;
} | null {
    if (lastTime == null || !Number.isFinite(lastTime) || !Number.isFinite(frameTime))
        return null;
    const fromMs = liveClosed(lastTime) ? nextCandleOpenMs(lastTime, timeframe) : lastTime;
    return Number.isFinite(fromMs) && fromMs < frameTime ? { fromMs, toMs: frameTime } : null;
}
export function fillMissedCloses(existing: readonly OHLCV[], tail: readonly OHLCV[], fromMs: number, toMs: number, keep: (time: number) => boolean): OHLCV[] {
    const slice = tail.filter((c) => c != null && Number.isFinite(c.time) && Number.isFinite(c.close) && c.time >= fromMs && c.time < toMs);
    if (slice.length === 0)
        return existing as OHLCV[];
    return mergeFreshCandles(existing, slice, { keep, volumeGrows: true });
}
