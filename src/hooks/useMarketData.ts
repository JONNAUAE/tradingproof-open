'use client';
import { useEffect, useRef, useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQuery, useQueries, useQueryClient, replaceEqualDeep } from '@tanstack/react-query';
import { useChartStore, indicatorVisibleForSymbol } from '@/stores/chartStore';
import { useReplayStore } from '@/stores/replayStore';
import type { OHLCV, WSCandle } from '@tp/types';
import { TIMEFRAMES, TF_MS, chartTfMs, isBrokerSecondsTimeframe, NY_GRID_ANCHORED_TIMEFRAMES, isOnNyGrid } from '@tp/types';
import { candleCorrectedEvent, parseCandleCorrection, type CandleCorrection } from '@tp/types';
import { BACKEND_URL, BACKEND_URL_ABSOLUTE as API_URL } from '@/lib/api';
import { usesBinanceFallback, staleThresholdMsFor, marketSessionFor } from '@/lib/marketDataRouting';
import { isOpenSymbol } from '@/open/symbols';
import { useMarketDataStatusStore } from '@/stores/marketDataStatusStore';
import { BackendHttpError, emptyOpenHistory, onOpenCandlesRetry, openServerFailure } from '@/open/chartNotice';
import { applyObservedPrecision, needsObservedPrecision } from '@/lib/symbolFormat';
import { historyDecision, isLoadingHistoryResponse, nextHistoryRetryMs, MAX_HISTORY_RETRIES } from '@/lib/historyRetry';
import { identifySocketWhenReady } from '@/lib/socketIdentify';
import { getClerkToken } from '@/lib/layoutsClient';
import { tdAuthHeaders } from '@/lib/tdAuth';
import { candleCompatField, candleCompatQuery } from '@/lib/candleClientCompat';
import { MARKET_SOCKET_RECONNECT, createReconnectRefetch, reconnectInvalidates, reconnectMtfApart, reconnectGridSensitive, reconnectGridState, reconnectLiveGrid, refreshPageAfterReconnect, type ReconnectGridState, type ReconnectRefetch } from '@/lib/marketSocketReconnect';
import { parseHistoryGap, clipToHistoryGap, historyGapState, gapRefetchDelayMs, type HistoryGapInfo } from '@/lib/historyGap';
import { anyBrokerCovers, useBrokerDataStore, type BrokerDataSource } from '@/stores/brokerDataStore';
import { brokerSourceAwaited, useBrokerDataSourceKnown } from '@/hooks/useBrokerDataBootstrap';
import { attachBrokerSocket, detachBrokerSocket, brokerHeldQueryRetryMs, brokerHoldRetryMs, brokerSeriesHeld, brokerSeriesSource, brokerSourceKey, brokerUnservedVersion, createBrokerLive, fetchBrokerCandles, reconcileAlignedTail, reconcileSeriesTail, reportBrokerSourcePending, selectBrokerIdentity, subscribeBrokerTicks, subscribeBrokerUnserved, watchBrokerRecovery, BROKER_SOURCE_WAIT_MS, type BrokerLiveSeries, } from '@/lib/brokerDataFeed';
import { mergeOfficialCandles } from '@/lib/brokerLiveCandle';
import { getChartVisibleRange, resolveCandleIntervalMs } from '@/lib/chartViewBridge';
import { stitchLiveCandle } from '@/lib/liveCandleStitch';
import { INITIAL_CANDLE_LIMIT, initialCandleLimit } from '@/lib/candleLimits';
import { mergeFreshCandles, noteLiveClosed, wasLiveClosed, foldFreshIntoLive, pageContiguous } from '@/lib/candleMerge';
import { armTailFollow, disarmTailFollow } from '@/lib/candleTailFollow';
import { takeCandlesPreload, releaseCandlesPreload, candlesPreloadReady } from '@/lib/candlesPreload';
import { loadCachedSeries, saveCachedSeries, candleCacheEligible, watchCandleCacheSession } from '@/lib/candleCache';
import { raceCandles, timeoutSignal } from '@/lib/candlesRace';
import { reconcileTail, tailPageUsable, tailReconcileEligible } from '@/lib/candleTail';
import { pickNeighborTimeframes, scheduleNeighborPrefetch } from '@/lib/candleNeighbors';
import { fetchPageByBlocks } from '@/lib/candleBlocks';
import { isRegionBlockedSocketError, markRegionBlocked } from '@/lib/regionBlock';
import { createAIAnalysisClient, type AIAnalysisFn } from '@/lib/aiAnalysisClient';
import { NY_DAY_GRID, noteTdDayGrid, parseDayGrid, symbolDayGrid, type SeriesDayGrid } from '@/lib/seriesDayGrid';
import { setChartDayGrid } from '@/lib/chartTimezone';
import { CHART_PRELOAD_ENABLED, CHART_RACE_ENABLED, CHART_RACE_AFTER_MS, CHART_RACE_BACKEND_TIMEOUT_MS, CHART_TAIL_LIMIT, CHART_NEIGHBOR_PREFETCH_ENABLED, CHART_BLOCKS_ENABLED, chartSavedSeriesOn, } from '@/lib/chartSpeedFlags';
import { TD_CANDLE_CORRECTED_ENABLED, CHART_CONVERGE_ENABLED, CRYPTO_ROOM_SILENCE_WS_ENABLED } from '@/lib/candleSyncFlags';
import { createRoomSilenceWatch, roomSilenceTiming, seenClose, noteClose, staleLive, missedCloseRange, fillMissedCloses, type RoomSilenceWatch } from '@/lib/roomSilenceWatch';
import { CANDLE_CORRECTION_MEMORY_MAX, CANDLE_CORRECTION_MEMORY_MS, mergeCandleCorrection } from '@/lib/candleCorrection';
import { PERIOD_DAILY_TF, PERIOD_LEVEL_INDICATOR_IDS, chartPeriodContextEnabled, periodTimeframeIntraday, withPeriodDaily } from '@/lib/periodContext';
import { reconnectAddsPeriodDaily } from '@/lib/marketSocketReconnect';
import { useChartPeriodDailyRefetch } from '@/hooks/usePeriodContext';
import { binanceKlinesLimitFor, binanceKlinesUrl, binanceStreamUrl } from '@/lib/binanceEndpoints';
import { OF2_FUTURES_SOURCE, noteFuturesChartFailed, useFuturesChart } from '@/lib/orderflow2/chartFutures';
const DEV = process.env.NODE_ENV === 'development';
const CANDLES_PER_REQUEST: Record<string, number> = {
    '5s': 2000,
    '10s': 2000,
    '15s': 2000,
    '30s': 2000,
    '1m': 2000,
    '3m': 2000,
    '5m': 2000,
    '15m': 1500,
    '30m': 1500,
    '1h': 1000,
    '2h': 1000,
    '4h': 500,
    '6h': 500,
    '12h': 500,
    '1D': 500,
    '1W': 200,
    '1M': 120,
};
const _inFlightRequests = new Set<string>();
let _backendTimeoutCount = 0;
const MAX_BACKEND_TIMEOUTS = 2;
let _consecutiveEmptyPrepends = 0;
const MAX_EMPTY_PREPENDS = 5;
let _lazyRetry: {
    key: string;
    n: number;
    timer: ReturnType<typeof setTimeout> | null;
} = { key: '', n: 0, timer: null };
function scheduleLazyLoadingRetry(symbol: string, timeframe: string, before: number, retryAfterMs: number): void {
    const key = `${symbol}:${timeframe}:${before}`;
    if (_lazyRetry.key !== key) {
        if (_lazyRetry.timer)
            clearTimeout(_lazyRetry.timer);
        _lazyRetry = { key, n: 0, timer: null };
    }
    if (_lazyRetry.n >= MAX_HISTORY_RETRIES) {
        _consecutiveEmptyPrepends++;
        if (_consecutiveEmptyPrepends >= MAX_EMPTY_PREPENDS)
            useChartStore.getState().setHasMoreHistory(false);
        return;
    }
    const attempt = _lazyRetry.n++;
    if (_lazyRetry.timer)
        clearTimeout(_lazyRetry.timer);
    _lazyRetry.timer = setTimeout(() => {
        _lazyRetry.timer = null;
        const st = useChartStore.getState();
        if (String(st.symbol).toLowerCase() !== String(symbol).toLowerCase() || st.timeframe !== timeframe)
            return;
        if (st.needsHistoryBefore != null || st.isLoadingHistory || !st.hasMoreHistory)
            return;
        useChartStore.setState({ needsHistoryBefore: before });
    }, nextHistoryRetryMs(retryAfterMs, attempt));
}
const TF_MAP: Record<string, string> = Object.fromEntries(TIMEFRAMES.filter(m => m.binance != null).map(m => [m.id, m.binance as string]));
async function fetchFromBinance(symbol: string, timeframe: string, limit: number, signal?: AbortSignal, market?: 'um'): Promise<OHLCV[]> {
    const interval = TF_MAP[timeframe] || '1h';
    const url = market ? binanceKlinesUrl(symbol, interval, limit, undefined, market) : binanceKlinesUrl(symbol, interval, limit);
    const res = await fetch(url, { signal: signal ? timeoutSignal(5000, signal).signal : AbortSignal.timeout(5000) });
    if (!res.ok)
        throw new Error(`Binance REST error: ${res.status}`);
    const raw = await res.json();
    if (!Array.isArray(raw) || raw.length === 0)
        throw new Error('Empty response from Binance REST');
    const candles: OHLCV[] = raw
        .map((k: any[]): OHLCV => ({
        time: Number(k[0]),
        open: parseFloat(k[1]),
        high: parseFloat(k[2]),
        low: parseFloat(k[3]),
        close: parseFloat(k[4]),
        volume: parseFloat(k[5]),
    }))
        .filter((c: OHLCV) => Number.isFinite(c.time) &&
        Number.isFinite(c.open) &&
        Number.isFinite(c.high) &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.close))
        .sort((a, b) => a.time - b.time);
    if (candles.length === 0)
        throw new Error('No valid candles from Binance REST');
    return candles;
}
type FetchResult = {
    candles: OHLCV[];
    source: 'backend' | 'binance' | 'mock' | 'db' | 'loading';
    hasMore: boolean;
    oldestAvailable?: number | null;
    retryAfterMs?: number;
    fetchedAt?: number;
    historyStatus?: 'unavailable';
    reason?: string;
    historyGap?: HistoryGapInfo | null;
    broker?: BrokerDataSource;
    live?: OHLCV | null;
    liveEndsAt?: number | null;
    normalized?: 'continuity';
    dayGrid?: SeriesDayGrid;
    nyGridCut?: number;
    gridHint?: SeriesDayGrid;
    held?: true;
    futures?: boolean;
};
export interface FetchCandlesOptions {
    broker?: BrokerDataSource | null;
    firstLoad?: boolean;
    futures?: boolean;
    signal?: AbortSignal;
    background?: boolean;
}
function parseBackendCandles(data: any, symbol: string): FetchResult {
    const historyGap = parseHistoryGap(data);
    const candles: OHLCV[] = clipToHistoryGap(Array.isArray(data) ? data : (data.candles ?? []), historyGap);
    const gridHint = !Array.isArray(data) && parseDayGrid(data) === NY_DAY_GRID ? { gridHint: NY_DAY_GRID } : {};
    if (!Array.isArray(data) && data?.historyStatus === 'loading' && candles.length === 0) {
        return { candles: [], source: 'loading', hasMore: true, retryAfterMs: Number(data.retryAfterMs) || 2000, fetchedAt: Date.now(), ...gridHint };
    }
    if (!Array.isArray(data) && data?.historyStatus === 'unavailable' && candles.length === 0 && !usesBinanceFallback(symbol)) {
        const retry = Number(data.retryAfterMs);
        return {
            candles: [], source: 'mock', hasMore: false, historyStatus: 'unavailable',
            reason: typeof data.reason === 'string' ? data.reason : undefined,
            ...(Number.isFinite(retry) && retry > 0 ? { retryAfterMs: retry } : {}),
            fetchedAt: Date.now(), ...gridHint,
        };
    }
    if (candles.length === 0) {
        const empty = emptyOpenHistory(symbol);
        if (empty)
            return { ...empty, ...gridHint };
        throw new Error('Empty response from backend');
    }
    const backendSource = data.source ?? 'backend';
    if (backendSource === 'mock') {
        throw new Error('Backend returned synthetic data — fetching real prices from Binance');
    }
    const source: FetchResult['source'] = backendSource === 'db' ? 'db' :
        backendSource === 'binance' || backendSource === 'binance-fallback' ? 'binance' :
            'backend';
    const hasMore = data.hasMore ?? true;
    const oldestAvailable = data.oldestAvailable ?? null;
    const normalized = data.normalized === 'continuity' ? { normalized: 'continuity' as const } : {};
    const dayGrid = noteTdDayGrid(symbol, data);
    const nyGridCut = dayGrid ? finiteCut(data.nyGridCut) : undefined;
    const grid = dayGrid ? { dayGrid, ...(nyGridCut !== undefined ? { nyGridCut } : {}) } : {};
    return historyGap ? { candles, source, hasMore, oldestAvailable, historyGap, ...normalized, ...grid } : { candles, source, hasMore, oldestAvailable, ...normalized, ...grid };
}
type LateCandlesListener = (symbol: string, timeframe: string, limit: number, result: FetchResult) => void;
const _lateCandles = new Set<LateCandlesListener>();
function onLateBackendCandles(cb: LateCandlesListener): () => void {
    _lateCandles.add(cb);
    return () => { _lateCandles.delete(cb); };
}
export const OPEN_CANDLES_TIMEOUT_MS = 12000;
const OPEN_CANDLES_RETRY_MS = 2000;
export async function fetchCandles(symbol: string, timeframe: string, limit?: number, opts: FetchCandlesOptions = {}): Promise<FetchResult> {
    const effectiveLimit = limit ?? INITIAL_CANDLE_LIMIT[timeframe] ?? 500;
    if (opts.futures === true) {
        let candles: OHLCV[];
        try {
            candles = await fetchFromBinance(symbol, timeframe, effectiveLimit, opts.signal, 'um');
        }
        catch (err) {
            if (opts.signal?.aborted)
                throw err;
            candles = await fetchFromBinance(symbol, timeframe, effectiveLimit, opts.signal, 'um');
        }
        return { candles, source: 'binance', hasMore: true, futures: true };
    }
    const broker = opts.broker === undefined ? brokerSeriesSource(symbol, timeframe) : opts.broker;
    if (broker) {
        const firstLoad = opts.firstLoad === true;
        const page = await fetchBrokerCandles(broker, symbol, timeframe, { limit: effectiveLimit, ...(firstLoad ? { firstLoad } : {}) });
        if (page) {
            return { candles: page.candles, source: 'backend', hasMore: page.hasMore, broker, live: page.live, liveEndsAt: page.liveEndsAt };
        }
        if (brokerSeriesHeld(broker, symbol, timeframe)) {
            return {
                candles: [], source: 'loading', hasMore: true, held: true,
                retryAfterMs: brokerHoldRetryMs(broker, firstLoad), fetchedAt: Date.now(),
            };
        }
    }
    if (isBrokerSecondsTimeframe(timeframe))
        return { candles: [], source: 'mock', hasMore: false };
    const publicCrypto = usesBinanceFallback(symbol);
    const pre = publicCrypto && CHART_PRELOAD_ENABLED ? takeCandlesPreload(symbol, timeframe, effectiveLimit) : null;
    const url = `${BACKEND_URL}/api/candles?symbol=${symbol}&timeframe=${timeframe}&limit=${effectiveLimit}${candleCompatQuery(symbol)}`;
    const fromBackend = async (timeoutMs: number, raceSignal?: AbortSignal): Promise<FetchResult> => {
        if (pre) {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const left = Math.max(0, timeoutMs - (performance.now() - pre.startedAt));
            const early = await Promise.race([pre.json, new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), left); })]);
            clearTimeout(timer);
            if (early == null)
                throw new Error('Backend preload failed or timed out');
            return parseBackendCandles(early, symbol);
        }
        if (CHART_BLOCKS_ENABLED && publicCrypto && limit === undefined) {
            const tb = timeoutSignal(timeoutMs, raceSignal, opts.signal);
            try {
                const page = await fetchPageByBlocks({
                    base: BACKEND_URL, symbol, timeframe, limit: effectiveLimit, nowMs: Date.now(),
                    fetchJson: async (u, omitCredentials) => {
                        const r = await fetch(u, { signal: tb.signal, ...(omitCredentials ? { credentials: 'omit' as const } : {}) });
                        if (!r.ok)
                            throw new Error(`Backend ${r.status}`);
                        return r.json();
                    },
                });
                if (page)
                    return parseBackendCandles({ ...page.tail, candles: page.candles, hasMore: page.oldest.hasMore, oldestAvailable: page.oldest.oldestAvailable }, symbol);
            }
            finally {
                tb.cancel();
            }
        }
        const headers = await tdAuthHeaders(symbol);
        const t = raceSignal || opts.signal
            ? timeoutSignal(timeoutMs, raceSignal, opts.signal)
            : { signal: AbortSignal.timeout(timeoutMs), cancel: () => { } };
        try {
            const res = await fetch(url, { signal: t.signal, headers });
            if (!res.ok)
                throw new BackendHttpError(res.status);
            return parseBackendCandles(await res.json(), symbol);
        }
        finally {
            t.cancel();
        }
    };
    if (opts.background) {
        try {
            return await fromBackend(CHART_RACE_BACKEND_TIMEOUT_MS);
        }
        catch {
            return { candles: [], source: 'mock', hasMore: false };
        }
    }
    if (publicCrypto && CHART_RACE_ENABLED) {
        const late = limit === undefined
            ? (result: FetchResult) => { for (const cb of [..._lateCandles]) {
                try {
                    cb(symbol, timeframe, effectiveLimit, result);
                }
                catch { }
            } }
            : undefined;
        const raced = await raceCandles<FetchResult>({
            primary: (signal) => fromBackend(CHART_RACE_BACKEND_TIMEOUT_MS, signal),
            hedge: async (signal) => ({ candles: await fetchFromBinance(symbol, timeframe, effectiveLimit, signal), source: 'binance' as const, hasMore: true }),
            hedgeAfterMs: CHART_RACE_AFTER_MS,
            startedAt: pre?.startedAt,
            onLatePrimary: late,
            signal: opts.signal,
        });
        if (raced) {
            if (raced.winner === 'hedge')
                console.info('[TradingProof] Backend slow or unavailable — showing candles from Binance REST');
            return raced.value;
        }
        if (!opts.signal?.aborted)
            console.info('[TradingProof] Backend and Binance unavailable, no data to display');
        return { candles: [], source: 'mock', hasMore: false };
    }
    const open = isOpenSymbol(symbol);
    try {
        return await fromBackend(open ? OPEN_CANDLES_TIMEOUT_MS : 3000);
    }
    catch (err) {
        if (opts.signal?.aborted)
            return { candles: [], source: 'mock', hasMore: false };
        const down = open ? openServerFailure(symbol, err) : null;
        if (down)
            return down;
        if (open)
            return { candles: [], source: 'loading', hasMore: true, retryAfterMs: OPEN_CANDLES_RETRY_MS, fetchedAt: Date.now() };
        if (!usesBinanceFallback(symbol)) {
            console.info('[TradingProof] Backend unavailable for non-Binance symbol — no fallback source, showing empty state', (err as Error).message);
            return { candles: [], source: 'mock', hasMore: false };
        }
        console.info('[TradingProof] Backend unavailable or mock data, fetching from Binance REST…', (err as Error).message);
        try {
            const candles = await fetchFromBinance(symbol, timeframe, effectiveLimit);
            return { candles, source: 'binance', hasMore: true };
        }
        catch {
            console.info('[TradingProof] Binance also unavailable, no data to display');
            return { candles: [], source: 'mock', hasMore: false };
        }
    }
}
const MTF_INDICATOR_IDS = new Set([
    'mtf_trend', 'mtf_rsi', 'mtf_ema', 'mtf_structure', 'mtf_sr', 'mtf_confluence',
]);
const MTF_TIMEFRAME_MAP: Record<string, string[]> = {
    '1m': ['15m', '1h', '4h'],
    '3m': ['15m', '1h', '4h'],
    '5m': ['1h', '4h', '1D'],
    '15m': ['1h', '4h', '1D'],
    '30m': ['2h', '4h', '1D'],
    '1h': ['4h', '1D', '1W'],
    '2h': ['12h', '1D', '1W'],
    '4h': ['1D', '1W'],
    '6h': ['1D', '1W'],
    '12h': ['1D', '1W'],
    '1D': ['1W'],
    '1W': [],
    '1M': [],
};
const symbolCache = new Map<string, OHLCV[]>();
const SYMBOL_CACHE_KEY = (symbol: string, timeframe: string, source = '') => source ? `${symbol.toLowerCase()}:${timeframe}@${source}` : `${symbol.toLowerCase()}:${timeframe}`;
const SYMBOL_CACHE_MAX = 12;
const symbolCacheGrid = new Map<string, SeriesDayGrid | null>();
function snapshotToCache(symbol: string, timeframe: string, candles: OHLCV[], source = '', grid: SeriesDayGrid | null = _storeGrid) {
    if (candles.length === 0)
        return;
    const key = SYMBOL_CACHE_KEY(symbol, timeframe, source);
    symbolCache.set(key, candles);
    symbolCacheGrid.set(key, grid);
    while (symbolCache.size > SYMBOL_CACHE_MAX) {
        const oldest = symbolCache.keys().next().value;
        if (!oldest)
            break;
        symbolCache.delete(oldest);
        symbolCacheGrid.delete(oldest);
    }
}
function loadFromCache(symbol: string, timeframe: string, source = ''): OHLCV[] | null {
    return symbolCache.get(SYMBOL_CACHE_KEY(symbol, timeframe, source)) ?? null;
}
function cachedSeriesGrid(symbol: string, timeframe: string, source = ''): SeriesDayGrid | null {
    return symbolCacheGrid.get(SYMBOL_CACHE_KEY(symbol, timeframe, source)) ?? null;
}
let _cachePaint: {
    series: string;
    lastTime: number;
    len: number;
    at: number;
} | null = null;
let _freshSeries: string | null = null;
function savedSeriesRules(symbol: string): boolean {
    return chartSavedSeriesOn() && usesBinanceFallback(symbol);
}
function convergeRules(source: string, official: boolean): boolean {
    return CHART_CONVERGE_ENABLED && source === '' && !official;
}
function notePaintedFromCache(series: string, candles: readonly OHLCV[]): void {
    _cachePaint = candles.length > 0 ? { series, lastTime: candles[candles.length - 1].time, len: candles.length, at: Date.now() } : null;
}
function paintPersistedSeries(symbol: string, timeframe: string, series: string): void {
    if (!candleCacheEligible(symbol, timeframe))
        return;
    if (candlesPreloadReady(series))
        return;
    void loadCachedSeries(symbol, timeframe).then((saved) => {
        if (!saved)
            return;
        const st = useChartStore.getState();
        if (`${String(st.symbol).toLowerCase()}:${st.timeframe}` !== series)
            return;
        if (st.candles.length > 0 || _freshSeries === series || _storeSource)
            return;
        st.setCandles(saved.candles);
        _storeGrid = null;
        notePaintedFromCache(series, saved.candles);
    });
}
function pruneBrokerSeriesCache(keep: string) {
    for (const key of [...symbolCache.keys()]) {
        const at = key.indexOf('@');
        if (at !== -1 && key.slice(at + 1) !== keep) {
            symbolCache.delete(key);
            symbolCacheGrid.delete(key);
        }
    }
}
export const BROKER_READ_HELD = 'broker_read_held';
export function isBrokerReadHeld(error: unknown): boolean {
    return (error as {
        message?: unknown;
    } | null | undefined)?.message === BROKER_READ_HELD;
}
export function mtfQueryRetry(failureCount: number, error: unknown): boolean {
    return isBrokerReadHeld(error) || failureCount < 1;
}
export function mtfQueryRetryDelay(failureCount: number, error: unknown, source: BrokerDataSource | null): number {
    return isBrokerReadHeld(error) ? brokerHeldQueryRetryMs(source, failureCount) : Math.min(1000 * 2 ** failureCount, 30000);
}
export const MTF_PAGE_LIMIT = 200;
export function candlesQueryKey(symbol: string, timeframe: string, sourceKey: string, mtf = false): readonly unknown[] {
    const base = mtf ? ['candles', symbol, timeframe, 'mtf'] : ['candles', symbol, timeframe];
    return sourceKey ? [...base, 'broker', sourceKey] : base;
}
export function isOtherBrokerCandlesQuery(key: readonly unknown[], keep: string): boolean {
    return key[0] === 'candles' && key[key.length - 2] === 'broker' && key[key.length - 1] !== keep;
}
let _storeSource: string | null = null;
let _storeGrid: SeriesDayGrid | null = null;
const NY_ANCHORED_TFS: ReadonlySet<string> = new Set(NY_GRID_ANCHORED_TIMEFRAMES);
export function seriesDayGridChanged(grid: SeriesDayGrid | null, timeframe: string): boolean {
    return _storeGrid !== grid && NY_ANCHORED_TFS.has(timeframe) && useChartStore.getState().candles.length > 0;
}
function finiteCut(v: unknown): number | undefined {
    const n = typeof v === 'number' ? v : NaN;
    return Number.isFinite(n) ? n : undefined;
}
export function seriesLegacyStale(cut: number | undefined, timeframe: string): boolean {
    if (cut === undefined || !Number.isFinite(cut) || !NY_ANCHORED_TFS.has(timeframe))
        return false;
    return useChartStore.getState().candles.some(c => c.time >= cut && !isOnNyGrid(c.time, timeframe));
}
let _staleRefetch: string | null = null;
export function prependHistoryPage(older: OHLCV[], nyGridCut: number | undefined, timeframe: string, refetch?: () => void): boolean {
    if (nyGridCut !== undefined && seriesLegacyStale(nyGridCut, timeframe)) {
        const st = useChartStore.getState();
        const key = `${String(st.symbol).toLowerCase()}:${timeframe}:${nyGridCut}`;
        if (_staleRefetch !== key) {
            _staleRefetch = key;
            refetch?.();
            return false;
        }
        st.setCandles(st.candles.filter(c => c.time < nyGridCut || isOnNyGrid(c.time, timeframe)));
    }
    useChartStore.getState().prependCandles(older);
    return true;
}
const emptySeriesState = () => ({
    candles: [], liveCandle: null, dataSource: null, liveSource: null, hasMoreHistory: true,
    needsHistoryBefore: null, oldestAvailableTime: null, mtfCandles: {}, lazyLoadError: null,
});
export function seriesSourceChanged(held: string | null, source: string): boolean {
    return (held ?? '') !== source;
}
export function claimSeriesSource(source: string): boolean {
    const replaced = seriesSourceChanged(_storeSource, source);
    if (replaced)
        useChartStore.setState(emptySeriesState());
    _storeSource = source;
    return replaced;
}
export function hasAccountSeries(series: string, source: string): boolean {
    if (!source || _storeSource !== source)
        return false;
    const st = useChartStore.getState();
    return st.candles.length > 0 && `${String(st.symbol).toLowerCase()}:${st.timeframe}` === series;
}
export function applySeriesCandles(incoming: OHLCV[], source: string, official: boolean, keepOnEmpty = false, dayGrid?: SeriesDayGrid | null, nyGridCut?: number): void {
    const { candles: existing, setCandles } = useChartStore.getState();
    const otherSource = seriesSourceChanged(_storeSource, source);
    const otherGrid = (dayGrid !== undefined && seriesDayGridChanged(dayGrid, useChartStore.getState().timeframe))
        || seriesLegacyStale(nyGridCut, useChartStore.getState().timeframe);
    if (keepOnEmpty && incoming.length === 0 && existing.length > 0 && !otherSource)
        return;
    if (existing.length > 0 && incoming.length > 0 && !otherSource && !otherGrid) {
        const newFirstTime = incoming[0].time;
        const oldLastTime = existing[existing.length - 1].time;
        if (newFirstTime <= oldLastTime) {
            if (official) {
                const merged = mergeOfficialCandles(existing, incoming);
                if (merged !== existing)
                    setCandles(merged);
            }
            else if (savedSeriesRules(useChartStore.getState().symbol) || convergeRules(source, official)) {
                const converge = convergeRules(source, official);
                const st = useChartStore.getState();
                const series = `${String(st.symbol).toLowerCase()}:${st.timeframe}`;
                const keep = (time: number) => wasLiveClosed(series, time);
                const allDay = usesBinanceFallback(String(st.symbol));
                const drop = converge && (!allDay || pageContiguous(incoming, st.timeframe));
                const grows = converge && allDay;
                const merged = mergeFreshCandles(existing, incoming, { keep, ...(drop ? { dropMissing: true } : {}), ...(grows ? { volumeGrows: true } : {}) });
                if (merged !== existing)
                    setCandles(merged);
                const live = converge ? st.liveCandle : null;
                if (live && !keep(live.time)) {
                    const fresh = incoming.find((c) => c.time === live.time);
                    const folded = fresh ? foldFreshIntoLive(live, fresh) : live;
                    if (folded !== live)
                        useChartStore.setState({ liveCandle: folded });
                }
            }
            else {
                const existingTimes = new Set(existing.map(c => c.time));
                const additions = incoming.filter(c => !existingTimes.has(c.time));
                if (additions.length > 0) {
                    const merged = [...existing, ...additions].sort((a, b) => a.time - b.time);
                    setCandles(merged);
                }
            }
        }
        else {
            setCandles(incoming);
        }
    }
    else {
        setCandles(incoming);
    }
    if (otherGrid && !otherSource && incoming.length > 0) {
        const live = useChartStore.getState().liveCandle;
        if (live && !liveFitsGrid(live.time, incoming, dayGrid, useChartStore.getState().timeframe)) {
            useChartStore.setState({ liveCandle: null });
        }
    }
    _storeSource = source;
    if (dayGrid !== undefined)
        _storeGrid = dayGrid;
}
export function liveFitsGrid(liveTime: number, incoming: readonly OHLCV[], grid: SeriesDayGrid | null | undefined, timeframe: string): boolean {
    if (incoming.some(c => c.time === liveTime))
        return true;
    if (grid === undefined)
        return false;
    return grid === NY_DAY_GRID ? isOnNyGrid(liveTime, timeframe) : !isOnNyGrid(liveTime, timeframe);
}
export function releaseSeriesSource(): void {
    releaseMtfSource('');
    if (!_storeSource)
        return;
    useChartStore.setState(emptySeriesState());
    _storeSource = null;
}
let _mtfSource = '';
export function noteMtfSource(source: string): void {
    if (source)
        _mtfSource = source;
}
export function releaseMtfSource(keep: string): boolean {
    if (!_mtfSource || _mtfSource === keep)
        return false;
    _mtfSource = '';
    useChartStore.setState({ mtfCandles: {} });
    return true;
}
export function _resetSeriesSourceForTests(): void {
    _storeSource = null;
    _storeGrid = null;
    _staleRefetch = null;
    _mtfSource = '';
    _secondsEmptyWaitOverride = null;
    _cachePaint = null;
    _freshSeries = null;
    disarmTailFollow();
    dropViewAnchor();
}
export const SECONDS_EMPTY_WAIT_BUCKETS = 3;
export const SECONDS_EMPTY_MIN_WAIT_MS = 20000;
let _secondsEmptyWaitOverride: number | null = null;
export function secondsEmptyWaitMs(timeframe: string): number {
    if (_secondsEmptyWaitOverride !== null)
        return _secondsEmptyWaitOverride;
    return Math.max(SECONDS_EMPTY_WAIT_BUCKETS * (chartTfMs(timeframe) || 0), SECONDS_EMPTY_MIN_WAIT_MS);
}
export function drawableCandleCount(candles: readonly OHLCV[], live: OHLCV | null | undefined): number {
    if (candles.length === 0)
        return 0;
    return candles.length + (live && live.time > candles[candles.length - 1].time ? 1 : 0);
}
export function _setSecondsEmptyWaitForTests(ms: number | null): void {
    _secondsEmptyWaitOverride = ms;
}
export interface SeriesViewAnchor {
    pinned: boolean;
    centerMs: number;
    span: number;
}
function firstCandleAtOrAfter(candles: readonly OHLCV[], t: number): number {
    let lo = 0;
    let hi = candles.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (candles[mid].time < t)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo;
}
export function captureSeriesViewAnchor(range: {
    fromMs: number;
    toMs: number;
} | null, candles: readonly OHLCV[], intervalMs: number): SeriesViewAnchor | null {
    const n = candles.length;
    if (!range || n < 2 || !(range.toMs >= range.fromMs))
        return null;
    const last = candles[n - 1].time;
    const from = Math.min(n - 1, firstCandleAtOrAfter(candles, range.fromMs));
    const to = range.toMs > last
        ? n - 1 + (intervalMs > 0 ? (range.toMs - last) / intervalMs : 0)
        : firstCandleAtOrAfter(candles, range.toMs);
    const span = to - from;
    if (!(span >= 1))
        return null;
    return {
        pinned: range.toMs >= candles[n - 2].time,
        centerMs: candles[Math.min(n - 1, Math.round(from + span / 2))].time,
        span,
    };
}
export function reanchorTimestamp(anchor: SeriesViewAnchor, next: readonly OHLCV[]): number | null {
    const n = next.length;
    if (n === 0)
        return null;
    if (!anchor.pinned)
        return anchor.centerMs;
    return next[Math.min(n - 1, Math.max(0, n - Math.floor(anchor.span / 2)))].time;
}
let _viewAnchor: {
    series: string;
    anchor: SeriesViewAnchor;
} | null = null;
let _viewAnchorTimer: ReturnType<typeof setTimeout> | null = null;
export function holdViewAnchor(series: string): void {
    const st = useChartStore.getState();
    const anchor = captureSeriesViewAnchor(getChartVisibleRange(), st.candles, resolveCandleIntervalMs(st.candles, chartTfMs(st.timeframe)));
    if (anchor)
        _viewAnchor = { series, anchor };
    else if (_viewAnchor?.series !== series)
        _viewAnchor = null;
}
export function restoreViewAnchor(series: string, candles: readonly OHLCV[], keep = false): void {
    const held = _viewAnchor;
    if (!held || candles.length === 0)
        return;
    if (!keep || held.series !== series)
        _viewAnchor = null;
    if (held.series !== series)
        return;
    const time = reanchorTimestamp(held.anchor, candles);
    if (time === null)
        return;
    if (_viewAnchorTimer)
        clearTimeout(_viewAnchorTimer);
    _viewAnchorTimer = setTimeout(() => {
        _viewAnchorTimer = null;
        const st = useChartStore.getState();
        if (`${String(st.symbol).toLowerCase()}:${st.timeframe}` !== series || st.candles.length === 0)
            return;
        st.navigateToTimestamp(time);
    }, 0);
}
function dropViewAnchor(): void {
    _viewAnchor = null;
    if (_viewAnchorTimer)
        clearTimeout(_viewAnchorTimer);
    _viewAnchorTimer = null;
}
export function correctionHitsLegacy(candles: readonly OHLCV[], corr: CandleCorrection, timeframe: string): boolean {
    if (!NY_ANCHORED_TFS.has(timeframe) || corr.dayGrid !== NY_DAY_GRID || corr.candles.length === 0)
        return false;
    const from = corr.candles[0].time;
    return candles.some(c => c.time >= from && !isOnNyGrid(c.time, timeframe));
}
let _legacyCorrectionRefetch: string | null = null;
export function refetchForLegacyCorrection(corr: CandleCorrection, refetch: (() => void) | undefined): boolean {
    const key = `${corr.symbol}:${corr.timeframe}:${corr.candles[0]?.time}:${corr.candles[corr.candles.length - 1]?.time}`;
    if (_legacyCorrectionRefetch === key)
        return false;
    _legacyCorrectionRefetch = key;
    refetch?.();
    return true;
}
const CORRECTION_MEMORY_MAX = CANDLE_CORRECTION_MEMORY_MAX;
const CORRECTION_MEMORY_MS = CANDLE_CORRECTION_MEMORY_MS;
const CORRECTION_MEMORY_SERIES = 8;
const _recentCorrections = new Map<string, Array<{
    corr: CandleCorrection;
    at: number;
}>>();
const _pageAskedAt = new WeakMap<object, number>();
export function noteCandleCorrection(series: string, corr: CandleCorrection, at: number): void {
    if (!TD_CANDLE_CORRECTED_ENABLED)
        return;
    const list = (_recentCorrections.get(series) ?? []).filter(x => at - x.at < CORRECTION_MEMORY_MS);
    list.push({ corr, at });
    if (list.length > CORRECTION_MEMORY_MAX)
        list.splice(0, list.length - CORRECTION_MEMORY_MAX);
    _recentCorrections.delete(series);
    _recentCorrections.set(series, list);
    while (_recentCorrections.size > CORRECTION_MEMORY_SERIES)
        _recentCorrections.delete(_recentCorrections.keys().next().value as string);
}
export function correctionsSince(series: string, askedAt: number, now: number = Date.now()): CandleCorrection[] {
    return (_recentCorrections.get(series) ?? []).filter(x => x.at > askedAt && now - x.at < CORRECTION_MEMORY_MS).map(x => x.corr);
}
export function notePageAskedAt(page: unknown, askedAt: number): void {
    if (!TD_CANDLE_CORRECTED_ENABLED || !page || typeof page !== 'object' || _pageAskedAt.has(page))
        return;
    _pageAskedAt.set(page, askedAt);
}
export function pageAskedAt(page: unknown): number | undefined {
    return page && typeof page === 'object' ? _pageAskedAt.get(page) : undefined;
}
export function sharePageKeepingAskedAt(oldData: unknown, newData: unknown): unknown {
    const shared = replaceEqualDeep(oldData, newData);
    const at = pageAskedAt(newData);
    if (at !== undefined && shared !== oldData)
        notePageAskedAt(shared, at);
    return shared;
}
export function stampAskedAt<T>(p: Promise<T>): Promise<T> {
    if (!TD_CANDLE_CORRECTED_ENABLED)
        return p;
    const at = Date.now();
    return p.then((page) => { notePageAskedAt(page, at); return page; });
}
export function reapplyCorrectionsAfterPage(series: string, page: unknown, symbol: string, timeframe: string, continuity: boolean, onLegacy?: (corr: CandleCorrection) => void): number {
    if (!TD_CANDLE_CORRECTED_ENABLED)
        return 0;
    const askedAt = pageAskedAt(page);
    if (askedAt === undefined)
        return 0;
    let changed = 0;
    for (const corr of correctionsSince(series, askedAt)) {
        const before = useChartStore.getState().candles;
        applyCandleCorrection(corr, symbol, timeframe, continuity, onLegacy);
        if (useChartStore.getState().candles !== before)
            changed++;
    }
    return changed;
}
export function reapplyCorrectionOfBar(series: string, time: number, symbol: string, timeframe: string, continuity: boolean, now: number = Date.now()): boolean {
    if (!TD_CANDLE_CORRECTED_ENABLED || !Number.isFinite(time))
        return false;
    const list = _recentCorrections.get(series) ?? [];
    for (let i = list.length - 1; i >= 0; i--) {
        const { corr, at } = list[i];
        if (now - at >= CORRECTION_MEMORY_MS)
            break;
        const bar = corr.candles.find(c => c.time === time);
        if (!bar)
            continue;
        const before = useChartStore.getState();
        applyCandleCorrection({ ...corr, candles: [bar] }, symbol, timeframe, continuity);
        const after = useChartStore.getState();
        return after.candles !== before.candles || after.liveCandle !== before.liveCandle;
    }
    return false;
}
export function _resetCandleCorrectionMemoryForTests(): void {
    _recentCorrections.clear();
    _legacyCorrectionRefetch = null;
}
export function applyCandleCorrection(raw: unknown, symbol: string, timeframe: string, continuity: boolean, onLegacy?: (corr: CandleCorrection) => void): CandleCorrection | null {
    const corr = parseCandleCorrection(raw, String(symbol).toLowerCase(), timeframe);
    if (!corr)
        return null;
    const st = useChartStore.getState();
    if (String(st.symbol).toLowerCase() !== corr.symbol || st.timeframe !== timeframe)
        return null;
    if (_storeSource !== '')
        return null;
    if (NY_ANCHORED_TFS.has(timeframe) && _storeGrid !== corr.dayGrid)
        return null;
    if ((corr.normalized === 'continuity') !== continuity)
        return null;
    if (correctionHitsLegacy(st.candles, corr, timeframe)) {
        onLegacy?.(corr);
        return null;
    }
    const merged = mergeCandleCorrection(st.candles, corr.candles, { before: st.liveCandle?.time ?? null });
    if (merged !== st.candles)
        st.setCandles(merged);
    const live = st.liveCandle;
    const fix = live ? corr.candles.find(c => c.time === live.time) : undefined;
    if (live && fix && (live.open !== fix.open || live.high !== fix.high || live.low !== fix.low || live.close !== fix.close)) {
        st.setLiveCandle({ ...live, open: fix.open, high: fix.high, low: fix.low, close: fix.close, volume: fix.volume });
    }
    return corr;
}
export function correctedQueryPage(prev: FetchResult | undefined, corr: CandleCorrection, timeframe: string): FetchResult | undefined {
    if (!prev || prev.broker || prev.source === 'loading' || !Array.isArray(prev.candles) || prev.candles.length === 0)
        return prev;
    if (NY_ANCHORED_TFS.has(timeframe) && (prev.dayGrid ?? null) !== corr.dayGrid)
        return prev;
    if ((prev.normalized === 'continuity') !== (corr.normalized === 'continuity'))
        return prev;
    if (correctionHitsLegacy(prev.candles, corr, timeframe))
        return prev;
    const candles = mergeCandleCorrection(prev.candles, corr.candles);
    return candles === prev.candles ? prev : { ...prev, candles };
}
export function correctedQueryPageFromStore(prev: FetchResult | undefined, corr: CandleCorrection, timeframe: string, applied: boolean, storeCandles: readonly OHLCV[]): FetchResult | undefined {
    const next = correctedQueryPage(prev, corr, timeframe);
    if (!applied || !prev || next === prev || storeCandles.length === 0)
        return next;
    const keep = Math.max(prev.candles.length, 1);
    return { ...prev, candles: storeCandles.length > keep ? storeCandles.slice(storeCandles.length - keep) : [...storeCandles] };
}
export { stitchLiveCandle };
export function binanceKlineStream(symbol: string, timeframe: string): string {
    return `${String(symbol).toLowerCase()}@kline_${TF_MAP[timeframe] || '1h'}`;
}
export function useMarketData() {
    const { symbol, timeframe, setCandles, setLiveCandle, setLoading, setError, setMarketRegime, setDataSource, setLiveSource, setMarketSession, setMtfCandles, prependCandles, setLoadingHistory, setHasMoreHistory, setOldestAvailableTime, needsHistoryBefore, isLoadingHistory, activeIndicators, } = useChartStore();
    const socketRef = useRef<Socket | null>(null);
    const binanceWsRef = useRef<WebSocket | null>(null);
    const tickerWsRef = useRef<WebSocket | null>(null);
    const prevKey = useRef<string>('');
    const dataSourceRef = useRef<string | null>(null);
    const lastTickAtRef = useRef<number>(0);
    const refetchRef = useRef<((opts?: {
        cancelRefetch?: boolean;
    }) => Promise<any>) | null>(null);
    const closeRefreshRef = useRef<(time: number) => void>(() => { });
    const missedCloseRef = useRef<(series: string, frameTime: number) => void>(() => { });
    const reconnectRefreshRef = useRef<() => void | (() => void)>(() => { });
    const reconnectWatchRef = useRef<ReconnectRefetch | null>(null);
    const periodDailyKeyRef = useRef<readonly unknown[] | null>(null);
    const roomWatchRef = useRef<RoomSilenceWatch | null>(null);
    const brokerIdentity = useBrokerDataStore(selectBrokerIdentity);
    const unservedVersion = useSyncExternalStore(subscribeBrokerUnserved, brokerUnservedVersion, brokerUnservedVersion);
    const brokerSrc = useMemo(() => (brokerIdentity ? brokerSeriesSource(symbol, timeframe) : null), [brokerIdentity, symbol, timeframe, unservedVersion]);
    const ofFutures = useFuturesChart(symbol) && !brokerSrc && !isBrokerSecondsTimeframe(timeframe);
    const ofFuturesRef = useRef(ofFutures);
    ofFuturesRef.current = ofFutures;
    const umReconnectRef = useRef<{
        timer: ReturnType<typeof setTimeout> | null;
        tries: number;
    }>({ timer: null, tries: 0 });
    const brokerKey = ofFutures ? OF2_FUTURES_SOURCE : brokerSourceKey(brokerSrc);
    const seriesKey = `${symbol.toLowerCase()}:${timeframe}`;
    const secondsTf = isBrokerSecondsTimeframe(timeframe);
    useEffect(() => {
        if (secondsTf && brokerKey === '')
            useChartStore.getState().leaveSecondsTimeframe();
    }, [secondsTf, brokerKey]);
    const sourceKnown = useBrokerDataSourceKnown();
    const sourceCovered = anyBrokerCovers(symbol, timeframe);
    const sourceHint = useBrokerDataStore((s) => s.hadSource);
    const [sourceWaitOver, setSourceWaitOver] = useState(false);
    const sourcePending = brokerSourceAwaited({ covered: sourceCovered, hadSource: sourceHint, known: sourceKnown, waitOver: sourceWaitOver });
    useEffect(() => {
        if (!sourceCovered || !sourceHint || sourceKnown || sourceWaitOver)
            return;
        const id = setTimeout(() => setSourceWaitOver(true), BROKER_SOURCE_WAIT_MS);
        return () => clearTimeout(id);
    }, [sourceCovered, sourceHint, sourceKnown, sourceWaitOver]);
    useEffect(() => {
        reportBrokerSourcePending(sourceHint && !sourceKnown);
        return () => reportBrokerSourcePending(false);
    }, [sourceHint, sourceKnown]);
    useEffect(() => (usesBinanceFallback(symbol) ? undefined : watchBrokerRecovery(symbol, timeframe)), [symbol, timeframe]);
    const shownSeriesRef = useRef('');
    useEffect(() => {
        if (shownSeriesRef.current === seriesKey && seriesSourceChanged(_storeSource, brokerKey))
            holdViewAnchor(seriesKey);
        shownSeriesRef.current = seriesKey;
        claimSeriesSource(brokerKey);
    }, [seriesKey, brokerKey]);
    const queryClient = useQueryClient();
    useEffect(() => {
        pruneBrokerSeriesCache(brokerIdentity);
        queryClient.removeQueries({ predicate: (q) => isOtherBrokerCandlesQuery(q.queryKey, brokerIdentity) });
        releaseMtfSource(brokerIdentity);
    }, [brokerIdentity, queryClient]);
    const brokerSeedRef = useRef<{
        key: string;
        live: OHLCV | null;
        liveEndsAt: number | null;
        through: number | null;
    } | null>(null);
    const brokerLiveRef = useRef<{
        key: string;
        series: BrokerLiveSeries;
    } | null>(null);
    const tdHeldRef = useRef(false);
    const liveSeriesRef = useRef<{
        symbol: string;
        timeframe: string;
        bind: ((sock: Socket) => void) | null;
    }>({ symbol, timeframe, bind: null });
    const continuityRef = useRef<{
        series: string;
        on: boolean;
    }>({ series: '', on: false });
    const appliedPageRef = useRef<FetchResult | null>(null);
    useEffect(() => {
        if (_freshSeries !== seriesKey)
            _freshSeries = null;
        if (_cachePaint && _cachePaint.series !== seriesKey)
            _cachePaint = null;
        if (CHART_PRELOAD_ENABLED)
            releaseCandlesPreload(seriesKey);
        const cached = sourcePending ? null : loadFromCache(symbol, timeframe, brokerKey);
        if (cached && cached.length > 0) {
            const store = useChartStore.getState();
            if (store.candles.length === 0) {
                setCandles(cached);
                _storeGrid = cachedSeriesGrid(symbol, timeframe, brokerKey);
                setDataSource('backend');
                restoreViewAnchor(seriesKey, cached, true);
                if (brokerKey === '' && savedSeriesRules(symbol))
                    notePaintedFromCache(seriesKey, cached);
            }
        }
        else if (!sourcePending && brokerKey === '') {
            paintPersistedSeries(symbol, timeframe, seriesKey);
        }
        _consecutiveEmptyPrepends = 0;
        _backendTimeoutCount = 0;
    }, [symbol, timeframe, seriesKey, brokerKey, sourcePending, setCandles, setDataSource]);
    const { data, isLoading, error, refetch } = useQuery({
        queryKey: candlesQueryKey(symbol, timeframe, brokerKey),
        queryFn: async () => {
            const askedAt = Date.now();
            if (ofFutures) {
                try {
                    return await fetchCandles(symbol, timeframe, undefined, { futures: true });
                }
                catch (err) {
                    noteFuturesChartFailed(symbol);
                    throw err;
                }
            }
            const res = await fetchCandles(symbol, timeframe, undefined, {
                broker: brokerSrc,
                ...(brokerSrc && !hasAccountSeries(seriesKey, brokerKey) ? { firstLoad: true } : {}),
            });
            if (res.held) {
                const prev = queryClient.getQueryData<FetchResult>(candlesQueryKey(symbol, timeframe, brokerKey));
                if (prev && prev.source !== 'loading')
                    return prev;
            }
            notePageAskedAt(res, askedAt);
            return res;
        },
        enabled: !sourcePending && !(secondsTf && !brokerSrc),
        staleTime: 30000,
        gcTime: 5 * 60000,
        retry: 1,
        refetchOnWindowFocus: false,
        ...(TD_CANDLE_CORRECTED_ENABLED ? { structuralSharing: sharePageKeepingAskedAt } : {}),
    });
    useEffect(() => { refetchRef.current = refetch; }, [refetch]);
    const dataAtRef = useRef<() => number>(() => 0);
    dataAtRef.current = () => queryClient.getQueryState(candlesQueryKey(symbol, timeframe, brokerKey))?.dataUpdatedAt ?? 0;
    useEffect(() => {
        closeRefreshRef.current = (time: number) => {
            noteLiveClosed(seriesKey, time);
            const fullPage = () => {
                try {
                    refetchRef.current?.().catch(e => console.warn('[TradingProof WS] refetch failed after candle close:', e));
                }
                catch (e) {
                    console.warn('[TradingProof WS] refetch call threw:', e);
                }
            };
            if (!tailReconcileEligible(symbol, timeframe, brokerKey)) {
                fullPage();
                return;
            }
            void reconcileTail({
                queryClient,
                queryKey: candlesQueryKey(symbol, timeframe, brokerKey),
                pageLimit: initialCandleLimit(timeframe),
                fetchTail: () => fetchCandles(symbol, timeframe, CHART_TAIL_LIMIT, { broker: null }),
            }).then((outcome) => { if (outcome === 'full')
                fullPage(); });
        };
        let missedAskedFor = Number.NaN;
        missedCloseRef.current = (series: string, frameTime: number) => {
            if (!CRYPTO_ROOM_SILENCE_WS_ENABLED || series !== seriesKey || brokerKey !== '' || !usesBinanceFallback(symbol))
                return;
            if (frameTime === missedAskedFor || _freshSeries !== seriesKey || _storeSource !== '')
                return;
            const shown = useChartStore.getState().candles;
            const range = missedCloseRange(shown[shown.length - 1]?.time, frameTime, timeframe, (t) => wasLiveClosed(seriesKey, t));
            if (!range)
                return;
            missedAskedFor = frameTime;
            const stepMs = (TF_MS as Record<string, number>)[timeframe] ?? 60000;
            const pageLimit = initialCandleLimit(timeframe);
            const size = Math.min(pageLimit, Math.max(CHART_TAIL_LIMIT, Math.ceil((Date.now() - range.fromMs) / stepMs) + 2));
            const tailP = fetchCandles(symbol, timeframe, size, { broker: null });
            void tailP.then((page) => {
                const st = useChartStore.getState();
                if (`${String(st.symbol).toLowerCase()}:${st.timeframe}` !== seriesKey || _freshSeries !== seriesKey || _storeSource !== '')
                    return;
                if (!tailPageUsable(page))
                    return;
                const merged = fillMissedCloses(st.candles, page.candles, range.fromMs, range.toMs, (t) => wasLiveClosed(seriesKey, t));
                if (merged !== st.candles)
                    st.setCandles(merged);
            }).catch((e) => console.warn('[TradingProof WS] la cola del cierre que cayó sin WS falló:', e));
            if (!tailReconcileEligible(symbol, timeframe, brokerKey))
                return;
            void reconcileTail({
                queryClient,
                queryKey: candlesQueryKey(symbol, timeframe, brokerKey),
                pageLimit,
                fetchTail: () => tailP,
            }).then((outcome) => {
                if (outcome !== 'full')
                    return;
                try {
                    refetchRef.current?.().catch(e => console.warn('[TradingProof WS] refetch failed after a missed close:', e));
                }
                catch (e) {
                    console.warn('[TradingProof WS] refetch call threw:', e);
                }
            });
        };
    }, [symbol, timeframe, seriesKey, brokerKey, queryClient]);
    useEffect(() => {
        const main = brokerKey === '' && !secondsTf && !sourcePending ? candlesQueryKey(symbol, timeframe, '') : null;
        const isTd = (s: string) => !usesBinanceFallback(s);
        const onError = (e: unknown) => console.warn('[TradingProof WS] candles after reconnect failed:', e);
        const liveGrid = () => {
            if (!main || !isTd(symbol))
                return null;
            const st = useChartStore.getState();
            return st.symbol === symbol && st.timeframe === timeframe && st.liveSource === 'sio' ? reconnectLiveGrid(st.liveCandle?.time, timeframe) : null;
        };
        const gridState = (key: readonly unknown[]) => (page: FetchResult | null): ReconnectGridState => reconnectGridSensitive(key, isTd)
            ? reconnectGridState(page, queryClient.getQueryData(key) as FetchResult | undefined, symbolDayGrid(String(key[1])), liveGrid())
            : 'out';
        let stops: Array<() => void> = [];
        const stopAll = () => { const all = stops; stops = []; for (const stop of all) {
            try {
                stop();
            }
            catch { }
        } };
        reconnectRefreshRef.current = () => {
            stopAll();
            if (main) {
                stops.push(refreshPageAfterReconnect((signal) => stampAskedAt(fetchCandles(symbol, timeframe, undefined, { broker: null, background: true, signal })), (page) => { queryClient.setQueryData(main, page); }, { onError, persistent: gridState(main) }));
            }
            const apart = new Set<string>();
            const cache = queryClient.getQueryCache();
            for (const q of cache.findAll({ type: 'active', predicate: (q) => reconnectMtfApart(q.queryKey, main, isTd) })) {
                const key = q.queryKey;
                const hash = q.queryHash;
                apart.add(hash);
                stops.push(refreshPageAfterReconnect((signal) => fetchCandles(String(key[1]), String(key[2]), MTF_PAGE_LIMIT, { broker: null, background: true, signal }), (page) => { queryClient.setQueryData(key, page); }, { onError, persistent: gridState(key), stillNeeded: () => cache.get(hash)?.isActive() === true }));
            }
            queryClient.invalidateQueries({
                predicate: (q) => !apart.has(q.queryHash) && reconnectInvalidates(q.queryKey, main, isTd),
            }).catch((e) => console.warn('[TradingProof WS] refetch after reconnect failed:', e));
            const periodKey = periodDailyKeyRef.current;
            if (periodKey && reconnectAddsPeriodDaily(periodKey, main, isTd)) {
                queryClient.invalidateQueries({ queryKey: periodKey, exact: true })
                    .catch((e) => console.warn('[TradingProof WS] period daily after reconnect failed:', e));
            }
            return stops.length > 0 ? stopAll : undefined;
        };
        return stopAll;
    }, [symbol, timeframe, brokerKey, secondsTf, sourcePending, queryClient]);
    useEffect(() => onLateBackendCandles((sym, tf, _limit, result) => {
        queryClient.setQueryData(candlesQueryKey(sym, tf, ''), result);
    }), [queryClient]);
    useEffect(() => {
        if (watchCandleCacheSession())
            return;
        const id = setInterval(() => { if (watchCandleCacheSession())
            clearInterval(id); }, 1000);
        return () => clearInterval(id);
    }, []);
    const replayActive = useReplayStore(s => s.active);
    const periodNeed = !replayActive && chartPeriodContextEnabled() && periodTimeframeIntraday(timeframe)
        && activeIndicators.some(i => i.visible && PERIOD_LEVEL_INDICATOR_IDS.has(i.id) && indicatorVisibleForSymbol(i, symbol));
    const periodDailyKey = periodNeed
        ? candlesQueryKey(symbol, PERIOD_DAILY_TF, ofFutures ? OF2_FUTURES_SOURCE : brokerSourceKey(brokerSrc ? brokerSeriesSource(symbol, PERIOD_DAILY_TF) : null), true)
        : null;
    periodDailyKeyRef.current = periodDailyKey;
    useChartPeriodDailyRefetch(periodDailyKey, symbol);
    const neededHTFs = useMemo(() => {
        if (replayActive)
            return [];
        const hasMtf = activeIndicators.some(i => i.visible && MTF_INDICATOR_IDS.has(i.id) && indicatorVisibleForSymbol(i, symbol));
        const mtf = hasMtf ? (MTF_TIMEFRAME_MAP[timeframe] ?? []) : [];
        return withPeriodDaily(mtf, periodNeed);
    }, [activeIndicators, timeframe, replayActive, symbol, periodNeed]);
    const mtfResults = useQueries({
        queries: neededHTFs.map(htf => {
            const htfSrc = brokerSrc ? brokerSeriesSource(symbol, htf) : null;
            return {
                queryKey: candlesQueryKey(symbol, htf, brokerSourceKey(htfSrc), true),
                queryFn: async () => {
                    if (ofFutures)
                        return fetchCandles(symbol, htf, MTF_PAGE_LIMIT, { futures: true });
                    const res = await fetchCandles(symbol, htf, MTF_PAGE_LIMIT, { broker: htfSrc });
                    if (res.held)
                        throw new Error(BROKER_READ_HELD);
                    return res;
                },
                enabled: !sourcePending,
                staleTime: 5 * 60000,
                gcTime: 15 * 60000,
                retry: mtfQueryRetry,
                retryDelay: (failureCount: number, error: unknown) => mtfQueryRetryDelay(failureCount, error, htfSrc),
                refetchOnWindowFocus: false,
                ...(ofFutures ? { queryKey: candlesQueryKey(symbol, htf, OF2_FUTURES_SOURCE, true) } : {}),
            };
        }),
    });
    useEffect(() => {
        try {
            mtfResults.forEach((res, i) => {
                if (res.data && Array.isArray(res.data.candles) && res.data.candles.length > 0) {
                    const key = `${symbol}:${neededHTFs[i]}`;
                    const mtfKey = brokerSourceKey(res.data.broker);
                    if (mtfKey && mtfKey !== brokerIdentity)
                        return;
                    noteMtfSource(mtfKey);
                    setMtfCandles(key, res.data.candles);
                }
            });
        }
        catch (e) {
            console.error('[TradingProof] MTF write effect failed:', e);
        }
    }, [mtfResults, symbol, neededHTFs, setMtfCandles, brokerIdentity]);
    useEffect(() => { setLoading(isLoading || sourcePending); }, [isLoading, sourcePending, setLoading]);
    const historyRetriesRef = useRef<{
        key: string;
        n: number;
    }>({ key: '', n: 0 });
    useEffect(() => onOpenCandlesRetry(() => {
        historyRetriesRef.current.n = 0;
        refetchRef.current?.();
    }), []);
    useEffect(() => {
        const setHistory = useMarketDataStatusStore.getState().setHistory;
        const key = `${symbol}:${timeframe}`;
        if (historyRetriesRef.current.key !== key)
            historyRetriesRef.current = { key, n: 0 };
        const attempt = historyRetriesRef.current.n;
        const { status, retryInMs } = historyDecision(data, attempt);
        setHistory(symbol, timeframe, status, status === 'unavailable' && data && typeof data.reason === 'string' ? data.reason : null);
        if (data)
            useMarketDataStatusStore.getState().setGap(symbol, timeframe, historyGapState(data.historyGap ?? null));
        if (retryInMs == null)
            return;
        const id = setTimeout(() => {
            historyRetriesRef.current.n = attempt + 1;
            refetchRef.current?.();
        }, retryInMs);
        return () => clearTimeout(id);
    }, [data, symbol, timeframe]);
    const openGap: HistoryGapInfo | null = data && !Array.isArray(data) ? (data.historyGap ?? null) : null;
    const openGapSig = openGap ? `${openGap.from}:${openGap.status}:${openGap.retryAt ?? ''}` : '';
    useEffect(() => {
        if (!openGap)
            return;
        let n = 0;
        let id: ReturnType<typeof setTimeout> | null = null;
        const schedule = () => {
            const ms = gapRefetchDelayMs(openGap, Date.now(), n);
            if (ms == null)
                return;
            id = setTimeout(() => { n++; refetchRef.current?.(); schedule(); }, ms);
        };
        schedule();
        return () => { if (id)
            clearTimeout(id); };
    }, [symbol, timeframe, openGapSig]);
    useEffect(() => { if (error)
        setError((error as Error).message); }, [error, setError]);
    useEffect(() => { setChartDayGrid(symbolDayGrid(symbol)); }, [symbol]);
    useEffect(() => {
        try {
            if (!data)
                return;
            if (data.source === 'loading')
                return;
            if (!Array.isArray(data.candles)) {
                console.warn('[TradingProof] data.candles is not an array, ignoring:', data);
                return;
            }
            let dataKey = brokerSourceKey(data.broker);
            const accountKey = dataKey;
            const dayGrid = dataKey !== '' ? NY_DAY_GRID : (data.dayGrid ?? null);
            if (data.futures)
                dataKey = OF2_FUTURES_SOURCE;
            if (data.candles.length > 0 && (seriesSourceChanged(_storeSource, dataKey) || seriesDayGridChanged(dayGrid, timeframe)
                || seriesLegacyStale(dataKey === '' ? data.nyGridCut : undefined, timeframe)) &&
                useChartStore.getState().candles.length > 0)
                holdViewAnchor(seriesKey);
            const painted = dataKey === '' && _cachePaint?.series === seriesKey && dataAtRef.current() >= _cachePaint.at ? _cachePaint : null;
            _freshSeries = seriesKey;
            applySeriesCandles(data.candles, dataKey, dataKey !== '' || data.normalized === 'continuity', dataKey !== '' && isBrokerSecondsTimeframe(timeframe), dayGrid, dataKey === '' ? data.nyGridCut : undefined);
            appliedPageRef.current = data;
            setChartDayGrid(dayGrid);
            restoreViewAnchor(seriesKey, useChartStore.getState().candles);
            const shown = useChartStore.getState().candles;
            if (painted && shown.length > 0 && shown[shown.length - 1].time > painted.lastTime) {
                _cachePaint = null;
                armTailFollow({
                    oldLast: painted.lastTime, oldLen: painted.len, newLast: shown[shown.length - 1].time,
                    isCurrent: () => { const st = useChartStore.getState(); return `${String(st.symbol).toLowerCase()}:${st.timeframe}` === seriesKey; },
                    navigate: (time) => useChartStore.getState().navigateToTimestamp(time),
                });
            }
            continuityRef.current = { series: seriesKey, on: data.normalized === 'continuity' };
            if (TD_CANDLE_CORRECTED_ENABLED && dataKey === '') {
                reapplyCorrectionsAfterPage(seriesKey, data, symbol, timeframe, data.normalized === 'continuity', (corr) => { refetchForLegacyCorrection(corr, () => { refetchRef.current?.({ cancelRefetch: false })?.catch?.(() => { }); }); });
            }
            brokerSeedRef.current = accountKey
                ? { key: `${seriesKey}@${accountKey}`, live: data.live ?? null, liveEndsAt: data.liveEndsAt ?? null, through: data.candles[data.candles.length - 1]?.time ?? null }
                : null;
            if (brokerSeedRef.current && brokerLiveRef.current?.key === brokerSeedRef.current.key) {
                brokerLiveRef.current.series.seed(brokerSeedRef.current.live, brokerSeedRef.current.liveEndsAt, brokerSeedRef.current.through);
            }
            setDataSource(data.source);
            dataSourceRef.current = data.source;
            setLoading(false);
            setError(null);
            snapshotToCache(symbol, timeframe, useChartStore.getState().candles, dataKey);
            if (dataKey === '' && data.candles.length > 0 && !data.historyGap) {
                void saveCachedSeries(symbol, timeframe, shown, { source: data.source, hasMore: data.hasMore, oldestAvailable: data.oldestAvailable });
            }
            const lastClose = data.candles[data.candles.length - 1]?.close;
            if (lastClose != null && needsObservedPrecision(symbol))
                applyObservedPrecision(symbol, lastClose);
            if (typeof data.hasMore === 'boolean') {
                setHasMoreHistory(data.hasMore);
            }
            if (data.oldestAvailable) {
                setOldestAvailableTime(data.oldestAvailable);
            }
        }
        catch (e) {
            console.error('[TradingProof] data merge effect failed:', e);
        }
    }, [data, symbol, timeframe, seriesKey, setDataSource, setLoading, setError, setHasMoreHistory, setOldestAvailableTime]);
    const emptySecondsPage = secondsTf && brokerKey !== '' && !!data && data.source !== 'loading' &&
        Array.isArray(data.candles) && drawableCandleCount(data.candles, data.live) < 2 &&
        brokerSourceKey(data.broker) === brokerKey;
    useEffect(() => {
        if (!emptySecondsPage)
            return;
        const waitMs = secondsEmptyWaitMs(timeframe);
        let seenLive = useChartStore.getState().liveCandle;
        let id: ReturnType<typeof setTimeout> | null = null;
        const check = () => {
            id = null;
            const s = useChartStore.getState();
            if (s.symbol !== symbol || s.timeframe !== timeframe)
                return;
            if (drawableCandleCount(s.candles, s.liveCandle) >= 2)
                return;
            if (s.liveCandle && s.liveCandle !== seenLive) {
                seenLive = s.liveCandle;
                id = setTimeout(check, waitMs);
                return;
            }
            s.leaveSecondsTimeframe();
        };
        id = setTimeout(check, waitMs);
        return () => { if (id)
            clearTimeout(id); };
    }, [emptySecondsPage, symbol, timeframe, brokerKey]);
    useEffect(() => {
        const candles = data?.candles;
        if (!candles || candles.length < 30)
            return;
        const recent = candles.slice(-30);
        const closes = recent.map(c => c.close);
        const n = closes.length;
        const trueRanges = recent.map((c, i) => {
            if (i === 0)
                return c.high - c.low;
            const prev = recent[i - 1];
            return Math.max(c.high - c.low, Math.abs(c.high - prev.close), Math.abs(c.low - prev.close));
        });
        const atr14 = trueRanges.slice(-14).reduce((a, b) => a + b, 0) / 14;
        const atrPct = atr14 / closes[n - 1] * 100;
        const k = 2 / (20 + 1);
        const ema20: number[] = [];
        let emaPrev = closes[0];
        for (const c of closes) {
            emaPrev = c * k + emaPrev * (1 - k);
            ema20.push(emaPrev);
        }
        const emaNow = ema20[n - 1];
        const emaOld = ema20[Math.max(0, n - 6)];
        const slope = Math.abs((emaNow - emaOld) / emaOld * 100);
        if (atrPct > 3.5)
            setMarketRegime('volatile');
        else if (slope > 0.6 && atrPct < 3.5)
            setMarketRegime('trending');
        else
            setMarketRegime('ranging');
    }, [data, setMarketRegime]);
    const seriesReady = !!data && data.source !== 'loading' && Array.isArray(data.candles) && data.candles.length > 0;
    useEffect(() => {
        if (!CHART_NEIGHBOR_PREFETCH_ENABLED || !seriesReady || brokerKey !== '' || sourcePending || replayActive)
            return;
        if (!usesBinanceFallback(symbol) || isBrokerSecondsTimeframe(timeframe))
            return;
        return scheduleNeighborPrefetch({
            timeframes: pickNeighborTimeframes(timeframe, useChartStore.getState().tfFavorites),
            has: (tf) => symbolCache.has(SYMBOL_CACHE_KEY(symbol, tf)) || queryClient.getQueryData(candlesQueryKey(symbol, tf, '')) !== undefined,
            run: async (tf, signal) => {
                const result = await fetchCandles(symbol, tf, undefined, { broker: null, signal, background: true });
                if (signal.aborted || result.broker || result.candles.length === 0 || result.source === 'mock' || result.source === 'loading')
                    return;
                snapshotToCache(symbol, tf, result.candles, '', result.dayGrid ?? null);
                const key = candlesQueryKey(symbol, tf, '');
                if (queryClient.getQueryData(key) === undefined)
                    queryClient.setQueryData(key, result);
                void saveCachedSeries(symbol, tf, result.candles, { source: result.source, hasMore: result.hasMore, oldestAvailable: result.oldestAvailable });
            },
        });
    }, [seriesReady, symbol, timeframe, brokerKey, sourcePending, replayActive, queryClient]);
    const connectRef = useRef<(sym: string, tf: string) => void>(() => { });
    const connectBinanceWS = useCallback((sym: string, tf: string) => {
        if (!usesBinanceFallback(sym)) {
            DEV && console.log('[TradingProof WS] Non-Binance symbol — skipping Binance WS fallback for', sym);
            setLiveSource(null);
            return;
        }
        if (isBrokerSecondsTimeframe(tf))
            return;
        const expectedStream = binanceKlineStream(sym, tf);
        const um = ofFuturesRef.current;
        const url = um ? binanceStreamUrl(sym, expectedStream, 'um') : binanceStreamUrl(sym, expectedStream);
        if (binanceWsRef.current && binanceWsRef.current.readyState === WebSocket.OPEN) {
            if (binanceWsRef.current.url === url) {
                DEV && console.log('[TradingProof WS] Reusing existing connection for', expectedStream);
                return;
            }
        }
        if (binanceWsRef.current) {
            try {
                binanceWsRef.current.close();
            }
            catch { }
            binanceWsRef.current = null;
        }
        let ws: WebSocket;
        try {
            ws = new WebSocket(url);
        }
        catch (err) {
            console.warn('[TradingProof WS] Failed to construct Binance WS:', err);
            setLiveSource(null);
            return;
        }
        binanceWsRef.current = ws;
        ws.onopen = () => {
            try {
                console.info(`[TradingProof WS] Connected to Binance stream: ${expectedStream}`);
                setLiveSource('binance');
                if (um && umReconnectRef.current.tries > 0) {
                    umReconnectRef.current.tries = 0;
                    try {
                        refetchRef.current?.({ cancelRefetch: false })?.catch(e => console.warn('[TradingProof WS] refetch after futures reconnect failed:', e));
                    }
                    catch (e) {
                        console.warn('[TradingProof WS] refetch call threw:', e);
                    }
                }
            }
            catch (e) {
                console.error('[TradingProof WS] onopen handler error:', e);
            }
        };
        ws.onmessage = (evt) => {
            try {
                const msg = JSON.parse(evt.data);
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
                const shown = useChartStore.getState();
                if (binanceKlineStream(shown.symbol, shown.timeframe) !== expectedStream)
                    return;
                if (um !== ofFuturesRef.current)
                    return;
                lastTickAtRef.current = Date.now();
                if (CRYPTO_ROOM_SILENCE_WS_ENABLED) {
                    roomWatchRef.current?.wsHeard();
                    const series = `${String(shown.symbol).toLowerCase()}:${shown.timeframe}`;
                    if (k.x ? seenClose(series, candle.time) : staleLive(series, candle.time))
                        return;
                    if (k.x)
                        noteClose(series, candle.time);
                    try {
                        missedCloseRef.current(series, candle.time);
                    }
                    catch (e2) {
                        console.warn('[TradingProof WS] cierre que cayó sin WS:', e2);
                    }
                }
                const prevLive = shown.liveCandle;
                const newBar = !prevLive || prevLive.time !== candle.time;
                setLiveCandle(candle);
                if (newBar) {
                    try {
                        useChartStore.getState().bumpForceDraw();
                    }
                    catch (e2) {
                        console.error('[TradingProof WS] bumpForceDraw failed:', e2);
                    }
                }
                if (k.x) {
                    try {
                        useChartStore.getState().upsertCandle(candle);
                    }
                    catch (e2) {
                        console.error('[TradingProof WS] upsertCandle failed:', e2);
                    }
                    try {
                        closeRefreshRef.current(candle.time);
                    }
                    catch (e2) {
                        console.warn('[TradingProof WS] refetch call threw:', e2);
                    }
                }
            }
            catch (e) {
                console.error('[TradingProof WS] onmessage handler error:', e);
            }
        };
        ws.onerror = (e) => {
            try {
                console.warn('[TradingProof WS] Binance WS error event:', (e as ErrorEvent)?.message ?? 'unknown');
            }
            catch { }
        };
        ws.onclose = () => {
            try {
                console.info('[TradingProof WS] Binance WS closed');
                if (binanceWsRef.current === ws) {
                    binanceWsRef.current = null;
                    if (useChartStore.getState().liveSource === 'binance') {
                        setLiveSource(null);
                    }
                    if (um && ofFuturesRef.current) {
                        const r = umReconnectRef.current;
                        const wait = Math.min(15000, 1000 * 2 ** Math.min(r.tries, 4));
                        r.tries++;
                        if (r.timer)
                            clearTimeout(r.timer);
                        r.timer = setTimeout(() => {
                            r.timer = null;
                            const cur = liveSeriesRef.current;
                            if (ofFuturesRef.current && !binanceWsRef.current && binanceKlineStream(cur.symbol, cur.timeframe) === expectedStream)
                                connectRef.current(cur.symbol, cur.timeframe);
                        }, wait);
                    }
                }
            }
            catch (e) {
                console.error('[TradingProof WS] onclose handler error:', e);
            }
        };
    }, [setLiveCandle, setLiveSource]);
    connectRef.current = connectBinanceWS;
    useEffect(() => {
        const symLC = symbol.toLowerCase();
        const key = `${symLC}:${timeframe}`;
        if (tickerWsRef.current) {
            try {
                tickerWsRef.current.close();
            }
            catch { }
            tickerWsRef.current = null;
        }
        const tdWasHeld = tdHeldRef.current;
        tdHeldRef.current = brokerKey !== '' || sourcePending || secondsTf;
        if (prevKey.current && socketRef.current) {
            const [s, t] = prevKey.current.split(':');
            if (!tdWasHeld) {
                try {
                    socketRef.current.emit('unsubscribe', { symbol: s, timeframe: t });
                }
                catch { }
            }
            socketRef.current.off(`candle:live:${s}:${t}`);
            socketRef.current.off(`candle:confirmed:${s}:${t}`);
            if (TD_CANDLE_CORRECTED_ENABLED)
                socketRef.current.off(candleCorrectedEvent(s, t));
        }
        if (prevKey.current && !prevKey.current.startsWith(symLC + ':')) {
            try {
                setLiveCandle(null);
            }
            catch { }
        }
        _consecutiveEmptyPrepends = 0;
        _backendTimeoutCount = 0;
        const shownLive = (candle: WSCandle): WSCandle => continuityRef.current.on && continuityRef.current.series === key
            ? stitchLiveCandle(symbol, timeframe, candle, useChartStore.getState().candles)
            : candle;
        const roomWatch = CRYPTO_ROOM_SILENCE_WS_ENABLED && usesBinanceFallback(symLC) && !tdHeldRef.current
            ? createRoomSilenceWatch()
            : null;
        const bindLiveHandlers = (sock: Socket) => {
            if (tdHeldRef.current)
                return;
            try {
                sock.emit('subscribe', { symbol: symLC, timeframe, ...candleCompatField(symLC) });
            }
            catch (e) {
                console.warn('[TradingProof WS] emit subscribe failed:', e);
            }
            roomWatch?.subscribed(Date.now());
            sock.off(`candle:live:${symLC}:${timeframe}`);
            sock.off(`candle:confirmed:${symLC}:${timeframe}`);
            sock.on(`candle:live:${symLC}:${timeframe}`, (candle: WSCandle) => {
                try {
                    if (!candle || !Number.isFinite(candle.time) || !Number.isFinite(candle.close))
                        return;
                    lastTickAtRef.current = Date.now();
                    if (roomWatch) {
                        roomWatch.heard(Date.now());
                        if (staleLive(key, candle.time))
                            return;
                    }
                    const prevLive = useChartStore.getState().liveCandle;
                    const newBar = !prevLive || prevLive.time !== candle.time;
                    setLiveCandle(shownLive(candle));
                    setLiveSource('sio');
                    if (newBar)
                        useChartStore.getState().bumpForceDraw();
                }
                catch (e) {
                    console.error('[TradingProof WS] candle:live handler error:', e);
                }
            });
            sock.on(`candle:confirmed:${symLC}:${timeframe}`, (confirmed: WSCandle) => {
                try {
                    if (!confirmed || !Number.isFinite(confirmed.time) || !Number.isFinite(confirmed.close))
                        return;
                    lastTickAtRef.current = Date.now();
                    if (roomWatch) {
                        roomWatch.heard(Date.now());
                        if (seenClose(key, confirmed.time))
                            return;
                        noteClose(key, confirmed.time);
                    }
                    const prevLive = useChartStore.getState().liveCandle;
                    const newBar = !prevLive || prevLive.time !== confirmed.time;
                    const candle = shownLive(confirmed);
                    setLiveCandle(candle);
                    setLiveSource('sio');
                    if (newBar)
                        useChartStore.getState().bumpForceDraw();
                    try {
                        useChartStore.getState().upsertCandle(candle);
                    }
                    catch (e2) {
                        console.error('[TradingProof WS] upsertCandle failed:', e2);
                    }
                    if (TD_CANDLE_CORRECTED_ENABLED) {
                        try {
                            reapplyCorrectionOfBar(key, candle.time, symLC, timeframe, continuityRef.current.on && continuityRef.current.series === key);
                        }
                        catch (e2) {
                            console.warn('[TradingProof WS] candle:confirmed: no se pudo volver a aplicar el aviso:', e2);
                        }
                    }
                    try {
                        closeRefreshRef.current(candle.time);
                    }
                    catch (e2) {
                        console.warn('[TradingProof WS] refetch call threw:', e2);
                    }
                }
                catch (e) {
                    console.error('[TradingProof WS] candle:confirmed handler error:', e);
                }
            });
            if (TD_CANDLE_CORRECTED_ENABLED && !usesBinanceFallback(symLC)) {
                const correctedEvent = candleCorrectedEvent(symLC, timeframe);
                sock.off(correctedEvent);
                sock.on(correctedEvent, (raw: unknown) => {
                    try {
                        const continuity = continuityRef.current.on && continuityRef.current.series === key;
                        const parsed = parseCandleCorrection(raw, symLC, timeframe);
                        if (!parsed)
                            return;
                        noteCandleCorrection(key, parsed, Date.now());
                        const corr = applyCandleCorrection(parsed, symLC, timeframe, continuity, (c) => {
                            refetchForLegacyCorrection(c, () => { refetchRef.current?.({ cancelRefetch: false })?.catch?.(() => { }); });
                        });
                        if (!corr)
                            return;
                        try {
                            queryClient.setQueryData<FetchResult>(candlesQueryKey(symbol, timeframe, ''), (prev) => correctedQueryPageFromStore(prev, corr, timeframe, prev != null && prev === appliedPageRef.current, useChartStore.getState().candles));
                        }
                        catch (e2) {
                            console.warn('[TradingProof WS] candle:corrected: no se pudo actualizar la consulta:', e2);
                        }
                        snapshotToCache(symbol, timeframe, useChartStore.getState().candles, '');
                    }
                    catch (e) {
                        console.error('[TradingProof WS] candle:corrected handler error:', e);
                    }
                });
            }
        };
        liveSeriesRef.current = { symbol, timeframe, bind: bindLiveHandlers };
        roomWatchRef.current = roomWatch;
        const roomWatchTimer = roomWatch ? setInterval(() => {
            try {
                if (!socketRef.current?.connected)
                    return;
                const now = Date.now();
                const ws = binanceWsRef.current;
                const action = roomWatch.decide(now, ws !== null);
                if (action === 'open') {
                    connectBinanceWS(symbol, timeframe);
                    if (binanceWsRef.current)
                        roomWatch.opened(now);
                }
                else if (action === 'close' && ws) {
                    console.info('[TradingProof WS] La room habla: se cierra el WS de Binance');
                    try {
                        ws.close();
                    }
                    catch { }
                    if (binanceWsRef.current === ws)
                        binanceWsRef.current = null;
                    roomWatch.closed();
                }
            }
            catch (e) {
                console.warn('[TradingProof WS] vigía de la room:', e);
            }
        }, roomSilenceTiming().tickMs) : null;
        if (!socketRef.current) {
            const sock = io(API_URL, {
                transports: ['websocket', 'polling'],
                ...MARKET_SOCKET_RECONNECT,
                timeout: 4000,
            });
            let cancelIdentify: (() => void) | null = null;
            attachBrokerSocket(sock, {
                reidentify: () => {
                    cancelIdentify?.();
                    cancelIdentify = identifySocketWhenReady(sock, { getToken: () => getClerkToken(null) });
                },
            });
            sock.on('disconnect', () => { cancelIdentify?.(); cancelIdentify = null; });
            const reconnectWatch = createReconnectRefetch(() => reconnectRefreshRef.current());
            reconnectWatchRef.current = reconnectWatch;
            sock.on('connect', () => {
                try {
                    cancelIdentify?.();
                    cancelIdentify = identifySocketWhenReady(sock, { getToken: () => getClerkToken(null) });
                }
                catch (e) {
                    console.warn('[TradingProof WS] identify failed:', e);
                }
                try {
                    console.info('[TradingProof WS] Socket.io connected to backend');
                    if (binanceWsRef.current && !roomWatchRef.current && !ofFuturesRef.current) {
                        try {
                            binanceWsRef.current.close();
                        }
                        catch { }
                        binanceWsRef.current = null;
                    }
                    liveSeriesRef.current.bind?.(sock);
                }
                catch (e) {
                    console.error('[TradingProof WS] Socket.io connect handler error:', e);
                }
                try {
                    reconnectWatch.connected();
                }
                catch (e) {
                    console.warn('[TradingProof WS] reconnect refetch failed:', e);
                }
            });
            sock.on('connect_error', (err: unknown) => {
                try {
                    reconnectWatch.failed();
                }
                catch { }
                try {
                    if (isRegionBlockedSocketError(err))
                        markRegionBlocked();
                    console.info('[TradingProof WS] Backend Socket.io unavailable, using Binance WS fallback');
                    const cur = liveSeriesRef.current;
                    if (!binanceWsRef.current)
                        connectBinanceWS(cur.symbol, cur.timeframe);
                }
                catch (e) {
                    console.error('[TradingProof WS] connect_error handler failed:', e);
                }
            });
            sock.on('disconnect', () => {
                try {
                    reconnectWatch.dropped();
                }
                catch { }
                try {
                    console.info('[TradingProof WS] Socket.io disconnected → switching to Binance WS');
                    setLiveSource(null);
                    const cur = liveSeriesRef.current;
                    if (!binanceWsRef.current)
                        connectBinanceWS(cur.symbol, cur.timeframe);
                }
                catch (e) {
                    console.error('[TradingProof WS] disconnect handler failed:', e);
                }
            });
            socketRef.current = sock;
        }
        const socket = socketRef.current;
        let brokerLive: BrokerLiveSeries | null = null;
        if (brokerSrc) {
            const liveKey = `${key}@${brokerKey}`;
            brokerLive = createBrokerLive({
                subscribe: (onTick) => subscribeBrokerTicks(brokerSrc, symbol, onTick),
                bucketMs: chartTfMs(timeframe) || 3600000,
                ...(secondsTf ? {
                    aligned: {
                        reconcile: (limit: number, failures: number) => reconcileAlignedTail({
                            source: brokerSrc, symbol, timeframe, limit, failures,
                            isCurrent: () => brokerLive !== null && brokerLiveRef.current?.series === brokerLive,
                            getCandles: () => useChartStore.getState().candles,
                            setCandles: (next) => { setCandles(next); snapshotToCache(symbol, timeframe, next, brokerKey); },
                            seed: (live, endsAt, through) => brokerLive?.seed(live, endsAt, through),
                        }),
                    },
                } : {
                    tail: {
                        reconcile: (limit: number, officialThrough: number | null) => reconcileSeriesTail({
                            source: brokerSrc, symbol, timeframe, limit, officialThrough,
                            isCurrent: () => brokerLive !== null && brokerLiveRef.current?.series === brokerLive,
                            getCandles: () => useChartStore.getState().candles,
                            setCandles: (next) => { setCandles(next); snapshotToCache(symbol, timeframe, next, brokerKey); },
                            seed: (live, endsAt, through) => {
                                brokerLive?.seed(live, endsAt, through);
                                brokerSeedRef.current = { key: liveKey, live, liveEndsAt: endsAt, through };
                                try {
                                    queryClient.setQueryData<FetchResult>(candlesQueryKey(symbol, timeframe, brokerKey), (prev) => {
                                        if (!prev || !prev.broker || prev.source === 'loading')
                                            return prev;
                                        const all = useChartStore.getState().candles;
                                        const keep = Math.max(prev.candles.length, 1);
                                        return { ...prev, candles: all.length > keep ? all.slice(all.length - keep) : all, live, liveEndsAt: endsAt };
                                    });
                                }
                                catch (e) {
                                    console.warn('[TradingProof WS] no se pudo guardar la cola en la consulta:', e);
                                }
                            },
                        }),
                    },
                }),
                onLive: (candle) => {
                    try {
                        lastTickAtRef.current = Date.now();
                        const prevLive = useChartStore.getState().liveCandle;
                        setLiveCandle(candle);
                        if (!candle)
                            return;
                        setLiveSource('sio');
                        if (!prevLive || prevLive.time !== candle.time)
                            useChartStore.getState().bumpForceDraw();
                    }
                    catch (e) {
                        console.error('[TradingProof WS] broker live handler error:', e);
                    }
                },
                onClosed: (candle) => {
                    try {
                        useChartStore.getState().upsertCandle(candle);
                    }
                    catch (e) {
                        console.error('[TradingProof WS] upsertCandle failed:', e);
                    }
                },
                refetch: () => {
                    try {
                        refetchRef.current?.({ cancelRefetch: false }).catch(e => console.warn('[TradingProof WS] broker refetch failed:', e));
                    }
                    catch (e) {
                        console.warn('[TradingProof WS] refetch call threw:', e);
                    }
                },
            });
            brokerLiveRef.current = { key: liveKey, series: brokerLive };
            const seed = brokerSeedRef.current;
            if (seed && seed.key === liveKey && useChartStore.getState().candles.length > 0)
                brokerLive.seed(seed.live, seed.liveEndsAt, seed.through);
        }
        if (socket.connected) {
            bindLiveHandlers(socket);
            if (ofFutures && !binanceWsRef.current)
                connectBinanceWS(symbol, timeframe);
        }
        else {
            if (!binanceWsRef.current)
                connectBinanceWS(symbol, timeframe);
        }
        if (usesBinanceFallback(symbol) && !secondsTf)
            try {
                const tickerWs = new WebSocket(ofFutures ? binanceStreamUrl(symLC, `${symLC}@miniTicker`, 'um') : binanceStreamUrl(symLC, `${symLC}@miniTicker`));
                tickerWsRef.current = tickerWs;
                tickerWs.onmessage = (evt) => {
                    try {
                        const msg = JSON.parse(evt.data);
                        if (!msg || msg.e !== '24hrMiniTicker')
                            return;
                        const price = parseFloat(msg.c);
                        if (!Number.isFinite(price))
                            return;
                        const currentLive = useChartStore.getState().liveCandle;
                        if (currentLive) {
                            setLiveCandle({ ...currentLive, close: price });
                        }
                    }
                    catch { }
                };
                tickerWs.onerror = () => { };
                tickerWs.onclose = () => {
                    if (tickerWsRef.current === tickerWs)
                        tickerWsRef.current = null;
                };
            }
            catch { }
        prevKey.current = key;
        return () => {
            if (roomWatchTimer)
                clearInterval(roomWatchTimer);
            if (roomWatchRef.current === roomWatch)
                roomWatchRef.current = null;
            if (brokerLive) {
                brokerLive.stop();
                if (brokerLiveRef.current?.series === brokerLive)
                    brokerLiveRef.current = null;
                try {
                    if (useChartStore.getState().liveCandle)
                        setLiveCandle(null);
                }
                catch { }
            }
            if (socketRef.current) {
                socket.off(`candle:live:${symLC}:${timeframe}`);
                socket.off(`candle:confirmed:${symLC}:${timeframe}`);
                if (TD_CANDLE_CORRECTED_ENABLED)
                    socket.off(candleCorrectedEvent(symLC, timeframe));
            }
            if (binanceWsRef.current) {
                DEV && console.log(`[TradingProof WS] Closing Binance WS on ${symLC}:${timeframe} change`);
                try {
                    binanceWsRef.current.close();
                }
                catch { }
                binanceWsRef.current = null;
            }
            try {
                tickerWsRef.current?.close();
            }
            catch { }
            tickerWsRef.current = null;
            if (umReconnectRef.current.timer)
                clearTimeout(umReconnectRef.current.timer);
            umReconnectRef.current = { timer: null, tries: 0 };
        };
    }, [symbol, timeframe, brokerKey, sourcePending, setLiveCandle, setLiveSource, setError]);
    const isLoadingHistoryRef = useRef(false);
    useEffect(() => {
        if (needsHistoryBefore == null)
            return;
        if (isLoadingHistoryRef.current) {
            DEV && console.log('[LAZY] Blocked: already loading (ref)');
            return;
        }
        const before = needsHistoryBefore;
        const requestKey = `${symbol}:${timeframe}:${before}`;
        if (_inFlightRequests.has(requestKey)) {
            DEV && console.log('[LAZY] Blocked: duplicate request', requestKey);
            return;
        }
        _inFlightRequests.add(requestKey);
        let cancelled = false;
        isLoadingHistoryRef.current = true;
        setLoadingHistory(true);
        const limit = CANDLES_PER_REQUEST[timeframe] ?? 1000;
        const _INTERVAL_MS: Record<string, number> = {
            '1m': 60000, '5m': 300000, '15m': 900000,
            '1h': 3600000, '4h': 14400000, '1D': 86400000, '1W': 604800000,
        };
        const _intMs = _INTERVAL_MS[timeframe] ?? 3600000;
        const _chunkMs = _intMs * limit;
        interface LazyLoadResponse {
            candles: OHLCV[];
            hasMore: boolean;
            oldestAvailable?: number | null;
            source?: string;
            loadingRetryAfterMs?: number;
            sourceLost?: boolean;
            nyGridCut?: number;
        }
        const fetchChunk = async (beforeTs: number): Promise<LazyLoadResponse> => {
            if (beforeTs <= 0)
                return { candles: [], hasMore: false };
            if (ofFutures) {
                try {
                    const umLimit = binanceKlinesLimitFor(symbol, limit, 'um');
                    const res = await fetch(binanceKlinesUrl(symbol, TF_MAP[timeframe] || '1h', limit, beforeTs - 1, 'um'), { signal: AbortSignal.timeout(8000) });
                    if (!res.ok)
                        return { candles: [], hasMore: true, loadingRetryAfterMs: 5000 };
                    const raw = await res.json();
                    const candles: OHLCV[] = (Array.isArray(raw) ? raw : []).map((k: any) => ({
                        time: Number(k[0]), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5],
                    })).filter((c: OHLCV) => Number.isFinite(c.time) && Number.isFinite(c.close));
                    return { candles, hasMore: candles.length >= umLimit, source: 'binance' };
                }
                catch (e) {
                    console.warn('[LAZY] Binance futures chunk failed:', e);
                    return { candles: [], hasMore: true, loadingRetryAfterMs: 5000 };
                }
            }
            if (brokerSrc) {
                const page = await fetchBrokerCandles(brokerSrc, symbol, timeframe, { before: beforeTs, limit, timeoutMs: 12000 });
                if (page)
                    return { candles: page.candles, hasMore: page.hasMore };
                if (brokerSeriesHeld(brokerSrc, symbol, timeframe)) {
                    return { candles: [], hasMore: true, loadingRetryAfterMs: brokerHoldRetryMs(brokerSrc) };
                }
                return { candles: [], hasMore: true, sourceLost: true };
            }
            if (secondsTf)
                return { candles: [], hasMore: false };
            try {
                const url = `${BACKEND_URL}/api/candles?symbol=${symbol}&timeframe=${timeframe}&before=${beforeTs}&limit=${limit}${candleCompatQuery(symbol)}`;
                const res = await fetch(url, { signal: AbortSignal.timeout(12000), headers: await tdAuthHeaders(symbol) });
                if (!res.ok)
                    return { candles: [], hasMore: false };
                const bodyWithTimeout = await Promise.race([
                    res.json(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('JSON parse timeout')), 3000))
                ]);
                const data = bodyWithTimeout as any;
                _backendTimeoutCount = 0;
                if (isLoadingHistoryResponse(data)) {
                    return { candles: [], hasMore: true, source: 'loading', loadingRetryAfterMs: Number(data.retryAfterMs) || 2000 };
                }
                const chunkGap = parseHistoryGap(data);
                if (!Array.isArray(data))
                    useMarketDataStatusStore.getState().setGap(symbol, timeframe, historyGapState(chunkGap));
                const candles: OHLCV[] = clipToHistoryGap<OHLCV>(Array.isArray(data) ? data : (data.candles ?? []), chunkGap);
                const hasMore = data.hasMore ?? (candles.length === limit);
                const oldestAvailable = data.oldestAvailable ?? null;
                _backendTimeoutCount = 0;
                return { candles, hasMore, oldestAvailable, nyGridCut: finiteCut(data.nyGridCut) };
            }
            catch (e: any) {
                const isTimeout = e.message?.includes('timeout') || e.name === 'TimeoutError' || e.name === 'AbortError';
                if (isTimeout) {
                    _backendTimeoutCount++;
                    console.warn(`[LAZY] Backend timeout #${_backendTimeoutCount}`);
                    if (_backendTimeoutCount >= MAX_BACKEND_TIMEOUTS && usesBinanceFallback(symbol)) {
                        console.warn('[LAZY] Backend unreliable, falling back to Binance direct');
                        if (typeof window !== 'undefined')
                            (window as any).__TP_BINANCE_FALLBACK__ = true;
                        try {
                            const binanceInterval = TF_MAP[timeframe] || '1h';
                            const binanceLimit = binanceKlinesLimitFor(symbol, limit);
                            const binanceUrl = binanceKlinesUrl(symbol, binanceInterval, limit, beforeTs - 1);
                            const binanceRes = await fetch(binanceUrl, { signal: AbortSignal.timeout(8000) });
                            if (binanceRes.ok) {
                                const raw = await binanceRes.json();
                                const candles: OHLCV[] = raw.map((k: any) => ({
                                    time: Number(k[0]), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5]
                                })).filter((c: OHLCV) => Number.isFinite(c.time) && Number.isFinite(c.close));
                                return { candles, hasMore: candles.length >= binanceLimit, source: 'binance' };
                            }
                        }
                        catch (binanceErr) {
                            console.warn('[LAZY] Binance fallback also failed:', binanceErr);
                        }
                    }
                }
                console.warn('[LAZY] Fetch chunk failed:', e.message || e);
                return { candles: [], hasMore: false };
            }
        };
        const fetchOlderCandles = async (): Promise<{
            candles: OHLCV[];
            hasMore: boolean;
            oldestAvailable: number | null;
            loadingRetryAfterMs?: number;
            sourceLost?: boolean;
            nyGridCut?: number;
        }> => {
            const chunk = await fetchChunk(before);
            const merged = chunk.candles.filter(c => Number.isFinite(c.time)).sort((a, b) => a.time - b.time);
            return { candles: merged, hasMore: chunk.hasMore, oldestAvailable: chunk.oldestAvailable ?? null, loadingRetryAfterMs: chunk.loadingRetryAfterMs, sourceLost: chunk.sourceLost, nyGridCut: chunk.nyGridCut };
        };
        let _advancedBeforeTs: number | null = null;
        const doFetch = async () => {
            try {
                const { candles: older, hasMore, oldestAvailable, loadingRetryAfterMs, sourceLost, nyGridCut } = await fetchOlderCandles();
                if (cancelled)
                    return;
                if (sourceLost)
                    return;
                if (loadingRetryAfterMs != null) {
                    scheduleLazyLoadingRetry(symbol, timeframe, before, loadingRetryAfterMs);
                    return;
                }
                const oldestReceived = older.length > 0 ? older[0].time : null;
                DEV && console.log('[LAZY] Received:', { count: older.length, oldest: oldestReceived ? new Date(oldestReceived).toISOString().slice(0, 10) : null, hasMore });
                if (Array.isArray(older) && older.length > 0) {
                    const oldestTimeBefore = useChartStore.getState().candles[0]?.time ?? Infinity;
                    if (!prependHistoryPage(older, nyGridCut, timeframe, () => { refetchRef.current?.(); }))
                        return;
                    const oldestTimeAfter = useChartStore.getState().candles[0]?.time ?? Infinity;
                    const newCandlesAdded = oldestTimeAfter < oldestTimeBefore;
                    if (!newCandlesAdded) {
                        _consecutiveEmptyPrepends++;
                        _advancedBeforeTs = older[0].time;
                        console.warn(`[LAZY] No new candles added (all duplicates), streak=${_consecutiveEmptyPrepends}, advancing before → ${new Date(older[0].time).toISOString().slice(0, 10)}`);
                        if (_consecutiveEmptyPrepends >= MAX_EMPTY_PREPENDS) {
                            console.warn('[LAZY] Stopping: too many consecutive empty prepends');
                            setHasMoreHistory(false);
                            return;
                        }
                    }
                    else {
                        _consecutiveEmptyPrepends = 0;
                        _advancedBeforeTs = null;
                    }
                    if (process.env.NODE_ENV === 'development') {
                        const store = useChartStore.getState();
                        if (store.candles.length > 1) {
                            console.assert(store.candles[0].time < store.candles[store.candles.length - 1].time, '[LAZY] Assertion failed: candles not sorted ASC');
                        }
                    }
                }
                else {
                    _consecutiveEmptyPrepends++;
                    if (_consecutiveEmptyPrepends >= MAX_EMPTY_PREPENDS) {
                        console.warn('[LAZY] Stopping: consecutive empty responses');
                        setHasMoreHistory(false);
                        return;
                    }
                }
                if (!hasMore) {
                    DEV && console.log('[LAZY] End of history reached');
                    setHasMoreHistory(false);
                    if (oldestAvailable) {
                        setOldestAvailableTime(oldestAvailable);
                    }
                }
            }
            catch (e) {
                if (!cancelled) {
                    console.warn('[LAZY] Fetch failed:', e);
                }
            }
            finally {
                _inFlightRequests.delete(requestKey);
                if (!cancelled) {
                    isLoadingHistoryRef.current = false;
                    try {
                        useChartStore.setState({
                            isLoadingHistory: false,
                            needsHistoryBefore: _advancedBeforeTs ?? null,
                        });
                    }
                    catch { }
                }
            }
        };
        doFetch().catch(e => console.error('[LAZY] doFetch rejected:', e));
        const timeoutId = setTimeout(() => {
            if (!cancelled) {
                console.warn('[LAZY] Timeout (10s) — force reset');
                _inFlightRequests.delete(requestKey);
                isLoadingHistoryRef.current = false;
                try {
                    useChartStore.setState({
                        isLoadingHistory: false,
                        needsHistoryBefore: null,
                    });
                }
                catch { }
            }
        }, 10000);
        return () => {
            cancelled = true;
            clearTimeout(timeoutId);
            _inFlightRequests.delete(requestKey);
            isLoadingHistoryRef.current = false;
            try {
                useChartStore.setState({
                    isLoadingHistory: false,
                    needsHistoryBefore: null,
                });
            }
            catch { }
        };
    }, [needsHistoryBefore, symbol, timeframe, brokerKey,
        prependCandles, setLoadingHistory, setHasMoreHistory, setOldestAvailableTime]);
    useEffect(() => {
        const staleMs = staleThresholdMsFor(symbol);
        const iv = setInterval(() => {
            const last = lastTickAtRef.current;
            if (last === 0)
                return;
            const src = useChartStore.getState().liveSource;
            if (src === null)
                return;
            if (!marketSessionFor(symbol, Date.now()).open)
                return;
            const elapsed = Date.now() - last;
            if (elapsed > staleMs) {
                console.warn(`[TradingProof WS] Stale feed — no ticks in ${(elapsed / 1000).toFixed(0)}s (source=${src})`);
            }
        }, 5000);
        return () => clearInterval(iv);
    }, [symbol]);
    useEffect(() => {
        const update = () => {
            try {
                setMarketSession(marketSessionFor(symbol, Date.now()));
            }
            catch { }
        };
        update();
        const iv = setInterval(update, 30000);
        return () => clearInterval(iv);
    }, [symbol, setMarketSession]);
    useEffect(() => {
        if (process.env.NODE_ENV !== 'production') {
            import('@/lib/dev/candleProbe').then((m) => m.installCandleProbe()).catch(() => { });
        }
    }, []);
    useEffect(() => {
        return () => {
            reconnectWatchRef.current?.dispose();
            reconnectWatchRef.current = null;
            if (socketRef.current) {
                detachBrokerSocket(socketRef.current);
                try {
                    socketRef.current.disconnect();
                }
                catch { }
                socketRef.current = null;
            }
            if (binanceWsRef.current) {
                try {
                    binanceWsRef.current.close();
                }
                catch { }
                binanceWsRef.current = null;
            }
            if (tickerWsRef.current) {
                try {
                    tickerWsRef.current.close();
                }
                catch { }
                tickerWsRef.current = null;
            }
            dropViewAnchor();
            disarmTailFollow();
            _cachePaint = null;
            _freshSeries = null;
            try {
                releaseSeriesSource();
            }
            catch { }
        };
    }, []);
}
let _aiAnalysis: AIAnalysisFn | null = null;
function aiAnalysisClient(): AIAnalysisFn {
    if (!_aiAnalysis) {
        _aiAnalysis = createAIAnalysisClient({
            fetchImpl: (input, init) => fetch(input, init),
            getToken: () => getClerkToken(null),
            baseUrl: BACKEND_URL,
            log: (msg) => console.info('[TradingProof AI] requestAIAnalysis:', msg),
        });
    }
    return _aiAnalysis;
}
export async function requestAIAnalysis(symbol: string, timeframe: string, candles: OHLCV[], marketRegime: string): Promise<any | null> {
    if (isBrokerSecondsTimeframe(timeframe))
        return null;
    try {
        return await aiAnalysisClient()({ symbol, timeframe, candles, marketRegime });
    }
    catch (err) {
        console.info('[TradingProof AI] requestAIAnalysis failed:', (err as Error).message);
        return null;
    }
}
