import { create } from 'zustand';
import { devtools, subscribeWithSelector, persist, createJSONStorage } from 'zustand/middleware';
import type { OHLCV, AIAnalysisResponse, MarketRegime, BacktestResult, TimeframeId, ChartTimeframeId } from '@tp/types';
import { sourceFor, isBrokerSecondsTimeframe, toCatalogTimeframe } from '@tp/types';
import { DEFAULT_FAVORITES, sanitizeFavorites, toggleFavorite, nearestAvailableTimeframe } from '../lib/timeframeFavorites';
import { brokerDataFor } from './brokerDataStore';
import { nextMtfCandles } from './mtfCandles';
import { isSecondarySyncWindow } from '../lib/syncWindowRole';
import { ALWAYS_OPEN_SESSION, type MarketSession } from '../lib/marketHours';
import { CHART_TZ_LOCAL, sanitizeChartTimezone } from '../lib/chartTimezone';
import { addCompareOverlayTo, sanitizeCompareOverlays, COMPARE_COLOR_RE, type CompareOverlay, type CompareAddResult } from '../lib/compareOverlay';
import { dependentsOf, parseSourceRef, sourceRefProblem, type IndicatorSourceRef } from '@tp/indicators';
import { createDedupedPersistStorage, isTabsSyncWrite, samePrefs } from '../lib/chartTabsSync';
const MAX_CANDLES = 50000;
export type Timeframe = ChartTimeframeId;
export function timeframeForSymbol(tf: Timeframe, symbol: string, secondsServed: (symbol: string, tf: string) => boolean): Timeframe {
    if (isBrokerSecondsTimeframe(tf))
        return secondsServed(symbol, tf) ? tf : '1m';
    return nearestAvailableTimeframe(tf, sourceFor(symbol));
}
const accountServes = (symbol: string, tf: string): boolean => brokerDataFor(symbol, tf) !== null;
const emptySeries = () => ({
    candles: [] as OHLCV[], liveCandle: null, dataSource: null, liveSource: null, hasMoreHistory: true,
    needsHistoryBefore: null, oldestAvailableTime: null, mtfCandles: {} as Record<string, OHLCV[]>, lazyLoadError: null,
});
export type ChartType = 'candlestick' | 'heikin_ashi' | 'line' | 'area' | 'bars' | 'hollow' | 'baseline' | 'renko' | 'footprint';
export type StrategyPanelTab = 'build' | 'mtf' | 'saved' | 'backtest';
export interface HoverData {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    changeAbs: number;
    changePct: number;
    bull: boolean;
    indicators: {
        label: string;
        value: string;
        color?: string;
    }[];
    cursorX: number | null;
    cursorY: number | null;
}
export interface ActiveIndicator {
    instanceId: string;
    id: string;
    params: Record<string, number | boolean | string>;
    visible: boolean;
    color?: string;
    lineWidth?: number;
    hiddenOutputs?: string[];
    outputOpacity?: Record<string, number>;
    pane?: number;
    symbol?: string;
    deltaCandles?: boolean;
    source?: IndicatorSourceRef;
}
export type { CompareOverlay } from '../lib/compareOverlay';
interface DrawingTool {
    type: 'line' | 'ray' | 'fib' | 'rect' | 'arrow' | 'text';
    active: boolean;
}
export interface ChartState {
    symbol: string;
    timeframe: Timeframe;
    tfFavorites: TimeframeId[];
    secondsFallbackSeq: number;
    chartType: ChartType;
    candles: OHLCV[];
    liveCandle: OHLCV | null;
    isLoading: boolean;
    error: string | null;
    dataSource: 'backend' | 'binance' | 'mock' | 'db' | null;
    liveSource: 'sio' | 'binance' | null;
    marketSession: MarketSession;
    mtfCandles: Record<string, OHLCV[]>;
    isLoadingHistory: boolean;
    hasMoreHistory: boolean;
    needsHistoryBefore: number | null;
    oldestAvailableTime: number | null;
    lazyLoadError: {
        error: string;
        timestamp: number;
    } | null;
    activeIndicators: ActiveIndicator[];
    indicatorSearch: string;
    selectedTool: DrawingTool | null;
    sidebarOpen: boolean;
    indicatorPanelOpen: boolean;
    strategyPanelOpen: boolean;
    orderBookOpen: boolean;
    alertsPanelOpen: boolean;
    crosshairMode: boolean;
    aiEnabled: boolean;
    aiAnalysis: AIAnalysisResponse | null;
    marketRegime: MarketRegime;
    backtestMode: boolean;
    backtestTrades: BacktestTrade[];
    lastBacktestResult: BacktestResult | null;
    navigationTarget: {
        time: number;
        tf?: string;
    } | null;
    highlightedTradeId: string | null;
    bullColor: string;
    bearColor: string;
    pricePrecision: number;
    showGrid: boolean;
    showVolume: boolean;
    chartSettingsOpen: boolean;
    showCountdown: boolean;
    showLastPriceLine: boolean;
    showBidAsk: boolean;
    showStatusOHLCV: boolean;
    showIndicatorValues: boolean;
    showAlertMarkers: boolean;
    objectTreeOpen: boolean;
    dataWindowOpen: boolean;
    hoverData: HoverData | null;
    verticalCursorLockTime: number | null;
    forceDrawTick: number;
    showBacktestMarkers: boolean;
    logScale: boolean;
    percentScale: boolean;
    invertScale: boolean;
    wheelMode: 'zoom' | 'scroll';
    chartTimezone: string;
    symbolSearchOpen: boolean;
    symbolSearchSeed: string;
    shortcutsHelpOpen: boolean;
    hotkeyToast: {
        msg: string;
        ts: number;
    } | null;
    indicatorSettingsFor: string | null;
    autoShowAiIndicators: boolean;
    strategyPanelTab: StrategyPanelTab;
    compareOverlays: CompareOverlay[];
    setSymbol: (symbol: string) => void;
    setTimeframe: (tf: Timeframe) => void;
    leaveSecondsTimeframe: () => void;
    setTfFavorites: (tfs: TimeframeId[]) => void;
    toggleTfFavorite: (tf: TimeframeId) => void;
    setMtfCandles: (key: string, candles: OHLCV[]) => void;
    setChartType: (ct: ChartType) => void;
    setCandles: (candles: OHLCV[]) => void;
    setLiveCandle: (candle: OHLCV | null) => void;
    setLoading: (loading: boolean) => void;
    setError: (err: string | null) => void;
    setDataSource: (source: 'backend' | 'binance' | 'mock' | 'db' | null) => void;
    setLiveSource: (source: 'sio' | 'binance' | null) => void;
    setMarketSession: (session: MarketSession) => void;
    prependCandles: (candles: OHLCV[]) => void;
    upsertCandle: (candle: OHLCV) => void;
    setLoadingHistory: (v: boolean) => void;
    setHasMoreHistory: (v: boolean) => void;
    setOldestAvailableTime: (ts: number | null) => void;
    requestHistoryBefore: (ts: number) => void;
    setLazyLoadError: (error: string | null) => void;
    clearLazyLoadError: () => void;
    addIndicator: (indicator: Omit<ActiveIndicator, 'instanceId'> & {
        instanceId?: string;
    }) => void;
    removeIndicator: (instanceId: string) => void;
    removeIndicatorWithDependents: (instanceId: string) => void;
    updateIndicator: (instanceId: string, updates: Partial<ActiveIndicator>) => void;
    toggleIndicator: (instanceId: string) => void;
    setSelectedTool: (tool: DrawingTool | null) => void;
    setSidebarOpen: (open: boolean) => void;
    setIndicatorPanelOpen: (open: boolean) => void;
    setStrategyPanelOpen: (open: boolean) => void;
    setOrderBookOpen: (open: boolean) => void;
    setAlertsPanelOpen: (open: boolean) => void;
    setCrosshairMode: (enabled: boolean) => void;
    setAIEnabled: (enabled: boolean) => void;
    setAIAnalysis: (analysis: AIAnalysisResponse | null) => void;
    setMarketRegime: (regime: MarketRegime) => void;
    setBacktestMode: (enabled: boolean) => void;
    setBacktestTrades: (trades: BacktestTrade[]) => void;
    setLastBacktestResult: (result: BacktestResult | null) => void;
    navigateToTimestamp: (time: number, tf?: string) => void;
    setHighlightedTradeId: (id: string | null) => void;
    clearNavigationTarget: () => void;
    setIndicatorSearch: (q: string) => void;
    setBullColor: (c: string) => void;
    setBearColor: (c: string) => void;
    setPricePrecision: (p: number) => void;
    setShowGrid: (v: boolean) => void;
    setShowVolume: (v: boolean) => void;
    setChartSettingsOpen: (open: boolean) => void;
    setShowCountdown: (v: boolean) => void;
    setShowLastPriceLine: (v: boolean) => void;
    setShowBidAsk: (v: boolean) => void;
    setShowStatusOHLCV: (v: boolean) => void;
    setShowIndicatorValues: (v: boolean) => void;
    setShowAlertMarkers: (v: boolean) => void;
    setObjectTreeOpen: (open: boolean) => void;
    setDataWindowOpen: (open: boolean) => void;
    toggleDataWindow: () => void;
    setHoverData: (data: HoverData | null) => void;
    setVerticalCursorLockTime: (ts: number | null) => void;
    bumpForceDraw: () => void;
    setShowBacktestMarkers: (v: boolean) => void;
    setLogScale: (v: boolean) => void;
    setPercentScale: (v: boolean) => void;
    setInvertScale: (v: boolean) => void;
    setWheelMode: (v: 'zoom' | 'scroll') => void;
    setChartTimezone: (zone: string) => void;
    setSymbolSearch: (open: boolean, seed?: string) => void;
    setShortcutsHelpOpen: (v: boolean) => void;
    showHotkeyToast: (msg: string) => void;
    setIndicatorSettingsFor: (instanceId: string | null) => void;
    setAutoShowAiIndicators: (v: boolean) => void;
    setStrategyPanelTab: (tab: StrategyPanelTab) => void;
    addCompareOverlay: (symbol: string, color?: string) => CompareAddResult;
    removeCompareOverlay: (symbol: string) => void;
    updateCompareOverlay: (symbol: string, patch: {
        color?: string;
        visible?: boolean;
    }) => void;
    clearCompareOverlays: () => void;
}
export interface BacktestTrade {
    entry_time: number;
    exit_time: number;
    entry_price: number;
    exit_price: number;
    direction: 'long' | 'short';
    pnl: number;
    pnl_pct: number;
    take_profit?: number;
    stop_loss?: number;
    mtf_score?: number;
}
function mkInstanceId(id: string): string {
    return `${id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}
export function normalizeIndicatorSymbol(s: string): string {
    return s.trim().toLowerCase();
}
export function indicatorVisibleForSymbol(ind: Pick<ActiveIndicator, 'symbol'>, symbol: string | null | undefined): boolean {
    if (!ind.symbol)
        return true;
    if (!symbol)
        return true;
    return ind.symbol === normalizeIndicatorSymbol(symbol);
}
export function applySourceUpdate(list: readonly ActiveIndicator[], inst: ActiveIndicator, raw: unknown): ActiveIndicator {
    const { source: _ignored, ...base } = inst;
    void _ignored;
    if (raw === undefined || raw === null)
        return base;
    const prev = list.find(i => i.instanceId === inst.instanceId)?.source;
    const keepPrev = (): ActiveIndicator => (prev ? { ...base, source: prev } : base);
    const ref = parseSourceRef(raw);
    if (!ref)
        return keepPrev();
    const candidate: ActiveIndicator = { ...base, source: ref };
    const next = list.some(i => i.instanceId === inst.instanceId)
        ? list.map(i => (i.instanceId === inst.instanceId ? candidate : i))
        : [...list, candidate];
    return sourceRefProblem(next, candidate, ref) === null ? candidate : keepPrev();
}
const DEFAULT_INDICATORS: ActiveIndicator[] = [
    { instanceId: 'vwap_default', id: 'vwap', params: { bands: true, multiplier: 1 }, visible: true, color: '#BC8CFF', pane: 0 },
];
export function partializeChartState(state: ChartState, secondarySyncWindow: boolean) {
    const base = {
        chartType: state.chartType,
        sidebarOpen: state.sidebarOpen,
        activeIndicators: state.activeIndicators,
        bullColor: state.bullColor,
        bearColor: state.bearColor,
        logScale: state.logScale,
        percentScale: state.percentScale,
        showVolume: state.showVolume,
        wheelMode: state.wheelMode,
        chartTimezone: state.chartTimezone,
        dataWindowOpen: state.dataWindowOpen,
        autoShowAiIndicators: state.autoShowAiIndicators,
        tfFavorites: state.tfFavorites,
        compareOverlays: state.compareOverlays,
        showAlertMarkers: state.showAlertMarkers,
    };
    return secondarySyncWindow
        ? base
        : { ...base, symbol: state.symbol, timeframe: isBrokerSecondsTimeframe(state.timeframe) ? toCatalogTimeframe(state.timeframe) : state.timeframe };
}
export function mergePersistedChartState<S extends object>(persisted: unknown, current: S, opts?: {
    keepView?: boolean;
}): S {
    let p = persisted && typeof persisted === 'object' ? (persisted as Record<string, unknown>) : {};
    if (opts?.keepView) {
        const { symbol: _s, timeframe: _t, ...prefs } = p;
        void _s;
        void _t;
        p = prefs;
    }
    const merged = { ...current, ...p } as S & {
        timeframe?: unknown;
        chartTimezone?: unknown;
    };
    if (typeof merged.timeframe === 'string' && isBrokerSecondsTimeframe(merged.timeframe)) {
        merged.timeframe = toCatalogTimeframe(merged.timeframe);
    }
    if ('chartTimezone' in merged)
        merged.chartTimezone = sanitizeChartTimezone(merged.chartTimezone);
    const m = merged as typeof merged & {
        logScale?: unknown;
        percentScale?: unknown;
        compareOverlays?: unknown;
        activeIndicators?: unknown;
    };
    if ('percentScale' in m) {
        if (typeof m.percentScale !== 'boolean')
            m.percentScale = false;
        if (m.percentScale && m.logScale === true)
            m.percentScale = false;
    }
    if ('compareOverlays' in m)
        m.compareOverlays = sanitizeCompareOverlays(m.compareOverlays);
    if (Array.isArray(m.activeIndicators) && m.activeIndicators.some(i => i && typeof i === 'object' && 'source' in i && !parseSourceRef((i as ActiveIndicator).source))) {
        m.activeIndicators = m.activeIndicators.map(i => {
            if (!i || typeof i !== 'object' || !('source' in i) || parseSourceRef((i as ActiveIndicator).source))
                return i;
            const { source: _drop, ...rest } = i as ActiveIndicator;
            void _drop;
            return rest;
        });
    }
    return merged;
}
export function createSingleWriterStorage(backing: {
    getItem(n: string): string | null;
    setItem(n: string, v: string): void;
    removeItem(n: string): void;
}, isSecondary: () => boolean) {
    return {
        getItem: (name: string) => backing.getItem(name),
        setItem: (name: string, value: string) => { if (!isSecondary())
            backing.setItem(name, value); },
        removeItem: (name: string) => { if (!isSecondary())
            backing.removeItem(name); },
    };
}
let chartTabsSyncOn = false;
let adoptingOtherTab = false;
const chartPrefsWriteListeners = new Set<() => void>();
const chartPrefsStorage = createDedupedPersistStorage(createJSONStorage(() => createSingleWriterStorage(localStorage, isSecondarySyncWindow)), () => chartTabsSyncOn, () => { for (const cb of chartPrefsWriteListeners)
    cb(); });
export function onChartPrefsWritten(cb: () => void): () => void {
    chartPrefsWriteListeners.add(cb);
    return () => { chartPrefsWriteListeners.delete(cb); };
}
export const useChartStore = create<ChartState>()(devtools(persist(subscribeWithSelector((set) => ({
    symbol: 'btcusdt',
    timeframe: '5m',
    tfFavorites: [...DEFAULT_FAVORITES],
    secondsFallbackSeq: 0,
    chartType: 'candlestick',
    candles: [],
    liveCandle: null,
    isLoading: false,
    error: null,
    dataSource: null,
    liveSource: null,
    marketSession: ALWAYS_OPEN_SESSION,
    mtfCandles: {},
    isLoadingHistory: false,
    hasMoreHistory: true,
    needsHistoryBefore: null,
    oldestAvailableTime: null,
    lazyLoadError: null,
    activeIndicators: DEFAULT_INDICATORS,
    indicatorSearch: '',
    selectedTool: null,
    sidebarOpen: true,
    indicatorPanelOpen: false,
    strategyPanelOpen: false,
    orderBookOpen: false,
    alertsPanelOpen: false,
    crosshairMode: true,
    aiEnabled: false,
    aiAnalysis: null,
    marketRegime: 'ranging',
    backtestMode: false,
    backtestTrades: [],
    lastBacktestResult: null,
    navigationTarget: null,
    highlightedTradeId: null,
    bullColor: '#3FB950',
    bearColor: '#F85149',
    pricePrecision: -1,
    showGrid: true,
    showVolume: true,
    chartSettingsOpen: false,
    showCountdown: true,
    showLastPriceLine: true,
    showBidAsk: false,
    showStatusOHLCV: true,
    showIndicatorValues: true,
    showAlertMarkers: true,
    objectTreeOpen: false,
    dataWindowOpen: false,
    hoverData: null,
    verticalCursorLockTime: null,
    forceDrawTick: 0,
    showBacktestMarkers: false,
    logScale: false,
    percentScale: false,
    invertScale: false,
    wheelMode: 'zoom',
    chartTimezone: CHART_TZ_LOCAL,
    symbolSearchOpen: false,
    symbolSearchSeed: '',
    shortcutsHelpOpen: false,
    hotkeyToast: null,
    indicatorSettingsFor: null,
    autoShowAiIndicators: true,
    strategyPanelTab: 'build' as StrategyPanelTab,
    compareOverlays: [],
    setSymbol: (symbol) => set((state) => {
        const timeframe = timeframeForSymbol(state.timeframe, symbol, accountServes);
        const left = isBrokerSecondsTimeframe(state.timeframe) && !isBrokerSecondsTimeframe(timeframe);
        return { symbol, timeframe, ...emptySeries(), ...(left ? { secondsFallbackSeq: state.secondsFallbackSeq + 1 } : {}) };
    }),
    setTimeframe: (timeframe) => set((state) => (isBrokerSecondsTimeframe(timeframe) && !accountServes(state.symbol, timeframe)
        ? state
        : { timeframe, ...emptySeries() })),
    leaveSecondsTimeframe: () => set((state) => (isBrokerSecondsTimeframe(state.timeframe)
        ? { timeframe: '1m', ...emptySeries(), secondsFallbackSeq: state.secondsFallbackSeq + 1 }
        : state)),
    setTfFavorites: (tfs) => set({ tfFavorites: sanitizeFavorites(tfs) }),
    toggleTfFavorite: (tf) => set(state => ({ tfFavorites: toggleFavorite(state.tfFavorites, tf) })),
    setMtfCandles: (key, candles) => set(state => {
        const mtfCandles = nextMtfCandles(state.mtfCandles, key, candles);
        return mtfCandles === state.mtfCandles ? state : { mtfCandles };
    }),
    setChartType: (chartType) => set({ chartType }),
    setCandles: (candles) => set({ candles }),
    upsertCandle: (candle) => set(state => {
        if (!candle || !Number.isFinite(candle.time) || !Number.isFinite(candle.close))
            return {};
        const arr = state.candles;
        const n = arr.length;
        if (n === 0)
            return { candles: [candle] };
        const last = arr[n - 1];
        if (candle.time === last.time) {
            const next = arr.slice();
            next[n - 1] = candle;
            return { candles: next };
        }
        if (candle.time > last.time) {
            const merged = [...arr, candle];
            const MAX_CANDLES = 50000;
            return { candles: merged.length > MAX_CANDLES ? merged.slice(merged.length - MAX_CANDLES) : merged };
        }
        return {};
    }),
    setDataSource: (dataSource) => set({ dataSource }),
    setLiveSource: (liveSource) => set({ liveSource }),
    setMarketSession: (session) => set((state) => {
        const cur = state.marketSession;
        if (cur.open === session.open &&
            cur.nextOpenMs === session.nextOpenMs &&
            cur.nextCloseMs === session.nextCloseMs)
            return {};
        return { marketSession: session };
    }),
    setLiveCandle: (liveCandle) => set({ liveCandle }),
    setLoading: (isLoading) => set({ isLoading }),
    setError: (error) => set({ error }),
    prependCandles: (older) => set(state => {
        if (older.length === 0)
            return {};
        const existingTimes = new Set(state.candles.map(c => c.time));
        const fresh = older.filter(c => !existingTimes.has(c.time));
        if (fresh.length === 0)
            return {};
        const merged = [...fresh, ...state.candles].sort((a, b) => a.time - b.time);
        const MAX_CANDLES = 50000;
        if (merged.length > MAX_CANDLES) {
            return {
                candles: merged.slice(merged.length - MAX_CANDLES),
                hasMoreHistory: false,
            };
        }
        return { candles: merged };
    }),
    setLoadingHistory: (isLoadingHistory) => set({ isLoadingHistory }),
    setHasMoreHistory: (hasMoreHistory) => set({ hasMoreHistory }),
    setOldestAvailableTime: (oldestAvailableTime) => set({ oldestAvailableTime }),
    requestHistoryBefore: (ts) => set(state => {
        if (state.isLoadingHistory || !state.hasMoreHistory)
            return {};
        const next = state.needsHistoryBefore !== null
            ? Math.min(ts, state.needsHistoryBefore)
            : ts;
        return { needsHistoryBefore: next };
    }),
    setLazyLoadError: (error) => set({
        lazyLoadError: error ? { error, timestamp: Date.now() } : null,
        isLoadingHistory: false,
    }),
    clearLazyLoadError: () => set({ lazyLoadError: null }),
    addIndicator: (indicator) => set((state) => {
        const symbol = indicator.symbol
            ? normalizeIndicatorSymbol(indicator.symbol)
            : normalizeIndicatorSymbol(state.symbol);
        const inst: ActiveIndicator = {
            ...indicator,
            ...(symbol ? { symbol } : {}),
            instanceId: indicator.instanceId ?? mkInstanceId(indicator.id),
        };
        return { activeIndicators: [...state.activeIndicators, applySourceUpdate(state.activeIndicators, inst, inst.source)] };
    }),
    removeIndicator: (instanceId) => set((state) => ({
        activeIndicators: state.activeIndicators.filter(i => i.instanceId !== instanceId),
    })),
    removeIndicatorWithDependents: (instanceId) => set((state) => {
        const drop = new Set([instanceId, ...dependentsOf(state.activeIndicators, instanceId)]);
        return { activeIndicators: state.activeIndicators.filter(i => !drop.has(i.instanceId)) };
    }),
    updateIndicator: (instanceId, updates) => set((state) => ({
        activeIndicators: state.activeIndicators.map(i => {
            if (i.instanceId !== instanceId)
                return i;
            if (!('source' in updates))
                return { ...i, ...updates };
            const { source: rawSource, ...rest } = updates;
            return applySourceUpdate(state.activeIndicators, { ...i, ...rest }, rawSource);
        }),
    })),
    toggleIndicator: (instanceId) => set((state) => ({
        activeIndicators: state.activeIndicators.map(i => i.instanceId === instanceId ? { ...i, visible: !i.visible } : i),
    })),
    setSelectedTool: (tool) => set({ selectedTool: tool }),
    setSidebarOpen: (open) => set({ sidebarOpen: open }),
    setIndicatorPanelOpen: (open) => set({ indicatorPanelOpen: open }),
    setStrategyPanelOpen: (open) => set({ strategyPanelOpen: open }),
    setOrderBookOpen: (open) => set({ orderBookOpen: open }),
    setAlertsPanelOpen: (open) => set({ alertsPanelOpen: open }),
    setCrosshairMode: (enabled) => set({ crosshairMode: enabled }),
    setAIEnabled: (aiEnabled) => set({ aiEnabled }),
    setAIAnalysis: (aiAnalysis) => set({ aiAnalysis }),
    setMarketRegime: (marketRegime) => set({ marketRegime }),
    setBacktestMode: (backtestMode) => set({ backtestMode }),
    setBacktestTrades: (backtestTrades) => set({ backtestTrades }),
    setLastBacktestResult: (lastBacktestResult) => set({ lastBacktestResult }),
    navigateToTimestamp: (time, tf) => {
        set(state => {
            if (tf && tf !== state.timeframe) {
                return { timeframe: tf as any, ...emptySeries(), navigationTarget: { time, tf } };
            }
            return { navigationTarget: { time, tf } };
        });
    },
    setHighlightedTradeId: (highlightedTradeId) => set({ highlightedTradeId }),
    clearNavigationTarget: () => set({ navigationTarget: null }),
    setIndicatorSearch: (indicatorSearch) => set({ indicatorSearch }),
    setBullColor: (bullColor) => set({ bullColor }),
    setBearColor: (bearColor) => set({ bearColor }),
    setPricePrecision: (pricePrecision) => set({ pricePrecision }),
    setShowGrid: (showGrid) => set({ showGrid }),
    setShowVolume: (showVolume) => set({ showVolume }),
    setChartSettingsOpen: (chartSettingsOpen) => set({ chartSettingsOpen }),
    setShowCountdown: (showCountdown) => set({ showCountdown }),
    setShowLastPriceLine: (showLastPriceLine) => set({ showLastPriceLine }),
    setShowBidAsk: (showBidAsk) => set({ showBidAsk }),
    setShowStatusOHLCV: (showStatusOHLCV) => set({ showStatusOHLCV }),
    setShowIndicatorValues: (showIndicatorValues) => set({ showIndicatorValues }),
    setShowAlertMarkers: (showAlertMarkers) => set({ showAlertMarkers }),
    setObjectTreeOpen: (objectTreeOpen) => set({ objectTreeOpen }),
    setDataWindowOpen: (dataWindowOpen) => set({ dataWindowOpen }),
    toggleDataWindow: () => set(s => ({ dataWindowOpen: !s.dataWindowOpen })),
    setHoverData: (hoverData) => set({ hoverData }),
    setVerticalCursorLockTime: (verticalCursorLockTime) => set({ verticalCursorLockTime }),
    bumpForceDraw: () => set(s => ({ forceDrawTick: s.forceDrawTick + 1 })),
    setShowBacktestMarkers: (showBacktestMarkers) => set({ showBacktestMarkers }),
    setLogScale: (logScale) => set(logScale ? { logScale, percentScale: false } : { logScale }),
    setPercentScale: (percentScale) => set(percentScale ? { percentScale, logScale: false } : { percentScale }),
    setInvertScale: (invertScale) => set({ invertScale }),
    setWheelMode: (wheelMode) => set({ wheelMode }),
    setChartTimezone: (zone) => set({ chartTimezone: sanitizeChartTimezone(zone) }),
    setSymbolSearch: (open, seed = '') => set({ symbolSearchOpen: open, symbolSearchSeed: seed }),
    setShortcutsHelpOpen: (shortcutsHelpOpen) => set({ shortcutsHelpOpen }),
    showHotkeyToast: (msg) => set({ hotkeyToast: { msg, ts: Date.now() } }),
    setIndicatorSettingsFor: (indicatorSettingsFor) => set({ indicatorSettingsFor }),
    setAutoShowAiIndicators: (autoShowAiIndicators) => set({ autoShowAiIndicators }),
    setStrategyPanelTab: (strategyPanelTab) => set({ strategyPanelTab }),
    addCompareOverlay: (symbol, color) => {
        let result: CompareAddResult = 'invalid';
        set((state) => {
            const r = addCompareOverlayTo(state.compareOverlays, symbol, color);
            result = r.result;
            return r.result === 'added' ? { compareOverlays: r.list } : {};
        });
        return result;
    },
    removeCompareOverlay: (symbol) => set((state) => {
        const s = typeof symbol === 'string' ? symbol.trim().toLowerCase() : '';
        const next = state.compareOverlays.filter(o => o.symbol !== s);
        return next.length === state.compareOverlays.length ? {} : { compareOverlays: next };
    }),
    updateCompareOverlay: (symbol, patch) => set((state) => {
        const s = typeof symbol === 'string' ? symbol.trim().toLowerCase() : '';
        let changed = false;
        const next = state.compareOverlays.map(o => {
            if (o.symbol !== s)
                return o;
            const color = typeof patch.color === 'string' && COMPARE_COLOR_RE.test(patch.color) ? patch.color : o.color;
            const visible = typeof patch.visible === 'boolean' ? patch.visible : o.visible;
            if (color === o.color && visible === o.visible)
                return o;
            changed = true;
            return { ...o, color, visible };
        });
        return changed ? { compareOverlays: next } : {};
    }),
    clearCompareOverlays: () => set((state) => (state.compareOverlays.length === 0 ? {} : { compareOverlays: [] })),
})), {
    name: 'tpopen_chart_store',
    version: 5,
    storage: chartPrefsStorage?.storage,
    partialize: (state) => partializeChartState(state, isSecondarySyncWindow()),
    merge: (persisted, current) => mergePersistedChartState(persisted, current, { keepView: adoptingOtherTab }),
    migrate: (persistedState: any, fromVersion: number) => {
        const state = persistedState as any;
        if (!Array.isArray(state?.activeIndicators)) {
            state.activeIndicators = DEFAULT_INDICATORS;
        }
        state.tfFavorites = sanitizeFavorites(state?.tfFavorites);
        return state as ChartState;
    },
}), { name: 'TradingProofChartStore' }));
function currentChartPrefs() {
    const o = useChartStore.persist.getOptions();
    return { name: o.name!, value: { state: o.partialize!(useChartStore.getState()), version: o.version ?? 0 } };
}
export function syncChartPrefsWithStorage(fromEvent: boolean): 'adopted' | 'rewrote' | 'none' {
    if (!chartTabsSyncOn || !chartPrefsStorage || isSecondarySyncWindow())
        return 'none';
    const mine = currentChartPrefs();
    let stored: unknown;
    try {
        stored = chartPrefsStorage.storage.getItem(mine.name);
    }
    catch {
        return 'none';
    }
    if (!stored || typeof stored !== 'object' || stored instanceof Promise)
        return 'none';
    const s = stored as {
        state?: unknown;
        version?: unknown;
    };
    if (s.version !== mine.value.version || samePrefs(s.state, mine.value.state))
        return 'none';
    if (isTabsSyncWrite(stored)) {
        adoptingOtherTab = true;
        try {
            void useChartStore.persist.rehydrate();
        }
        finally {
            adoptingOtherTab = false;
        }
        chartPrefsStorage.markPersisted(currentChartPrefs().value);
        return 'adopted';
    }
    if (!fromEvent)
        return 'none';
    chartPrefsStorage.writeNow(mine.name, mine.value);
    return 'rewrote';
}
type StorageEventTarget = {
    addEventListener: (type: 'storage', cb: (e: StorageEvent) => void) => void;
    removeEventListener: (type: 'storage', cb: (e: StorageEvent) => void) => void;
};
export function startChartTabsSync(target: StorageEventTarget | null = typeof window !== 'undefined' ? window : null): () => void {
    if (!target || !chartPrefsStorage)
        return () => { };
    chartTabsSyncOn = true;
    const mine = currentChartPrefs();
    if (!isSecondarySyncWindow() && !samePrefs(mine.value.state, prefsWhileOff)) {
        chartPrefsStorage.writeNow(mine.name, mine.value);
    }
    else {
        chartPrefsStorage.markPersisted(mine.value);
        syncChartPrefsWithStorage(false);
    }
    const name = useChartStore.persist.getOptions().name;
    const onStorage = (e: StorageEvent) => {
        if (e.key !== name || e.newValue === null)
            return;
        if (e.storageArea && typeof localStorage !== 'undefined' && e.storageArea !== localStorage)
            return;
        syncChartPrefsWithStorage(true);
    };
    target.addEventListener('storage', onStorage);
    return () => {
        target.removeEventListener('storage', onStorage);
        chartTabsSyncOn = false;
        prefsWhileOff = currentChartPrefs().value.state;
    };
}
let prefsWhileOff: unknown = chartPrefsStorage ? currentChartPrefs().value.state : null;
