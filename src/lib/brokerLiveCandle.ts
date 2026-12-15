import type { OHLCV } from '@tp/types';
export type PriceBasis = 'mid' | 'bid';
export interface LiveTick {
    mid?: number;
    bid?: number;
    ask?: number;
    time: number;
    tradeable?: boolean;
    basis?: PriceBasis;
}
export interface BrokerLiveState {
    candle: OHLCV | null;
    endsAt: number | null;
    provisional: boolean;
    after: number;
    lastTickAt: number;
}
export const EMPTY_BROKER_LIVE: BrokerLiveState = Object.freeze({
    candle: null,
    endsAt: null,
    provisional: false,
    after: -Infinity,
    lastTickAt: -Infinity,
});
export interface FoldResult {
    state: BrokerLiveState;
    closed: OHLCV | null;
    rolled: boolean;
    needsSeed: boolean;
}
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function tickMid(tick: LiveTick | null | undefined): number | null {
    if (!tick)
        return null;
    if (isNum(tick.mid))
        return tick.mid;
    if (isNum(tick.bid) && isNum(tick.ask))
        return (tick.bid + tick.ask) / 2;
    return null;
}
export function tickPrice(tick: LiveTick | null | undefined, basis?: PriceBasis): number | null {
    if (!tick)
        return null;
    if ((basis ?? tick.basis) === 'bid' && isNum(tick.bid))
        return tick.bid;
    return tickMid(tick);
}
function validCandle(c: OHLCV | null | undefined): c is OHLCV {
    return !!c && isNum(c.time) && isNum(c.open) && isNum(c.high) && isNum(c.low) && isNum(c.close);
}
export function seedLive(prev: BrokerLiveState, live: OHLCV | null | undefined, liveEndsAt: number | null | undefined, bucketMs: number): BrokerLiveState {
    if (!validCandle(live)) {
        if (prev.provisional || prev.candle === null)
            return prev;
        return { ...EMPTY_BROKER_LIVE, lastTickAt: prev.lastTickAt };
    }
    const floor = prev.provisional ? prev.after : prev.candle ? prev.candle.time : -Infinity;
    if (live.time < floor)
        return prev;
    const endsAt = isNum(liveEndsAt) && liveEndsAt > live.time ? liveEndsAt : live.time + bucketMs;
    const same = prev.candle;
    if (same && !prev.provisional && prev.endsAt === endsAt && same.time === live.time && same.open === live.open &&
        same.high === live.high && same.low === live.low && same.close === live.close)
        return prev;
    return {
        candle: { time: live.time, open: live.open, high: live.high, low: live.low, close: live.close, volume: isNum(live.volume) ? live.volume : 0 },
        endsAt,
        provisional: false,
        after: -Infinity,
        lastTickAt: prev.lastTickAt,
    };
}
export function foldTick(state: BrokerLiveState, tick: LiveTick | null | undefined, bucketMs: number, basis?: PriceBasis): FoldResult {
    const ignored: FoldResult = { state, closed: null, rolled: false, needsSeed: false };
    const px = tickPrice(tick, basis);
    if (!tick || px === null || !isNum(tick.time) || tick.tradeable === false)
        return ignored;
    const t = tick.time;
    if (t < state.lastTickAt)
        return ignored;
    const c = state.candle;
    if (!c)
        return { state: { ...state, lastTickAt: t }, closed: null, rolled: false, needsSeed: true };
    if (t < c.time)
        return ignored;
    if (!state.provisional && state.endsAt !== null && t >= state.endsAt) {
        const next: OHLCV | null = t - state.endsAt < bucketMs
            ? { time: state.endsAt, open: px, high: px, low: px, close: px, volume: 0 }
            : null;
        return {
            state: { candle: next, endsAt: null, provisional: true, after: state.endsAt, lastTickAt: t },
            closed: c, rolled: true, needsSeed: false,
        };
    }
    const high = Math.max(c.high, px);
    const low = Math.min(c.low, px);
    const candle = high === c.high && low === c.low && px === c.close ? c : { ...c, high, low, close: px };
    return { state: { ...state, candle, lastTickAt: t }, closed: null, rolled: false, needsSeed: state.provisional };
}
export function mergeOfficialCandles(existing: readonly OHLCV[], incoming: readonly OHLCV[]): OHLCV[] {
    if (incoming.length === 0)
        return existing as OHLCV[];
    if (existing.length === 0)
        return [...incoming];
    const from = incoming[0].time;
    let lo = 0;
    let hi = existing.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (existing[mid].time < from)
            lo = mid + 1;
        else
            hi = mid;
    }
    const byTime = new Map<number, OHLCV>();
    for (let i = lo; i < existing.length; i++)
        byTime.set(existing[i].time, existing[i]);
    let changed = false;
    for (const c of incoming) {
        const old = byTime.get(c.time);
        if (old && old.open === c.open && old.high === c.high && old.low === c.low &&
            old.close === c.close && old.volume === c.volume)
            continue;
        byTime.set(c.time, c);
        changed = true;
    }
    if (!changed)
        return existing as OHLCV[];
    const tail = [...byTime.values()].sort((a, b) => a.time - b.time);
    return lo === 0 ? tail : [...existing.slice(0, lo), ...tail];
}
export function alignedBucketStart(time: number, bucketMs: number): number {
    return Math.floor(time / bucketMs) * bucketMs;
}
export interface AlignedResult {
    state: BrokerLiveState;
    closed: OHLCV | null;
}
function isQuote(tick: LiveTick): boolean {
    return isNum(tick.ask) || isNum(tick.mid);
}
export function foldTickAligned(state: BrokerLiveState, tick: LiveTick | null | undefined, bucketMs: number, basis?: PriceBasis): AlignedResult {
    const ignored: AlignedResult = { state, closed: null };
    const px = tickPrice(tick, basis);
    if (!tick || px === null || !isNum(tick.time) || tick.tradeable === false || !(bucketMs > 0))
        return ignored;
    const t = tick.time;
    if (t < state.lastTickAt)
        return ignored;
    const bucket = alignedBucketStart(t, bucketMs);
    if (bucket < state.after)
        return ignored;
    const c = state.candle;
    if (c && bucket < c.time)
        return ignored;
    const counts = isQuote(tick);
    if (c && bucket === c.time) {
        const volume = counts && t > state.lastTickAt ? c.volume + 1 : c.volume;
        const high = Math.max(c.high, px);
        const low = Math.min(c.low, px);
        if (high === c.high && low === c.low && px === c.close && volume === c.volume) {
            return t > state.lastTickAt ? { state: { ...state, lastTickAt: t }, closed: null } : ignored;
        }
        return { state: { ...state, candle: { ...c, high, low, close: px, volume }, lastTickAt: t }, closed: null };
    }
    return {
        state: {
            candle: { time: bucket, open: px, high: px, low: px, close: px, volume: counts ? 1 : 0 },
            endsAt: bucket + bucketMs,
            provisional: false,
            after: c ? Math.max(state.after, c.time + bucketMs) : state.after,
            lastTickAt: t,
        },
        closed: c,
    };
}
export function seedLiveAligned(prev: BrokerLiveState, live: OHLCV | null | undefined, bucketMs: number, closedThrough?: number | null): AlignedResult {
    if (!(bucketMs > 0))
        return { state: prev, closed: null };
    let state = prev;
    let closed: OHLCV | null = null;
    if (isNum(closedThrough)) {
        const officialEnd = alignedBucketStart(closedThrough, bucketMs) + bucketMs;
        const covered = !!state.candle && state.candle.time < officialEnd;
        if (covered || officialEnd > state.after) {
            state = {
                ...state,
                candle: covered ? null : state.candle,
                endsAt: covered ? null : state.endsAt,
                after: Math.max(state.after, officialEnd),
            };
        }
    }
    if (validCandle(live)) {
        const bucket = alignedBucketStart(live.time, bucketMs);
        const c = state.candle;
        const volume = isNum(live.volume) ? live.volume : 0;
        if (bucket >= state.after && (!c || bucket >= c.time)) {
            if (c && bucket === c.time) {
                const ticked = state.lastTickAt >= c.time;
                const merged: OHLCV = {
                    time: c.time,
                    open: live.open,
                    high: Math.max(c.high, live.high),
                    low: Math.min(c.low, live.low),
                    close: ticked ? c.close : live.close,
                    volume: Math.max(c.volume, volume),
                };
                if (merged.open !== c.open || merged.high !== c.high || merged.low !== c.low ||
                    merged.close !== c.close || merged.volume !== c.volume)
                    state = { ...state, candle: merged };
            }
            else {
                closed = c;
                state = {
                    candle: { time: bucket, open: live.open, high: live.high, low: live.low, close: live.close, volume },
                    endsAt: bucket + bucketMs,
                    provisional: false,
                    after: c ? Math.max(state.after, c.time + bucketMs) : state.after,
                    lastTickAt: state.lastTickAt,
                };
            }
        }
    }
    return { state, closed };
}
export function reconcileOfficialTail(existing: readonly OHLCV[], official: readonly OHLCV[]): OHLCV[] {
    if (official.length === 0)
        return existing as OHLCV[];
    const byTime = new Map<number, OHLCV>();
    for (const c of official)
        byTime.set(c.time, c);
    const tail = [...byTime.values()].sort((a, b) => a.time - b.time);
    if (existing.length === 0)
        return tail;
    const from = tail[0].time;
    const to = tail[tail.length - 1].time;
    const firstAt = (t: number, inclusive: boolean): number => {
        let lo = 0;
        let hi = existing.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (inclusive ? existing[mid].time < t : existing[mid].time <= t)
                lo = mid + 1;
            else
                hi = mid;
        }
        return lo;
    };
    const lo = firstAt(from, true);
    const hi = firstAt(to, false);
    let same = hi - lo === tail.length;
    for (let i = 0; same && i < tail.length; i++) {
        const a = existing[lo + i];
        const b = tail[i];
        same = a.time === b.time && a.open === b.open && a.high === b.high && a.low === b.low &&
            a.close === b.close && a.volume === b.volume;
    }
    if (same)
        return existing as OHLCV[];
    return [...existing.slice(0, lo), ...tail, ...existing.slice(hi)];
}
