import { TF_MS, ofCgSpecFor, ofSpecFor, type IndicatorResult, type OfCandle, type OHLCV } from '@tp/types';
import { MAX_SOURCE_DEPTH, type CalcParams } from '@tp/indicators';
import { calculateOrderflowIndicator, isOrderflowIndicatorId } from './indicatorMath';
import { acquireOfSession, type OfSessionLease } from './pool';
import { acquireChartOfSession, acquirePaneOfSession, readReplayHorizonMs } from './replayCursor';
import type { OfSession } from './engine';
export const OF_FEED_MIN_INTERVAL_MS = 1000;
export const OF_FEED_MAX_CANDLES = 2000;
export const OF_FEED_OPEN_RETRIES = 15;
export interface OrderflowIndicatorFeed {
    readonly symbol: string;
    readonly tfMs: number;
    readonly version: number;
    align(candles: ReadonlyArray<Pick<OHLCV, 'time'>>): ReadonlyArray<OfCandle | null>;
}
export interface FeedIndicatorNode {
    instanceId: string;
    id: string;
    visible: boolean;
    symbol?: string;
    source?: {
        instanceId: string;
    } | null;
}
export type IndicatorCalc = (id: string, candles: OHLCV[], params: CalcParams) => IndicatorResult;
const normSymbol = (s: unknown): string => String(s ?? '').trim().toUpperCase();
export function feedTfMs(timeframe: string): number {
    const v = (TF_MS as Readonly<Record<string, number>>)[timeframe];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}
export function needsOrderflow(list: ReadonlyArray<FeedIndicatorNode> | null | undefined, symbol: string): boolean {
    if (!Array.isArray(list) || list.length === 0)
        return false;
    const sym = normSymbol(symbol);
    const mine = list.filter((n) => n && typeof n.instanceId === 'string' && (!n.symbol || normSymbol(n.symbol) === sym));
    const byId = new Map(mine.map((n) => [n.instanceId, n]));
    for (const n of mine) {
        if (!n.visible)
            continue;
        let cur: FeedIndicatorNode | undefined = n;
        for (let d = 0; cur && d <= MAX_SOURCE_DEPTH; d++) {
            if (isOrderflowIndicatorId(cur.id))
                return true;
            const ref: string | undefined = cur.source && typeof cur.source.instanceId === 'string' ? cur.source.instanceId : undefined;
            cur = ref ? byId.get(ref) : undefined;
        }
    }
    return false;
}
export function orderflowFeedWanted(on: boolean, symbol: string, tfMs: number, list: ReadonlyArray<FeedIndicatorNode> | null | undefined, cgOn = false): boolean {
    const pairOk = ofSpecFor(symbol) !== null || (cgOn && ofCgSpecFor(symbol) !== null);
    return on === true && pairOk && tfMs > 0 && needsOrderflow(list, symbol);
}
export function alignOfCandles(of: ReadonlyArray<OfCandle>, candles: ReadonlyArray<Pick<OHLCV, 'time'>>, tfMs: number): (OfCandle | null)[] {
    const byT = new Map<number, OfCandle>();
    for (const c of of)
        if (c && Number.isFinite(c.t) && c.tfMs === tfMs)
            byT.set(c.t, c);
    return candles.map((c) => (c && byT.get(c.time)) || null);
}
function makeFeed(session: OfSession, version: number): OrderflowIndicatorFeed {
    return {
        symbol: session.symbol,
        tfMs: session.tfMs,
        version,
        align(candles) {
            const n = candles.length;
            if (n === 0)
                return [];
            const from = candles[0]?.time, to = candles[n - 1]?.time;
            if (!Number.isFinite(from) || !Number.isFinite(to))
                return candles.map(() => null);
            return alignOfCandles(session.candles(from, to), candles, session.tfMs);
        },
    };
}
export interface FeedDeps {
    acquire(symbol: string, tfMs: number): OfSessionLease | null;
    now(): number;
    setTimer(cb: () => void, ms: number): ReturnType<typeof setTimeout>;
    clearTimer(h: ReturnType<typeof setTimeout>): void;
    horizon?(): number | null;
}
const DEFAULT_DEPS: FeedDeps = {
    acquire: acquireOfSession,
    now: () => Date.now(),
    setTimer: (cb, ms) => setTimeout(cb, ms),
    clearTimer: (h) => clearTimeout(h),
};
export function feedDepsFor(door: 'chart' | 'pane'): FeedDeps {
    return { ...DEFAULT_DEPS, acquire: door === 'pane' ? acquirePaneOfSession : acquireChartOfSession, horizon: readReplayHorizonMs };
}
export interface OrderflowFeedHandle {
    ensure(from: number, to: number): void;
    close(): void;
}
export function openOrderflowFeed(symbol: string, tfMs: number, onFeed: (feed: OrderflowIndicatorFeed) => void, deps: FeedDeps = DEFAULT_DEPS): OrderflowFeedHandle | null {
    const lease = deps.acquire(normSymbol(symbol), tfMs);
    if (!lease)
        return null;
    const session = lease.session;
    let version = 0;
    let last = Number.NEGATIVE_INFINITY;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let alive = true;
    const readHorizon = (): number | null => {
        const h = deps.horizon ? deps.horizon() : null;
        return h === null || !Number.isFinite(h) ? null : h;
    };
    let lastHorizon = readHorizon();
    const publish = () => {
        timer = null;
        if (!alive)
            return;
        last = deps.now();
        version++;
        lastHorizon = readHorizon();
        onFeed(makeFeed(session, version));
    };
    const schedule = () => {
        if (!alive)
            return;
        if (deps.horizon && !Object.is(readHorizon(), lastHorizon)) {
            if (timer !== null)
                deps.clearTimer(timer);
            publish();
            return;
        }
        if (timer !== null)
            return;
        timer = deps.setTimer(publish, Math.max(0, last + OF_FEED_MIN_INTERVAL_MS - deps.now()));
    };
    const unsubscribe = session.onChange(schedule);
    publish();
    return {
        ensure(from, to) {
            if (!alive || !Number.isFinite(from) || !Number.isFinite(to) || to < from)
                return;
            session.ensure(Math.max(from, to - OF_FEED_MAX_CANDLES * tfMs), to + tfMs);
        },
        close() {
            if (!alive)
                return;
            alive = false;
            if (timer !== null)
                deps.clearTimer(timer);
            timer = null;
            unsubscribe();
            lease.release();
        },
    };
}
export function withOrderflowCalc(base: IndicatorCalc, feed: Pick<OrderflowIndicatorFeed, 'align'>): IndicatorCalc {
    let lastCandles: ReadonlyArray<OHLCV> | null = null;
    let aligned: ReadonlyArray<OfCandle | null> = [];
    return (id, candles, params) => {
        if (!isOrderflowIndicatorId(id))
            return base(id, candles, params);
        const n = candles.length;
        const closeKey = id === 'of_stacked_imbalance' ? `|${candles[n - 1]?.close}` : '';
        const key = `${id}|${n}|${candles[0]?.time}|${candles[n - 1]?.time}|${paramsKey(params)}${closeKey}`;
        let memo = resultMemo.get(feed);
        if (!memo) {
            memo = new Map();
            resultMemo.set(feed, memo);
        }
        const hit = memo.get(key);
        if (hit)
            return hit;
        if (candles !== lastCandles) {
            lastCandles = candles;
            aligned = feed.align(candles);
        }
        const r = calculateOrderflowIndicator(id, candles, params, aligned);
        memo.set(key, r);
        while (memo.size > RESULT_MEMO_MAX)
            memo.delete(memo.keys().next().value as string);
        return r;
    };
}
const resultMemo = new WeakMap<object, Map<string, IndicatorResult>>();
export const RESULT_MEMO_MAX = 64;
function paramsKey(params: CalcParams | null | undefined): string {
    if (!params)
        return '';
    return Object.keys(params).sort().map((k) => `${k}=${String((params as Record<string, unknown>)[k])}`).join('&');
}
