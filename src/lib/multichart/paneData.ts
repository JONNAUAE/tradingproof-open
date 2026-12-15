import type { BrokerPriceTick, CandleCorrection, OHLCV } from '@tp/types';
import { TIMEFRAMES, TF_MS, isBrokerSecondsTimeframe, parseCandleCorrection } from '@tp/types';
import { usesBinanceFallback, marketSessionFor } from '@/lib/marketDataRouting';
import { historyDecision, type HistoryStatusValue } from '@/lib/historyRetry';
import { anyBrokerCovers, useBrokerDataStore } from '@/stores/brokerDataStore';
import { brokerSeriesSource, createBrokerLive, subscribeBrokerTicks, subscribeBrokerUnserved, watchBrokerRecovery, whenBrokerSourceKnown, type BrokerLiveSeries, } from '@/lib/brokerDataFeed';
import { mergeOfficialCandles } from '@/lib/brokerLiveCandle';
import { seriesLabelGrid, type SeriesDayGrid } from '@/lib/seriesDayGrid';
import { PANE_TD_CLOSE_REFRESH_ENABLED, PANE_CRYPTO_RECONNECT_TAIL_ENABLED, TD_CANDLE_CORRECTED_ENABLED, paneTdLiveOn } from '@/lib/candleSyncFlags';
import type { PaneRoomFeed, PaneRoomHandlers } from './paneLiveRooms';
import { CANDLE_CORRECTION_MEMORY_MAX, CANDLE_CORRECTION_MEMORY_MS, mergeCandleCorrection } from '@/lib/candleCorrection';
import { stitchLiveCandle } from '@/lib/liveCandleStitch';
import { reconnectPageRetry, reconnectRefetchDelayMs, type ReconnectPageTries } from '@/lib/marketSocketReconnect';
import { PANE_MAX_TIMER_MS, PANE_TD_SETTLE_MS, mergePaneTail, pageDayGrid, pageNyGridCut, paneBucketTraded, paneCleanCandles, paneGridChanged, paneNextBucket, paneTailUsable, } from './paneTailRefresh';
import { binanceStreamUrl } from '@/lib/binanceEndpoints';
const PANE_TF_MAP: Record<string, string> = Object.fromEntries(TIMEFRAMES.filter(m => m.binance != null).map(m => [m.id, m.binance as string]));
export const PANE_MAX_CANDLES = 1500;
export const PANE_THROTTLE_MS = 250;
export const PANE_STAGGER_MS = 150;
const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30000;
export const PANE_BROKER_TAIL = 5;
export function paneBrokerTailSize(lastClosedMs: number | null | undefined, lastTickMs: number | null | undefined, bucketMs: number, maxCandles: number = PANE_MAX_CANDLES): number {
    if (typeof lastClosedMs !== 'number' || typeof lastTickMs !== 'number' ||
        !Number.isFinite(lastClosedMs) || !Number.isFinite(lastTickMs) || !(bucketMs > 0))
        return PANE_BROKER_TAIL;
    const need = Math.ceil((lastTickMs - lastClosedMs) / bucketMs) + 2;
    const cap = Math.max(PANE_BROKER_TAIL, Math.floor(maxCandles));
    return Math.max(PANE_BROKER_TAIL, Math.min(cap, need));
}
export type PaneFeedStatus = 'loading' | 'ready' | 'error';
export type PaneDataSource = 'backend' | 'db' | 'binance' | 'mock';
export interface PaneSnapshot {
    candles: OHLCV[];
    liveCandle: OHLCV | null;
    status: PaneFeedStatus;
    source: PaneDataSource | null;
    wsConnected: boolean;
    error: string | null;
    historyStatus?: HistoryStatusValue | null;
}
export interface PaneFeed {
    subscribe(listener: () => void): () => void;
    getSnapshot(): PaneSnapshot;
    dispose(): void;
}
export interface PaneWebSocketLike {
    onopen: ((ev?: unknown) => void) | null;
    onmessage: ((ev: {
        data: unknown;
    }) => void) | null;
    onerror: ((ev?: unknown) => void) | null;
    onclose: ((ev?: unknown) => void) | null;
    close(): void;
}
export type PaneWebSocketCtor = new (url: string) => PaneWebSocketLike;
export interface PaneBrokerSource {
    connectionId: string;
    ownerId: string;
}
export interface PaneHistoryResult {
    candles: OHLCV[];
    source: PaneDataSource;
    historyStatus?: HistoryStatusValue;
    retryAfterMs?: number;
    broker?: PaneBrokerSource;
    live?: OHLCV | null;
    liveEndsAt?: number | null;
    dayGrid?: SeriesDayGrid;
    nyGridCut?: number;
    normalized?: 'continuity';
}
export type PaneHistoryFetcher = (symbol: string, timeframe: string, limit: number, opts?: {
    firstLoad?: boolean;
}) => Promise<PaneHistoryResult>;
export interface PaneBrokerFeed {
    sourceFor(symbol: string, timeframe: string): PaneBrokerSource | null;
    onSourceChange(cb: () => void): () => void;
    subscribeTicks(source: PaneBrokerSource, symbol: string, cb: (tick: BrokerPriceTick) => void): () => void;
    whenSourceKnown?(symbol: string, timeframe: string): Promise<void> | null;
    watchRecovery?(symbol: string, timeframe: string): () => void;
}
export interface PaneFeedOptions {
    fetchHistory?: PaneHistoryFetcher;
    brokerFeed?: PaneBrokerFeed | null;
    webSocketCtor?: PaneWebSocketCtor;
    maxCandles?: number;
    throttleMs?: number;
    staggerMs?: number;
    reconnectBaseMs?: number;
    reconnectMaxMs?: number;
    tailClock?: {
        now?: () => number;
        setTimer?: (fn: () => void, ms: number) => unknown;
        clearTimer?: (handle: unknown) => void;
        jitterMs?: () => number;
        settleMs?: number;
    };
    roomFeed?: PaneRoomFeed | null;
}
export const PANE_WS_CLOSED_MAX = 32;
let _nextFetchSlotAt = 0;
function reserveFetchDelay(staggerMs: number): number {
    const now = Date.now();
    const at = Math.max(now, _nextFetchSlotAt);
    _nextFetchSlotAt = at + staggerMs;
    return at - now;
}
export function __resetPaneDataStaggerForTests(): void {
    _nextFetchSlotAt = 0;
}
const defaultFetchHistory: PaneHistoryFetcher = async (symbol, timeframe, limit, opts) => {
    const { fetchCandles } = await import('@/hooks/useMarketData');
    const res = await fetchCandles(symbol, timeframe, limit, opts?.firstLoad === true ? { firstLoad: true } : {});
    if (res.source === 'loading')
        return { candles: [], source: 'mock', historyStatus: 'loading', retryAfterMs: res.retryAfterMs };
    return {
        candles: res.candles,
        source: res.source,
        ...(res.historyStatus ? { historyStatus: res.historyStatus, retryAfterMs: res.retryAfterMs } : {}),
        ...(res.broker ? { broker: res.broker, live: res.live ?? null, liveEndsAt: res.liveEndsAt ?? null } : {}),
        ...(res.dayGrid ? { dayGrid: res.dayGrid, ...(res.nyGridCut !== undefined ? { nyGridCut: res.nyGridCut } : {}) } : {}),
        ...(res.normalized === 'continuity' ? { normalized: 'continuity' as const } : {}),
    };
};
const defaultRoomFeed: PaneRoomFeed = {
    subscribe(symbol, timeframe, handlers) {
        let stop: (() => void) | null = null;
        let cancelled = false;
        import('./paneLiveRooms')
            .then(m => { if (!cancelled)
            stop = m.subscribePaneRoom(symbol, timeframe, handlers); })
            .catch(e => console.warn('[PaneFeed] room module failed:', e));
        return () => { cancelled = true; stop?.(); stop = null; };
    },
};
const defaultBrokerFeed: PaneBrokerFeed = {
    sourceFor: (symbol, timeframe) => brokerSeriesSource(symbol, timeframe),
    onSourceChange: (cb) => {
        const stopStore = useBrokerDataStore.subscribe(cb);
        const stopUnserved = subscribeBrokerUnserved(cb);
        return () => { stopStore(); stopUnserved(); };
    },
    subscribeTicks: subscribeBrokerTicks,
    whenSourceKnown: (symbol, timeframe) => (anyBrokerCovers(symbol, timeframe) ? whenBrokerSourceKnown() : null),
    watchRecovery: watchBrokerRecovery,
};
const paneSourceKey = (s: PaneBrokerSource | null | undefined): string => (s ? `${s.ownerId}:${s.connectionId}` : '');
export function paneLabelDayGrid(symbol: string | null | undefined, timeframe: string | null | undefined): SeriesDayGrid | null {
    return seriesLabelGrid(symbol, { broker: brokerSeriesSource(symbol, timeframe) !== null });
}
export function createPaneFeed(symbol: string, timeframe: string, opts: PaneFeedOptions = {}): PaneFeed {
    const sym = symbol.trim().toLowerCase();
    const interval = PANE_TF_MAP[timeframe] ?? '1h';
    const maxCandles = opts.maxCandles ?? PANE_MAX_CANDLES;
    const throttleMs = opts.throttleMs ?? PANE_THROTTLE_MS;
    const staggerMs = opts.staggerMs ?? PANE_STAGGER_MS;
    const reconnectBaseMs = opts.reconnectBaseMs ?? RECONNECT_BASE_MS;
    const reconnectMaxMs = opts.reconnectMaxMs ?? RECONNECT_MAX_MS;
    const fetchHistory = opts.fetchHistory ?? defaultFetchHistory;
    const WsCtor: PaneWebSocketCtor | null = opts.webSocketCtor ??
        (typeof WebSocket !== 'undefined' ? (WebSocket as unknown as PaneWebSocketCtor) : null);
    const brokerFeed: PaneBrokerFeed | null = usesBinanceFallback(sym)
        ? null
        : opts.brokerFeed === undefined ? defaultBrokerFeed : opts.brokerFeed;
    let sourceKey = brokerFeed ? paneSourceKey(brokerFeed.sourceFor(sym, timeframe)) : '';
    let sourceGen = 0;
    let brokerLive: BrokerLiveSeries | null = null;
    let lastBrokerTickAt: number | null = null;
    let disposed = false;
    let snapshot: PaneSnapshot = {
        candles: [],
        liveCandle: null,
        status: 'loading',
        source: null,
        wsConnected: false,
        error: null,
    };
    const listeners = new Set<() => void>();
    let lastNotifyAt = 0;
    let notifyTimer: ReturnType<typeof setTimeout> | null = null;
    function emit() {
        lastNotifyAt = Date.now();
        for (const l of listeners) {
            try {
                l();
            }
            catch (e) {
                console.error('[PaneFeed] listener error:', e);
            }
        }
    }
    function scheduleNotify() {
        if (disposed)
            return;
        const elapsed = Date.now() - lastNotifyAt;
        if (elapsed >= throttleMs) {
            emit();
        }
        else if (!notifyTimer) {
            notifyTimer = setTimeout(() => {
                notifyTimer = null;
                if (!disposed)
                    emit();
            }, throttleMs - elapsed);
        }
    }
    function patch(partial: Partial<PaneSnapshot>) {
        snapshot = { ...snapshot, ...partial };
        scheduleNotify();
    }
    let fetchTimer: ReturnType<typeof setTimeout> | null = null;
    let historyAttempt = 0;
    function startHistoryFetch(extraDelayMs = 0) {
        const delay = reserveFetchDelay(staggerMs) + extraDelayMs;
        const gen = sourceGen;
        fetchTimer = setTimeout(() => {
            fetchTimer = null;
            const known = brokerFeed?.whenSourceKnown?.(sym, timeframe) ?? null;
            if (known)
                known.then(() => { if (!disposed && gen === sourceGen)
                    runHistoryFetch(gen); });
            else
                runHistoryFetch(gen);
        }, delay);
    }
    function runHistoryFetch(gen: number) {
        const askedAt = tailNow();
        fetchHistory(sym, timeframe, maxCandles, snapshot.candles.length === 0 ? { firstLoad: true } : undefined)
            .then(res => {
            if (disposed || gen !== sourceGen)
                return;
            const fetched = (Array.isArray(res.candles) ? res.candles : [])
                .filter(c => Number.isFinite(c.time) && Number.isFinite(c.close));
            if (fetched.length === 0 && snapshot.candles.length === 0 && res.historyStatus) {
                const { status, retryInMs } = historyDecision(res, historyAttempt);
                if (retryInMs != null) {
                    historyAttempt++;
                    patch({ status: 'loading', source: null, historyStatus: status, error: null });
                    startHistoryFetch(retryInMs);
                }
                else {
                    patch({ status: 'error', source: res.source ?? null, historyStatus: status, error: 'no data' });
                }
                return;
            }
            const byTime = new Map<number, OHLCV>();
            for (const c of snapshot.candles)
                byTime.set(c.time, c);
            for (const c of fetched)
                byTime.set(c.time, c);
            const candles = [...byTime.values()]
                .sort((a, b) => a.time - b.time)
                .slice(-maxCandles);
            if (candles.length === 0) {
                patch({ candles, source: res.source ?? null, status: 'error', error: 'no data' });
            }
            else {
                patch({ candles, source: res.source ?? null, status: 'ready', error: null, ...(snapshot.historyStatus ? { historyStatus: null } : {}) });
                noteSeriesGrid(res);
                if (!res.broker && closeRefreshOn())
                    armCloseRefresh(tailNow() - settleMs);
                if (!res.broker)
                    startRoomLive(askedAt);
            }
            if (brokerFeed)
                syncBrokerLive(res);
        })
            .catch(err => {
            if (disposed || gen !== sourceGen)
                return;
            patch({ status: 'error', error: (err as Error)?.message ?? 'history fetch failed' });
        });
    }
    let ws: PaneWebSocketLike | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;
    function scheduleReconnect() {
        if (disposed || reconnectTimer)
            return;
        const delay = Math.min(reconnectBaseMs * 2 ** reconnectAttempt, reconnectMaxMs);
        reconnectAttempt++;
        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectWs();
        }, delay);
    }
    function foldClosedCandle(candle: OHLCV) {
        const merged = [...snapshot.candles.filter(c => c.time !== candle.time), candle]
            .sort((a, b) => a.time - b.time)
            .slice(-maxCandles);
        patch({ candles: merged, liveCandle: candle });
    }
    function connectWs() {
        if (disposed || !WsCtor)
            return;
        if (!usesBinanceFallback(sym))
            return;
        let sock: PaneWebSocketLike;
        try {
            sock = new WsCtor(binanceStreamUrl(sym, `${sym}@kline_${interval}`));
        }
        catch (e) {
            console.warn('[PaneFeed] WS construct failed:', e);
            scheduleReconnect();
            return;
        }
        ws = sock;
        sock.onopen = () => {
            try {
                if (disposed || ws !== sock)
                    return;
                reconnectAttempt = 0;
                patch({ wsConnected: true });
                if (wsOpenedOnce)
                    onWsReopened();
                wsOpenedOnce = true;
            }
            catch (e) {
                console.error('[PaneFeed] onopen error:', e);
            }
        };
        sock.onmessage = (evt) => {
            try {
                if (disposed || ws !== sock)
                    return;
                const msg = JSON.parse(String(evt.data));
                if (!msg || msg.e !== 'kline' || !msg.k)
                    return;
                const k = msg.k;
                const candle: OHLCV = {
                    time: Number(k.t),
                    open: parseFloat(k.o),
                    high: parseFloat(k.h),
                    low: parseFloat(k.l),
                    close: parseFloat(k.c),
                    volume: parseFloat(k.v),
                };
                if (!Number.isFinite(candle.time) || !Number.isFinite(candle.close))
                    return;
                if (k.x) {
                    if (PANE_CRYPTO_RECONNECT_TAIL_ENABLED)
                        noteWsClosed(candle.time);
                    foldClosedCandle(candle);
                }
                else
                    patch({ liveCandle: candle });
            }
            catch (e) {
                console.error('[PaneFeed] onmessage error:', e);
            }
        };
        sock.onerror = () => { };
        sock.onclose = () => {
            try {
                if (ws === sock)
                    ws = null;
                if (disposed)
                    return;
                patch({ wsConnected: false });
                scheduleReconnect();
            }
            catch (e) {
                console.error('[PaneFeed] onclose error:', e);
            }
        };
    }
    const tailNow = opts.tailClock?.now ?? Date.now;
    const setTailTimer = opts.tailClock?.setTimer ?? ((fn: () => void, ms: number): unknown => setTimeout(fn, ms));
    const clearTailTimer = opts.tailClock?.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
    const tailJitterMs = opts.tailClock?.jitterMs ?? (() => reconnectRefetchDelayMs());
    let wsOpenedOnce = false;
    const wsClosedTimes: number[] = [];
    let tailTimer: unknown = null;
    let tailGen = 0;
    let reconnectAnchor: number | null = null;
    let reopenSeq = 0;
    let seriesGrid: SeriesDayGrid | null = null;
    let seriesCut: number | undefined;
    const roomClosedSeq = new Map<number, number>();
    let roomCloseSeq = 0;
    const keepWsClosed = (time: number) => wsClosedTimes.includes(time);
    const tailMergeOpts = { allDay: usesBinanceFallback(sym), timeframe };
    function noteWsClosed(time: number) {
        if (wsClosedTimes.includes(time))
            return;
        wsClosedTimes.push(time);
        if (wsClosedTimes.length > PANE_WS_CLOSED_MAX)
            wsClosedTimes.shift();
    }
    function noteRoomClosed(time: number) {
        if (!Number.isFinite(time))
            return;
        roomCloseSeq++;
        roomClosedSeq.delete(time);
        roomClosedSeq.set(time, roomCloseSeq);
        if (roomClosedSeq.size > PANE_WS_CLOSED_MAX)
            roomClosedSeq.delete(roomClosedSeq.keys().next().value as number);
    }
    function tailKeep(askedSeq: number): (time: number) => boolean {
        return (time) => keepWsClosed(time) || (roomClosedSeq.get(time) ?? -1) > askedSeq;
    }
    function noteSeriesGrid(res: PaneHistoryResult) {
        seriesGrid = pageDayGrid(res);
        seriesCut = pageNyGridCut(res);
        seriesStitched = res?.normalized === 'continuity';
    }
    function cancelTail() {
        tailGen++;
        reconnectAnchor = null;
        if (tailTimer !== null) {
            clearTailTimer(tailTimer);
            tailTimer = null;
        }
        cancelCloseRefresh();
    }
    function viaTailLane(fn: () => void, extraMs = 0) {
        if (tailTimer !== null) {
            clearTailTimer(tailTimer);
            tailTimer = null;
        }
        const delay = reserveFetchDelay(staggerMs) + Math.max(0, extraMs);
        tailTimer = setTailTimer(() => { tailTimer = null; if (!disposed)
            fn(); }, delay);
    }
    type TailOutcome = {
        done: true;
    } | {
        done: false;
        page: PaneHistoryResult | null;
    };
    const TAIL_DONE: TailOutcome = { done: true };
    function requestTail(onSettled?: () => void, tries: ReconnectPageTries = { waits: 0, failures: 0 }) {
        if (disposed)
            return;
        const gen = sourceGen;
        const tg = ++tailGen;
        const current = () => !disposed && gen === sourceGen && tg === tailGen;
        const seqAtStart = reopenSeq;
        const last = snapshot.candles.length > 0 ? snapshot.candles[snapshot.candles.length - 1].time : null;
        const anchor = reconnectAnchor != null && last != null ? Math.min(reconnectAnchor, last) : last;
        const bucketMs = (TF_MS as Record<string, number>)[timeframe] ?? 3600000;
        const size = paneBrokerTailSize(anchor, tailNow(), bucketMs, maxCandles);
        const askedAt = tailNow();
        const keep = tailKeep(roomCloseSeq);
        fetchHistory(sym, timeframe, size)
            .then(res => (current() ? applyTail(res, size, current, anchor, keep) : TAIL_DONE))
            .catch((): TailOutcome => ({ done: false, page: null }))
            .then(outcome => {
            if (!current())
                return;
            if (outcome.done)
                reapplyRoomCorrectionsSince(askedAt);
            if (outcome.done && seqAtStart === reopenSeq)
                reconnectAnchor = null;
            const next = outcome.done ? null : reconnectPageRetry(outcome.page, tries, 'normal');
            if (!next) {
                onSettled?.();
                return;
            }
            if (next.kind === 'wait')
                tries.waits++;
            else
                tries.failures++;
            viaTailLane(() => requestTail(onSettled, tries), next.ms);
        });
    }
    async function applyTail(res: PaneHistoryResult, size: number, current: () => boolean, anchor: number | null, keep: (time: number) => boolean): Promise<TailOutcome> {
        if (res?.broker)
            return TAIL_DONE;
        if (!paneTailUsable(res))
            return { done: false, page: res };
        if (paneGridChanged(snapshot.candles, timeframe, seriesGrid, seriesCut, res))
            return reloadTail(current, true, anchor, keep);
        const fetched = paneCleanCandles(res.candles);
        const merged = mergePaneTail(snapshot.candles, fetched, maxCandles, keep, { ...tailMergeOpts, anchorTime: anchor });
        if (merged === null) {
            if (size >= maxCandles) {
                setTailSeries(fetched, res, keep);
                return TAIL_DONE;
            }
            return reloadTail(current, false, anchor, keep);
        }
        noteSeriesGrid(res);
        if (merged !== snapshot.candles)
            patch({ candles: merged });
        return TAIL_DONE;
    }
    async function reloadTail(current: () => boolean, replace: boolean, anchor: number | null, keep: (time: number) => boolean): Promise<TailOutcome> {
        const res = await fetchHistory(sym, timeframe, maxCandles);
        if (!current() || res?.broker)
            return TAIL_DONE;
        if (!paneTailUsable(res))
            return { done: false, page: res };
        const fetched = paneCleanCandles(res.candles);
        const merged = replace || paneGridChanged(snapshot.candles, timeframe, seriesGrid, seriesCut, res)
            ? null
            : mergePaneTail(snapshot.candles, fetched, maxCandles, keep, { ...tailMergeOpts, anchorTime: anchor });
        if (merged === null) {
            setTailSeries(fetched, res, keep);
            return TAIL_DONE;
        }
        noteSeriesGrid(res);
        if (merged !== snapshot.candles)
            patch({ candles: merged });
        return TAIL_DONE;
    }
    function setTailSeries(fetched: OHLCV[], res: PaneHistoryResult, keep: (time: number) => boolean) {
        noteSeriesGrid(res);
        const firstFetched = fetched.length > 0 ? fetched[0].time : -Infinity;
        const lastFetched = fetched.length > 0 ? fetched[fetched.length - 1].time : -Infinity;
        const kept = snapshot.candles.filter(c => (c.time >= firstFetched && keep(c.time)) || (c.time > lastFetched && roomClosedSeq.has(c.time)));
        let candles = fetched;
        if (kept.length > 0) {
            const byTime = new Map<number, OHLCV>();
            for (const c of fetched)
                byTime.set(c.time, c);
            for (const c of kept)
                byTime.set(c.time, c);
            candles = [...byTime.values()].sort((a, b) => a.time - b.time);
        }
        patch({ candles: candles.slice(-maxCandles) });
    }
    const settleMs = opts.tailClock?.settleMs ?? PANE_TD_SETTLE_MS;
    let closeTimer: unknown = null;
    function closeRefreshOn(): boolean {
        return PANE_TD_CLOSE_REFRESH_ENABLED && !usesBinanceFallback(sym) && sourceKey === '';
    }
    function cancelCloseRefresh() {
        if (closeTimer !== null) {
            clearTailTimer(closeTimer);
            closeTimer = null;
        }
    }
    function armCloseRefresh(fromMs: number) {
        cancelCloseRefresh();
        if (disposed || !closeRefreshOn() || snapshot.candles.length === 0)
            return;
        const last = snapshot.candles[snapshot.candles.length - 1].time;
        const bucket = paneNextBucket(fromMs, timeframe, last, seriesGrid);
        if (!bucket)
            return;
        const dueAt = bucket.closeMs + settleMs;
        const gen = sourceGen;
        const delay = Math.min(Math.max(0, dueAt + Math.max(0, tailJitterMs()) - tailNow()), PANE_MAX_TIMER_MS);
        closeTimer = setTailTimer(() => {
            closeTimer = null;
            if (disposed || gen !== sourceGen)
                return;
            const now = tailNow();
            if (now < dueAt) {
                armCloseRefresh(fromMs);
                return;
            }
            const nextFrom = Math.max(bucket.closeMs, now - settleMs);
            if (!paneBucketTraded(sym, bucket.openMs, bucket.closeMs)) {
                const s = marketSessionFor(sym, now);
                armCloseRefresh(!s.open && s.nextOpenMs != null ? Math.max(nextFrom, s.nextOpenMs) : nextFrom);
                return;
            }
            viaTailLane(() => requestTail(() => armCloseRefresh(nextFrom)));
        }, delay);
    }
    const roomFeed: PaneRoomFeed | null = opts.roomFeed === undefined ? defaultRoomFeed : opts.roomFeed;
    let stopRoom: (() => void) | null = null;
    let seriesStitched = false;
    const roomCorrections: Array<{
        corr: CandleCorrection;
        at: number;
    }> = [];
    function roomLiveOn(): boolean {
        return roomFeed !== null && paneTdLiveOn(sym) && !usesBinanceFallback(sym) && sourceKey === '' && !isBrokerSecondsTimeframe(timeframe);
    }
    function shownRoomCandle(c: OHLCV): OHLCV {
        return seriesStitched ? stitchLiveCandle(sym, timeframe, c, snapshot.candles) : c;
    }
    function startRoomLive(pageAskedAt: number) {
        if (stopRoom || disposed || !roomLiveOn())
            return;
        const gen = sourceGen;
        const current = () => !disposed && gen === sourceGen;
        let roomUp = false;
        let roomDropped = false;
        const handlers: PaneRoomHandlers = {
            onLive: (c) => {
                if (!current())
                    return;
                const last = snapshot.candles.length > 0 ? snapshot.candles[snapshot.candles.length - 1] : null;
                if (last && c.time < last.time)
                    return;
                patch({ liveCandle: shownRoomCandle(c), ...(snapshot.wsConnected ? {} : { wsConnected: true }) });
            },
            onConfirmed: (c) => {
                if (!current())
                    return;
                const closed = shownRoomCandle(c);
                noteRoomClosed(closed.time);
                foldClosedCandle(closed);
                if (TD_CANDLE_CORRECTED_ENABLED)
                    reapplyCorrectionOfBar(closed.time);
            },
            onConnection: (connected) => {
                if (!current())
                    return;
                if (snapshot.wsConnected !== connected)
                    patch({ wsConnected: connected });
                if (!connected) {
                    if (roomUp)
                        roomDropped = true;
                    return;
                }
                const recover = roomUp ? roomDropped : bucketClosedSince(pageAskedAt);
                roomUp = true;
                roomDropped = false;
                if (recover)
                    onRoomReconnected();
            },
            ...(TD_CANDLE_CORRECTED_ENABLED ? { onCorrected: (raw: unknown) => { if (current())
                    applyRoomCorrection(raw); } } : {}),
        };
        stopRoom = roomFeed!.subscribe(sym, timeframe, handlers);
    }
    function bucketClosedSince(fromMs: number): boolean {
        if (!Number.isFinite(fromMs) || snapshot.candles.length === 0)
            return false;
        const bucket = paneNextBucket(fromMs, timeframe, snapshot.candles[snapshot.candles.length - 1].time, seriesGrid);
        return bucket !== null && bucket.closeMs <= tailNow();
    }
    function onRoomReconnected() {
        if (disposed || snapshot.status !== 'ready' || snapshot.candles.length === 0)
            return;
        const last = snapshot.candles[snapshot.candles.length - 1].time;
        reconnectAnchor = reconnectAnchor == null ? last : Math.min(reconnectAnchor, last);
        reopenSeq++;
        viaTailLane(() => requestTail(rearmCloseRefresh), tailJitterMs());
    }
    function rearmCloseRefresh() {
        if (closeRefreshOn() && closeTimer === null)
            armCloseRefresh(tailNow() - settleMs);
    }
    function stopRoomLive() {
        const stop = stopRoom;
        stopRoom = null;
        if (stop) {
            try {
                stop();
            }
            catch (e) {
                console.warn('[PaneFeed] room unsubscribe failed:', e);
            }
        }
    }
    function applyRoomCorrection(raw: unknown) {
        const parsed = parseCandleCorrection(raw, sym, timeframe);
        if (!parsed)
            return;
        noteRoomCorrection(parsed);
        applyCorrection(parsed);
    }
    function applyCorrection(corr: CandleCorrection) {
        if ((corr.dayGrid ?? null) !== (seriesGrid ?? null))
            return;
        if ((corr.normalized === 'continuity') !== seriesStitched)
            return;
        const cut = seriesCut;
        const bars = cut !== undefined ? corr.candles.filter(c => c.time >= cut) : corr.candles;
        if (bars.length === 0)
            return;
        const merged = mergeCandleCorrection(snapshot.candles, bars, { before: snapshot.liveCandle?.time ?? null });
        const live = snapshot.liveCandle;
        const fix = live ? bars.find(c => c.time === live.time) : undefined;
        const liveFixed = live && fix && (live.open !== fix.open || live.high !== fix.high || live.low !== fix.low || live.close !== fix.close)
            ? { ...live, open: fix.open, high: fix.high, low: fix.low, close: fix.close, volume: fix.volume }
            : null;
        if (merged === snapshot.candles && !liveFixed)
            return;
        patch({
            ...(merged !== snapshot.candles ? { candles: merged.slice(-maxCandles) } : {}),
            ...(liveFixed ? { liveCandle: liveFixed } : {}),
        });
    }
    function noteRoomCorrection(corr: CandleCorrection) {
        const now = tailNow();
        let expired = 0;
        while (expired < roomCorrections.length && now - roomCorrections[expired].at >= CANDLE_CORRECTION_MEMORY_MS)
            expired++;
        if (expired > 0)
            roomCorrections.splice(0, expired);
        roomCorrections.push({ corr, at: now });
        if (roomCorrections.length > CANDLE_CORRECTION_MEMORY_MAX)
            roomCorrections.splice(0, roomCorrections.length - CANDLE_CORRECTION_MEMORY_MAX);
    }
    function reapplyCorrectionOfBar(time: number) {
        if (roomCorrections.length === 0 || !Number.isFinite(time))
            return;
        const now = tailNow();
        for (let i = roomCorrections.length - 1; i >= 0; i--) {
            const { corr, at } = roomCorrections[i];
            if (now - at >= CANDLE_CORRECTION_MEMORY_MS)
                return;
            const bar = corr.candles.find(c => c.time === time);
            if (!bar)
                continue;
            applyCorrection({ ...corr, candles: [bar] });
            return;
        }
    }
    function reapplyRoomCorrectionsSince(askedAt: number) {
        if (!TD_CANDLE_CORRECTED_ENABLED || roomCorrections.length === 0)
            return;
        const now = tailNow();
        for (const { corr, at } of [...roomCorrections]) {
            if (at > askedAt && now - at < CANDLE_CORRECTION_MEMORY_MS)
                applyCorrection(corr);
        }
    }
    function onWsReopened() {
        if (!PANE_CRYPTO_RECONNECT_TAIL_ENABLED || disposed)
            return;
        if (snapshot.status !== 'ready' || snapshot.candles.length === 0)
            return;
        const last = snapshot.candles[snapshot.candles.length - 1].time;
        reconnectAnchor = reconnectAnchor == null ? last : Math.min(reconnectAnchor, last);
        reopenSeq++;
        viaTailLane(() => requestTail(), tailJitterMs());
    }
    function stopBrokerLive() {
        if (!brokerLive)
            return;
        const live = brokerLive;
        brokerLive = null;
        lastBrokerTickAt = null;
        live.stop();
        if (!disposed && (snapshot.wsConnected || snapshot.liveCandle))
            patch({ wsConnected: false, liveCandle: null });
    }
    function syncBrokerLive(res: PaneHistoryResult) {
        const source = res.broker;
        if (!brokerFeed || !source || !sourceKey || paneSourceKey(source) !== sourceKey) {
            stopBrokerLive();
            return;
        }
        if (!brokerLive) {
            const bucketMs = (TF_MS as Record<string, number>)[timeframe] ?? 3600000;
            brokerLive = createBrokerLive({
                subscribe: (onTick) => brokerFeed.subscribeTicks(source, sym, (tick) => {
                    if (disposed)
                        return;
                    if (!snapshot.wsConnected)
                        patch({ wsConnected: true });
                    if (Number.isFinite(tick?.time) && (lastBrokerTickAt === null || tick.time > lastBrokerTickAt))
                        lastBrokerTickAt = tick.time;
                    onTick(tick);
                }),
                bucketMs,
                onLive: (candle) => { if (!disposed)
                    patch({ liveCandle: candle }); },
                onClosed: (candle) => { if (!disposed)
                    foldClosedCandle(candle); },
                refetch: refetchBrokerTail,
            });
        }
        brokerLive.seed(res.live, res.liveEndsAt);
    }
    function refetchBrokerTail() {
        if (disposed)
            return;
        const gen = sourceGen;
        const anchor = snapshot.candles.length > 0 ? snapshot.candles[snapshot.candles.length - 1].time : null;
        const bucketMs = (TF_MS as Record<string, number>)[timeframe] ?? 3600000;
        fetchHistory(sym, timeframe, paneBrokerTailSize(anchor, lastBrokerTickAt, bucketMs, maxCandles))
            .then(res => {
            if (disposed || gen !== sourceGen)
                return;
            if (!res.broker || paneSourceKey(res.broker) !== sourceKey)
                return;
            const fetched = (Array.isArray(res.candles) ? res.candles : [])
                .filter(c => Number.isFinite(c.time) && Number.isFinite(c.close))
                .sort((a, b) => a.time - b.time);
            const merged = anchor !== null && fetched.length > 0 && fetched[0].time > anchor
                ? fetched
                : mergeOfficialCandles(snapshot.candles, fetched);
            if (merged !== snapshot.candles)
                patch({ candles: merged.slice(-maxCandles) });
            brokerLive?.seed(res.live, res.liveEndsAt);
        })
            .catch(() => { });
    }
    function onBrokerSourceChange() {
        if (disposed || !brokerFeed)
            return;
        const next = paneSourceKey(brokerFeed.sourceFor(sym, timeframe));
        if (next === sourceKey)
            return;
        sourceKey = next;
        sourceGen++;
        if (fetchTimer) {
            clearTimeout(fetchTimer);
            fetchTimer = null;
        }
        cancelTail();
        stopRoomLive();
        roomCorrections.length = 0;
        roomClosedSeq.clear();
        stopBrokerLive();
        historyAttempt = 0;
        patch({
            candles: [], liveCandle: null, status: 'loading', source: null, wsConnected: false, error: null,
            ...(snapshot.historyStatus ? { historyStatus: null } : {}),
        });
        startHistoryFetch();
    }
    const stopSourceWatch = brokerFeed ? brokerFeed.onSourceChange(onBrokerSourceChange) : null;
    const stopRecoveryWatch = brokerFeed?.watchRecovery?.(sym, timeframe) ?? null;
    startHistoryFetch();
    connectWs();
    return {
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
        getSnapshot() {
            return snapshot;
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            if (fetchTimer) {
                clearTimeout(fetchTimer);
                fetchTimer = null;
            }
            if (reconnectTimer) {
                clearTimeout(reconnectTimer);
                reconnectTimer = null;
            }
            if (notifyTimer) {
                clearTimeout(notifyTimer);
                notifyTimer = null;
            }
            cancelTail();
            stopRoomLive();
            roomCorrections.length = 0;
            roomClosedSeq.clear();
            stopBrokerLive();
            stopSourceWatch?.();
            stopRecoveryWatch?.();
            if (ws) {
                const sock = ws;
                ws = null;
                try {
                    sock.close();
                }
                catch { }
            }
            listeners.clear();
        },
    };
}
