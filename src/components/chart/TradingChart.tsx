'use client';
import { useRef, useEffect, useLayoutEffect, useCallback, useMemo, useState, useContext } from 'react';
import { useChartStore, type ActiveIndicator, type BacktestTrade, indicatorVisibleForSymbol } from '@/stores/chartStore';
import { usePeriodContext } from '@/hooks/usePeriodContext';
import { useOrderflowIndicatorCalc } from '@/lib/orderflow2/indicatorGate';
import { crosshairColumn, magnetCrosshairPrice, magnetExtraTargets } from '@/lib/magnetSnap';
import { useDrawingStore } from '@/stores/drawingStore';
import { useAlertStore } from '@/stores/alertStore';
import { useTradingStore, pendingRefForChartSymbol } from '@/stores/tradingStore';
import { ticketTypeForChartClick } from '@/lib/pendingOrderSide';
import { chartLastPrice } from '@/lib/chartLastPrice';
import { parseTicketNumber, ticketPriceValue } from '@/lib/tradingPanel';
import { TRADING_PANEL_ENABLED } from '@/components/trading/TradingPanel';
import { useReplayStore } from '@/stores/replayStore';
import { selectReplayCandles, cursorIdxForTs } from '@/lib/replayEngine';
import { cutIdxFromClick, reanchorReplayCursor } from '@/lib/replayChartIntegration';
import { candleIdxAtX, clampReplayLineX, replayTouchLineX, replayTouchStartMode, REPLAY_HOLD_MS, REPLAY_HOLD_SLOP_PX } from '@/lib/replay/touchCut';
import { registerChartVisibleRange, clearChartVisibleRange, computeVisibleRangeMs, notifyChartViewChange } from '@/lib/chartViewBridge';
import { publishChartFrame } from '@/lib/chartLayers/frameBus';
import { getCoreBackdrop, getCoreCandlePainter, runCoreBackdrop, runCoreCandles, runCoreAfterCandles, runCoreVolumePane, setCoreRedraw, type CoreCandleArgs } from '@/lib/chartLayers/coreCandles';
import type { ChartFrame } from '@/lib/chartLayers/types';
import { useRightReserveCols, rightStripGeometry } from '@/lib/chartLayers/rightReserve';
import { readPaneExtent, createPaneExtentOut } from '@/lib/chartLayers/paneExtents';
import { deltaCandlesForFrame, deltaCandleLegend, type DeltaCandle } from '@/lib/footprint/deltaCandles';
import type { ChartSubScale } from '@/lib/chartLayers/types';
import { publishIndicatorResult } from '@/lib/chartLayers/indicatorResults';
import { collectLayerHoverRows } from '@/lib/chartLayers/registry';
import { onChartViewRequest } from '@/lib/chartLayers/viewRequestBus';
import { resolveViewRequest } from '@/lib/chartLayers/viewRequestMath';
import { clampZoomRange, CHART_MIN_SLOT, TOUCH_MIN_SLOT, wheelMinSlot } from '@/lib/chartZoomLimits';
import { CHART_MIN_VISIBLE, CHART_MIN_REAL_VISIBLE, PHONE_VIEWPORT_QUERY, chartFuturePad, chartLiveSnapZone, chartMaxViewStart, touchClampZoomRange, touchMinRealVisible, touchMinVisible } from '@/lib/chartZoomLimits';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { chartResetViewKey } from '@/lib/footprint/resetViewKey';
import { renkoBricks, autoBrickSize } from '@/lib/chartTypes/renko';
import { baselineLevel, splitSegments } from '@/lib/chartTypes/baseline';
import { classifyHollow } from '@/lib/chartTypes/hollow';
import { calculateIndicator, INDICATOR_BY_ID, createSourceResolver, fillOpacityKey, seriesOpacityOverride } from '@tp/indicators';
import { alignOverlayCloses, chartTypeSupportsCompare, compareLabelIdx, firstValidCloseIdx, formatComparePct, mainPctFromBase, overlaySeriesOf, rebaseOverlay, rebasedRange, type RebasedOverlay } from '@/lib/compareOverlay';
import { useCompareFeeds } from '@/hooks/useCompareFeeds';
import { nestedIndicatorLabel } from '@/lib/indicatorSourceLabel';
import { assetClassFor, CHART_TF_MS as TF_MS, tfIntervalMsAt } from '@tp/types';
import type { OHLCV, ICTZone, VolumeProfileData, ChartPattern } from '@tp/types';
import { autoQuotePrecisionFor, fmtUntilOpen } from '@/lib/symbolFormat';
import { fmtChartPrice } from '@/lib/chartPriceFormat';
import { formatChartAxisTime, chartYearOf, intlTimeZoneOf } from '@/lib/chartTimezone';
import { getChartDayGrid } from '@/lib/chartTimezone';
import { compareDateAlignTfFor } from '@/lib/compareOverlay';
import { verticalPanOffset, screenSegmentPriceAt, type FrameYScale } from '@/lib/frameYScale';
import { framePriceRange, LOG_PRICE_FLOOR } from '@/lib/logPriceScale';
import { stepPriceOffset, priceOffsetPending } from '@/lib/priceOffsetEase';
import { chartOrderEntryOffered } from '@/lib/replay/orderEntryGate';
import { percentBaseClose, percentTicks, percentLabel, axisPriceText } from '@/lib/percentPriceScale';
import { subPaneLineStyle } from '@/lib/subPaneSeriesStyle';
import { chartCountdownEnd, chartCountdownGrid } from '@/lib/chartCountdown';
import { ChartTimezoneClock } from '@/components/timezone/ChartTimezoneClock';
import { visiblePriceRange } from '@/lib/touchPanRearm';
import { isDoubleTap, isTap, pinchAnchoredStart, pinchZoomOutStart, priceAxisDragScale, touchPanMovesY, touchRegion, type TapInfo, type TouchRegion } from '@/lib/chartTouch';
import { touchPanIntent, shouldReleaseY, priceLockFrame, lockPanZoom, lockIsLog, priceLockToRelative, clampReleaseScale, lockBackToAuto, priceLockHeightBounds, pinchAxisScales, pushTouchSample, releaseVelocity, inertiaOffset, inertiaDone, viewFarFromLive, LOCK_BLEND_MS, type PanIntent, type PriceLock, type PriceRangeAbs, type TouchSample } from '@/lib/chartTouchFree';
import { clampMenuToViewport, MENU_VIEWPORT_MARGIN, type MenuBox } from '@/lib/menuViewportClamp';
import { formatChartDate } from '@/lib/chartTimezone';
const DEV = process.env.NODE_ENV === 'development';
import { DrawingToolbar } from './DrawingToolbar';
import { DrawingCanvas, chartArrowsTaken } from './DrawingCanvas';
import { IndicatorLegendChips } from '@/components/indicators/IndicatorLegendChips';
import { OrderFlow2Slot } from '@/components/orderflow2/OrderFlow2Slot';
import type { DrawingsFrameFn } from './DrawingCanvas';
import { AlertCanvas, AlertContextMenu } from './AlertCanvas';
import { alertsUnavailableFor } from '@/lib/alertMarket';
import { IndexAlertsUnavailable } from '@/components/alerts/IndexAlertsUnavailable';
import { OrderLinesCanvas } from './OrderLinesCanvas';
import { getTopOfBook } from '@/lib/orderBookTop';
import { createAxisLabelRegistry, mainAxisReqs, placeQueued, type AxisLabelRegistry } from '@/lib/chart/axisLabelLayout';
import { PHONE_ROW_RESERVE_PX, bottomPanePadPx, reserveBottomPx, unreserveBottomPx } from '@/lib/chart/phoneFloatRow';
import { orderPanelV2Active, selectOrderPanelV2Preview, useTradingPreviewStore } from '@/lib/tradingPreviews';
import { AgentActionCanvas } from './AgentActionCanvas';
import { AgentModeOverlay } from './agent/AgentModeOverlay';
import { ChartLayerHost } from '@/components/chartLayers/ChartLayerHost';
import { AlertToastContainer } from './AlertToast';
import { useAlertNotifications } from '@/hooks/useAlertNotifications';
import { useChartTheme } from '@/hooks/useChartTheme';
import { ChartSettingsPanel } from './ChartSettingsPanel.deferred';
import { ObjectTreePanel } from './ObjectTreePanel';
import { useLocale, useTranslations } from 'next-intl';
import { createPortal } from 'react-dom';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useMobileV2Store, selectMobileV2On } from '@/stores/mobileV2Store';
import { mobileSpace0303BuildEnabled } from '@/lib/mobileApp/flags';
import { useChartTouchFreeStore, selectChartTouchFreeOn, touchFreeGestureOn } from '@/stores/chartTouchFreeStore';
import { QuickRangeDropdown } from './QuickRangeDropdown';
import { useFrameSlots } from '@/stores/frameStore';
import { BottomBarContext } from '@/lib/frame/contract';
import { FRAME_LEGEND_H, OHLC_END_VAR, OF2_PHONE_LEGEND_VAR } from '@/lib/frame/layout';
import { useLowLegendFolded } from '@/lib/frame/lowScreen';
import { frame0212Enabled } from '@/lib/frame/frame0212';
import { DOCK_RANGE_COMPACT, DOCK_RANGE_FULL } from './dockFitClasses';
import { ChartLegendHeader } from './ChartLegendHeader';
import { ChartScaleButtons } from './ChartToolbar';
import { axisLabelFits, axisReserveFrom, NO_AXIS_RESERVE, type AxisReserve } from './axisRow/axisReserve';
import { useDrawingCursorStore, selectCursorDot } from '@/stores/drawingCursorStore';
import { useTvDrawingRail } from '@/hooks/useTvDrawingFlags';
import { useActivePane } from '@/hooks/useActivePane';
import { runPaneCommand, selectPaneScaleManual, usePaneScaleManualStore } from '@/lib/multichart/paneCommands';
import { openSymbolLabel } from '@/open/labels';
const PRICE_W = 80;
const TIME_H = 26;
const VOL_H = 70;
const SUB_H = 90;
const MIN_MAIN = 180;
const RIGHT_PAD = 72;
const RIGHT_PAD_PHONE_0303 = 24;
const MAX_CANDLES = 5000;
const futurePadFor = chartFuturePad;
function clampViewStart(desiredStart: number, range: number, total: number, minReal: number = CHART_MIN_REAL_VISIBLE): number {
    const maxStart = chartMaxViewStart(range, total, minReal);
    return Math.max(0, Math.min(maxStart, desiredStart));
}
const TIME_AXIS_ZOOM_K = 0.006;
function timeAxisZoomView(s0: number, e0: number, dx: number, candleAreaW: number, total: number, minSlot: number = CHART_MIN_SLOT, touch?: {
    minVisible: number;
    phone: boolean;
}): {
    start: number;
    end: number;
} {
    const range0 = Math.max(1, e0 - s0);
    const center = (s0 + e0) / 2;
    const wantRange = range0 * Math.exp(-dx * TIME_AXIS_ZOOM_K);
    const newRange = touch
        ? touchClampZoomRange(wantRange, candleAreaW, minSlot, touch.minVisible, range0, touch.phone)
        : clampZoomRange(wantRange, candleAreaW, minSlot, CHART_MIN_VISIBLE);
    const newStart = clampViewStart(center - newRange / 2, newRange, total, touch ? touchMinRealVisible(touch.phone, newRange) : CHART_MIN_REAL_VISIBLE);
    return { start: newStart, end: newStart + newRange };
}
function fmtCountdown(ms: number): string {
    if (ms <= 0)
        return '00:00';
    const totalSec = Math.floor(ms / 1000);
    const sec = totalSec % 60;
    const totalMin = Math.floor(totalSec / 60);
    const min = totalMin % 60;
    const hr = Math.floor(totalMin / 60) % 24;
    const day = Math.floor(totalMin / 60 / 24);
    const SS = String(sec).padStart(2, '0');
    const MM = String(min).padStart(2, '0');
    if (day > 0)
        return `${day}d ${hr}h`;
    if (hr > 0)
        return `${hr}:${MM}:${SS}`;
    return `${MM}:${SS}`;
}
type CDP = OHLCV & {
    [key: string]: any;
};
interface View {
    start: number;
    end: number;
    priceOffset: number;
}
interface Cross {
    cx: number;
    cy: number;
    pane: 'main' | 'vol' | number;
    ci?: number;
}
interface PatternHitLine {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    kind: 'upper' | 'lower' | 'neckline';
    aPrice: number;
    bPrice: number;
}
interface PatternHitItem {
    instanceId: string;
    p: ChartPattern;
    lines: PatternHitLine[];
    label: {
        x: number;
        y: number;
        w: number;
        h: number;
    } | null;
}
interface PatternTooltipState {
    x: number;
    y: number;
    p: ChartPattern;
    breakoutTime: number | null;
}
const MAX_DRAWN_PATTERNS = 16;
function distToSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2)) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function fmt(n: number, dec?: number): string {
    if (n == null || !Number.isFinite(n))
        return '—';
    if (dec !== undefined)
        return n.toFixed(dec);
    if (n === 0)
        return '0';
    if (Math.abs(n) >= 100000)
        return n.toFixed(0);
    if (Math.abs(n) >= 1000)
        return n.toFixed(1);
    if (Math.abs(n) >= 10)
        return n.toFixed(2);
    if (Math.abs(n) >= 1)
        return n.toFixed(4);
    return n.toFixed(6);
}
function fmtVol(v: number): string {
    if (v == null || !Number.isFinite(v))
        return '—';
    if (v > 1e9)
        return (v / 1e9).toFixed(1) + 'B';
    if (v > 1e6)
        return (v / 1e6).toFixed(1) + 'M';
    if (v > 1e3)
        return (v / 1e3).toFixed(1) + 'K';
    return v.toFixed(0);
}
function fmtTime(ts: number, tf: string): string {
    return formatChartAxisTime(ts, tf, useChartStore.getState().chartTimezone);
}
function toHeikinAshi(candles: OHLCV[]): OHLCV[] {
    const ha: OHLCV[] = [];
    for (let i = 0; i < candles.length; i++) {
        const c = candles[i];
        const hC = (c.open + c.high + c.low + c.close) / 4;
        const hO = i === 0 ? (c.open + c.close) / 2 : (ha[i - 1].open + ha[i - 1].close) / 2;
        ha.push({ ...c, open: hO, close: hC, high: Math.max(c.high, hO, hC), low: Math.min(c.low, hO, hC) });
    }
    return ha;
}
function niceStep(range: number, n: number): number {
    const raw = range / n;
    const mag = Math.pow(10, Math.floor(Math.log10(Math.abs(raw) || 1)));
    for (const f of [1, 2, 2.5, 5, 10])
        if (raw <= f * mag)
            return f * mag;
    return 10 * mag;
}
function fillRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
    ctx.fill();
}
export function TradingChart() {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const rightCols = useRightReserveCols();
    const padM2On = useMobileV2Store(selectMobileV2On);
    const padDesktop = useIsDesktop();
    const rightPadBase = padM2On && !padDesktop && mobileSpace0303BuildEnabled() ? RIGHT_PAD_PHONE_0303 : RIGHT_PAD;
    const phoneSpace0303 = padM2On && !padDesktop && mobileSpace0303BuildEnabled();
    const rightPadBaseRef = useRef(rightPadBase);
    rightPadBaseRef.current = rightPadBase;
    const rightStrip = useMemo(() => rightStripGeometry(rightCols, size.w, PRICE_W, rightPadBase), [rightCols, size.w, rightPadBase]);
    const rightPadEff = rightPadBase + rightStrip.w;
    const rightPadRef = useRef(rightPadBase);
    rightPadRef.current = rightPadEff;
    const paneExtOutRef = useRef(createPaneExtentOut());
    const subScalesRef = useRef<ChartSubScale[]>([]);
    const [view, setViewState] = useState<View>({ start: 0, end: 150, priceOffset: 0 });
    const [cross, setCross] = useState<Cross | null>(null);
    const [nowMs, setNowMs] = useState(Date.now());
    const [priceRange, setPriceRange] = useState({ min: 0, max: 1 });
    const [axisPctBase, setAxisPctBase] = useState<number | null>(null);
    const [xView, setXView] = useState({ sFloat: 0, eAdj: 0 });
    const drawingsFrameSync = useRef<DrawingsFrameFn | null>(null);
    const axisLabelsRef = useRef<AxisLabelRegistry | null>(null);
    if (axisLabelsRef.current === null) {
        axisLabelsRef.current = createAxisLabelRegistry();
        if (typeof window !== 'undefined' && (window as unknown as {
            __tpAxisLabelsProbe?: boolean;
        }).__tpAxisLabelsProbe === true) {
            (window as unknown as {
                __tpAxisLabels?: AxisLabelRegistry;
            }).__tpAxisLabels = axisLabelsRef.current;
        }
    }
    const paintedMainAxisRef = useRef<Map<string, number>>(new Map());
    const frameGeomRef = useRef<{
        S: number;
        spacing: number;
        subFrac: number;
        minP: number;
        maxP: number;
        mainH: number;
    } | null>(null);
    if (typeof window !== 'undefined' && (window as unknown as {
        __tpAxisLabelsProbe?: boolean;
    }).__tpAxisLabelsProbe === true) {
        (window as unknown as {
            __tpFrameGeom?: () => unknown;
        }).__tpFrameGeom = () => frameGeomRef.current;
    }
    const frameScaleRef = useRef<FrameYScale | null>(null);
    const lastDrawFrameRef = useRef<{
        s: number;
        e: number;
        mn: number;
        mx: number;
        po: number;
    } | null>(null);
    const [priceScale, setPriceScale] = useState(1.0);
    const priceScaleRef = useRef(1.0);
    useEffect(() => { priceScaleRef.current = priceScale; }, [priceScale]);
    const dragRef = useRef<{
        x: number;
        y: number;
        s0: number;
        e0: number;
        po0: number;
        priceRange?: number;
        isPriceAxis?: boolean;
        isTimeAxis?: boolean;
        priceScale0?: number;
        scale0?: FrameYScale | null;
        cy0?: number;
        lockY?: boolean;
        touch?: boolean;
    } | null>(null);
    const touchRef = useRef<{
        lastDist: number | null;
        lastMid?: number;
        lastSep?: {
            dx: number;
            dy: number;
        };
        lastMidY?: number;
    } | null>(null);
    const touchFreeOnRef = useRef(false);
    const touchPriceLockRef = useRef<PriceLock | null>(null);
    const frameRawRangeRef = useRef<{
        lo: number;
        hi: number;
        logScale: boolean;
        invert: boolean;
    } | null>(null);
    const touchFreeRef = useRef<{
        intent: PanIntent;
        auto: boolean;
        lock0: PriceRangeAbs | null;
        yAnchor: number | null;
        yDecision: number;
        pinched: boolean;
        lockStart: PriceRangeAbs | null;
        samples: TouchSample[];
    } | null>(null);
    const touchInertiaRef = useRef<{
        raf: number;
        off?: () => void;
    } | null>(null);
    const touchBlendRafRef = useRef(0);
    const touchReleaseRafRef = useRef(0);
    const lastPlotTapRef = useRef<TapInfo | null>(null);
    useEffect(() => () => {
        const st = touchInertiaRef.current;
        if (st) {
            cancelAnimationFrame(st.raf);
            st.off?.();
        }
        touchInertiaRef.current = null;
        cancelAnimationFrame(touchBlendRafRef.current);
        cancelAnimationFrame(touchReleaseRafRef.current);
    }, []);
    const dropTouchFree = useCallback(() => {
        const st = touchInertiaRef.current;
        if (st) {
            cancelAnimationFrame(st.raf);
            st.off?.();
        }
        touchInertiaRef.current = null;
        touchFreeRef.current = null;
        cancelAnimationFrame(touchBlendRafRef.current);
        cancelAnimationFrame(touchReleaseRafRef.current);
        touchPriceLockRef.current = null;
    }, []);
    const touchNoLiveSnapRef = useRef(false);
    const touchPrefetchAtRef = useRef(0);
    const touchZoomUsedRef = useRef(false);
    const touchTapRef = useRef<{
        down: TapInfo;
        travel: number;
        region: TouchRegion;
    } | null>(null);
    const lastAxisTapRef = useRef<TapInfo | null>(null);
    const animRef = useRef<number>(0);
    const viewRef = useRef<View>({ start: 0, end: 150, priceOffset: 0 });
    const targetViewRef = useRef<View>({ start: 0, end: 150, priceOffset: 0 });
    const smoothAnimRef = useRef<number>(0);
    const lastFrameRef = useRef<number>(0);
    const setView = useCallback((next: View | ((v: View) => View)) => {
        setViewState(prev => {
            const v = typeof next === 'function' ? (next as (p: View) => View)(prev) : next;
            viewRef.current = v;
            targetViewRef.current = v;
            return v;
        });
    }, []);
    const setViewAnimated = useCallback((next: View | ((t: View) => View)) => {
        const t = typeof next === 'function' ? (next as (p: View) => View)(targetViewRef.current) : next;
        targetViewRef.current = t;
    }, []);
    useEffect(() => {
        let alive = true;
        const tick = (now: number) => {
            if (!alive)
                return;
            const prev = lastFrameRef.current || now;
            const dt = Math.min(0.1, (now - prev) / 1000);
            lastFrameRef.current = now;
            const v = viewRef.current;
            const t = targetViewRef.current;
            const ds = t.start - v.start;
            const de = t.end - v.end;
            if (Math.abs(ds) > 0.005 || Math.abs(de) > 0.005 || priceOffsetPending(v.priceOffset, t.priceOffset)) {
                const tau = 0.0668;
                const k = 1 - Math.exp(-dt / tau);
                const snap = (a: number, b: number) => (Math.abs(b - a) < 0.01 ? b : a + (b - a) * k);
                const fg = frameGeomRef.current;
                const nv: View = {
                    start: snap(v.start, t.start),
                    end: snap(v.end, t.end),
                    priceOffset: stepPriceOffset(v.priceOffset, t.priceOffset, k, fg ? fg.maxP - fg.minP : NaN),
                };
                viewRef.current = nv;
                setViewState(nv);
            }
            smoothAnimRef.current = requestAnimationFrame(tick);
        };
        smoothAnimRef.current = requestAnimationFrame(tick);
        return () => { alive = false; cancelAnimationFrame(smoothAnimRef.current); };
    }, []);
    useEffect(() => {
        const id = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(id);
    }, []);
    useEffect(() => {
        if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
            (window as any).__TP_CHART_STORE__ = useChartStore;
        }
    }, []);
    const { candles, liveCandle, chartType, activeIndicators, symbol, timeframe, isLoadingHistory, hasMoreHistory, requestHistoryBefore, oldestAvailableTime, lazyLoadError, clearLazyLoadError, bullColor, bearColor, showGrid, pricePrecision, showCountdown, showLastPriceLine, showBidAsk, showVolume, showStatusOHLCV, showIndicatorValues, verticalCursorLockTime, forceDrawTick, showBacktestMarkers, logScale, percentScale, invertScale, wheelMode, setIndicatorSettingsFor, error, marketSession, chartTimezone, } = useChartStore();
    const wheelModeRef = useRef<'zoom' | 'scroll'>('zoom');
    useEffect(() => { wheelModeRef.current = wheelMode; }, [wheelMode]);
    const backtestTradesRaw = useChartStore(s => s.backtestTrades);
    const backtestTrades = useMemo(() => Array.isArray(backtestTradesRaw)
        ? backtestTradesRaw.filter((t): t is BacktestTrade => t && typeof t === 'object' && Number.isFinite(t.entry_time))
        : [], [backtestTradesRaw]);
    const replayActive = useReplayStore(s => s.active);
    const replayCursorIdx = useReplayStore(s => s.cursorIdx);
    const replaySelecting = useReplayStore(s => s.selectingStart);
    const replayStartTs = useReplayStore(s => s.startTs);
    const replayTouchLineRef = useRef<number | null>(null);
    const replayTouchModeRef = useRef<boolean>(typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none)').matches);
    const replayCutRef = useRef<{
        mode: 'pending' | 'drag';
        timer: number;
        x: number;
        y: number;
    } | null>(null);
    useEffect(() => { if (replaySelecting)
        replayTouchLineRef.current = null; }, [replaySelecting]);
    const navigationTarget = useChartStore(s => s.navigationTarget);
    const clearNavTarget = useChartStore(s => s.clearNavigationTarget);
    const dataWindowOpen = useChartStore(s => s.dataWindowOpen);
    const setHoverData = useChartStore(s => s.setHoverData);
    const isDesktop = useIsDesktop();
    const m2Phone = useMobileV2Store(selectMobileV2On) && !isDesktop;
    const phoneRowViewRef = useRef(m2Phone);
    phoneRowViewRef.current = m2Phone;
    const phoneRowReserveRef = useRef(0);
    const phoneRowPanes = useTradingPreviewStore(selectOrderPanelV2Preview) && m2Phone;
    const frame0212 = frame0212Enabled();
    const axisReserveRef = useRef<AxisReserve>(NO_AXIS_RESERVE);
    const axisLeftRef = useRef<HTMLDivElement>(null);
    const axisRightRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const host = containerRef.current;
        if (!host)
            return;
        const hb = host.getBoundingClientRect();
        const l = axisLeftRef.current?.getBoundingClientRect();
        const r = axisRightRef.current?.getBoundingClientRect();
        axisReserveRef.current = axisReserveFrom(l && l.width > 0 ? l.right - hb.left : null, r && r.width > 0 ? r.left - hb.left : null, host.clientWidth - PRICE_W);
    });
    const lowLegendFolded = useLowLegendFolded();
    const ohlcEndRef = useRef<{
        key: string;
        w: number;
    }>({ key: '', w: -1 });
    const publishOhlcEnd = useCallback((px: number, key: string) => {
        const el = containerRef.current;
        if (!el)
            return;
        const r = ohlcEndRef.current;
        let w = Math.max(0, Math.ceil(px / 8) * 8);
        if (r.key === key && w < r.w)
            w = r.w;
        if (r.key === key && w === r.w)
            return;
        r.key = key;
        r.w = w;
        el.style.setProperty(OHLC_END_VAR, `${w}px`);
    }, []);
    const touchFree = touchFreeGestureOn(m2Phone, useChartTouchFreeStore(selectChartTouchFreeOn), isDesktop);
    touchFreeOnRef.current = touchFree;
    const objectTreeOpen = useChartStore(s => s.objectTreeOpen);
    const drawingSelected = useDrawingStore(s => s.selectedDrawingId !== null);
    const bottomBarEl = useFrameSlots(s => s.bottomBar);
    const crosshairOn = useChartStore(s => s.crosshairMode);
    const crosshairOnRef = useRef(crosshairOn);
    crosshairOnRef.current = crosshairOn;
    const railTvOn = useTvDrawingRail();
    const cursorDot = useDrawingCursorStore(selectCursorDot);
    const cursorDotRef = useRef(false);
    cursorDotRef.current = cursorDot && railTvOn;
    const activePaneBar = useActivePane();
    const paneScaleManual = usePaneScaleManualStore(selectPaneScaleManual(activePaneBar));
    const drawFnRef = useRef<() => void>(() => { });
    const compareOverlays = useChartStore(s => s.compareOverlays);
    const compareRedrawPendingRef = useRef(false);
    const requestCompareRedraw = useCallback(() => {
        if (compareRedrawPendingRef.current)
            return;
        compareRedrawPendingRef.current = true;
        requestAnimationFrame(() => { compareRedrawPendingRef.current = false; drawFnRef.current(); });
    }, []);
    const compareFeeds = useCompareFeeds(compareOverlays, symbol, timeframe, requestCompareRedraw);
    const { palette } = useChartTheme();
    const paletteRef = useRef(palette);
    useEffect(() => {
        paletteRef.current = palette;
        drawFnRef.current();
    }, [palette]);
    const t = useTranslations('common');
    const patternNames = useMemo(() => {
        const fams = [
            'head_shoulders', 'inv_head_shoulders', 'double_top', 'double_bottom',
            'triangle_asc', 'triangle_desc', 'triangle_sym',
            'wedge_rising', 'wedge_falling', 'rectangle',
        ] as const;
        const m: Record<string, string> = {};
        for (const f of fams)
            m[f] = t(`chart.autoPatterns.names.${f}` as Parameters<typeof t>[0]);
        return m;
    }, [t]);
    const patternNamesRef = useRef(patternNames);
    patternNamesRef.current = patternNames;
    const locale = useLocale();
    const canvasTexts = useMemo(() => ({
        loading: t('chart.canvas.loading'),
        historyStart: t('chart.canvas.historyStart'),
        dateLocale: locale === 'es' ? 'es-ES' : 'en-US',
    }), [t, locale]);
    const canvasTextsRef = useRef(canvasTexts);
    canvasTextsRef.current = canvasTexts;
    const patternHitRef = useRef<PatternHitItem[]>([]);
    const patternHoverIdRef = useRef<string | null>(null);
    const [patternTooltip, setPatternTooltip] = useState<PatternTooltipState | null>(null);
    const autoPrecision = useMemo(() => autoQuotePrecisionFor(symbol ?? ''), [symbol]);
    const isCryptoAsset = useMemo(() => assetClassFor(symbol ?? '') === 'crypto', [symbol]);
    const marketClosedLabel = (!marketSession.open && marketSession.nextOpenMs != null)
        ? `${t('chart.marketClosed.label')} · ${t('chart.marketClosed.opensIn', { time: fmtUntilOpen(marketSession.nextOpenMs - nowMs) })}`
        : null;
    const noVolumeLabel = t('chart.noRealVolume');
    const deltaBuyLabel = t('chart.deltaCandlesBuy');
    const deltaSellLabel = t('chart.deltaCandlesSell');
    const { toasts, dismissToast } = useAlertNotifications(symbol ?? 'BTCUSDT');
    const ohlcvCandles = useMemo(() => {
        const isValid = (c: OHLCV | null | undefined): c is OHLCV => !!c &&
            Number.isFinite(c.time) &&
            Number.isFinite(c.open) &&
            Number.isFinite(c.high) &&
            Number.isFinite(c.low) &&
            Number.isFinite(c.close);
        const source = replayActive
            ? selectReplayCandles(Array.isArray(candles) ? candles : [], { active: true, cursorIdx: replayCursorIdx })
            : candles;
        const safeCandles = Array.isArray(source) ? source.filter(isValid) : [];
        if (safeCandles.length > 1 && safeCandles[0].time > safeCandles[safeCandles.length - 1].time) {
            safeCandles.sort((a, b) => a.time - b.time);
        }
        const all = [...safeCandles];
        if (!replayActive && liveCandle && isValid(liveCandle) && all.length > 0) {
            const last = all[all.length - 1];
            if (last.time === liveCandle.time) {
                all[all.length - 1] = liveCandle;
            }
            else if (liveCandle.time > last.time) {
                all.push(liveCandle);
            }
        }
        return all;
    }, [candles, liveCandle, replayActive, replayCursorIdx]);
    const renkoSeries = useMemo(() => {
        if (chartType !== 'renko')
            return null;
        const brick = autoBrickSize(ohlcvCandles);
        return brick > 0 ? renkoBricks(ohlcvCandles, brick) : null;
    }, [chartType, ohlcvCandles]);
    const rawCandles = useMemo(() => chartType === 'heikin_ashi' ? toHeikinAshi(ohlcvCandles)
        : (chartType === 'renko' && renkoSeries && renkoSeries.length > 0) ? renkoSeries
            : ohlcvCandles, [ohlcvCandles, chartType, renkoSeries]);
    const indicatorSource = chartType === 'renko' ? rawCandles : ohlcvCandles;
    const periodCtx = usePeriodContext(symbol, timeframe, indicatorSource);
    const ofCalc = useOrderflowIndicatorCalc(symbol, timeframe, activeIndicators, { from: indicatorSource[0]?.time, to: indicatorSource[indicatorSource.length - 1]?.time });
    const indicatorZonesRef = useRef<Map<string, Record<string, ICTZone[]>>>(new Map());
    const indicatorProfileRef = useRef<Map<string, VolumeProfileData>>(new Map());
    const indicatorSessionProfileRef = useRef<Map<string, VolumeProfileData[]>>(new Map());
    const indicatorPatternsRef = useRef<Map<string, ChartPattern[]>>(new Map());
    const chartData: CDP[] = useMemo(() => {
        if (!Array.isArray(rawCandles) || rawCandles.length === 0) {
            indicatorZonesRef.current = new Map();
            indicatorProfileRef.current = new Map();
            indicatorSessionProfileRef.current = new Map();
            indicatorPatternsRef.current = new Map();
            patternHitRef.current = [];
            return [];
        }
        const safeIndicators = (Array.isArray(activeIndicators) ? activeIndicators : [])
            .filter(ind => indicatorVisibleForSymbol(ind, symbol));
        const result: CDP[] = rawCandles.map(c => ({ ...c }));
        const zonesMap = new Map<string, Record<string, ICTZone[]>>();
        const profileMap = new Map<string, VolumeProfileData>();
        const sessionProfileMap = new Map<string, VolumeProfileData[]>();
        const patternsMap = new Map<string, ChartPattern[]>();
        const baseCalc: typeof calculateIndicator = periodCtx ? (id, c, p) => calculateIndicator(id, c, p, periodCtx) : calculateIndicator;
        const sourceResolver = createSourceResolver(safeIndicators, indicatorSource, ofCalc ? ofCalc(baseCalc) : baseCalc);
        for (const ind of safeIndicators) {
            if (!ind || !ind.visible)
                continue;
            try {
                const r = sourceResolver.result(ind);
                if (!r || typeof r.values !== 'object' || r.values === null)
                    continue;
                publishIndicatorResult(ind.instanceId, r);
                for (const [name, values] of Object.entries(r.values)) {
                    if (!Array.isArray(values))
                        continue;
                    const key = `${ind.instanceId}_${name}`;
                    values.forEach((val, i) => { if (result[i])
                        result[i][key] = val; });
                }
                if (r.zones && typeof r.zones === 'object')
                    zonesMap.set(ind.instanceId, r.zones);
                if (r.profile && Array.isArray(r.profile.bins) && ind.params?.range !== 'visible')
                    profileMap.set(ind.instanceId, r.profile);
                if (Array.isArray(r.profiles) && r.profiles.length > 0)
                    sessionProfileMap.set(ind.instanceId, r.profiles);
                if (Array.isArray(r.patterns) && r.patterns.length > 0)
                    patternsMap.set(ind.instanceId, r.patterns);
            }
            catch (e) {
                console.warn('[TradingProof] indicator calc failed:', ind?.id, e);
            }
        }
        indicatorZonesRef.current = zonesMap;
        indicatorProfileRef.current = profileMap;
        indicatorSessionProfileRef.current = sessionProfileMap;
        indicatorPatternsRef.current = patternsMap;
        return result;
    }, [rawCandles, indicatorSource, activeIndicators, symbol, periodCtx, ofCalc]);
    const vrvpStart = Math.max(0, Math.floor(view.start));
    const vrvpEnd = Math.min(Math.max(0, indicatorSource.length - 1), Math.ceil(view.end));
    useMemo(() => {
        const safe = (Array.isArray(activeIndicators) ? activeIndicators : [])
            .filter(ind => indicatorVisibleForSymbol(ind, symbol));
        for (const ind of safe) {
            if (!ind || !ind.visible || ind.id !== 'volume_profile' || ind.params?.range !== 'visible')
                continue;
            try {
                const r = calculateIndicator('volume_profile', indicatorSource, { ...ind.params, start_idx: vrvpStart, end_idx: vrvpEnd });
                if (r.profile && Array.isArray(r.profile.bins))
                    indicatorProfileRef.current.set(ind.instanceId, r.profile);
            }
            catch (e) {
                console.warn('[TradingProof] VRVP calc failed:', ind?.instanceId, e);
            }
        }
    }, [indicatorSource, activeIndicators, vrvpStart, vrvpEnd, symbol]);
    const chartDataRef = useRef<CDP[]>([]);
    chartDataRef.current = chartData;
    useEffect(() => {
        registerChartVisibleRange(() => computeVisibleRangeMs(chartDataRef.current, viewRef.current, TF_MS[useChartStore.getState().timeframe] ?? 0));
        return () => { clearChartVisibleRange(); };
    }, []);
    useEffect(() => {
        const id = setTimeout(() => { notifyChartViewChange(); }, 500);
        return () => { clearTimeout(id); };
    }, [view.start, view.end]);
    useEffect(() => {
        if (!navigationTarget || !chartData.length)
            return;
        const targetTime = navigationTarget.time;
        let idx = chartData.findIndex(c => c.time >= targetTime);
        if (idx < 0)
            idx = chartData.length - 1;
        setView(v => {
            const window = Math.max(20, v.end - v.start);
            const half = Math.floor(window / 2);
            const start = Math.max(0, idx - half);
            const end = Math.min(chartData.length - 1, start + window);
            return { ...v, start, end };
        });
        clearNavTarget();
    }, [navigationTarget, chartData, setView, clearNavTarget]);
    useEffect(() => onChartViewRequest((req) => {
        const v = resolveViewRequest(req, { candleAreaW: size.w - PRICE_W - rightPadRef.current, total: chartDataRef.current.length, view: targetViewRef.current, clampStart: clampViewStart });
        if (v)
            setViewAnimated({ ...v, priceOffset: targetViewRef.current.priceOffset });
    }), [size.w, setViewAnimated]);
    useEffect(() => {
        const unsub = useChartStore.subscribe((s) => s.candles, (next, prev) => {
            const r = useReplayStore.getState();
            if (!r.active)
                return;
            const idx = reanchorReplayCursor(prev, next, r.cursorIdx, r.startTs);
            if (idx !== null && idx !== r.cursorIdx)
                r.reanchor(idx);
        });
        return unsub;
    }, []);
    const prevReplayActiveRef = useRef(false);
    useEffect(() => {
        const was = prevReplayActiveRef.current;
        prevReplayActiveRef.current = replayActive;
        if (replayActive) {
            const cursor = useReplayStore.getState().cursorIdx;
            setView(v => {
                const range = Math.max(10, v.end - v.start);
                const end = cursor + 1;
                const start = Math.max(0, end - range);
                if (v.start === start && v.end === end)
                    return v;
                return { ...v, start, end };
            });
            setCross(null);
        }
        else if (was) {
            const total = useChartStore.getState().candles.length;
            setView(v => {
                const range = Math.max(10, v.end - v.start);
                const start = Math.max(0, total - range);
                return { ...v, start, end: total };
            });
        }
    }, [replayActive, replayStartTs]);
    const prevReplayCursorRef = useRef<{
        active: boolean;
        cursor: number;
    }>({ active: false, cursor: 0 });
    useEffect(() => {
        const prev = prevReplayCursorRef.current;
        prevReplayCursorRef.current = { active: replayActive, cursor: replayCursorIdx };
        if (!replayActive || !prev.active)
            return;
        const delta = replayCursorIdx - prev.cursor;
        if (delta <= 0)
            return;
        setView(v => {
            if (v.end < (prev.cursor + 1) - 2)
                return v;
            const range = v.end - v.start;
            const end = replayCursorIdx + 1;
            const start = Math.max(0, end - range);
            if (v.start === start && v.end === end)
                return v;
            return { ...v, start, end };
        });
    }, [replayActive, replayCursorIdx]);
    const prevKeyRef = useRef('');
    const dataLoadedRef = useRef(false);
    const viewInitializedRef = useRef(false);
    const prevFirstTimeRef = useRef<number>(0);
    const prevLengthRef = useRef<number>(0);
    useLayoutEffect(() => {
        if (chartData.length === 0)
            return;
        const key = chartResetViewKey(symbol, timeframe, chartType);
        if (prevKeyRef.current !== key) {
            prevKeyRef.current = key;
            dataLoadedRef.current = false;
            viewInitializedRef.current = false;
            prevFirstTimeRef.current = 0;
            prevLengthRef.current = 0;
        }
        if (!dataLoadedRef.current) {
            if (size.w === 0)
                return;
            dataLoadedRef.current = true;
            prevFirstTimeRef.current = chartData[0]?.time ?? 0;
            prevLengthRef.current = chartData.length;
            const caw = size.w - PRICE_W - rightPadRef.current;
            const initialRange = Math.min(200, Math.max(20, Math.floor(caw / 9)));
            const end = chartData.length;
            const start = Math.max(0, end - initialRange);
            setView({ start, end, priceOffset: 0 });
            setCross(null);
        }
        else {
            const firstTime = chartData[0]?.time ?? 0;
            if (firstTime < prevFirstTimeRef.current) {
                const delta = chartData.length - prevLengthRef.current;
                if (delta > 0) {
                    setView(v => {
                        const newStart = v.start + delta;
                        const newEnd = v.end + delta;
                        if (v.start === newStart && v.end === newEnd)
                            return v;
                        return { ...v, start: newStart, end: newEnd };
                    });
                    const d = dragRef.current;
                    if (d) {
                        d.s0 += delta;
                        d.e0 += delta;
                    }
                }
            }
            prevFirstTimeRef.current = firstTime;
            prevLengthRef.current = chartData.length;
        }
    }, [symbol, timeframe, chartType, chartData.length, size.w]);
    useEffect(() => {
        if (dataLoadedRef.current && view.start > 5) {
            viewInitializedRef.current = true;
        }
    }, [view.start]);
    const lazyLoadDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        const threshold = Math.max(50, Math.floor(candles.length * 0.05));
        if (!viewInitializedRef.current ||
            candles.length === 0 ||
            view.start < 1 ||
            view.start > threshold ||
            !hasMoreHistory ||
            isLoadingHistory) {
            return;
        }
        const oldestTime = candles[0].time;
        if (lazyLoadDebounceRef.current) {
            clearTimeout(lazyLoadDebounceRef.current);
        }
        lazyLoadDebounceRef.current = setTimeout(() => {
            const store = useChartStore.getState();
            if (!store.hasMoreHistory || store.isLoadingHistory)
                return;
            const currentOldest = store.candles[0]?.time;
            if (!currentOldest)
                return;
            DEV && console.log('[LAZY] Triggering:', { before: currentOldest, viewStart: view.start, threshold });
            requestHistoryBefore(currentOldest);
        }, 500);
        return () => {
            if (lazyLoadDebounceRef.current) {
                clearTimeout(lazyLoadDebounceRef.current);
            }
        };
    }, [view.start, candles.length, hasMoreHistory, isLoadingHistory, requestHistoryBefore]);
    const safeActiveIndicators = useMemo(() => (Array.isArray(activeIndicators) ? activeIndicators : [])
        .filter(ind => indicatorVisibleForSymbol(ind, symbol)), [activeIndicators, symbol]);
    const overlayIndicators = useMemo(() => safeActiveIndicators.filter(i => i && i.visible && (i.pane === 0 || i.pane === undefined)), [safeActiveIndicators]);
    const indicatorsByPane = useMemo(() => {
        const map = new Map<number, ActiveIndicator[]>();
        for (const ind of safeActiveIndicators) {
            if (!ind || !ind.visible || ind.pane === undefined || ind.pane <= 0)
                continue;
            const arr = map.get(ind.pane);
            if (arr)
                arr.push(ind);
            else
                map.set(ind.pane, [ind]);
        }
        return map;
    }, [safeActiveIndicators]);
    const indicatorKeysByInstance = useMemo(() => {
        const map = new Map<string, string[]>();
        if (chartData.length === 0)
            return map;
        const sampleKeys = Object.keys(chartData[0]);
        for (const ind of safeActiveIndicators) {
            if (!ind || !ind.visible)
                continue;
            const prefix = `${ind.instanceId}_`;
            let keys = sampleKeys.filter(k => k.startsWith(prefix));
            if (ind.id === 'bb') {
                keys = keys.filter(k => k.endsWith('_upper') || k.endsWith('_middle') || k.endsWith('_lower'));
            }
            map.set(ind.instanceId, keys);
        }
        return map;
    }, [safeActiveIndicators, chartData]);
    const indicatorLabels = useMemo(() => {
        const map = new Map<string, string>();
        for (const ind of safeActiveIndicators) {
            if (ind)
                map.set(ind.instanceId, nestedIndicatorLabel(ind, safeActiveIndicators));
        }
        return map;
    }, [safeActiveIndicators]);
    useEffect(() => {
        if (!dataWindowOpen)
            return;
        const cd = chartData;
        if (!cd.length) {
            setHoverData(null);
            return;
        }
        const absCi = (cross && cross.ci != null)
            ? Math.max(0, Math.min(cd.length - 1, cross.ci))
            : cd.length - 1;
        const d = cd[absCi];
        if (!d) {
            setHoverData(null);
            return;
        }
        const prev = absCi > 0 ? cd[absCi - 1] : undefined;
        const changeAbs = prev ? d.close - prev.close : 0;
        const changePct = (prev && prev.close) ? (changeAbs / prev.close) * 100 : 0;
        const indicators: {
            label: string;
            value: string;
            color?: string;
        }[] = [];
        for (const ind of safeActiveIndicators) {
            if (!ind || !ind.visible)
                continue;
            const keys = indicatorKeysByInstance.get(ind.instanceId) ?? [];
            if (keys.length === 0)
                continue;
            const multi = keys.length > 1;
            const period = ind.params?.period;
            const base = (indicatorLabels.get(ind.instanceId) ?? ind.id.toUpperCase()) + (typeof period === 'number' ? ` ${period}` : '');
            const pfx = `${ind.instanceId}_`;
            for (const k of keys) {
                const v = d[k];
                if (v == null || !Number.isFinite(v as number))
                    continue;
                const suffix = k.startsWith(pfx) ? k.slice(pfx.length) : k;
                const same = suffix.toLowerCase() === ind.id.toLowerCase();
                const label = (multi && !same) ? `${base} ${suffix}` : base;
                indicators.push({ label, value: fmt(v as number), color: ind.color });
            }
        }
        indicators.push(...collectLayerHoverRows(absCi));
        const rect = containerRef.current?.getBoundingClientRect();
        const hasCursor = !!(rect && cross);
        setHoverData({
            time: d.time,
            open: d.open, high: d.high, low: d.low, close: d.close,
            volume: d.volume,
            changeAbs, changePct,
            bull: d.close >= d.open,
            indicators,
            cursorX: hasCursor ? rect!.left + cross!.cx : null,
            cursorY: hasCursor ? rect!.top + cross!.cy : null,
        });
    }, [cross, chartData, safeActiveIndicators, indicatorKeysByInstance, indicatorLabels, dataWindowOpen, setHoverData]);
    const getLayout = useCallback((W: number, H: number) => {
        const chartW = W - PRICE_W;
        const subPanes = [...new Set(safeActiveIndicators.filter(i => i && i.visible && i.pane !== undefined && i.pane > 0).map(i => i.pane!))].sort();
        const numSubs = subPanes.length;
        const subH = W < 768 ? 58 : SUB_H;
        const subTotal = numSubs * subH;
        const vH = showVolume ? VOL_H : 0;
        const rowPad = bottomPanePadPx(phoneRowPanes, vH, numSubs);
        const mainH = Math.max(MIN_MAIN, H - TIME_H - vH - subTotal - rowPad);
        const volY = mainH;
        const subStartY = mainH + vH;
        const timeY = subStartY + subTotal + rowPad;
        return { chartW, mainH, volH: vH, subH, volY, subPanes, numSubs, subTotal, subStartY, timeY, rowPad };
    }, [safeActiveIndicators, showVolume, phoneRowPanes]);
    const draw = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const { w: W, h: H } = size;
        if (W < 10 || H < 10)
            return;
        const dpr = window.devicePixelRatio || 1;
        if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
            canvas.width = W * dpr;
            canvas.height = H * dpr;
            canvas.style.width = W + 'px';
            canvas.style.height = H + 'px';
        }
        const ctx = canvas.getContext('2d')!;
        ctx.save();
        ctx.scale(dpr, dpr);
        const P = paletteRef.current;
        const BULL = bullColor || P.candleBull;
        const BEAR = bearColor || P.candleBear;
        const GRID = showGrid ? P.gridLine : P.transparent;
        const fmt = (n: number, dec?: number): string => {
            if (dec !== undefined)
                return n.toFixed(dec);
            return fmtChartPrice(n, pricePrecision, autoPrecision);
        };
        const { chartW, mainH, volH, subH, volY, subPanes, subStartY, timeY, rowPad } = getLayout(W, H);
        ctx.fillStyle = P.bg;
        ctx.fillRect(0, 0, W, H);
        if (chartData.length < 2) {
            const skelChartW = W - PRICE_W;
            const skelArea = skelChartW - rightPadBaseRef.current;
            const skelMainH = H - TIME_H - (showVolume ? VOL_H : 0);
            const SKEL_N = 60;
            const slot = skelArea / SKEL_N;
            const candleWidth = Math.max(3, Math.floor(slot * 0.72));
            const pulse = 0.18 + 0.14 * (0.5 + 0.5 * Math.sin((nowMs / 1600) * Math.PI * 2));
            ctx.save();
            ctx.strokeStyle = `rgba(${P.skeletonRgb},${pulse * 0.5})`;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 4]);
            const midY = skelMainH / 2;
            ctx.beginPath();
            ctx.moveTo(0, midY);
            ctx.lineTo(skelChartW, midY);
            ctx.stroke();
            ctx.setLineDash([]);
            for (let i = 0; i < SKEL_N; i++) {
                const x = i * slot + slot / 2;
                const wave = Math.sin(i * 0.22) * skelMainH * 0.18;
                const cy = midY + wave;
                const bodyH = (10 + (i % 4) * 6);
                const wickH = bodyH + 8 + (i % 3) * 4;
                ctx.fillStyle = `rgba(${P.skeletonRgb},${pulse})`;
                ctx.fillRect(x - 0.5, cy - wickH / 2, 1, wickH);
                ctx.fillRect(x - candleWidth / 2, cy - bodyH / 2, candleWidth, bodyH);
            }
            ctx.fillStyle = `rgba(${P.skeletonTextRgb},${0.4 + pulse})`;
            ctx.font = '10px monospace';
            ctx.textAlign = 'right';
            const loadingLabel = symbol ? (openSymbolLabel(symbol) ?? symbol) : '';
            ctx.fillText(`${canvasTextsRef.current.loading} ${loadingLabel} ${timeframe}...`, skelChartW - 8, skelMainH - 12);
            ctx.restore();
            ctx.restore();
            return;
        }
        const zoneLive = chartLiveSnapZone(view.end - view.start);
        const sFloat = Math.max(0, Math.min(view.start, chartData.length - zoneLive));
        const eFloat = Math.max(sFloat + zoneLive, Math.min(view.end, chartData.length));
        if (touchNoLiveSnapRef.current && !dragRef.current && !touchRef.current && !touchInertiaRef.current
            && Math.abs(targetViewRef.current.end - view.end) < 0.01 && Math.abs(targetViewRef.current.start - view.start) < 0.01) {
            touchNoLiveSnapRef.current = false;
        }
        const liveSnap = !touchNoLiveSnapRef.current;
        const eAdj = view.end > chartData.length
            ? Math.min(view.end, chartData.length + futurePadFor(view.end - view.start))
            : (liveSnap && view.end >= chartData.length - zoneLive ? chartData.length : eFloat);
        const S = Math.max(0, Math.floor(sFloat));
        const E = Math.min(chartData.length, Math.ceil(eAdj));
        const candleAreaW = chartW - rightPadRef.current;
        const vis = chartData.slice(S, E);
        const N = vis.length;
        if (N < 1) {
            ctx.restore();
            return;
        }
        const Nview = Math.max(1, eAdj - sFloat);
        const spacing = candleAreaW / Nview;
        const subFrac = sFloat - S;
        const candleW = Math.max(spacing < CHART_MIN_SLOT ? 1 : 3, Math.floor(spacing * 0.72));
        const wickW = spacing < 8 ? 0.5 : 1;
        const xOf = (i: number) => (i - subFrac) * spacing + spacing / 2;
        const slotsTotal = Math.max(N, Math.ceil(eAdj) - S);
        const tfMsAxis = TF_MS[timeframe] || 3600000;
        const tsAt = (i: number) => i < N ? vis[i].time : vis[N - 1].time + (i - (N - 1)) * tfMsAxis;
        let minP = Infinity, maxP = -Infinity;
        for (const d of vis) {
            if (d.low < minP)
                minP = d.low;
            if (d.high > maxP)
                maxP = d.high;
        }
        const cmpLines: {
            color: string;
            line: RebasedOverlay;
        }[] = [];
        let cmpMainCloses: number[] | null = null;
        const cmpMgr = compareFeeds.current;
        if (cmpMgr && compareOverlays.length > 0 && chartTypeSupportsCompare(chartType)) {
            const mainSym = (symbol ?? '').toLowerCase();
            const realCloses: number[] = new Array(N);
            cmpMainCloses = realCloses;
            for (let i = 0; i < N; i++) {
                const c = chartType === 'heikin_ashi' ? ohlcvCandles[S + i]?.close : vis[i].close;
                realCloses[i] = typeof c === 'number' ? c : NaN;
            }
            const cmpIv = (t: number) => tfIntervalMsAt(timeframe, t) || tfMsAxis;
            const lastT = chartData.length > 0 ? chartData[chartData.length - 1].time : NaN;
            const cmpPresent = replayActive && Number.isFinite(lastT) ? lastT + cmpIv(lastT) : undefined;
            for (const o of compareOverlays) {
                if (!o.visible || o.symbol === mainSym)
                    continue;
                const snap = cmpMgr.snapshots.get(o.symbol);
                if (!snap)
                    continue;
                const series = overlaySeriesOf(snap);
                if (series.length === 0)
                    continue;
                const cmpDateTf = compareDateAlignTfFor(timeframe, getChartDayGrid(), o.symbol);
                const line = rebaseOverlay(realCloses, alignOverlayCloses(chartData, S, E, series, cmpIv, cmpPresent, cmpDateTf));
                if (line.baseIdx >= 0)
                    cmpLines.push({ color: o.color, line });
            }
            const cmpRange = rebasedRange(cmpLines.map(l => l.line));
            if (cmpRange) {
                if (cmpRange.min < minP)
                    minP = cmpRange.min;
                if (cmpRange.max > maxP)
                    maxP = cmpRange.max;
            }
        }
        const overlays = overlayIndicators;
        frameRawRangeRef.current = { lo: minP, hi: maxP, logScale, invert: invertScale };
        const frameRange = framePriceRange(minP, maxP, priceScale, view.priceOffset, logScale);
        minP = frameRange.minP;
        maxP = frameRange.maxP;
        const rowReservePx = phoneRowViewRef.current && volH === 0 && subPanes.length === 0 && orderPanelV2Active() ? PHONE_ROW_RESERVE_PX : 0;
        phoneRowReserveRef.current = rowReservePx;
        const autoRange = rowReservePx > 0 ? reserveBottomPx(frameRange, mainH, rowReservePx, logScale, invertScale) : frameRange;
        if (autoRange !== frameRange) {
            minP = autoRange.minP;
            maxP = autoRange.maxP;
        }
        if (touchPriceLockRef.current) {
            const lk = priceLockFrame(touchPriceLockRef.current, autoRange, priceScale, view.priceOffset, performance.now());
            if (lk.done)
                touchPriceLockRef.current = null;
            minP = lk.range.minP;
            maxP = lk.range.maxP;
        }
        const rangeP = maxP - minP;
        const canUseLog = logScale && minP > 0;
        const logMin = canUseLog ? Math.log10(Math.max(minP, LOG_PRICE_FLOOR)) : 0;
        const logMax = canUseLog ? Math.log10(Math.max(maxP, LOG_PRICE_FLOOR)) : 0;
        const logRange = canUseLog ? (logMax - logMin) : 1;
        const pToY = (p: number): number => {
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
        setPriceRange(prev => (prev.min === minP && prev.max === maxP) ? prev : { min: minP, max: maxP });
        frameGeomRef.current = { S, spacing, subFrac, minP, maxP, mainH };
        frameScaleRef.current = { pToY, yToP, log: canUseLog };
        setXView(prev => (prev.sFloat === sFloat && prev.eAdj === eAdj) ? prev : { sFloat, eAdj });
        {
            const fs = drawingsFrameSync.current;
            if (fs) {
                const lf = lastDrawFrameRef.current;
                const po = view.priceOffset;
                if (!lf || lf.s !== sFloat || lf.e !== eAdj || lf.mn !== minP || lf.mx !== maxP || lf.po !== po) {
                    lastDrawFrameRef.current = { s: sFloat, e: eAdj, mn: minP, mx: maxP, po };
                    fs({ sFloat, eAdj, minP, maxP, priceOffset: po });
                }
            }
        }
        let maxVol = 0;
        for (const d of vis)
            if (d.volume > maxVol)
                maxVol = d.volume;
        const vToY = (v: number) => volY + volH - (v / (maxVol || 1)) * volH * 0.9;
        const pctBase0 = (percentScale && !canUseLog) ? percentBaseClose(vis, subFrac) : null;
        const pctTicks0 = pctBase0 !== null ? percentTicks(minP, maxP, pctBase0, 6) : [];
        const pctBase = pctTicks0.length > 0 ? pctBase0 : null;
        const pctTicks = pctBase !== null ? pctTicks0 : null;
        const axisLabel = (p: number): string => axisPriceText(p, pctBase, fmt);
        setAxisPctBase(prev => (prev === pctBase ? prev : pctBase));
        const axisMoveQ: Array<{
            key: string;
            y: number;
            h: number;
            paint: () => void;
        }> | null = orderPanelV2Active() && axisLabelsRef.current ? [] : null;
        ctx.strokeStyle = GRID;
        ctx.lineWidth = 1;
        if (canUseLog) {
            const startExp = Math.floor(logMin);
            const endExp = Math.ceil(logMax);
            for (let exp = startExp; exp <= endExp; exp++) {
                for (const mult of [1, 2, 5]) {
                    const p = mult * Math.pow(10, exp);
                    if (p <= minP || p >= maxP)
                        continue;
                    const y = pToY(p);
                    if (y < 0 || y > mainH)
                        continue;
                    ctx.strokeStyle = mult === 1 ? P.gridLineEmphasis : GRID;
                    ctx.lineWidth = mult === 1 ? 1 : 0.5;
                    ctx.beginPath();
                    ctx.moveTo(0, y);
                    ctx.lineTo(chartW, y);
                    ctx.stroke();
                }
            }
        }
        else if (pctTicks) {
            ctx.strokeStyle = GRID;
            ctx.lineWidth = 1;
            for (const tk of pctTicks) {
                const y = pToY(tk.price);
                if (y < 0 || y > mainH)
                    continue;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(chartW, y);
                ctx.stroke();
            }
        }
        else {
            const priceStep = niceStep(rangeP, 6);
            const firstP = Math.ceil(minP / priceStep) * priceStep;
            ctx.strokeStyle = GRID;
            ctx.lineWidth = 1;
            for (let p = firstP; p < maxP; p += priceStep) {
                const y = pToY(p);
                if (y < 0 || y > mainH)
                    continue;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(chartW, y);
                ctx.stroke();
            }
        }
        const tickEvery = Math.max(1, Math.ceil(N / 8));
        for (let i = 0; i < slotsTotal; i += tickEvery) {
            const x = xOf(i);
            ctx.strokeStyle = GRID;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, timeY);
            ctx.stroke();
        }
        if (!hasMoreHistory && S === 0 && chartData.length > 0) {
            const hx = xOf(0);
            ctx.save();
            ctx.strokeStyle = P.historyStartLine;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(hx, 0);
            ctx.lineTo(hx, timeY);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }
        const frameSnap: ChartFrame = {
            sFloat, eAdj, S, N, spacing, subFrac, minP, maxP, priceOffset: view.priceOffset, logScale, invertScale,
            layout: { W, H, chartW, candleAreaW, mainH, volY, volH, subStartY, subH, subPanes, timeY, PRICE_W, RIGHT_PAD: rightPadBaseRef.current,
                rightStrip: { x: chartW - rightStrip.w, w: rightStrip.w, cols: rightStrip.cols, colW: rightStrip.colW }, subScales: subScalesRef.current },
            tfMs: tfMsAxis, nowMs, cross, replayActive, candles: chartData, maxVol,
            indicatorProfiles: indicatorProfileRef.current, indicatorSessionProfiles: indicatorSessionProfileRef.current,
        };
        const ofPainter = getCoreCandlePainter();
        const ofBackdrop = getCoreBackdrop();
        const ofArgs: CoreCandleArgs | null = ofPainter === null && ofBackdrop === null ? null : {
            ctx, frame: frameSnap, pToY, yToP, palette: P, bull: BULL, bear: BEAR, dpr, symbol, timeframe, chartType,
        };
        if (ofBackdrop !== null && ofArgs !== null)
            runCoreBackdrop(ofBackdrop, ofArgs);
        if (ofPainter !== null && ofArgs !== null && runCoreCandles(ofPainter, ofArgs)) {
        }
        else if (chartType === 'line' || chartType === 'area') {
            ctx.beginPath();
            let first = true;
            for (let i = 0; i < N; i++) {
                const x = xOf(i), y = pToY(vis[i].close);
                if (first) {
                    ctx.moveTo(x, y);
                    first = false;
                }
                else
                    ctx.lineTo(x, y);
            }
            ctx.strokeStyle = P.accentBlue;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            if (chartType === 'area') {
                ctx.lineTo(xOf(N - 1), mainH);
                ctx.lineTo(xOf(0), mainH);
                ctx.closePath();
                const g = ctx.createLinearGradient(0, 0, 0, mainH);
                g.addColorStop(0, P.areaFillTop);
                g.addColorStop(1, P.areaFillBottom);
                ctx.fillStyle = g;
                ctx.fill();
            }
        }
        else if (chartType === 'baseline') {
            const closes: number[] = new Array(N);
            for (let i = 0; i < N; i++)
                closes[i] = vis[i].close;
            const level = baselineLevel(minP, maxP);
            const yBase = pToY(level);
            const segs = splitSegments(closes, level);
            for (const seg of segs) {
                const col = seg.above ? BULL : BEAR;
                const pts = seg.points;
                if (pts.length > 1 && Number.isFinite(yBase)) {
                    ctx.beginPath();
                    ctx.moveTo(xOf(pts[0].x), yBase);
                    for (const p of pts)
                        ctx.lineTo(xOf(p.x), pToY(p.v));
                    ctx.lineTo(xOf(pts[pts.length - 1].x), yBase);
                    ctx.closePath();
                    ctx.save();
                    ctx.globalAlpha = 0.14;
                    ctx.fillStyle = col;
                    ctx.fill();
                    ctx.restore();
                }
                ctx.beginPath();
                for (let k = 0; k < pts.length; k++) {
                    const x = xOf(pts[k].x), y = pToY(pts[k].v);
                    if (k === 0)
                        ctx.moveTo(x, y);
                    else
                        ctx.lineTo(x, y);
                }
                ctx.strokeStyle = col;
                ctx.lineWidth = 1.5;
                ctx.stroke();
            }
            if (Number.isFinite(yBase)) {
                ctx.save();
                ctx.strokeStyle = P.gridLineEmphasis;
                ctx.lineWidth = 1;
                ctx.setLineDash([4, 4]);
                ctx.beginPath();
                ctx.moveTo(0, yBase);
                ctx.lineTo(candleAreaW, yBase);
                ctx.stroke();
                ctx.restore();
            }
        }
        else if (chartType === 'bars') {
            const tick = Math.max(2, Math.round(candleW / 2));
            const lw = Math.max(1, wickW);
            for (let i = 0; i < N; i++) {
                const d = vis[i], x = xOf(i), col = (d.close >= d.open) ? BULL : BEAR;
                const yO = pToY(d.open), yC = pToY(d.close);
                ctx.strokeStyle = col;
                ctx.lineWidth = lw;
                ctx.beginPath();
                ctx.moveTo(x, pToY(d.high));
                ctx.lineTo(x, pToY(d.low));
                ctx.moveTo(x - tick, yO);
                ctx.lineTo(x, yO);
                ctx.moveTo(x, yC);
                ctx.lineTo(x + tick, yC);
                ctx.stroke();
            }
        }
        else if (chartType === 'hollow') {
            for (let i = 0; i < N; i++) {
                const d = vis[i], x = xOf(i);
                const prev = chartData[S + i - 1];
                const cls = classifyHollow(d.open, d.close, prev ? prev.close : null);
                const col = cls.up ? BULL : BEAR;
                const yA = pToY(Math.max(d.open, d.close)), yB2 = pToY(Math.min(d.open, d.close));
                const yT = Math.min(yA, yB2);
                const bodyH = Math.max(2, Math.abs(yB2 - yA));
                ctx.strokeStyle = col;
                ctx.lineWidth = wickW;
                if (cls.hollow) {
                    const yHi = pToY(d.high), yLo = pToY(d.low);
                    ctx.beginPath();
                    if (Math.min(yHi, yLo) < yT) {
                        ctx.moveTo(x, Math.min(yHi, yLo));
                        ctx.lineTo(x, yT);
                    }
                    if (Math.max(yHi, yLo) > yT + bodyH) {
                        ctx.moveTo(x, yT + bodyH);
                        ctx.lineTo(x, Math.max(yHi, yLo));
                    }
                    ctx.stroke();
                    ctx.lineWidth = Math.max(1, wickW);
                    ctx.strokeRect(x - candleW / 2 + 0.5, yT + 0.5, Math.max(1, candleW - 1), Math.max(1, bodyH - 1));
                }
                else {
                    ctx.beginPath();
                    ctx.moveTo(x, pToY(d.high));
                    ctx.lineTo(x, pToY(d.low));
                    ctx.stroke();
                    ctx.fillStyle = col;
                    ctx.fillRect(x - candleW / 2, yT, candleW, bodyH);
                }
            }
        }
        else if (chartType === 'footprint') {
        }
        else {
            for (let i = 0; i < N; i++) {
                const d = vis[i], x = xOf(i), bull = d.close >= d.open, col = bull ? BULL : BEAR;
                ctx.strokeStyle = col;
                ctx.lineWidth = wickW;
                ctx.beginPath();
                ctx.moveTo(x, pToY(d.high));
                ctx.lineTo(x, pToY(d.low));
                ctx.stroke();
                const yT = pToY(Math.max(d.open, d.close)), yB = pToY(Math.min(d.open, d.close));
                const bodyH = Math.max(2, yB - yT);
                ctx.fillStyle = col;
                ctx.fillRect(x - candleW / 2, yT, candleW, bodyH);
            }
        }
        if (ofPainter !== null && ofArgs !== null)
            runCoreAfterCandles(ofPainter, ofArgs);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, chartW, mainH);
        ctx.clip();
        overlays.forEach((ind, idx) => {
            if (ind.id.startsWith('pat_') || ind.id === 'auto_patterns')
                return;
            const color = ind.color || P.seriesColors[idx % P.seriesColors.length];
            const keys = indicatorKeysByInstance.get(ind.instanceId) ?? [];
            const rmeta = INDICATOR_BY_ID[ind.id]?.render;
            const prefix = `${ind.instanceId}_`;
            const opacityOf = (key: string): number | undefined => seriesOpacityOverride(ind.outputOpacity, key);
            const withAlpha = (ov: number | undefined, paint: () => void) => {
                if (ov === undefined) {
                    paint();
                    return;
                }
                const ga = ctx.globalAlpha;
                ctx.globalAlpha = ga * ov;
                try {
                    paint();
                }
                finally {
                    ctx.globalAlpha = ga;
                }
            };
            const shiftFor = (suffix: string): number => {
                const sh = rmeta?.shift?.[suffix];
                if (sh == null)
                    return 0;
                if (typeof sh === 'number')
                    return Math.round(sh);
                const raw = ind.params?.[sh.param];
                const v = typeof raw === 'number' ? raw : Number(raw ?? 0);
                return Math.round(sh.negate ? -v : v) || 0;
            };
            const rgba = (hex: string, a: number) => {
                const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
                return `rgba(${r},${g},${b},${a})`;
            };
            const drawShiftedLine = (key: string, sh: number, stroke: string, width: number, dash?: number[]) => {
                const g0 = Math.max(0, S - sh - 1);
                const g1 = Math.min(chartData.length, E - sh + 1);
                ctx.beginPath();
                let started = false;
                for (let g = g0; g < g1; g++) {
                    const val = chartData[g][key];
                    if (val == null || !isFinite(val as number)) {
                        started = false;
                        continue;
                    }
                    const x = xOf(g - S + sh), y = pToY(val as number);
                    if (!started) {
                        ctx.moveTo(x, y);
                        started = true;
                    }
                    else
                        ctx.lineTo(x, y);
                }
                ctx.strokeStyle = stroke;
                ctx.lineWidth = width;
                if (dash)
                    ctx.setLineDash(dash);
                ctx.stroke();
                ctx.setLineDash([]);
            };
            rmeta?.bands?.forEach(b => {
                if (ind.hiddenOutputs?.includes(b.upper) || ind.hiddenOutputs?.includes(b.lower))
                    return;
                const uKey = prefix + b.upper, lKey = prefix + b.lower;
                const sh = shiftFor(b.upper);
                const fillOv = opacityOf(fillOpacityKey(b.upper, b.lower));
                if (fillOv === 0)
                    return;
                const alpha = fillOv ?? (b.alpha ?? 0.08);
                const g0 = Math.max(0, S - sh - 1);
                const g1 = Math.min(chartData.length, E - sh + 1);
                let seg: Array<{
                    x: number;
                    yu: number;
                    yl: number;
                }> = [];
                let segBull: boolean | null = null;
                const flush = () => {
                    if (seg.length > 1) {
                        ctx.beginPath();
                        ctx.moveTo(seg[0].x, seg[0].yu);
                        for (let k = 1; k < seg.length; k++)
                            ctx.lineTo(seg[k].x, seg[k].yu);
                        for (let k = seg.length - 1; k >= 0; k--)
                            ctx.lineTo(seg[k].x, seg[k].yl);
                        ctx.closePath();
                        const c = (b.bullColor && b.bearColor)
                            ? (segBull ? b.bullColor : b.bearColor)
                            : color;
                        ctx.fillStyle = c.startsWith('#') ? rgba(c, alpha) : c;
                        if (fillOv !== undefined && !c.startsWith('#'))
                            withAlpha(fillOv, () => ctx.fill());
                        else
                            ctx.fill();
                    }
                    seg = [];
                };
                for (let g = g0; g < g1; g++) {
                    const u = chartData[g][uKey], l = chartData[g][lKey];
                    if (u == null || l == null || !isFinite(u as number) || !isFinite(l as number)) {
                        flush();
                        segBull = null;
                        continue;
                    }
                    const bull = (u as number) >= (l as number);
                    if (segBull !== null && bull !== segBull) {
                        const x = xOf(g - S + sh), yu = pToY(u as number), yl = pToY(l as number);
                        seg.push({ x, yu, yl });
                        flush();
                        seg.push({ x, yu, yl });
                    }
                    else {
                        seg.push({ x: xOf(g - S + sh), yu: pToY(u as number), yl: pToY(l as number) });
                    }
                    segBull = bull;
                }
                flush();
            });
            const directionalKeys = new Set((rmeta?.directional ?? []).flatMap(d => [prefix + d.key, prefix + d.dirKey]));
            keys.forEach(key => {
                const suffix = key.startsWith(prefix) ? key.slice(prefix.length) : key;
                const st = rmeta?.series?.[suffix];
                if (st?.hidden || directionalKeys.has(key))
                    return;
                if (ind.hiddenOutputs?.includes(suffix))
                    return;
                if ((indicatorProfileRef.current.has(ind.instanceId) || indicatorSessionProfileRef.current.has(ind.instanceId)) && (suffix === 'poc' || suffix === 'vah' || suffix === 'val'))
                    return;
                const baseColor = rmeta?.seriesColors?.[suffix] ?? color;
                const isMid = key.endsWith('_middle'), isBand = !rmeta && ind.id === 'bb' && !isMid;
                const userScale = (ind.lineWidth ?? 1.5) / 1.5;
                const width = (st?.width ?? (isMid ? 1 : isBand ? 0.8 : 1.5)) * userScale;
                const dash = st?.dash ?? (isBand ? [4, 3] : undefined);
                const ov = opacityOf(suffix);
                if (ov === 0)
                    return;
                const stroke = ov !== undefined
                    ? baseColor
                    : st?.alpha != null && baseColor.startsWith('#')
                        ? rgba(baseColor, st.alpha)
                        : (isBand ? `${baseColor}88` : baseColor);
                withAlpha(ov, () => {
                    if (rmeta?.dots?.includes(suffix)) {
                        ctx.fillStyle = stroke;
                        for (let i = 0; i < N; i++) {
                            const val = vis[i][key];
                            if (val == null || !isFinite(val))
                                continue;
                            ctx.beginPath();
                            ctx.arc(xOf(i), pToY(val), Math.min(2.5, spacing * 0.18 + 1), 0, Math.PI * 2);
                            ctx.fill();
                        }
                        return;
                    }
                    const sh = shiftFor(suffix);
                    if (sh !== 0) {
                        drawShiftedLine(key, sh, stroke, width, dash);
                        return;
                    }
                    ctx.beginPath();
                    let started = false;
                    for (let i = 0; i < N; i++) {
                        const val = vis[i][key];
                        if (val == null || !isFinite(val)) {
                            started = false;
                            continue;
                        }
                        const x = xOf(i), y = pToY(val);
                        if (!started) {
                            ctx.moveTo(x, y);
                            started = true;
                        }
                        else
                            ctx.lineTo(x, y);
                    }
                    ctx.strokeStyle = stroke;
                    ctx.lineWidth = width;
                    if (dash)
                        ctx.setLineDash(dash);
                    ctx.stroke();
                    ctx.setLineDash([]);
                });
            });
            rmeta?.directional?.forEach(dcfg => {
                const vKey = prefix + dcfg.key, dKey = prefix + dcfg.dirKey;
                const upC = dcfg.upColor ?? '#3FB950', dnC = dcfg.downColor ?? '#F85149';
                const dirOv = opacityOf(dcfg.key);
                if (dirOv === 0)
                    return;
                withAlpha(dirOv, () => {
                    let started = false, curDir: number | null = null;
                    ctx.lineWidth = 1.5;
                    for (let i = 0; i < N; i++) {
                        const val = vis[i][vKey], dir = vis[i][dKey] as number | null;
                        if (val == null || !isFinite(val as number) || dir == null) {
                            if (started)
                                ctx.stroke();
                            started = false;
                            curDir = null;
                            continue;
                        }
                        const x = xOf(i), y = pToY(val as number);
                        if (!started || dir !== curDir) {
                            if (started) {
                                ctx.lineTo(x, y);
                                ctx.stroke();
                            }
                            ctx.beginPath();
                            ctx.moveTo(x, y);
                            ctx.strokeStyle = dir >= 0 ? upC : dnC;
                            started = true;
                            if (dcfg.flipMarkers && curDir !== null && dir !== curDir) {
                                ctx.fillStyle = dir >= 0 ? upC : dnC;
                                ctx.beginPath();
                                if (dir >= 0) {
                                    ctx.moveTo(x, y + 12);
                                    ctx.lineTo(x - 4, y + 19);
                                    ctx.lineTo(x + 4, y + 19);
                                }
                                else {
                                    ctx.moveTo(x, y - 12);
                                    ctx.lineTo(x - 4, y - 19);
                                    ctx.lineTo(x + 4, y - 19);
                                }
                                ctx.closePath();
                                ctx.fill();
                                ctx.beginPath();
                                ctx.moveTo(x, y);
                                ctx.strokeStyle = dir >= 0 ? upC : dnC;
                            }
                        }
                        else {
                            ctx.lineTo(x, y);
                        }
                        curDir = dir;
                    }
                    if (started)
                        ctx.stroke();
                });
            });
            rmeta?.levelLabels?.forEach(ll => {
                if (ind.hiddenOutputs?.includes(ll.key))
                    return;
                const llOv = opacityOf(ll.key);
                if (llOv === 0)
                    return;
                const key = prefix + ll.key;
                let last: number | null = null;
                for (let i = N - 1; i >= 0; i--) {
                    const v = vis[i][key];
                    if (v != null && isFinite(v as number)) {
                        last = v as number;
                        break;
                    }
                }
                if (last == null)
                    return;
                const lc = rmeta?.seriesColors?.[ll.key] ?? color;
                const y = pToY(last);
                ctx.font = '9px monospace';
                const txt = `${ll.label ?? ll.key} ${fmt(last, 2)}`;
                const tw = ctx.measureText(txt).width + 8;
                withAlpha(llOv, () => {
                    ctx.fillStyle = P.overlayBg85;
                    ctx.fillRect(candleAreaW - tw - 2, y - 8, tw, 14);
                    ctx.strokeStyle = lc;
                    ctx.lineWidth = 1;
                    ctx.strokeRect(candleAreaW - tw - 2, y - 8, tw, 14);
                    ctx.fillStyle = lc;
                    ctx.textAlign = 'left';
                    ctx.fillText(txt, candleAreaW - tw + 2, y + 3);
                });
            });
        });
        ctx.restore();
        if (cmpLines.length > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, chartW, mainH);
            ctx.clip();
            ctx.lineWidth = 1.5;
            for (const { color, line } of cmpLines) {
                ctx.strokeStyle = color;
                ctx.beginPath();
                let started = false;
                for (let i = 0; i < N; i++) {
                    const v = line.values[i];
                    if (v == null) {
                        started = false;
                        continue;
                    }
                    const x = xOf(i), y = pToY(v);
                    if (!started) {
                        ctx.moveTo(x, y);
                        started = true;
                    }
                    else
                        ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
            ctx.restore();
        }
        {
            const patInds = overlayIndicators.filter(i => i.id.startsWith('pat_'));
            if (patInds.length > 0) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 0, chartW, mainH);
                ctx.clip();
                const ARROW_H = 8, ARROW_W = 6, ARROW_GAP = 4;
                const LABEL_FONT = '9px monospace';
                patInds.forEach((ind, idx) => {
                    const color = ind.color || P.seriesColors[idx % P.seriesColors.length];
                    const sigKey = `${ind.instanceId}_signal`;
                    const dirKey = `${ind.instanceId}_direction`;
                    const trendKey = `${ind.instanceId}_trend`;
                    for (let i = 0; i < N; i++) {
                        const d = vis[i];
                        const raw = d[sigKey] ?? d[trendKey];
                        if (raw == null)
                            continue;
                        const sig = raw as number;
                        const dir = (d[dirKey] as number) ?? sig;
                        const x = xOf(i);
                        const hi = pToY(d.high);
                        const lo = pToY(d.low);
                        const mid = (hi + lo) / 2;
                        if (dir === 1 || sig === 1) {
                            const ay = lo + ARROW_GAP + ARROW_H;
                            ctx.fillStyle = P.accentGreen;
                            ctx.strokeStyle = P.accentGreen;
                            ctx.beginPath();
                            ctx.moveTo(x, lo + ARROW_GAP);
                            ctx.lineTo(x - ARROW_W / 2, ay);
                            ctx.lineTo(x + ARROW_W / 2, ay);
                            ctx.closePath();
                            ctx.fill();
                            ctx.fillStyle = P.accentGreen;
                            ctx.font = LABEL_FONT;
                            ctx.textAlign = 'center';
                            ctx.fillText(ind.id.replace('pat_', '').slice(0, 3).toUpperCase(), x, ay + 9);
                        }
                        else if (dir === -1 || sig === -1) {
                            const ay = hi - ARROW_GAP - ARROW_H;
                            ctx.fillStyle = P.accentRed;
                            ctx.strokeStyle = P.accentRed;
                            ctx.beginPath();
                            ctx.moveTo(x, hi - ARROW_GAP);
                            ctx.lineTo(x - ARROW_W / 2, ay);
                            ctx.lineTo(x + ARROW_W / 2, ay);
                            ctx.closePath();
                            ctx.fill();
                            ctx.fillStyle = P.accentRed;
                            ctx.font = LABEL_FONT;
                            ctx.textAlign = 'center';
                            ctx.fillText(ind.id.replace('pat_', '').slice(0, 3).toUpperCase(), x, ay - 3);
                        }
                        else if (sig === 0) {
                            ctx.fillStyle = color;
                            ctx.beginPath();
                            ctx.arc(x, mid, 3, 0, Math.PI * 2);
                            ctx.fill();
                            ctx.fillStyle = color;
                            ctx.font = LABEL_FONT;
                            ctx.textAlign = 'center';
                            ctx.fillText(ind.id.replace('pat_', '').slice(0, 3).toUpperCase(), x, mid - 6);
                        }
                    }
                });
                ctx.restore();
            }
        }
        {
            const zonesByInstance = indicatorZonesRef.current;
            const zoneInds = overlayIndicators.filter(i => zonesByInstance.has(i.instanceId));
            if (zoneInds.length > 0) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 0, chartW, mainH);
                ctx.clip();
                const lastVisible = S + N - 1;
                const zoneRgba = (hex: string, a: number) => {
                    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
                    return `rgba(${r},${g},${b},${a})`;
                };
                zoneInds.forEach(ind => {
                    const groups = zonesByInstance.get(ind.instanceId);
                    if (!groups)
                        return;
                    const instColor = typeof ind.color === 'string' && ind.color.length > 0 ? ind.color : undefined;
                    const instLw = typeof ind.lineWidth === 'number' && Number.isFinite(ind.lineWidth) ? ind.lineWidth : undefined;
                    for (const seriesKey of Object.keys(groups)) {
                        const zones = groups[seriesKey];
                        if (!Array.isArray(zones))
                            continue;
                        for (const z of zones) {
                            if (z.endIdx < S || z.startIdx > lastVisible)
                                continue;
                            const xS = xOf(z.startIdx - S);
                            const xE = xOf(Math.min(z.endIdx, lastVisible) - S);
                            const yT = pToY(z.top);
                            const yB = pToY(z.bottom);
                            const rx = Math.min(xS, xE);
                            const rw = Math.max(1, Math.abs(xE - xS));
                            const ry = Math.min(yT, yB);
                            const rh = Math.max(1, Math.abs(yB - yT));
                            const spent = z.mitigated === true || z.filled === true;
                            const custom = (typeof z.color === 'string' && z.color.length >= 7 && z.color[0] === '#')
                                ? z.color
                                : (instColor && instColor.length >= 7 && instColor[0] === '#' ? instColor : undefined);
                            const borderLw = instLw ?? (spent ? 1 : 1.5);
                            if (custom) {
                                ctx.fillStyle = zoneRgba(custom, spent ? 0.09 : 0.16);
                                ctx.fillRect(rx, ry, rw, rh);
                                ctx.strokeStyle = custom;
                                ctx.lineWidth = borderLw;
                                ctx.beginPath();
                                ctx.moveTo(rx, ry);
                                ctx.lineTo(rx, ry + rh);
                                ctx.stroke();
                                if (typeof z.label === 'string' && z.label.length > 0) {
                                    ctx.font = '9px monospace';
                                    ctx.fillStyle = custom;
                                    ctx.textBaseline = 'top';
                                    ctx.fillText(z.label, rx + 3, ry + 2);
                                }
                            }
                            else {
                                const rgb = z.type === 'bull' ? P.bullRgb : P.bearRgb;
                                const solid = z.type === 'bull' ? P.candleBull : P.candleBear;
                                ctx.fillStyle = spent ? `rgba(${rgb},0.09)` : `rgba(${rgb},0.16)`;
                                ctx.fillRect(rx, ry, rw, rh);
                                ctx.strokeStyle = spent ? `rgba(${rgb},0.5)` : solid;
                                ctx.lineWidth = borderLw;
                                ctx.beginPath();
                                ctx.moveTo(rx, ry);
                                ctx.lineTo(rx, ry + rh);
                                ctx.stroke();
                                const tag = typeof z.label === 'string' && z.label.length > 0
                                    ? z.label
                                    : (seriesKey.includes('_ob') ? 'OB' : seriesKey.includes('_fvg') ? 'FVG' : '');
                                if (tag) {
                                    ctx.font = '9px monospace';
                                    ctx.fillStyle = spent ? `rgba(${rgb},0.6)` : solid;
                                    ctx.textBaseline = 'top';
                                    ctx.fillText(tag, rx + 3, ry + 2);
                                }
                            }
                        }
                    }
                });
                ctx.restore();
            }
        }
        {
            const profByInst = indicatorProfileRef.current;
            const vpInds = overlayIndicators.filter(i => profByInst.has(i.instanceId));
            if (vpInds.length > 0) {
                const vpRgba = (hex: string, a: number) => {
                    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
                    return `rgba(${r},${g},${b},${a})`;
                };
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 0, chartW, mainH);
                ctx.clip();
                vpInds.forEach(ind => {
                    const prof = profByInst.get(ind.instanceId);
                    if (!prof || prof.bins.length === 0)
                        return;
                    const params = (ind.params ?? {}) as Record<string, unknown>;
                    const placement = params.placement === 'left' ? 'left' : 'right';
                    const composition = params.composition === 'up_down' ? 'up_down' : 'total';
                    const opacity = Math.max(0.05, Math.min(1, typeof params.opacity === 'number' ? params.opacity : 0.55));
                    const maxBarW = Math.max(20, 0.28 * candleAreaW);
                    const x0 = placement === 'left' ? 0 : candleAreaW;
                    const grow = placement === 'left' ? 1 : -1;
                    let maxVol = 0;
                    for (const b of prof.bins)
                        if (b.volume > maxVol)
                            maxVol = b.volume;
                    if (maxVol <= 0)
                        return;
                    for (let bi = 0; bi < prof.bins.length; bi++) {
                        const b = prof.bins[bi];
                        if (b.volume <= 0)
                            continue;
                        const yTop = pToY(b.high), yBot = pToY(b.low);
                        if ((yTop > mainH && yBot > mainH) || (yTop < 0 && yBot < 0))
                            continue;
                        const rowH = Math.max(1, Math.abs(yBot - yTop));
                        const barH = rowH > 2 ? rowH - 1 : rowH;
                        const barLen = (b.volume / maxVol) * maxBarW;
                        const inVA = bi >= prof.vaLowIdx && bi <= prof.vaHighIdx;
                        const isPoc = bi === prof.pocIdx;
                        const yy = Math.min(yTop, yBot);
                        const alpha = inVA ? opacity : opacity * 0.22;
                        if (composition === 'up_down' && b.volume > 0) {
                            const buyLen = (b.buyVol / b.volume) * barLen;
                            const sellLen = barLen - buyLen;
                            if (grow < 0) {
                                ctx.fillStyle = vpRgba(P.accentGreen, alpha);
                                ctx.fillRect(x0 - buyLen, yy, buyLen, barH);
                                ctx.fillStyle = vpRgba(P.accentRed, alpha);
                                ctx.fillRect(x0 - barLen, yy, sellLen, barH);
                            }
                            else {
                                ctx.fillStyle = vpRgba(P.accentGreen, alpha);
                                ctx.fillRect(x0, yy, buyLen, barH);
                                ctx.fillStyle = vpRgba(P.accentRed, alpha);
                                ctx.fillRect(x0 + buyLen, yy, sellLen, barH);
                            }
                        }
                        else {
                            const bx = grow < 0 ? x0 - barLen : x0;
                            ctx.fillStyle = isPoc ? vpRgba(P.accentOrange, opacity) : vpRgba(P.accentBlue, alpha);
                            ctx.fillRect(bx, yy, barLen, barH);
                        }
                    }
                    const yPoc = pToY(prof.poc), yVah = pToY(prof.vah), yVal = pToY(prof.val);
                    const vpGa = ctx.globalAlpha;
                    const vpLine = (key: string, y: number) => {
                        const ov = seriesOpacityOverride(ind.outputOpacity, key);
                        if (ov === 0)
                            return;
                        ctx.globalAlpha = ov === undefined ? vpGa : vpGa * ov;
                        ctx.beginPath();
                        ctx.moveTo(0, y);
                        ctx.lineTo(candleAreaW, y);
                        ctx.stroke();
                        ctx.globalAlpha = vpGa;
                    };
                    ctx.strokeStyle = P.accentOrange;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([]);
                    vpLine('poc', yPoc);
                    ctx.strokeStyle = vpRgba(P.accentBlue, 0.9);
                    ctx.lineWidth = 1;
                    ctx.setLineDash([3, 3]);
                    vpLine('vah', yVah);
                    vpLine('val', yVal);
                    ctx.setLineDash([]);
                });
                ctx.restore();
                ctx.font = 'bold 10px monospace';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                vpInds.forEach(ind => {
                    const prof = profByInst.get(ind.instanceId);
                    if (!prof || prof.bins.length === 0)
                        return;
                    const yPoc = pToY(prof.poc);
                    if (yPoc < 0 || yPoc > mainH)
                        return;
                    const pocLabelOv = seriesOpacityOverride(ind.outputOpacity, 'poc');
                    if (pocLabelOv === 0)
                        return;
                    const txt = axisLabel(prof.poc);
                    const tw = ctx.measureText(txt).width + 8;
                    if (axisMoveQ) {
                        axisMoveQ.push({ key: `main:poc:${ind.instanceId}`, y: yPoc, h: 14, paint: () => {
                                ctx.font = 'bold 10px monospace';
                                ctx.textAlign = 'left';
                                ctx.textBaseline = 'middle';
                                if (pocLabelOv !== undefined)
                                    ctx.globalAlpha = ctx.globalAlpha * pocLabelOv;
                                ctx.fillStyle = P.accentOrange;
                                ctx.fillRect(chartW + 1, yPoc - 7, tw, 14);
                                ctx.fillStyle = '#0D1117';
                                ctx.fillText(txt, chartW + 5, yPoc);
                            } });
                        return;
                    }
                    const lGa = ctx.globalAlpha;
                    if (pocLabelOv !== undefined)
                        ctx.globalAlpha = lGa * pocLabelOv;
                    ctx.fillStyle = P.accentOrange;
                    ctx.fillRect(chartW + 1, yPoc - 7, tw, 14);
                    ctx.fillStyle = '#0D1117';
                    ctx.fillText(txt, chartW + 5, yPoc);
                    ctx.globalAlpha = lGa;
                });
                ctx.textBaseline = 'alphabetic';
            }
        }
        {
            const sessByInst = indicatorSessionProfileRef.current;
            const svpInds = overlayIndicators.filter(i => sessByInst.has(i.instanceId));
            if (svpInds.length > 0) {
                const svpRgba = (hex: string, a: number) => {
                    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
                    return `rgba(${r},${g},${b},${a})`;
                };
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 0, chartW, mainH);
                ctx.clip();
                svpInds.forEach(ind => {
                    const profiles = sessByInst.get(ind.instanceId);
                    if (!profiles || profiles.length === 0)
                        return;
                    const params = (ind.params ?? {}) as Record<string, unknown>;
                    const composition = params.composition === 'up_down' ? 'up_down' : 'total';
                    const opacity = Math.max(0.05, Math.min(1, typeof params.opacity === 'number' ? params.opacity : 0.5));
                    for (const prof of profiles) {
                        if (!prof.bins || prof.bins.length === 0)
                            continue;
                        const xL = xOf(prof.startIdx - S);
                        const xR = xOf(prof.endIdx - S);
                        if (xR < 0 || xL > candleAreaW)
                            continue;
                        ctx.strokeStyle = P.gridLineEmphasis;
                        ctx.lineWidth = 1;
                        ctx.setLineDash([2, 3]);
                        ctx.beginPath();
                        ctx.moveTo(xL, 0);
                        ctx.lineTo(xL, mainH);
                        ctx.stroke();
                        ctx.setLineDash([]);
                        const spanW = Math.max(8, xR - xL);
                        const maxBarW = Math.min(0.9 * spanW, 90);
                        const x0 = Math.min(xR, candleAreaW);
                        let maxVol = 0;
                        for (const b of prof.bins)
                            if (b.volume > maxVol)
                                maxVol = b.volume;
                        if (maxVol <= 0)
                            continue;
                        for (let bi = 0; bi < prof.bins.length; bi++) {
                            const b = prof.bins[bi];
                            if (b.volume <= 0)
                                continue;
                            const yTop = pToY(b.high), yBot = pToY(b.low);
                            if ((yTop > mainH && yBot > mainH) || (yTop < 0 && yBot < 0))
                                continue;
                            const rowH = Math.max(1, Math.abs(yBot - yTop));
                            const barH = rowH > 2 ? rowH - 1 : rowH;
                            const barLen = (b.volume / maxVol) * maxBarW;
                            const inVA = bi >= prof.vaLowIdx && bi <= prof.vaHighIdx;
                            const isPoc = bi === prof.pocIdx;
                            const yy = Math.min(yTop, yBot);
                            const alpha = inVA ? opacity : opacity * 0.22;
                            if (composition === 'up_down' && b.volume > 0) {
                                const buyLen = (b.buyVol / b.volume) * barLen;
                                const sellLen = barLen - buyLen;
                                ctx.fillStyle = svpRgba(P.accentGreen, alpha);
                                ctx.fillRect(x0 - buyLen, yy, buyLen, barH);
                                ctx.fillStyle = svpRgba(P.accentRed, alpha);
                                ctx.fillRect(x0 - barLen, yy, sellLen, barH);
                            }
                            else {
                                ctx.fillStyle = isPoc ? svpRgba(P.accentOrange, opacity) : svpRgba(P.accentBlue, alpha);
                                ctx.fillRect(x0 - barLen, yy, barLen, barH);
                            }
                        }
                        const yPoc = pToY(prof.poc);
                        const pocOv = seriesOpacityOverride(ind.outputOpacity, 'poc');
                        if (yPoc >= 0 && yPoc <= mainH && pocOv !== 0) {
                            const sGa = ctx.globalAlpha;
                            if (pocOv !== undefined)
                                ctx.globalAlpha = sGa * pocOv;
                            ctx.strokeStyle = P.accentOrange;
                            ctx.lineWidth = 1.5;
                            ctx.setLineDash([]);
                            ctx.beginPath();
                            ctx.moveTo(Math.max(0, xL), yPoc);
                            ctx.lineTo(Math.min(candleAreaW, xR), yPoc);
                            ctx.stroke();
                            ctx.globalAlpha = sGa;
                        }
                    }
                });
                ctx.restore();
            }
        }
        {
            const patsByInst = indicatorPatternsRef.current;
            const fpatInds = overlayIndicators.filter(i => (i.id === 'auto_patterns' || i.id.startsWith('custom:')) && patsByInst.has(i.instanceId));
            const hitItems: PatternHitItem[] = [];
            if (fpatInds.length > 0) {
                const names = patternNamesRef.current;
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 0, chartW, mainH);
                ctx.clip();
                const lastVisible = S + N - 1;
                const lastDataIdx = chartData.length - 1;
                fpatInds.forEach(ind => {
                    const all = patsByInst.get(ind.instanceId);
                    if (!all || all.length === 0)
                        return;
                    const params = (ind.params ?? {}) as Record<string, unknown>;
                    const showTargets = params.show_targets !== false;
                    const showLabels = params.show_labels !== false;
                    const pats = all.length > MAX_DRAWN_PATTERNS ? all.slice(all.length - MAX_DRAWN_PATTERNS) : all;
                    for (const p of pats) {
                        const confirmed = p.status === 'confirmed';
                        const projIdx = p.breakoutIdx ?? lastDataIdx;
                        const boxSlots = Math.max(4, Math.min(40, Math.round((p.endIdx - p.startIdx) * 0.5)));
                        const rightIdx = Math.max(p.endIdx, projIdx) + (confirmed && showTargets ? boxSlots : 0);
                        if (rightIdx < S || p.startIdx > lastVisible + 2)
                            continue;
                        const gx = (idx: number) => xOf(idx - S);
                        const rgb = confirmed ? (p.direction === 'bull' ? P.bullRgb : P.bearRgb) : P.skeletonRgb;
                        const solid = confirmed ? (p.direction === 'bull' ? P.accentGreen : P.accentRed) : P.textMuted;
                        const up = p.lines.find(l => l.kind === 'upper');
                        const lo = p.lines.find(l => l.kind === 'lower');
                        ctx.beginPath();
                        if (up && lo) {
                            ctx.moveTo(gx(up.a.idx), pToY(up.a.price));
                            ctx.lineTo(gx(up.b.idx), pToY(up.b.price));
                            ctx.lineTo(gx(lo.b.idx), pToY(lo.b.price));
                            ctx.lineTo(gx(lo.a.idx), pToY(lo.a.price));
                        }
                        else {
                            for (let k = 0; k < p.points.length; k++) {
                                const x = gx(p.points[k].idx), y = pToY(p.points[k].price);
                                if (k === 0)
                                    ctx.moveTo(x, y);
                                else
                                    ctx.lineTo(x, y);
                            }
                        }
                        ctx.closePath();
                        ctx.fillStyle = `rgba(${rgb},${confirmed ? 0.12 : 0.09})`;
                        ctx.fill();
                        const hitLines: PatternHitLine[] = [];
                        ctx.lineWidth = 1.5;
                        ctx.strokeStyle = solid;
                        for (const l of p.lines) {
                            const x1 = gx(l.a.idx), y1 = pToY(l.a.price);
                            const x2 = gx(l.b.idx), y2 = pToY(l.b.price);
                            const dashed = l.dashed === true || (l.kind === 'neckline' && !confirmed);
                            ctx.setLineDash(dashed ? [6, 4] : []);
                            ctx.beginPath();
                            ctx.moveTo(x1, y1);
                            ctx.lineTo(x2, y2);
                            ctx.stroke();
                            hitLines.push({ x1, y1, x2, y2, kind: l.kind, aPrice: l.a.price, bPrice: l.b.price });
                            if (l.kind === 'neckline' && projIdx > l.b.idx) {
                                const xe = gx(projIdx), ye = pToY(p.breakoutLevel);
                                ctx.setLineDash([6, 4]);
                                ctx.beginPath();
                                ctx.moveTo(x2, y2);
                                ctx.lineTo(xe, ye);
                                ctx.stroke();
                                hitLines.push({ x1: x2, y1: y2, x2: xe, y2: ye, kind: 'neckline', aPrice: l.b.price, bPrice: p.breakoutLevel });
                            }
                        }
                        ctx.setLineDash([]);
                        {
                            const ax = gx(projIdx), ay = pToY(p.breakoutLevel);
                            const sgn = (p.direction === 'bull') !== invertScale ? -1 : 1;
                            ctx.fillStyle = solid;
                            ctx.beginPath();
                            ctx.moveTo(ax, ay + sgn * 14);
                            ctx.lineTo(ax - 5, ay + sgn * 4);
                            ctx.lineTo(ax + 5, ay + sgn * 4);
                            ctx.closePath();
                            ctx.fill();
                        }
                        if (confirmed && showTargets && p.breakoutIdx !== undefined) {
                            const x0 = gx(p.breakoutIdx);
                            const x1 = x0 + boxSlots * spacing;
                            const yA = pToY(p.breakoutLevel), yB = pToY(p.target);
                            const ry = Math.min(yA, yB), rh = Math.max(1, Math.abs(yB - yA));
                            const rw = Math.max(1, x1 - x0);
                            ctx.fillStyle = `rgba(${p.direction === 'bull' ? P.bullRgb : P.bearRgb},0.10)`;
                            ctx.fillRect(x0, ry, rw, rh);
                            ctx.setLineDash([4, 3]);
                            ctx.strokeStyle = solid;
                            ctx.lineWidth = 1;
                            ctx.strokeRect(x0, ry, rw, rh);
                            ctx.beginPath();
                            ctx.moveTo(x0, yA);
                            ctx.lineTo(x1, yB);
                            ctx.stroke();
                            ctx.setLineDash([]);
                            ctx.font = '9px monospace';
                            ctx.textAlign = 'left';
                            ctx.fillStyle = solid;
                            ctx.fillText(`→ ${fmt(p.target)}`, x0 + 4, yB + ((p.direction === 'bull') !== invertScale ? -4 : 10));
                        }
                        let labelRect: PatternHitItem['label'] = null;
                        if (showLabels) {
                            let yMin = Infinity, yMax = -Infinity;
                            for (const pt of p.points) {
                                const y = pToY(pt.price);
                                if (y < yMin)
                                    yMin = y;
                                if (y > yMax)
                                    yMax = y;
                            }
                            const lx = gx((p.startIdx + p.endIdx) / 2);
                            const ly = Math.max(10, Math.min(mainH - 10, (yMin + yMax) / 2));
                            const txt = `${names[p.family] ?? p.name} ${p.accuracy}%`;
                            ctx.font = 'bold 10px monospace';
                            const tw = ctx.measureText(txt).width;
                            const bx = lx - tw / 2 - 4, by = ly - 8, bw = tw + 8, bh = 15;
                            ctx.fillStyle = P.overlayBg85;
                            fillRoundRect(ctx, bx, by, bw, bh, 3);
                            ctx.fillStyle = solid;
                            ctx.textAlign = 'center';
                            ctx.fillText(txt, lx, ly + 3);
                            labelRect = { x: bx, y: by, w: bw, h: bh };
                        }
                        hitItems.push({ instanceId: ind.instanceId, p, lines: hitLines, label: labelRect });
                    }
                });
                ctx.restore();
            }
            patternHitRef.current = hitItems;
        }
        {
            const msInds = overlayIndicators.filter(i => i.id === 'market_structure');
            if (msInds.length > 0) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 0, chartW, mainH);
                ctx.clip();
                const STRUCT_LABEL: Record<number, string> = { 2: 'HH', 1: 'HL', [-1]: 'LH', [-2]: 'LL' };
                ctx.font = '9px monospace';
                msInds.forEach(ind => {
                    const structKey = `${ind.instanceId}_structure`;
                    const bosKey = `${ind.instanceId}_bos`;
                    const chochKey = `${ind.instanceId}_choch`;
                    for (let i = 0; i < N; i++) {
                        const d = vis[i];
                        const x = xOf(i);
                        const sc = d[structKey] as number | null | undefined;
                        if (sc != null && STRUCT_LABEL[sc]) {
                            const isHigh = sc === 2 || sc === -1;
                            const y = isHigh ? pToY(d.high) - 4 : pToY(d.low) + 11;
                            ctx.fillStyle = (sc === 2 || sc === 1) ? P.accentGreen : P.accentRed;
                            ctx.textAlign = 'center';
                            ctx.fillText(STRUCT_LABEL[sc], x, y);
                        }
                        const bosLvl = d[bosKey] as number | null | undefined;
                        const chochLvl = d[chochKey] as number | null | undefined;
                        const brk = bosLvl != null ? { lvl: bosLvl, tag: 'BOS' }
                            : chochLvl != null ? { lvl: chochLvl, tag: 'CHoCH' }
                                : null;
                        if (brk) {
                            const y = pToY(brk.lvl);
                            ctx.strokeStyle = brk.tag === 'BOS' ? P.bosLine : P.chochLine;
                            ctx.lineWidth = 1;
                            ctx.beginPath();
                            ctx.moveTo(x - 14, y);
                            ctx.lineTo(x + 14, y);
                            ctx.stroke();
                            ctx.fillStyle = brk.tag === 'BOS' ? P.accentBlueHover : P.accentYellow;
                            ctx.textAlign = 'left';
                            ctx.fillText(brk.tag, x + 16, y + 3);
                        }
                    }
                });
                ctx.restore();
            }
        }
        const ci = cross ? Math.min(N - 1, Math.max(0, cross.ci !== undefined ? cross.ci - S : N - 1)) : N - 1;
        const tip = vis[ci] || vis[N - 1];
        if (tip && showStatusOHLCV && !lowLegendFolded) {
            const bull = tip.close >= tip.open;
            const legMobile = typeof window !== 'undefined' && window.innerWidth < 768;
            ctx.font = (legMobile ? '9px' : '10.5px') + ' monospace';
            ctx.textAlign = 'left';
            const parts = [
                { s: `O ${fmt(tip.open)}`, c: P.textSec },
                { s: `H ${fmt(tip.high)}`, c: P.textSec },
                { s: `L ${fmt(tip.low)}`, c: P.textSec },
                { s: `C ${fmt(tip.close)}`, c: bull ? BULL : BEAR },
                { s: `V ${fmtVol(tip.volume)}`, c: P.textSec },
            ];
            if (cmpLines.length > 0 && cmpMainCloses) {
                const base = firstValidCloseIdx(cmpMainCloses);
                const mp = base >= 0 ? mainPctFromBase(cmpMainCloses, base, ci) : null;
                if (mp != null)
                    parts.splice(4, 0, { s: formatComparePct(mp), c: P.textMuted });
            }
            const legParts = legMobile ? parts.slice(0, 4) : parts;
            const legGap = legMobile ? 6 : 14;
            let ox = 8;
            for (const { s, c } of legParts) {
                ctx.fillStyle = c;
                ctx.fillText(s, ox, legMobile ? 18 : 18 + FRAME_LEGEND_H);
                ox += ctx.measureText(s).width + legGap;
            }
            if (frame0212)
                publishOhlcEnd(ox - legGap, `${symbol}|${timeframe}|${legMobile ? 1 : 0}`);
        }
        else if (frame0212) {
            publishOhlcEnd(0, `${symbol}|${timeframe}|off`);
        }
        if (volH > 0) {
            ctx.fillStyle = P.bgSub;
            ctx.fillRect(0, volY, chartW, volH);
            ctx.strokeStyle = P.border;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, volY);
            ctx.lineTo(chartW, volY);
            ctx.stroke();
            if (ofPainter !== null && ofArgs !== null && runCoreVolumePane(ofPainter, ofArgs)) {
            }
            else {
                for (let i = 0; i < N; i++) {
                    const d = vis[i], x = xOf(i), yT = vToY(d.volume);
                    ctx.fillStyle = d.close >= d.open ? P.volumeBull : P.volumeBear;
                    ctx.fillRect(x - candleW / 2, yT, candleW, volY + volH - yT);
                }
                ctx.fillStyle = P.textMuted;
                ctx.font = '9px sans-serif';
                ctx.textAlign = 'left';
                ctx.fillText('VOL', 3, volY + 12);
                if (!isCryptoAsset && maxVol <= 0) {
                    ctx.fillStyle = P.textMuted;
                    ctx.font = '9px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(noVolumeLabel, chartW / 2, volY + volH / 2 + 3);
                    ctx.textAlign = 'left';
                }
            }
        }
        const paneExtOut = paneExtOutRef.current;
        const subScales = subScalesRef.current;
        subScales.length = subPanes.length;
        subPanes.forEach((pane, pIdx) => {
            const paneY = subStartY + pIdx * subH;
            const paneH = subH;
            const paneInds = indicatorsByPane.get(pane) ?? [];
            ctx.fillStyle = P.bgSub;
            ctx.fillRect(0, paneY, chartW, paneH);
            ctx.strokeStyle = P.border;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, paneY);
            ctx.lineTo(chartW, paneY);
            ctx.stroke();
            let dcByInst: Map<string, ReadonlyArray<DeltaCandle | null>> | null = null;
            for (const ind of paneInds) {
                if (ind.deltaCandles !== true)
                    continue;
                const arr = deltaCandlesForFrame(ind, chartData, S, S + N);
                if (arr)
                    (dcByInst ??= new Map()).set(ind.instanceId, arr);
            }
            let subMin = Infinity, subMax = -Infinity;
            for (const ind of paneInds) {
                const dcArr = dcByInst?.get(ind.instanceId);
                if (dcArr) {
                    for (let i = S; i < S + N; i++) {
                        const c = dcArr[i];
                        if (!c)
                            continue;
                        if (c.low < subMin)
                            subMin = c.low;
                        if (c.high > subMax)
                            subMax = c.high;
                    }
                    continue;
                }
                const prefix = `${ind.instanceId}_`;
                for (const d of vis)
                    for (const k of Object.keys(d)) {
                        if (k.startsWith(prefix) && d[k] != null && isFinite(d[k])) {
                            if (d[k] < subMin)
                                subMin = d[k];
                            if (d[k] > subMax)
                                subMax = d[k];
                        }
                    }
            }
            for (const ind of paneInds) {
                if (readPaneExtent(ind.instanceId, vis[0].time, vis[N - 1].time, chartData, paneExtOut)) {
                    if (paneExtOut.min < subMin)
                        subMin = paneExtOut.min;
                    if (paneExtOut.max > subMax)
                        subMax = paneExtOut.max;
                }
            }
            if (!isFinite(subMin)) {
                subMin = 0;
                subMax = 100;
            }
            const subPad = (subMax - subMin) * 0.08 || 1;
            subMin -= subPad;
            subMax += subPad;
            {
                const sc = subScales[pIdx];
                if (sc) {
                    sc.pane = pane;
                    sc.y = paneY;
                    sc.h = paneH;
                    sc.min = subMin;
                    sc.max = subMax;
                }
                else
                    subScales[pIdx] = { pane, y: paneY, h: paneH, min: subMin, max: subMax };
            }
            const subRange = subMax - subMin || 1;
            const subY = (v: number) => paneY + paneH - ((v - subMin) / subRange) * paneH;
            const subStep = niceStep(subRange, 3);
            const subFirst = Math.ceil(subMin / subStep) * subStep;
            ctx.strokeStyle = GRID;
            ctx.lineWidth = 1;
            for (let p = subFirst; p < subMax; p += subStep) {
                const y = subY(p);
                if (y < paneY || y > paneY + paneH)
                    continue;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(chartW, y);
                ctx.stroke();
                ctx.fillStyle = P.textMuted;
                ctx.font = '8px monospace';
                ctx.textAlign = 'right';
                ctx.fillText(fmt(p, 2), chartW - 2, y - 1);
            }
            const hasRSI = paneInds.some(i => i.id === 'rsi');
            if (hasRSI && subMin < 30 && subMax > 70) {
                ctx.strokeStyle = P.oscOverbought;
                ctx.lineWidth = 1;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(0, subY(70));
                ctx.lineTo(chartW, subY(70));
                ctx.stroke();
                ctx.strokeStyle = P.oscOversold;
                ctx.beginPath();
                ctx.moveTo(0, subY(30));
                ctx.lineTo(chartW, subY(30));
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = P.textMuted;
                ctx.font = '8px sans-serif';
                ctx.textAlign = 'left';
                ctx.fillText('70', 2, subY(70) - 2);
                ctx.fillText('30', 2, subY(30) - 2);
            }
            const hasMACD = paneInds.some(i => i.id === 'macd');
            if (hasMACD && subMin < 0 && subMax > 0) {
                ctx.strokeStyle = P.oscMidline;
                ctx.lineWidth = 1;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(0, subY(0));
                ctx.lineTo(chartW, subY(0));
                ctx.stroke();
                ctx.setLineDash([]);
            }
            paneInds.forEach((ind, idx) => {
                const color = ind.color || P.seriesColors[idx % P.seriesColors.length];
                const keys = indicatorKeysByInstance.get(ind.instanceId) ?? [];
                const subPrefix = `${ind.instanceId}_`;
                const subOpacityOf = (key: string): number | undefined => seriesOpacityOverride(ind.outputOpacity, key.startsWith(subPrefix) ? key.slice(subPrefix.length) : key);
                const withSubAlpha = (ov: number | undefined, paint: () => void) => {
                    if (ov === 0)
                        return;
                    if (ov === undefined) {
                        paint();
                        return;
                    }
                    const ga = ctx.globalAlpha;
                    ctx.globalAlpha = ga * ov;
                    try {
                        paint();
                    }
                    finally {
                        ctx.globalAlpha = ga;
                    }
                };
                const dcArr = dcByInst?.get(ind.instanceId);
                if (dcArr) {
                    if (subMin < 0 && subMax > 0) {
                        ctx.strokeStyle = P.oscMidline;
                        ctx.lineWidth = 1;
                        ctx.setLineDash([2, 3]);
                        ctx.beginPath();
                        ctx.moveTo(0, subY(0));
                        ctx.lineTo(chartW, subY(0));
                        ctx.stroke();
                        ctx.setLineDash([]);
                    }
                    for (let i = 0; i < N; i++) {
                        const c = dcArr[S + i];
                        if (!c)
                            continue;
                        const x = xOf(i), yO = subY(c.open), yC = subY(c.close);
                        const top = Math.min(yO, yC), h = Math.max(1, Math.abs(yC - yO));
                        ctx.fillStyle = c.close >= c.open ? BULL : BEAR;
                        ctx.fillRect(x - candleW / 2, top, candleW, h);
                    }
                    return;
                }
                if (ind.id === 'macd') {
                    const hiddenSub = (k: string | undefined) => !!k && !!ind.hiddenOutputs?.includes(k.slice(subPrefix.length));
                    const histKey0 = keys.find(k => k.endsWith('_histogram'));
                    const macdKey0 = keys.find(k => k.endsWith('_macd'));
                    const sigKey0 = keys.find(k => k.endsWith('_signal'));
                    const histKey = hiddenSub(histKey0) ? undefined : histKey0;
                    const macdKey = hiddenSub(macdKey0) ? undefined : macdKey0;
                    const sigKey = hiddenSub(sigKey0) ? undefined : sigKey0;
                    if (histKey)
                        withSubAlpha(subOpacityOf(histKey), () => {
                            for (let i = 0; i < N; i++) {
                                const v = vis[i][histKey];
                                if (v == null)
                                    continue;
                                const x = xOf(i), yZ = subY(0), yV = subY(v);
                                ctx.fillStyle = v >= 0 ? P.histUp : P.histDown;
                                const top = Math.min(yZ, yV), h = Math.max(1, Math.abs(yV - yZ));
                                ctx.fillRect(x - candleW / 2, top, candleW, h);
                            }
                        });
                    [macdKey, sigKey].forEach((k, ki) => {
                        if (!k)
                            return;
                        withSubAlpha(subOpacityOf(k), () => {
                            ctx.beginPath();
                            let started = false;
                            for (let i = 0; i < N; i++) {
                                const v = vis[i][k];
                                if (v == null || !isFinite(v)) {
                                    started = false;
                                    continue;
                                }
                                const x = xOf(i), y = subY(v);
                                if (!started) {
                                    ctx.moveTo(x, y);
                                    started = true;
                                }
                                else
                                    ctx.lineTo(x, y);
                            }
                            ctx.strokeStyle = ki === 0 ? color : P.accentRed;
                            ctx.lineWidth = ki === 0 ? 1.5 : 1;
                            ctx.stroke();
                        });
                    });
                }
                else {
                    const rmeta = INDICATOR_BY_ID[ind.id]?.render;
                    const prefix = `${ind.instanceId}_`;
                    rmeta?.paneLevels?.forEach(lv => {
                        const y = subY(lv.value);
                        ctx.strokeStyle = P.border;
                        ctx.lineWidth = 1;
                        ctx.setLineDash([3, 4]);
                        ctx.beginPath();
                        ctx.moveTo(0, y);
                        ctx.lineTo(chartW, y);
                        ctx.stroke();
                        ctx.setLineDash([]);
                        if (lv.label) {
                            ctx.fillStyle = P.textMuted;
                            ctx.font = '8px monospace';
                            ctx.textAlign = 'left';
                            ctx.fillText(lv.label, 4, y - 2);
                        }
                    });
                    const histSuffix = rmeta?.histogram?.key;
                    if (histSuffix)
                        withSubAlpha(subOpacityOf(histSuffix), () => {
                            const hKey = prefix + histSuffix;
                            const mode = rmeta!.histogram!.mode ?? 'sign';
                            let prev: number | null = null;
                            for (let i = 0; i < N; i++) {
                                const v = vis[i][hKey] as number | null;
                                if (v == null || !isFinite(v)) {
                                    prev = null;
                                    continue;
                                }
                                const rising = mode === 'delta' ? (prev != null && v >= prev) : v >= 0;
                                const x = xOf(i), yZ = subY(0), yV = subY(v);
                                ctx.fillStyle = rising ? P.histUp : P.histDown;
                                const top = Math.min(yZ, yV), h = Math.max(1, Math.abs(yV - yZ));
                                ctx.fillRect(x - candleW / 2, top, candleW, h);
                                prev = v;
                            }
                        });
                    keys.forEach((key, ki) => {
                        const suffix = key.startsWith(prefix) ? key.slice(prefix.length) : key;
                        if (suffix === histSuffix || rmeta?.series?.[suffix]?.hidden)
                            return;
                        if (ind.hiddenOutputs?.includes(suffix))
                            return;
                        const ls = subPaneLineStyle({
                            st: rmeta?.series?.[suffix], ki,
                            baseColor: ki === 0 ? color : P.seriesColors[(idx + ki + 1) % P.seriesColors.length],
                            lineWidth: ind.lineWidth, opacity: subOpacityOf(suffix),
                        });
                        withSubAlpha(subOpacityOf(suffix), () => {
                            ctx.beginPath();
                            let started = false;
                            for (let i = 0; i < N; i++) {
                                const v = vis[i][key];
                                if (v == null || !isFinite(v)) {
                                    started = false;
                                    continue;
                                }
                                const x = xOf(i), y = subY(v);
                                if (!started) {
                                    ctx.moveTo(x, y);
                                    started = true;
                                }
                                else
                                    ctx.lineTo(x, y);
                            }
                            ctx.strokeStyle = ls.stroke;
                            ctx.lineWidth = ls.width;
                            if (ls.dash)
                                ctx.setLineDash(ls.dash);
                            ctx.stroke();
                            if (ls.dash)
                                ctx.setLineDash([]);
                        });
                    });
                }
            });
            let paneLabel = paneInds.map(i => indicatorLabels.get(i.instanceId) ?? i.id.toUpperCase()).join(' · ');
            if (showIndicatorValues && paneInds.length > 0 && vis.length > 0) {
                const probeIdx = ci;
                const valueParts: string[] = [];
                for (const ind of paneInds) {
                    const dcArr = dcByInst?.get(ind.instanceId);
                    if (dcArr) {
                        const c = dcArr[S + (vis[probeIdx] ? probeIdx : N - 1)];
                        if (c)
                            valueParts.push(deltaCandleLegend(ind.id, c, fmt, { buy: deltaBuyLabel, sell: deltaSellLabel }));
                        continue;
                    }
                    const prefix = `${ind.instanceId}_`;
                    const probe = vis[probeIdx] ?? vis[N - 1];
                    const keys = Object.keys(probe).filter(k => k.startsWith(prefix));
                    if (keys.length === 0)
                        continue;
                    const firstKey = keys[0];
                    const v = probe[firstKey];
                    if (v != null && isFinite(v)) {
                        valueParts.push(`${indicatorLabels.get(ind.instanceId) ?? ind.id.toUpperCase()} ${fmt(v as number, 2)}`);
                    }
                }
                if (valueParts.length > 0)
                    paneLabel = valueParts.join('  ');
            }
            ctx.fillStyle = P.textMuted;
            ctx.font = '9px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(paneLabel, 4, paneY + 12);
        });
        if (rowPad > 0) {
            ctx.fillStyle = P.bgSub;
            ctx.fillRect(0, timeY - rowPad, chartW, rowPad);
        }
        ctx.fillStyle = P.bg;
        ctx.fillRect(0, timeY, chartW, TIME_H);
        ctx.strokeStyle = P.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, timeY);
        ctx.lineTo(chartW, timeY);
        ctx.stroke();
        const axisFontSize = spacing < 60 ? 8 : 9;
        ctx.font = `${axisFontSize}px monospace`;
        ctx.textAlign = 'center';
        let lastLabelX = -999;
        for (let i = 0; i < slotsTotal; i += tickEvery) {
            const x = xOf(i);
            if (x < 20 || x > chartW - 20)
                continue;
            const label = fmtTime(tsAt(i), timeframe);
            const labelW = ctx.measureText(label).width + 6;
            if (!axisLabelFits(x, labelW, chartW, axisReserveRef.current))
                continue;
            if (x - lastLabelX < labelW)
                continue;
            lastLabelX = x;
            ctx.strokeStyle = P.border;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, timeY);
            ctx.lineTo(x, timeY + 3);
            ctx.stroke();
            const isYearBoundary = i === 0 || chartYearOf(tsAt(i), chartTimezone, timeframe) !== chartYearOf(tsAt(i - 1), chartTimezone, timeframe);
            ctx.fillStyle = isYearBoundary ? P.text : P.textMuted;
            ctx.fillText(label, x, timeY + 17);
        }
        ctx.fillStyle = P.bg;
        ctx.fillRect(chartW, 0, PRICE_W, H);
        ctx.strokeStyle = P.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(chartW, 0);
        ctx.lineTo(chartW, H);
        ctx.stroke();
        ctx.fillStyle = P.textMuted;
        ctx.font = '9px monospace';
        ctx.textAlign = 'left';
        if (canUseLog) {
            const startExp2 = Math.floor(logMin);
            const endExp2 = Math.ceil(logMax);
            for (let exp = startExp2; exp <= endExp2; exp++) {
                for (const mult of [1, 2, 5]) {
                    const p = mult * Math.pow(10, exp);
                    if (p <= minP || p >= maxP)
                        continue;
                    const y = pToY(p);
                    if (y < 4 || y > mainH - 4)
                        continue;
                    ctx.beginPath();
                    ctx.moveTo(chartW, y);
                    ctx.lineTo(chartW + 4, y);
                    ctx.strokeStyle = P.border;
                    ctx.lineWidth = 1;
                    ctx.stroke();
                    ctx.fillStyle = mult === 1 ? P.text : P.textMuted;
                    ctx.fillText(fmt(p), chartW + 6, y + 3);
                }
            }
        }
        else if (pctTicks) {
            for (const tk of pctTicks) {
                const y = pToY(tk.price);
                if (y < 4 || y > mainH - 4)
                    continue;
                ctx.beginPath();
                ctx.moveTo(chartW, y);
                ctx.lineTo(chartW + 4, y);
                ctx.strokeStyle = P.border;
                ctx.lineWidth = 1;
                ctx.stroke();
                ctx.fillStyle = tk.pct === 0 ? P.text : P.textMuted;
                ctx.fillText(tk.label, chartW + 6, y + 3);
            }
        }
        else {
            const priceStep2 = niceStep(rangeP, 6);
            const firstP2 = Math.ceil(minP / priceStep2) * priceStep2;
            for (let p = firstP2; p < maxP; p += priceStep2) {
                const y = pToY(p);
                if (y < 4 || y > mainH - 4)
                    continue;
                ctx.beginPath();
                ctx.moveTo(chartW, y);
                ctx.lineTo(chartW + 4, y);
                ctx.strokeStyle = P.border;
                ctx.lineWidth = 1;
                ctx.stroke();
                ctx.fillStyle = P.textMuted;
                ctx.fillText(fmt(p), chartW + 6, y + 3);
            }
        }
        if (cmpLines.length > 0) {
            const cursorCi = cross && cross.ci !== undefined ? cross.ci : null;
            const hasCmpCursor = cursorCi !== null;
            const probe = cursorCi !== null ? Math.min(N - 1, Math.max(0, cursorCi - S)) : N - 1;
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'left';
            for (const { color, line } of cmpLines) {
                const k = compareLabelIdx(line.values, probe, hasCmpCursor);
                const v = k != null ? line.values[k] : null;
                const pc = k != null ? line.pct[k] : null;
                if (v == null || pc == null)
                    continue;
                const y = Math.min(mainH - 9, Math.max(9, pToY(v)));
                const paintCmp = () => {
                    ctx.fillStyle = color;
                    fillRoundRect(ctx, chartW + 1, y - 9, PRICE_W - 2, 18, 3);
                    ctx.fillStyle = P.whiteOnColor;
                    ctx.fillText(formatComparePct(pc), chartW + 6, y + 4);
                };
                if (axisMoveQ)
                    axisMoveQ.push({ key: `main:cmp:${cmpLines.findIndex(c => c.line === line)}:${color}`, y, h: 18, paint: () => {
                            ctx.font = 'bold 10px monospace';
                            ctx.textAlign = 'left';
                            paintCmp();
                        } });
                else
                    paintCmp();
            }
        }
        const visLast = vis[N - 1];
        const last = visLast;
        const axisMainReqs: Array<{
            key: string;
            y: number;
            h: number;
            fixed: boolean;
            notPrice?: boolean;
        }> = [];
        if (!replayActive) {
            const lastClose = (liveCandle && liveCandle.close > 0)
                ? liveCandle.close
                : visLast.close;
            const lastOpen = (liveCandle && liveCandle.close > 0)
                ? liveCandle.open
                : visLast.open;
            const lastY = pToY(lastClose);
            const bull2 = lastClose >= lastOpen;
            ctx.fillStyle = bull2 ? BULL : BEAR;
            fillRoundRect(ctx, chartW + 1, lastY - 9, PRICE_W - 2, 18, 3);
            ctx.fillStyle = P.whiteOnColor;
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'left';
            ctx.fillText(axisLabel(lastClose), chartW + 6, lastY + 4);
            axisMainReqs.push({ key: 'main:last', y: lastY, h: 18, fixed: true });
            {
                const remaining = chartCountdownEnd(timeframe, last.time, nowMs, chartCountdownGrid(symbol, timeframe)) - nowMs;
                const lastX = xOf(N - 1) + candleW / 2;
                if (remaining > 0) {
                    if (showLastPriceLine) {
                        ctx.strokeStyle = P.lastPriceDash;
                        ctx.lineWidth = 1;
                        ctx.setLineDash([4, 5]);
                        ctx.beginPath();
                        ctx.moveTo(lastX, lastY);
                        ctx.lineTo(chartW, lastY);
                        ctx.stroke();
                        ctx.setLineDash([]);
                    }
                    if (showCountdown) {
                        if (marketClosedLabel != null) {
                            ctx.font = 'bold 10px monospace';
                            const tw = ctx.measureText(marketClosedLabel).width;
                            const bw = Math.min(chartW - 12, tw + 14);
                            const bx = chartW - bw - 6;
                            const by = lastY + 13;
                            ctx.fillStyle = P.countdownBg;
                            fillRoundRect(ctx, bx, by, bw, 17, 3);
                            ctx.strokeStyle = P.countdownBorder;
                            ctx.lineWidth = 1;
                            ctx.strokeRect(bx, by, bw, 17);
                            ctx.fillStyle = P.countdownText;
                            ctx.textAlign = 'center';
                            ctx.fillText(marketClosedLabel, bx + bw / 2, by + 12);
                        }
                        else {
                            const label = fmtCountdown(remaining);
                            ctx.font = 'bold 10px monospace';
                            const lw = Math.min(PRICE_W - 4, ctx.measureText(label).width + 12);
                            const bx = chartW + (PRICE_W - lw) / 2;
                            const by = lastY + 13;
                            ctx.fillStyle = P.countdownBg;
                            fillRoundRect(ctx, bx, by, lw, 17, 3);
                            ctx.strokeStyle = P.countdownBorder;
                            ctx.lineWidth = 1;
                            ctx.strokeRect(bx, by, lw, 17);
                            ctx.fillStyle = P.countdownText;
                            ctx.textAlign = 'center';
                            ctx.fillText(label, chartW + PRICE_W / 2, by + 12);
                            axisMainReqs.push({ key: 'main:countdown', y: by + 8.5, h: 17, fixed: true, notPrice: true });
                        }
                    }
                }
                if (showBidAsk && isCryptoAsset) {
                    const drawBadge = (price: number, color: string, estimated: boolean, side: 'bid' | 'ask') => {
                        const y = pToY(price);
                        if (y < 4 || y > mainH - 4)
                            return;
                        if (axisMoveQ) {
                            axisMoveQ.push({ key: `main:${side}`, y, h: 14, paint: () => paintBidAsk(price, y, color, estimated) });
                            return;
                        }
                        paintBidAsk(price, y, color, estimated);
                    };
                    const paintBidAsk = (price: number, y: number, color: string, estimated: boolean) => {
                        ctx.fillStyle = color;
                        fillRoundRect(ctx, chartW + 1, y - 7, PRICE_W - 2, 14, 3);
                        ctx.fillStyle = P.whiteOnColor;
                        ctx.font = '9px monospace';
                        ctx.textAlign = 'left';
                        ctx.fillText(axisLabel(price), chartW + 6, y + 3);
                        if (estimated) {
                            ctx.save();
                            ctx.textAlign = 'right';
                            ctx.font = 'italic 8px monospace';
                            ctx.fillText('est', chartW + PRICE_W - 4, y + 3);
                            ctx.restore();
                        }
                    };
                    const top = getTopOfBook(symbol);
                    const fresh = top != null && top.bid > 0 && top.ask > 0 && (nowMs - top.receivedAt) < 6000;
                    if (fresh) {
                        drawBadge(top.bid, P.bidBadge, false, 'bid');
                        drawBadge(top.ask, P.askBadge, false, 'ask');
                    }
                    else {
                        const spread = lastClose * 0.0005;
                        drawBadge(lastClose - spread, P.bidBadge, true, 'bid');
                        drawBadge(lastClose + spread, P.askBadge, true, 'ask');
                    }
                }
            }
        }
        if (axisLabelsRef.current) {
            axisLabelsRef.current.publish('main', axisMoveQ ? mainAxisReqs(axisMainReqs, axisMoveQ) : [], { top: 0, bottom: mainH });
        }
        if (axisMoveQ && axisLabelsRef.current) {
            const reg = axisLabelsRef.current;
            const painted = paintedMainAxisRef.current;
            painted.clear();
            for (const q of placeQueued(axisMoveQ, (k) => reg.placed(k))) {
                painted.set(q.key, q.hidden ? NaN : q.y + q.dy);
                if (q.hidden)
                    continue;
                ctx.save();
                if (q.dy !== 0)
                    ctx.translate(0, q.dy);
                q.paint();
                ctx.restore();
            }
        }
        else if (paintedMainAxisRef.current.size > 0) {
            paintedMainAxisRef.current.clear();
        }
        let lockedCx: number | null = null;
        if (verticalCursorLockTime != null && chartData.length > 0) {
            let lo = 0;
            let hi = chartData.length - 1;
            let bestIdx = 0;
            while (lo <= hi) {
                const mid = (lo + hi) >> 1;
                if (chartData[mid].time <= verticalCursorLockTime) {
                    bestIdx = mid;
                    lo = mid + 1;
                }
                else {
                    hi = mid - 1;
                }
            }
            const visIdx = bestIdx - S;
            if (visIdx >= 0 && visIdx < N) {
                lockedCx = (visIdx - subFrac) * spacing + spacing / 2;
                ctx.save();
                ctx.strokeStyle = P.livePriceLine;
                ctx.lineWidth = 1.5;
                ctx.setLineDash([6, 4]);
                ctx.beginPath();
                ctx.moveTo(lockedCx, 0);
                ctx.lineTo(lockedCx, timeY);
                ctx.stroke();
                const lockedLabel = `🔒 ${fmtTime(chartData[bestIdx].time, timeframe)}`;
                ctx.font = '9px monospace';
                ctx.setLineDash([]);
                const lw2 = ctx.measureText(lockedLabel).width + 10;
                ctx.fillStyle = P.accentBlue;
                fillRoundRect(ctx, lockedCx - lw2 / 2, timeY + 2, lw2, 18, 3);
                ctx.fillStyle = P.whiteOnColor;
                ctx.textAlign = 'center';
                ctx.fillText(lockedLabel, lockedCx, timeY + 14);
                ctx.restore();
            }
        }
        if (cross && crosshairOnRef.current) {
            const cx = lockedCx ?? cross.cx;
            const crossSnapY = (y: number): number => {
                if (!(y >= 0 && y < mainH))
                    return y;
                const mode = useDrawingStore.getState().magnetMode;
                if (mode === 'off')
                    return y;
                const col = crosshairColumn(cx, spacing, subFrac, slotsTotal);
                const tCol = col === null ? NaN : tsAt(col);
                const extra = Number.isFinite(tCol) ? magnetExtraTargets({ symbol, timeframe, time: tCol }) : undefined;
                const snapped = extra ? magnetCrosshairPrice(yToP(y), mode, Math.abs(yToP(y - 10) - yToP(y)), extra) : null;
                const ys = snapped === null ? NaN : pToY(snapped);
                return Number.isFinite(ys) && ys >= 0 && ys < mainH ? ys : y;
            };
            const cy = crossSnapY(cross.cy);
            ctx.strokeStyle = P.crosshair;
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            if (lockedCx == null && cx > 0 && cx < chartW) {
                if (!cursorDotRef.current) {
                    ctx.beginPath();
                    ctx.moveTo(cx, 0);
                    ctx.lineTo(cx, timeY);
                    ctx.stroke();
                }
                const ci2 = Math.min(slotsTotal - 1, Math.max(0, Math.round(cx / spacing)));
                if (Number.isFinite(tsAt(ci2))) {
                    const label = fmtTime(tsAt(ci2), timeframe);
                    const lw = ctx.measureText(label).width + 8;
                    ctx.setLineDash([]);
                    ctx.fillStyle = P.crosshairLabelBg;
                    ctx.strokeStyle = P.accentBlue;
                    ctx.lineWidth = 1;
                    fillRoundRect(ctx, cx - lw / 2, timeY + 2, lw, 18, 3);
                    ctx.strokeRect(cx - lw / 2, timeY + 2, lw, 18);
                    ctx.fillStyle = P.text;
                    ctx.font = '9px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(label, cx, timeY + 14);
                    ctx.setLineDash([4, 4]);
                }
            }
            if (cy >= 0 && cy < mainH) {
                if (!cursorDotRef.current) {
                    ctx.beginPath();
                    ctx.moveTo(0, cy);
                    ctx.lineTo(chartW, cy);
                    ctx.stroke();
                }
                else {
                    ctx.setLineDash([]);
                    ctx.fillStyle = P.crosshair;
                    ctx.beginPath();
                    ctx.arc(cross.cx, cy, 3, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.setLineDash([4, 4]);
                }
                const priceAtY = yToP(cy);
                ctx.setLineDash([]);
                ctx.fillStyle = P.crosshairLabelBg;
                ctx.strokeStyle = P.accentBlue;
                ctx.lineWidth = 1;
                if (pctBase !== null) {
                    fillRoundRect(ctx, chartW + 1, cy - 15, PRICE_W - 2, 30, 3);
                    ctx.strokeRect(chartW + 1, cy - 15, PRICE_W - 2, 30);
                    ctx.fillStyle = P.text;
                    ctx.font = 'bold 10px monospace';
                    ctx.textAlign = 'left';
                    ctx.fillText(percentLabel(priceAtY, pctBase), chartW + 6, cy - 2);
                    ctx.fillStyle = P.textSec;
                    ctx.font = '9px monospace';
                    ctx.fillText(fmt(priceAtY), chartW + 6, cy + 10);
                }
                else {
                    fillRoundRect(ctx, chartW + 1, cy - 9, PRICE_W - 2, 18, 3);
                    ctx.strokeRect(chartW + 1, cy - 9, PRICE_W - 2, 18);
                    ctx.fillStyle = P.text;
                    ctx.font = 'bold 10px monospace';
                    ctx.textAlign = 'left';
                    ctx.fillText(fmt(priceAtY), chartW + 6, cy + 4);
                }
                ctx.setLineDash([4, 4]);
            }
            subPanes.forEach((pane, pIdx) => {
                const paneY = subStartY + pIdx * subH, paneH = subH;
                if (cy >= paneY && cy < paneY + paneH) {
                    if (!cursorDotRef.current) {
                        ctx.beginPath();
                        ctx.moveTo(0, cy);
                        ctx.lineTo(chartW, cy);
                        ctx.stroke();
                    }
                    else {
                        ctx.setLineDash([]);
                        ctx.fillStyle = P.crosshair;
                        ctx.beginPath();
                        ctx.arc(cross.cx, cy, 3, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.setLineDash([4, 4]);
                    }
                }
            });
            ctx.setLineDash([]);
        }
        const replayTouchLine = replayActive && replaySelecting && replayTouchModeRef.current
            ? replayTouchLineX(replayTouchLineRef.current, chartW - rightPadRef.current)
            : null;
        const replayCutX = replayTouchLine ?? (cross ? cross.cx : null);
        if (replayActive && replaySelecting && replayCutX !== null && replayCutX >= 0 && replayCutX < chartW - rightPadRef.current + spacing) {
            ctx.save();
            ctx.strokeStyle = P.accentRed;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(replayCutX, 0);
            ctx.lineTo(replayCutX, timeY);
            ctx.stroke();
            if (replayTouchLine !== null) {
                const gy = Math.max(12, timeY - 22), gr = 11;
                ctx.fillStyle = P.accentRed;
                ctx.beginPath();
                ctx.arc(replayCutX, gy, gr, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = P.whiteOnColor;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(replayCutX - 2, gy - 4);
                ctx.lineTo(replayCutX - 6, gy);
                ctx.lineTo(replayCutX - 2, gy + 4);
                ctx.moveTo(replayCutX + 2, gy - 4);
                ctx.lineTo(replayCutX + 6, gy);
                ctx.lineTo(replayCutX + 2, gy + 4);
                ctx.stroke();
            }
            ctx.restore();
        }
        if (showBacktestMarkers && Array.isArray(backtestTrades) && backtestTrades.length > 0) {
            const ZONE_CANDLES = 20;
            for (const t of backtestTrades) {
                if (!t)
                    continue;
                const gEntry = chartData.findIndex(c => c && c.time === t.entry_time);
                const entryIdx = gEntry >= 0
                    ? gEntry - S
                    : vis.findIndex(c => c && c.time >= t.entry_time);
                if (entryIdx < 0 || entryIdx >= vis.length)
                    continue;
                const isLong = t.direction === 'long';
                const isWin = t.pnl > 0;
                const MARKER_H = 8;
                const entryPrice = t.entry_price ?? vis[entryIdx]?.close;
                if (entryPrice == null || !isFinite(entryPrice))
                    continue;
                const tp = t.take_profit ?? (isLong ? entryPrice * 1.02 : entryPrice * 0.98);
                const sl = t.stop_loss ?? (isLong ? entryPrice * 0.99 : entryPrice * 1.01);
                const score = t.mtf_score;
                const xEntry = xOf(entryIdx);
                const gExit = t.exit_time ? chartData.findIndex(c => c && c.time === t.exit_time) : -1;
                const exitIdx = gExit >= 0 ? gExit - S : vis.findIndex(c => c && c.time >= t.exit_time);
                const zoneEnd = exitIdx >= 0 ? Math.min(entryIdx + ZONE_CANDLES, exitIdx) : entryIdx + ZONE_CANDLES;
                const xEnd = xOf(Math.min(zoneEnd, vis.length - 1));
                const entryY = pToY(entryPrice);
                const tpY = pToY(tp);
                const slY = pToY(sl);
                ctx.save();
                ctx.fillStyle = P.zoneBullFill;
                ctx.fillRect(xEntry, Math.min(entryY, tpY), xEnd - xEntry, Math.abs(tpY - entryY));
                ctx.strokeStyle = P.zoneBullStroke;
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 3]);
                ctx.strokeRect(xEntry, Math.min(entryY, tpY), xEnd - xEntry, Math.abs(tpY - entryY));
                ctx.fillStyle = P.zoneBearFill;
                ctx.fillRect(xEntry, Math.min(entryY, slY), xEnd - xEntry, Math.abs(slY - entryY));
                ctx.strokeStyle = P.zoneBearStroke;
                ctx.strokeRect(xEntry, Math.min(entryY, slY), xEnd - xEntry, Math.abs(slY - entryY));
                ctx.setLineDash([]);
                ctx.strokeStyle = P.entryLine;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(xEntry, entryY);
                ctx.lineTo(xEnd, entryY);
                ctx.stroke();
                ctx.font = 'bold 9px monospace';
                ctx.textAlign = 'right';
                const tpPct = isLong
                    ? ((tp - entryPrice) / entryPrice * 100).toFixed(1)
                    : ((entryPrice - tp) / entryPrice * 100).toFixed(1);
                ctx.fillStyle = P.tpLabelText;
                ctx.fillText(`${fmt(tp)} +${tpPct}%`, xEnd - 3, tpY + (isLong ? -3 : 11));
                const slPct = isLong
                    ? ((entryPrice - sl) / entryPrice * 100).toFixed(1)
                    : ((sl - entryPrice) / entryPrice * 100).toFixed(1);
                ctx.fillStyle = P.slLabelText;
                ctx.fillText(`${fmt(sl)} -${slPct}%`, xEnd - 3, slY + (isLong ? 11 : -3));
                if (score !== undefined && isFinite(score)) {
                    const badgeColor = score >= 65 ? P.accentGreen : score >= 50 ? P.accentYellow : P.accentRed;
                    const label = `${Math.round(score)}/100 MTF`;
                    ctx.font = 'bold 9px monospace';
                    const lw = ctx.measureText(label).width + 8;
                    const bx = xEntry + (xEnd - xEntry - lw) / 2;
                    const byTop = Math.min(entryY, tpY) - 18;
                    if (byTop > 0) {
                        ctx.fillStyle = `${badgeColor}22`;
                        fillRoundRect(ctx, bx, byTop, lw, 14, 3);
                        ctx.strokeStyle = `${badgeColor}99`;
                        ctx.lineWidth = 1;
                        ctx.strokeRect(bx, byTop, lw, 14);
                        ctx.fillStyle = badgeColor;
                        ctx.textAlign = 'center';
                        ctx.fillText(label, bx + lw / 2, byTop + 10);
                    }
                }
                ctx.restore();
                const drawMarker = (idx: number, isEntry: boolean) => {
                    if (idx < 0 || idx >= vis.length)
                        return;
                    const c = vis[idx];
                    if (!c)
                        return;
                    const mx = xOf(idx);
                    const priceForMarker = isEntry
                        ? (isLong ? c.low : c.high)
                        : (isLong ? c.high : c.low);
                    const my = pToY(priceForMarker);
                    const dir = (isEntry && isLong) || (!isEntry && !isLong) ? -1 : 1;
                    const color = isEntry ? P.accentBlue : (isWin ? P.accentGreen : P.accentRed);
                    ctx.save();
                    ctx.fillStyle = color;
                    ctx.strokeStyle = P.bg;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(mx, my + dir * -8);
                    ctx.lineTo(mx - MARKER_H, my + dir * 2);
                    ctx.lineTo(mx + MARKER_H, my + dir * 2);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                    ctx.restore();
                };
                drawMarker(entryIdx, true);
                if (exitIdx >= 0)
                    drawMarker(exitIdx, false);
            }
        }
        publishChartFrame(frameSnap);
        ctx.restore();
    }, [priceScale, chartData, view, size, cross, chartType, overlayIndicators, indicatorsByPane, indicatorKeysByInstance, timeframe, chartTimezone, getLayout, nowMs, backtestTrades, logScale, percentScale, invertScale, liveCandle, bullColor, bearColor, showGrid, showVolume, pricePrecision, showCountdown, showLastPriceLine, showBidAsk, showStatusOHLCV, lowLegendFolded, showIndicatorValues, verticalCursorLockTime, showBacktestMarkers, hasMoreHistory, symbol, oldestAvailableTime, replayActive, replaySelecting, autoPrecision, compareOverlays, ohlcvCandles, indicatorLabels, deltaBuyLabel, deltaSellLabel, isCryptoAsset, marketClosedLabel, noVolumeLabel, rightStrip]);
    useEffect(() => {
        drawFnRef.current = draw;
        cancelAnimationFrame(animRef.current);
        animRef.current = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(animRef.current);
    }, [draw]);
    useEffect(() => {
        let pending = 0;
        const off = setCoreRedraw(() => {
            if (pending !== 0)
                return;
            pending = requestAnimationFrame(() => { pending = 0; drawFnRef.current(); });
        });
        return () => { off(); if (pending !== 0)
            cancelAnimationFrame(pending); };
    }, []);
    useEffect(() => {
        const reg = axisLabelsRef.current;
        if (!reg)
            return;
        let pending = 0;
        const off = reg.subscribe(() => {
            if (pending !== 0)
                return;
            for (const [key, y] of Array.from(paintedMainAxisRef.current.entries())) {
                const p = reg.placed(key);
                const ny = p && !p.hidden ? p.y : NaN;
                if (!(Math.abs(ny - y) <= 0.5) && !(Number.isNaN(ny) && Number.isNaN(y))) {
                    pending = requestAnimationFrame(() => { pending = 0; drawFnRef.current(); });
                    return;
                }
            }
        });
        return () => { off(); if (pending !== 0)
            cancelAnimationFrame(pending); };
    }, []);
    useEffect(() => {
        if (forceDrawTick === 0)
            return;
        drawFnRef.current();
    }, [forceDrawTick]);
    useEffect(() => {
        drawFnRef.current();
    }, [crosshairOn]);
    useEffect(() => {
        if (railTvOn || cursorDot)
            drawFnRef.current();
    }, [cursorDot, railTvOn]);
    useEffect(() => {
        const el = containerRef.current;
        if (!el)
            return;
        const ro = new ResizeObserver(entries => {
            const { width, height } = entries[0].contentRect;
            setSize({ w: Math.floor(width), h: Math.floor(height) });
        });
        ro.observe(el);
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0)
            setSize({ w: Math.floor(rect.width), h: Math.floor(rect.height) });
        return () => ro.disconnect();
    }, []);
    const xToCI = useCallback((canvasX: number) => {
        const chartW = size.w - PRICE_W;
        const candleAreaW = chartW - rightPadRef.current;
        if (candleAreaW <= 0)
            return Math.floor(view.start);
        const N = view.end - view.start;
        if (N <= 0)
            return Math.floor(view.start);
        const ci = view.start + (canvasX / candleAreaW) * N;
        return Math.max(Math.floor(view.start), Math.min(Math.ceil(view.end) - 1, Math.round(ci)));
    }, [size.w, view]);
    const getPaneAt = useCallback((y: number): {
        pane: 'main' | 'vol' | number;
    } => {
        const { mainH, volY, volH, subPanes, subStartY, subH } = getLayout(size.w, size.h);
        if (y < mainH)
            return { pane: 'main' };
        if (volH > 0 && y < volY + volH)
            return { pane: 'vol' };
        for (let i = 0; i < subPanes.length; i++) {
            if (y >= subStartY + i * subH && y < subStartY + (i + 1) * subH)
                return { pane: subPanes[i] };
        }
        return { pane: 'main' };
    }, [getLayout, size]);
    const hitTestPatternAt = useCallback((cx: number, cy: number): {
        item: PatternHitItem;
        line: PatternHitLine | null;
        level: number | null;
    } | null => {
        const items = patternHitRef.current;
        if (items.length === 0)
            return null;
        for (let k = items.length - 1; k >= 0; k--) {
            const L = items[k].label;
            if (L && cx >= L.x && cx <= L.x + L.w && cy >= L.y && cy <= L.y + L.h) {
                return { item: items[k], line: null, level: null };
            }
        }
        const HIT = 6;
        let best: {
            item: PatternHitItem;
            line: PatternHitLine;
            d: number;
        } | null = null;
        for (const it of items) {
            for (const l of it.lines) {
                const d = distToSeg(cx, cy, l.x1, l.y1, l.x2, l.y2);
                if (d < HIT && (!best || d < best.d))
                    best = { item: it, line: l, d };
            }
        }
        if (!best)
            return null;
        const l = best.line;
        const tFrac = Math.abs(l.x2 - l.x1) < 1e-6 ? 0 : Math.max(0, Math.min(1, (cx - l.x1) / (l.x2 - l.x1)));
        const level = screenSegmentPriceAt(l, tFrac, frameScaleRef.current);
        return { item: best.item, line: l, level: Number.isFinite(level) ? level : null };
    }, []);
    const onMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
        const rawCx = e.clientX - rect.left, cy = e.clientY - rect.top;
        const inPriceAxis = rawCx >= size.w - PRICE_W;
        replayTouchModeRef.current = false;
        const inTimeAxis = !inPriceAxis && cy >= getLayout(size.w, size.h).timeY;
        if (!dragRef.current) {
            ;
            (e.currentTarget as HTMLCanvasElement).style.cursor = inPriceAxis ? 'ns-resize' : inTimeAxis ? 'ew-resize' : 'grab';
        }
        else if (!dragRef.current.isPriceAxis && !dragRef.current.isTimeAxis) {
            ;
            (e.currentTarget as HTMLCanvasElement).style.cursor = 'grabbing';
        }
        const { pane } = getPaneAt(cy);
        const ci = xToCI(rawCx);
        const chartW2 = size.w - PRICE_W;
        const candleAreaW2 = chartW2 - rightPadRef.current;
        const N2 = Math.max(1, view.end - view.start);
        const spacing2 = candleAreaW2 / N2;
        const relCI = ci - view.start;
        const snappedCx = relCI * spacing2 + spacing2 / 2;
        setCross({ cx: snappedCx, cy, pane, ci });
        if (!dragRef.current && patternHitRef.current.length > 0 && !inPriceAxis && !inTimeAxis) {
            const ph = hitTestPatternAt(rawCx, cy);
            const hid = ph ? `${ph.item.instanceId}:${ph.item.p.id}` : null;
            if (hid !== patternHoverIdRef.current) {
                patternHoverIdRef.current = hid;
                if (ph) {
                    const p = ph.item.p;
                    const bt = p.breakoutIdx != null ? (chartDataRef.current[p.breakoutIdx]?.time ?? null) : null;
                    setPatternTooltip({ x: e.clientX, y: e.clientY, p, breakoutTime: bt });
                }
                else {
                    setPatternTooltip(null);
                }
            }
        }
        else if (patternHoverIdRef.current !== null) {
            patternHoverIdRef.current = null;
            setPatternTooltip(null);
        }
        if (dragRef.current) {
            if (dragRef.current.isPriceAxis) {
                const dy = e.clientY - dragRef.current.y;
                const newScale = Math.max(0.25, Math.min(8.0, (dragRef.current.priceScale0 || 1) * Math.exp(dy * 0.006)));
                setPriceScale(newScale);
                return;
            }
            if (dragRef.current.isTimeAxis) {
                const dxT = e.clientX - dragRef.current.x;
                const cawT = (size.w - PRICE_W) - rightPadRef.current;
                const nvT = timeAxisZoomView(dragRef.current.s0, dragRef.current.e0, dxT, cawT, chartDataRef.current.length);
                setView({ start: nvT.start, end: nvT.end, priceOffset: dragRef.current.po0 });
                return;
            }
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            const N = chartDataRef.current.length;
            const chartW = size.w - PRICE_W;
            const candleAreaW = chartW - rightPadRef.current;
            const range = dragRef.current.e0 - dragRef.current.s0;
            const spacing = candleAreaW / Math.max(1, range);
            const shift = -dx / spacing;
            const newStart = clampViewStart(dragRef.current.s0 + shift, range, N);
            const { mainH } = getLayout(size.w, size.h);
            const newPO = verticalPanOffset(dragRef.current, dy, mainH);
            setView({ start: newStart, end: newStart + range, priceOffset: newPO });
        }
    }, [xToCI, getPaneAt, chartData.length, size.w, size.h, getLayout, view.start, view.end, setView, setPriceScale, hitTestPatternAt]);
    const globalDragMoveRef = useRef<((e: MouseEvent) => void) | null>(null);
    const globalDragUpRef = useRef<(() => void) | null>(null);
    const attachGlobalDrag = useCallback(() => {
        const onMove = (e: MouseEvent) => {
            if (!dragRef.current)
                return;
            if (dragRef.current.isPriceAxis) {
                const dy = e.clientY - dragRef.current.y;
                const newScale = Math.max(0.25, Math.min(8.0, (dragRef.current.priceScale0 || 1) * Math.exp(dy * 0.006)));
                setPriceScale(newScale);
                return;
            }
            if (dragRef.current.isTimeAxis) {
                const dxT = e.clientX - dragRef.current.x;
                const cawT = (size.w - PRICE_W) - rightPadRef.current;
                const nvT = timeAxisZoomView(dragRef.current.s0, dragRef.current.e0, dxT, cawT, chartDataRef.current.length);
                setView({ start: nvT.start, end: nvT.end, priceOffset: dragRef.current.po0 });
                return;
            }
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            const N = chartDataRef.current.length;
            const chartW = size.w - PRICE_W;
            const candleAreaW = chartW - rightPadRef.current;
            const range = dragRef.current.e0 - dragRef.current.s0;
            const spacing = candleAreaW / Math.max(1, range);
            const shift = -dx / spacing;
            const newStart = clampViewStart(dragRef.current.s0 + shift, range, N);
            const { mainH } = getLayout(size.w, size.h);
            const newPO = verticalPanOffset(dragRef.current, dy, mainH);
            setView({ start: newStart, end: newStart + range, priceOffset: newPO });
        };
        const onUp = () => {
            dragRef.current = null;
            if (canvasRef.current)
                canvasRef.current.style.cursor = 'grab';
            if (globalDragMoveRef.current)
                window.removeEventListener('mousemove', globalDragMoveRef.current);
            if (globalDragUpRef.current)
                window.removeEventListener('mouseup', globalDragUpRef.current);
            globalDragMoveRef.current = null;
            globalDragUpRef.current = null;
        };
        globalDragMoveRef.current = onMove;
        globalDragUpRef.current = onUp;
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    }, [chartData.length, size.w, size.h, getLayout, setView, setPriceScale]);
    const onMouseDown = useCallback((e: React.MouseEvent) => {
        const rect = (e.currentTarget as Element).getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const inPriceAxis = cx >= size.w - PRICE_W;
        if (inPriceAxis) {
            dragRef.current = { x: e.clientX, y: e.clientY, s0: view.start, e0: view.end, po0: view.priceOffset, isPriceAxis: true, priceScale0: priceScale };
            attachGlobalDrag();
            return;
        }
        if (cy >= getLayout(size.w, size.h).timeY) {
            dragRef.current = { x: e.clientX, y: e.clientY, s0: view.start, e0: view.end, po0: view.priceOffset, isTimeAxis: true };
            attachGlobalDrag();
            return;
        }
        {
            const r = useReplayStore.getState();
            if (r.active && r.selectingStart) {
                const idx = cutIdxFromClick(xToCI(cx), chartData.length);
                if (idx >= 0) {
                    const ts = chartData[idx].time;
                    const cs = useChartStore.getState();
                    const cursor = cs.chartType === 'renko'
                        ? cursorIdxForTs(Array.isArray(cs.candles) ? cs.candles : [], ts)
                        : idx;
                    if (cursor >= 0)
                        r.jumpTo(cursor, ts);
                }
                return;
            }
        }
        const { mainH } = getLayout(size.w, size.h);
        const S = Math.max(0, Math.min(view.start, chartData.length - 2));
        const E = Math.max(S + 2, Math.min(view.end, chartData.length));
        const vis = chartData.slice(S, E);
        let mn = Infinity, mx = -Infinity;
        for (const d of vis) {
            if (d.low < mn)
                mn = d.low;
            if (d.high > mx)
                mx = d.high;
        }
        const pr = (mx - mn) * 1.12 || 1;
        dragRef.current = { x: e.clientX, y: e.clientY, s0: view.start, e0: view.end, po0: view.priceOffset, priceRange: pr, scale0: frameScaleRef.current, cy0: cy };
        (e.currentTarget as HTMLElement).style.cursor = 'grabbing';
        attachGlobalDrag();
    }, [view, chartData, size, getLayout, priceScale, attachGlobalDrag, xToCI]);
    const onMouseUp = useCallback(() => {
        dragRef.current = null;
        if (canvasRef.current)
            canvasRef.current.style.cursor = 'grab';
    }, []);
    const onMouseLeave = useCallback(() => {
        setCross(null);
        patternHoverIdRef.current = null;
        setPatternTooltip(null);
    }, []);
    const onWheel = useCallback((e: React.WheelEvent) => {
        e.preventDefault();
        const total = chartData.length;
        if (total < 2)
            return;
        if (e.ctrlKey || e.metaKey) {
            const factor = e.deltaY > 0 ? 1.12 : 1 / 1.12;
            const newScale = Math.max(0.25, Math.min(8.0, priceScaleRef.current * factor));
            setPriceScale(newScale);
            return;
        }
        const chartW = size.w - PRICE_W;
        const candleAreaW = chartW - rightPadRef.current;
        const tv = targetViewRef.current;
        const range = tv.end - tv.start;
        if (wheelModeRef.current === 'scroll') {
            const spacing = candleAreaW / Math.max(1, range);
            const d = e.deltaX !== 0 ? e.deltaX : e.deltaY;
            const newStart = clampViewStart(tv.start + d / spacing, range, total);
            setViewAnimated({ start: newStart, end: newStart + range, priceOffset: tv.priceOffset });
            return;
        }
        const factor = e.deltaY > 0 ? 1.12 : 1 / 1.12;
        const newRange = clampZoomRange(range * factor, candleAreaW);
        const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const frac = Math.min(1, Math.max(0, cx / candleAreaW));
        const anchor = tv.start + frac * range;
        let newStart = anchor - frac * newRange;
        newStart = clampViewStart(newStart, newRange, total);
        setViewAnimated({ start: newStart, end: newStart + newRange, priceOffset: tv.priceOffset });
    }, [chartData.length, size.w, setViewAnimated, setPriceScale]);
    const hitTestIndicatorAt = useCallback((cx: number, cy: number): {
        ind: ActiveIndicator;
        level: number | null;
        isSubPane: boolean;
    } | null => {
        const geom = frameGeomRef.current;
        if (!geom || chartData.length === 0)
            return null;
        const { S, spacing, subFrac, minP, maxP, mainH } = geom;
        const canUseLog = logScale && minP > 0;
        const lMin = canUseLog ? Math.log10(Math.max(minP, LOG_PRICE_FLOOR)) : 0;
        const lMax = canUseLog ? Math.log10(Math.max(maxP, LOG_PRICE_FLOOR)) : 0;
        const lR = canUseLog ? (lMax - lMin) : 1;
        const pToYh = (p: number): number => {
            let y: number;
            if (canUseLog)
                y = mainH - ((Math.log10(Math.max(p, LOG_PRICE_FLOOR)) - lMin) / lR) * mainH;
            else
                y = mainH - ((p - minP) / Math.max(1e-9, maxP - minP)) * mainH;
            return invertScale ? mainH - y : y;
        };
        const iF = cx / spacing - 0.5 + subFrac;
        const HIT = 7;
        const resolveShift = (ind: ActiveIndicator, suffix: string): number => {
            const sh = INDICATOR_BY_ID[ind.id]?.render?.shift?.[suffix];
            if (sh == null)
                return 0;
            if (typeof sh === 'number')
                return Math.round(sh);
            const raw = ind.params?.[sh.param];
            const v = typeof raw === 'number' ? raw : Number(raw ?? 0);
            return Math.round(sh.negate ? -v : v) || 0;
        };
        if (cy <= mainH) {
            for (const ind of overlayIndicators) {
                if (ind.id.startsWith('pat_') || ind.id === 'auto_patterns')
                    continue;
                const rmeta = INDICATOR_BY_ID[ind.id]?.render;
                const prefix = `${ind.instanceId}_`;
                const keys = indicatorKeysByInstance.get(ind.instanceId) ?? [];
                for (const key of keys) {
                    const suffix = key.startsWith(prefix) ? key.slice(prefix.length) : key;
                    if (rmeta?.series?.[suffix]?.hidden || ind.hiddenOutputs?.includes(suffix))
                        continue;
                    if (seriesOpacityOverride(ind.outputOpacity, suffix) === 0)
                        continue;
                    const g = S + Math.round(iF) - resolveShift(ind, suffix);
                    const v = chartData[g]?.[key];
                    if (v != null && isFinite(v as number) && Math.abs(pToYh(v as number) - cy) < HIT) {
                        return { ind, level: v as number, isSubPane: false };
                    }
                }
                if (rmeta?.bands) {
                    for (const b of rmeta.bands) {
                        if (ind.hiddenOutputs?.includes(b.upper) || ind.hiddenOutputs?.includes(b.lower))
                            continue;
                        if (seriesOpacityOverride(ind.outputOpacity, fillOpacityKey(b.upper, b.lower)) === 0)
                            continue;
                        const g = S + Math.round(iF) - resolveShift(ind, b.upper);
                        const u = chartData[g]?.[prefix + b.upper], l = chartData[g]?.[prefix + b.lower];
                        if (u == null || l == null || !isFinite(u as number) || !isFinite(l as number))
                            continue;
                        const yA = pToYh(u as number), yB = pToYh(l as number);
                        if (cy >= Math.min(yA, yB) - 2 && cy <= Math.max(yA, yB) + 2) {
                            const level = Math.abs(yA - cy) <= Math.abs(yB - cy) ? (u as number) : (l as number);
                            return { ind, level, isSubPane: false };
                        }
                    }
                }
            }
        }
        else {
            const L = getLayout(size.w, size.h);
            if (cy >= L.subStartY && cy < L.subStartY + L.subTotal) {
                const paneIdx = Math.floor((cy - L.subStartY) / L.subH);
                const paneNo = L.subPanes[paneIdx];
                const ind = safeActiveIndicators.find(i => i && i.visible && i.pane === paneNo);
                if (ind)
                    return { ind, level: null, isSubPane: true };
            }
        }
        return null;
    }, [chartData, logScale, invertScale, overlayIndicators, indicatorKeysByInstance,
        safeActiveIndicators, getLayout, size.w, size.h]);
    const onDblClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        if (cx >= size.w - PRICE_W) {
            e.stopPropagation();
            setPriceScale(1.0);
            return;
        }
        const hit = hitTestIndicatorAt(cx, cy);
        if (hit) {
            e.stopPropagation();
            setIndicatorSettingsFor(hit.ind.instanceId);
            return;
        }
        const pHit = hitTestPatternAt(cx, cy);
        if (pHit) {
            e.stopPropagation();
            setIndicatorSettingsFor(pHit.item.instanceId);
            return;
        }
        setView(v => ({ ...v, priceOffset: 0 }));
    }, [size.w, setPriceScale, setView, hitTestIndicatorAt, hitTestPatternAt, setIndicatorSettingsFor]);
    const onTouchStart = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        const touches = Array.from(e.touches);
        if (touches.length === 1) {
            const { mainH } = getLayout(size.w, size.h);
            const S = Math.max(0, Math.min(view.start, chartData.length - 2));
            const E = Math.max(S + 2, Math.min(view.end, chartData.length));
            const vis = chartData.slice(S, E);
            let mn = Infinity, mx = -Infinity;
            for (const d of vis) {
                if (d.low < mn)
                    mn = d.low;
                if (d.high > mx)
                    mx = d.high;
            }
            const pr = (mx - mn) * 1.12 || 1;
            const cy0 = touches[0].clientY - (e.currentTarget as HTMLCanvasElement).getBoundingClientRect().top;
            dragRef.current = { x: touches[0].clientX, y: touches[0].clientY, s0: view.start, e0: view.end, po0: view.priceOffset, priceRange: pr, scale0: frameScaleRef.current, cy0 };
            touchRef.current = { lastDist: null };
        }
        else if (touches.length === 2) {
            dragRef.current = null;
            const dist = Math.hypot(touches[1].clientX - touches[0].clientX, touches[1].clientY - touches[0].clientY);
            touchRef.current = { lastDist: dist };
        }
    }, [view, chartData, size.w, size.h, getLayout]);
    const onTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        const touches = Array.from(e.touches);
        if (touches.length === 1 && dragRef.current) {
            const touch = touches[0];
            const dx = touch.clientX - dragRef.current.x;
            const dy = touch.clientY - dragRef.current.y;
            const N = chartData.length;
            const chartW = size.w - PRICE_W;
            const candleAreaW = chartW - rightPadRef.current;
            const range = dragRef.current.e0 - dragRef.current.s0;
            const spacing = candleAreaW / Math.max(1, range);
            const shift = -dx / spacing;
            const newStart = clampViewStart(dragRef.current.s0 + shift, range, N);
            const { mainH } = getLayout(size.w, size.h);
            const newPO = verticalPanOffset(dragRef.current, dy, mainH);
            setView({ start: newStart, end: newStart + range, priceOffset: newPO });
            const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
            const cx = touch.clientX - rect.left;
            const cy = touch.clientY - rect.top;
            const { pane } = getPaneAt(cy);
            setCross({ cx, cy, pane });
        }
        else if (touches.length === 2 && touchRef.current && touchRef.current.lastDist !== null) {
            const dist = Math.hypot(touches[1].clientX - touches[0].clientX, touches[1].clientY - touches[0].clientY);
            const prevDist = touchRef.current.lastDist;
            if (prevDist && prevDist > 0) {
                const scale = dist / prevDist;
                const tv = targetViewRef.current;
                const range = tv.end - tv.start;
                const chartW = size.w - PRICE_W;
                const candleAreaW = chartW - rightPadRef.current;
                const newRange = clampZoomRange(range / scale, candleAreaW);
                const midX = (touches[0].clientX + touches[1].clientX) / 2;
                const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
                const cx = midX - rect.left;
                const frac = Math.min(1, Math.max(0, cx / candleAreaW));
                const anchor = tv.start + frac * range;
                const newStart = clampViewStart(anchor - frac * newRange, newRange, chartData.length);
                setViewAnimated({ start: newStart, end: newStart + newRange, priceOffset: tv.priceOffset });
            }
            touchRef.current = { lastDist: dist };
        }
    }, [view, chartData, size.w, size.h, getLayout, getPaneAt, setView, setViewAnimated]);
    const onTouchEnd = useCallback((e: React.TouchEvent) => {
        e.preventDefault();
        if (e.touches.length === 0) {
            dragRef.current = null;
            touchRef.current = null;
            setCross(null);
        }
        else if (e.touches.length === 1) {
            const touch = e.touches[0];
            const pr = visiblePriceRange(chartData, view.start, view.end);
            const cy0 = touch.clientY - (e.currentTarget as HTMLCanvasElement).getBoundingClientRect().top;
            dragRef.current = { x: touch.clientX, y: touch.clientY, s0: view.start, e0: view.end, po0: view.priceOffset, priceRange: pr, scale0: frameScaleRef.current, cy0 };
            touchRef.current = { lastDist: null };
        }
    }, [view, chartData]);
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const nativeMouseDown = (e: MouseEvent) => {
            if (e.button !== 0)
                return;
            const rect = canvas.getBoundingClientRect();
            const cx = e.clientX - rect.left;
            const cy = e.clientY - rect.top;
            const inPriceAxis = cx >= size.w - PRICE_W;
            const cv = viewRef.current;
            if (inPriceAxis) {
                dragRef.current = { x: e.clientX, y: e.clientY, s0: cv.start, e0: cv.end, po0: cv.priceOffset, isPriceAxis: true, priceScale0: priceScaleRef.current };
            }
            else if (cy >= getLayout(size.w, size.h).timeY) {
                dragRef.current = { x: e.clientX, y: e.clientY, s0: cv.start, e0: cv.end, po0: cv.priceOffset, isTimeAxis: true };
            }
            else {
                const r = useReplayStore.getState();
                if (r.active && r.selectingStart)
                    return;
                const { mainH } = getLayout(size.w, size.h);
                const S = Math.max(0, Math.min(cv.start, chartData.length - 2));
                const E = Math.max(S + 2, Math.min(cv.end, chartData.length));
                const vis = chartData.slice(S, E);
                let mn = Infinity, mx = -Infinity;
                for (const d of vis) {
                    if (d.low < mn)
                        mn = d.low;
                    if (d.high > mx)
                        mx = d.high;
                }
                const pr = (mx - mn) * 1.12 || 1;
                dragRef.current = { x: e.clientX, y: e.clientY, s0: cv.start, e0: cv.end, po0: cv.priceOffset, priceRange: pr, scale0: frameScaleRef.current, cy0: cy };
                canvas.style.cursor = 'grabbing';
            }
            if (globalDragMoveRef.current)
                window.removeEventListener('mousemove', globalDragMoveRef.current);
            if (globalDragUpRef.current)
                window.removeEventListener('mouseup', globalDragUpRef.current);
            const onMove = (me: MouseEvent) => {
                if (!dragRef.current)
                    return;
                if (dragRef.current.isPriceAxis) {
                    setPriceScale(priceAxisDragScale(dragRef.current.priceScale0, me.clientY - dragRef.current.y));
                    return;
                }
                if (dragRef.current.isTimeAxis) {
                    const dxT = me.clientX - dragRef.current.x;
                    const cawT = (size.w - PRICE_W) - rightPadRef.current;
                    const nvT = timeAxisZoomView(dragRef.current.s0, dragRef.current.e0, dxT, cawT, chartDataRef.current.length);
                    setView({ start: nvT.start, end: nvT.end, priceOffset: dragRef.current.po0 });
                    return;
                }
                const dx = me.clientX - dragRef.current.x;
                const dy = me.clientY - dragRef.current.y;
                const N = chartDataRef.current.length;
                const chartW = size.w - PRICE_W;
                const candleAreaW = chartW - rightPadRef.current;
                const range = dragRef.current.e0 - dragRef.current.s0;
                const spacing = candleAreaW / Math.max(1, range);
                const shift = -dx / spacing;
                const newStart = clampViewStart(dragRef.current.s0 + shift, range, N);
                const { mainH } = getLayout(size.w, size.h);
                const newPO = verticalPanOffset(dragRef.current, dy, mainH);
                setView({ start: newStart, end: newStart + range, priceOffset: newPO });
            };
            const onUp = () => {
                dragRef.current = null;
                canvas.style.cursor = 'grab';
                if (globalDragMoveRef.current)
                    window.removeEventListener('mousemove', globalDragMoveRef.current);
                if (globalDragUpRef.current)
                    window.removeEventListener('mouseup', globalDragUpRef.current);
                globalDragMoveRef.current = null;
                globalDragUpRef.current = null;
            };
            globalDragMoveRef.current = onMove;
            globalDragUpRef.current = onUp;
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        };
        const nativeWheel = (e: WheelEvent) => {
            e.preventDefault();
            const total = chartData.length;
            if (total < 2)
                return;
            if (e.ctrlKey || e.metaKey) {
                const factor = e.deltaY > 0 ? 1.12 : 1 / 1.12;
                const newScale = Math.max(0.25, Math.min(8.0, priceScaleRef.current * factor));
                setPriceScale(newScale);
                return;
            }
            const chartW = size.w - PRICE_W;
            const candleAreaW = chartW - rightPadRef.current;
            const tv = targetViewRef.current;
            const range = tv.end - tv.start;
            if (wheelModeRef.current === 'scroll') {
                const spacing = candleAreaW / Math.max(1, range);
                const d = e.deltaX !== 0 ? e.deltaX : e.deltaY;
                const newStart = clampViewStart(tv.start + d / spacing, range, total);
                setViewAnimated({ start: newStart, end: newStart + range, priceOffset: tv.priceOffset });
                return;
            }
            const factor = e.deltaY > 0 ? 1.12 : 1 / 1.12;
            const newRange = clampZoomRange(range * factor, candleAreaW, wheelMinSlot(candleAreaW, range, touchZoomUsedRef.current));
            const rect = canvas.getBoundingClientRect();
            const cx = e.clientX - rect.left;
            const frac = Math.min(1, Math.max(0, cx / candleAreaW));
            const anchor = tv.start + frac * range;
            let newStart = anchor - frac * newRange;
            newStart = clampViewStart(newStart, newRange, total);
            setViewAnimated({ start: newStart, end: newStart + newRange, priceOffset: tv.priceOffset });
        };
        const touchZoomCtx = (): {
            phone: boolean;
            ofPhone: boolean;
        } => {
            let phone = false;
            try {
                phone = typeof window !== 'undefined' && !!window.matchMedia?.(PHONE_VIEWPORT_QUERY).matches;
            }
            catch {
                phone = false;
            }
            if (!phone)
                return { phone: false, ofPhone: false };
            const cs = useChartStore.getState();
            const of2 = useOrderFlow2Store.getState();
            const of = cs.chartType === 'footprint' || (of2.on === true && of2.active[String(cs.symbol ?? '').toUpperCase()] === true);
            return { phone: true, ofPhone: of };
        };
        const touchMinReal = (range: number) => touchMinRealVisible(touchZoomCtx().phone, range);
        const beginTouchViewGesture = (): View => {
            const N = chartData.length;
            let cv = viewRef.current;
            if (!touchNoLiveSnapRef.current && cv.end >= N - chartLiveSnapZone(cv.end - cv.start) && cv.end < N && cv.end > cv.start) {
                cv = { ...cv, end: N };
                viewRef.current = cv;
                targetViewRef.current = cv;
                setView(cv);
            }
            touchNoLiveSnapRef.current = true;
            return cv;
        };
        const lockPaintedNow = (): PriceRangeAbs | null => {
            const fg = frameGeomRef.current;
            return fg && Number.isFinite(fg.minP) && Number.isFinite(fg.maxP) && fg.maxP > fg.minP ? { minP: fg.minP, maxP: fg.maxP } : null;
        };
        const currentLock = (): PriceRangeAbs | null => {
            const lk = touchPriceLockRef.current;
            if (lk && !lk.blend && !lk.release)
                return { minP: lk.minP, maxP: lk.maxP };
            return lockPaintedNow();
        };
        const lockAxisInfo = (r: PriceRangeAbs) => {
            const raw = frameRawRangeRef.current;
            const logScale = raw?.logScale ?? false;
            return { log: lockIsLog(logScale, r.minP), logScale, invert: raw?.invert ?? false, mainH: frameGeomRef.current?.mainH ?? getLayout(size.w, size.h).mainH };
        };
        const runBlendLoop = () => {
            cancelAnimationFrame(touchBlendRafRef.current);
            const t0 = performance.now();
            const step = (now: number) => {
                drawFnRef.current();
                const lk = touchPriceLockRef.current;
                if (!lk?.blend)
                    return;
                if (now - t0 > LOCK_BLEND_MS + 60) {
                    touchPriceLockRef.current = null;
                    drawFnRef.current();
                    return;
                }
                touchBlendRafRef.current = requestAnimationFrame(step);
            };
            touchBlendRafRef.current = requestAnimationFrame(step);
        };
        const blendLockToAuto = () => {
            const lk = touchPriceLockRef.current;
            if (!lk || lk.blend || lk.release)
                return;
            touchPriceLockRef.current = { minP: lk.minP, maxP: lk.maxP, blend: { t0: performance.now(), dur: LOCK_BLEND_MS } };
            runBlendLoop();
        };
        const releaseTouchLockNow = () => {
            cancelAnimationFrame(touchReleaseRafRef.current);
            const lk = touchPriceLockRef.current;
            if (!lk || lk.blend || lk.release)
                return;
            const raw = frameRawRangeRef.current;
            const rowPx = phoneRowReserveRef.current;
            const lkU = rowPx > 0 && raw
                ? unreserveBottomPx({ minP: lk.minP, maxP: lk.maxP }, frameGeomRef.current?.mainH ?? 0, rowPx, raw.logScale, raw.invert)
                : { minP: lk.minP, maxP: lk.maxP };
            const rel0 = raw ? priceLockToRelative({ minP: lkU.minP, maxP: lkU.maxP, lo: raw.lo, hi: raw.hi, logScale: raw.logScale }) : null;
            if (!rel0 || !raw) {
                touchPriceLockRef.current = null;
                return;
            }
            const rel = clampReleaseScale({ ...rel0, lo: raw.lo, hi: raw.hi, logScale: raw.logScale, minP: lkU.minP, maxP: lkU.maxP });
            const o = rel.priceOffset;
            touchPriceLockRef.current = rel.clamped
                ? { minP: lk.minP, maxP: lk.maxP, blend: { t0: performance.now(), dur: LOCK_BLEND_MS } }
                : { minP: lk.minP, maxP: lk.maxP, release: { s: rel.priceScale, o, at: performance.now() } };
            viewRef.current = { ...viewRef.current, priceOffset: o };
            targetViewRef.current = { ...targetViewRef.current, priceOffset: o };
            priceScaleRef.current = rel.priceScale;
            setPriceScale(rel.priceScale);
            setViewState(prev => (prev.priceOffset === o ? prev : { ...prev, priceOffset: o }));
            if (rel.clamped)
                runBlendLoop();
        };
        const scheduleLockRelease = () => {
            cancelAnimationFrame(touchReleaseRafRef.current);
            touchReleaseRafRef.current = requestAnimationFrame(() => {
                if (dragRef.current || touchRef.current || touchInertiaRef.current)
                    return;
                releaseTouchLockNow();
            });
        };
        const finishFreeGesture = () => {
            if (touchNoLiveSnapRef.current) {
                const N = chartDataRef.current.length;
                const t = targetViewRef.current;
                if (t.end >= N - chartLiveSnapZone(t.end - t.start) && t.end < N)
                    setViewAnimated({ ...t, start: t.start + (N - t.end), end: N });
            }
            scheduleLockRelease();
        };
        const stopTouchInertia = (finish: boolean) => {
            const st = touchInertiaRef.current;
            if (!st)
                return;
            cancelAnimationFrame(st.raf);
            st.off?.();
            touchInertiaRef.current = null;
            if (finish)
                finishFreeGesture();
        };
        const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const startTouchInertia = (vx: number, vy: number, freeY: boolean) => {
            const st: {
                raf: number;
                off?: () => void;
            } = { raf: 0 };
            touchInertiaRef.current = st;
            const onAnyTouch = (ev: TouchEvent) => { if (ev.target !== canvas)
                stopTouchInertia(true); };
            window.addEventListener('touchstart', onAnyTouch, { capture: true, passive: true });
            st.off = () => window.removeEventListener('touchstart', onAnyTouch, { capture: true });
            const t0 = performance.now();
            let lastX = 0, lastY = 0;
            const caw = (size.w - PRICE_W) - rightPadRef.current;
            const step = (now: number) => {
                if (touchInertiaRef.current !== st)
                    return;
                const t = now - t0;
                const X = inertiaOffset(vx, t);
                const Y = freeY ? inertiaOffset(vy, t) : 0;
                const ddx = X - lastX, ddy = Y - lastY;
                lastX = X;
                lastY = Y;
                const cv = viewRef.current;
                const range = cv.end - cv.start;
                const N = chartDataRef.current.length;
                const ns = clampViewStart(cv.start - ddx / (caw / Math.max(1, range)), range, N, touchMinReal(range));
                const lk = touchPriceLockRef.current;
                if (freeY && ddy !== 0 && lk && !lk.blend && !lk.release) {
                    const ax = lockAxisInfo(lk);
                    touchPriceLockRef.current = lockPanZoom({ lock: lk, log: ax.log, invert: ax.invert, mainH: ax.mainH, y0: 0, y1: ddy });
                }
                setView({ start: ns, end: ns + range, priceOffset: cv.priceOffset });
                if (ddx > 0)
                    prefetchHistoryForTouch(ns);
                const stuck = ns === cv.start && !freeY;
                if (stuck || inertiaDone(vx, freeY ? vy : 0, t)) {
                    st.off?.();
                    touchInertiaRef.current = null;
                    finishFreeGesture();
                    return;
                }
                st.raf = requestAnimationFrame(step);
            };
            st.raf = requestAnimationFrame(step);
        };
        const goLiveAuto = () => {
            stopTouchInertia(false);
            cancelAnimationFrame(touchReleaseRafRef.current);
            const lk = touchPriceLockRef.current;
            if (lk && !lk.release)
                blendLockToAuto();
            else
                touchPriceLockRef.current = null;
            setPriceScale(1.0);
            const N = chartDataRef.current.length;
            setViewAnimated(t => { const r = t.end - t.start; return { start: N - r, end: N, priceOffset: 0 }; });
        };
        const beginFreePan = (t: Touch, cy: number) => {
            const cv = beginTouchViewGesture();
            const pr = visiblePriceRange(chartDataRef.current, cv.start, cv.end);
            dragRef.current = { x: t.clientX, y: t.clientY, s0: cv.start, e0: cv.end, po0: cv.priceOffset, lockY: true, touch: true, priceRange: pr, scale0: frameScaleRef.current, cy0: cy };
            touchRef.current = { lastDist: null };
            cancelAnimationFrame(touchReleaseRafRef.current);
            const prev = touchPriceLockRef.current;
            const hadLock = !!prev && !prev.blend;
            const lock = currentLock();
            touchPriceLockRef.current = lock ? { ...lock } : null;
            touchFreeRef.current = {
                intent: 'pending',
                auto: !hadLock && priceScaleRef.current === 1 && cv.priceOffset === 0,
                lock0: lock, yAnchor: cy, yDecision: cy, pinched: false, lockStart: lock,
                samples: [{ x: t.clientX, y: t.clientY, at: performance.now() }],
            };
        };
        const moveFreePan = (touch: Touch) => {
            const d = dragRef.current;
            const fr = touchFreeRef.current;
            if (!d || !fr)
                return;
            const rect = canvas.getBoundingClientRect();
            const cx = touch.clientX - rect.left;
            const cy = touch.clientY - rect.top;
            const dxT = touch.clientX - d.x;
            const dyT = touch.clientY - d.y;
            pushTouchSample(fr.samples, { x: touch.clientX, y: touch.clientY, at: performance.now() });
            if (fr.intent === 'pending') {
                const it = touchPanIntent(dxT, dyT);
                if (it === 'horizontal') {
                    fr.intent = 'horizontal';
                    fr.yDecision = cy;
                    fr.yAnchor = null;
                    if (fr.auto) {
                        blendLockToAuto();
                        fr.lock0 = null;
                    }
                    else
                        fr.lock0 = currentLock();
                }
                else if (it === 'free') {
                    fr.intent = 'free';
                }
            }
            else if (fr.intent === 'horizontal' && shouldReleaseY(fr.yDecision, cy)) {
                const cur = currentLock();
                if (cur) {
                    touchPriceLockRef.current = { ...cur };
                    fr.lock0 = cur;
                    fr.yAnchor = cy;
                    fr.intent = 'free';
                }
            }
            const N = chartDataRef.current.length;
            const caw = (size.w - PRICE_W) - rightPadRef.current;
            const range = d.e0 - d.s0;
            const newStart = clampViewStart(d.s0 - dxT / (caw / Math.max(1, range)), range, N, touchMinReal(range));
            if (fr.lock0 && fr.yAnchor !== null) {
                const ax = lockAxisInfo(fr.lock0);
                touchPriceLockRef.current = lockPanZoom({ lock: fr.lock0, log: ax.log, invert: ax.invert, mainH: ax.mainH, y0: fr.yAnchor, y1: cy });
            }
            setView({ start: newStart, end: newStart + range, priceOffset: d.po0 });
            if (dxT > 0)
                prefetchHistoryForTouch(newStart);
            const { pane } = getPaneAt(cy);
            setCross({ cx, cy, pane });
        };
        const replayCaw = () => (size.w - PRICE_W) - rightPadRef.current;
        const replaySelectingNow = () => { const r = useReplayStore.getState(); return r.active && r.selectingStart; };
        const clearReplayCut = () => {
            const c = replayCutRef.current;
            if (c)
                window.clearTimeout(c.timer);
            replayCutRef.current = null;
        };
        const cutReplayAtX = (x: number) => {
            const r = useReplayStore.getState();
            if (!r.active || !r.selectingStart)
                return;
            const data = chartDataRef.current;
            const idx = cutIdxFromClick(candleIdxAtX(x, viewRef.current, replayCaw()), data.length);
            if (idx < 0)
                return;
            const ts = data[idx].time;
            const cs = useChartStore.getState();
            const cursor = cs.chartType === 'renko' ? cursorIdxForTs(Array.isArray(cs.candles) ? cs.candles : [], ts) : idx;
            if (cursor >= 0)
                r.jumpTo(cursor, ts);
        };
        const moveReplayLine = (clientX: number, clientY: number) => {
            const rect = canvas.getBoundingClientRect();
            const cy = clientY - rect.top;
            replayTouchLineRef.current = clampReplayLineX(clientX - rect.left, replayCaw());
            const { pane } = getPaneAt(cy);
            setCross({ cx: replayTouchLineRef.current, cy, pane });
        };
        const dropPanForReplayLine = () => {
            const d = dragRef.current;
            const fr = touchFreeRef.current;
            dragRef.current = null;
            touchRef.current = null;
            touchFreeRef.current = null;
            if (d && !d.isPriceAxis && !d.isTimeAxis)
                setView({ start: d.s0, end: d.e0, priceOffset: d.po0 });
            if (fr && fr.intent === 'pending' && fr.auto)
                blendLockToAuto();
            finishFreeGesture();
        };
        const nativeTouchStart = (e: TouchEvent) => {
            e.preventDefault();
            const touches = Array.from(e.touches);
            const freeTouch = touchFreeOnRef.current;
            if (freeTouch)
                stopTouchInertia(false);
            replayTouchModeRef.current = true;
            clearReplayCut();
            if (touches.length === 1) {
                const rect0 = canvas.getBoundingClientRect();
                const cx0 = touches[0].clientX - rect0.left;
                const cy0t = touches[0].clientY - rect0.top;
                const region = touchRegion({ cx: cx0, cy: cy0t, width: size.w, priceW: PRICE_W, timeY: getLayout(size.w, size.h).timeY });
                touchTapRef.current = { down: { x: touches[0].clientX, y: touches[0].clientY, at: performance.now() }, travel: 0, region };
                if (region === 'plot' && replaySelectingNow()) {
                    const lineX = replayTouchLineX(replayTouchLineRef.current, replayCaw());
                    if (replayTouchStartMode(cx0, lineX) === 'drag') {
                        dragRef.current = null;
                        touchRef.current = null;
                        touchFreeRef.current = null;
                        finishFreeGesture();
                        replayCutRef.current = { mode: 'drag', timer: 0, x: touches[0].clientX, y: touches[0].clientY };
                        moveReplayLine(touches[0].clientX, touches[0].clientY);
                        return;
                    }
                    const cut: {
                        mode: 'pending' | 'drag';
                        timer: number;
                        x: number;
                        y: number;
                    } = { mode: 'pending', timer: 0, x: touches[0].clientX, y: touches[0].clientY };
                    cut.timer = window.setTimeout(() => {
                        const tt = touchTapRef.current;
                        if (replayCutRef.current !== cut || !canvas.isConnected || !tt || tt.travel > REPLAY_HOLD_SLOP_PX || !replaySelectingNow())
                            return;
                        cut.mode = 'drag';
                        dropPanForReplayLine();
                        moveReplayLine(cut.x, cut.y);
                        try {
                            navigator.vibrate?.(10);
                        }
                        catch { }
                    }, REPLAY_HOLD_MS);
                    replayCutRef.current = cut;
                }
                if (freeTouch && region !== 'plot') {
                    touchFreeRef.current = null;
                    releaseTouchLockNow();
                }
                if (freeTouch && region === 'plot') {
                    beginFreePan(touches[0], cy0t);
                    return;
                }
                if (region !== 'plot') {
                    const cv = viewRef.current;
                    dragRef.current = region === 'priceAxis'
                        ? { x: touches[0].clientX, y: touches[0].clientY, s0: cv.start, e0: cv.end, po0: cv.priceOffset, isPriceAxis: true, priceScale0: priceScaleRef.current, touch: true }
                        : { x: touches[0].clientX, y: touches[0].clientY, s0: cv.start, e0: cv.end, po0: cv.priceOffset, isTimeAxis: true, touch: true };
                    touchRef.current = { lastDist: null };
                    return;
                }
                const { mainH } = getLayout(size.w, size.h);
                const cv = beginTouchViewGesture();
                const S = Math.max(0, Math.min(cv.start, chartData.length - 2));
                const E = Math.max(S + 2, Math.min(cv.end, chartData.length));
                const vis = chartData.slice(S, E);
                let mn = Infinity, mx = -Infinity;
                for (const d of vis) {
                    if (d.low < mn)
                        mn = d.low;
                    if (d.high > mx)
                        mx = d.high;
                }
                const pr = (mx - mn) * 1.12 || 1;
                const cy0 = touches[0].clientY - canvas.getBoundingClientRect().top;
                const lockY = !touchPanMovesY(priceScaleRef.current, cv.priceOffset);
                dragRef.current = { x: touches[0].clientX, y: touches[0].clientY, s0: cv.start, e0: cv.end, po0: cv.priceOffset, lockY, touch: true, priceRange: pr, scale0: frameScaleRef.current, cy0 };
                touchRef.current = { lastDist: null };
            }
            else if (touches.length === 2) {
                dragRef.current = null;
                touchTapRef.current = null;
                beginTouchViewGesture();
                const dist = Math.hypot(touches[1].clientX - touches[0].clientX, touches[1].clientY - touches[0].clientY);
                const cawS = (size.w - PRICE_W) - rightPadRef.current;
                const lastMid = Math.min(cawS, Math.max(0, (touches[0].clientX + touches[1].clientX) / 2 - canvas.getBoundingClientRect().left));
                touchRef.current = { lastDist: dist, lastMid };
                if (freeTouch) {
                    const mainHP = frameGeomRef.current?.mainH ?? getLayout(size.w, size.h).mainH;
                    const lastMidY = Math.min(mainHP, Math.max(0, (touches[0].clientY + touches[1].clientY) / 2 - canvas.getBoundingClientRect().top));
                    cancelAnimationFrame(touchReleaseRafRef.current);
                    const prevLock = touchPriceLockRef.current;
                    const lock = currentLock();
                    touchPriceLockRef.current = lock ? { ...lock } : null;
                    touchRef.current = { lastDist: dist, lastMid, lastSep: { dx: touches[1].clientX - touches[0].clientX, dy: touches[1].clientY - touches[0].clientY }, lastMidY };
                    const fr = touchFreeRef.current;
                    touchFreeRef.current = {
                        intent: 'free',
                        auto: fr ? fr.auto : (!prevLock && priceScaleRef.current === 1 && viewRef.current.priceOffset === 0),
                        lock0: null, yAnchor: null, yDecision: lastMidY, pinched: true, lockStart: fr ? fr.lockStart : lock, samples: [],
                    };
                }
            }
        };
        const prefetchHistoryForTouch = (newStart: number) => {
            if (!viewInitializedRef.current)
                return;
            const now = performance.now();
            if (now - touchPrefetchAtRef.current < 500)
                return;
            const st = useChartStore.getState();
            const threshold = Math.max(50, Math.floor(st.candles.length * 0.05));
            if (newStart > threshold || !st.hasMoreHistory || st.isLoadingHistory || st.needsHistoryBefore != null || st.lazyLoadError)
                return;
            const oldest = st.candles[0]?.time;
            if (!oldest)
                return;
            touchPrefetchAtRef.current = now;
            st.requestHistoryBefore(oldest);
        };
        const nativeTouchMove = (e: TouchEvent) => {
            e.preventDefault();
            const touches = Array.from(e.touches);
            if (touches.length === 1 && touchTapRef.current) {
                const tt = touchTapRef.current;
                tt.travel = Math.max(tt.travel, Math.hypot(touches[0].clientX - tt.down.x, touches[0].clientY - tt.down.y));
            }
            const rc = replayCutRef.current;
            if (rc && touches.length === 1) {
                rc.x = touches[0].clientX;
                rc.y = touches[0].clientY;
                if (rc.mode === 'drag') {
                    if (replaySelectingNow())
                        moveReplayLine(rc.x, rc.y);
                    return;
                }
                if ((touchTapRef.current?.travel ?? 0) > REPLAY_HOLD_SLOP_PX)
                    clearReplayCut();
            }
            if (touches.length === 1 && dragRef.current?.isPriceAxis) {
                setPriceScale(priceAxisDragScale(dragRef.current.priceScale0, touches[0].clientY - dragRef.current.y));
                return;
            }
            if (touches.length === 1 && dragRef.current?.isTimeAxis) {
                const cawT = (size.w - PRICE_W) - rightPadRef.current;
                const zc = touchZoomCtx();
                const nvT = timeAxisZoomView(dragRef.current.s0, dragRef.current.e0, touches[0].clientX - dragRef.current.x, cawT, chartDataRef.current.length, TOUCH_MIN_SLOT, { minVisible: touchMinVisible(zc.ofPhone, dragRef.current.e0 - dragRef.current.s0), phone: zc.phone });
                touchZoomUsedRef.current = true;
                setView({ start: nvT.start, end: nvT.end, priceOffset: dragRef.current.po0 });
                return;
            }
            if (touches.length === 1 && dragRef.current && touchFreeRef.current && touchFreeOnRef.current) {
                moveFreePan(touches[0]);
                return;
            }
            if (touches.length === 1 && dragRef.current) {
                const touch = touches[0];
                const dx = touch.clientX - dragRef.current.x;
                const dy = dragRef.current.lockY ? 0 : touch.clientY - dragRef.current.y;
                const N = chartDataRef.current.length;
                const chartW = size.w - PRICE_W;
                const candleAreaW = chartW - rightPadRef.current;
                const range = dragRef.current.e0 - dragRef.current.s0;
                const spacing = candleAreaW / Math.max(1, range);
                const shift = -dx / spacing;
                const newStart = clampViewStart(dragRef.current.s0 + shift, range, N, touchMinReal(range));
                const { mainH } = getLayout(size.w, size.h);
                const newPO = verticalPanOffset(dragRef.current, dy, mainH);
                setView({ start: newStart, end: newStart + range, priceOffset: newPO });
                if (dx > 0)
                    prefetchHistoryForTouch(newStart);
                const rect = canvas.getBoundingClientRect();
                const cx = touch.clientX - rect.left;
                const cy = touch.clientY - rect.top;
                const { pane } = getPaneAt(cy);
                setCross({ cx, cy, pane });
            }
            else if (touches.length === 2 && touchRef.current && touchRef.current.lastDist !== null) {
                const dist = Math.hypot(touches[1].clientX - touches[0].clientX, touches[1].clientY - touches[0].clientY);
                const prevDist = touchRef.current.lastDist;
                const chartW = size.w - PRICE_W;
                const candleAreaW = chartW - rightPadRef.current;
                const midRaw = (touches[0].clientX + touches[1].clientX) / 2 - canvas.getBoundingClientRect().left;
                const midX = Math.min(candleAreaW, Math.max(0, midRaw));
                const prevMid = touchRef.current.lastMid ?? midX;
                const freePinch = touchFreeOnRef.current && touchFreeRef.current && touchRef.current.lastSep;
                const sep = { dx: touches[1].clientX - touches[0].clientX, dy: touches[1].clientY - touches[0].clientY };
                const mainHP = freePinch ? (frameGeomRef.current?.mainH ?? getLayout(size.w, size.h).mainH) : 0;
                const midY = freePinch ? Math.min(mainHP, Math.max(0, (touches[0].clientY + touches[1].clientY) / 2 - canvas.getBoundingClientRect().top)) : 0;
                const axes = freePinch && touchRef.current.lastSep ? pinchAxisScales(touchRef.current.lastSep, sep) : null;
                if (prevDist && prevDist > 0 && dist > 0) {
                    const scale = axes ? axes.kx : dist / prevDist;
                    const tv = targetViewRef.current;
                    const range = tv.end - tv.start;
                    const zc = touchZoomCtx();
                    const newRange = touchClampZoomRange(range / scale, candleAreaW, TOUCH_MIN_SLOT, touchMinVisible(zc.ofPhone, range), range, zc.phone);
                    touchZoomUsedRef.current = true;
                    const anchored = pinchAnchoredStart({ start: tv.start, range, newRange, prevMid, mid: midX, candleAreaW });
                    const pan = (prevMid - midX) * newRange / candleAreaW;
                    const want = pinchZoomOutStart({ want: anchored, start: tv.start, range, newRange, total: chartDataRef.current.length, pan });
                    const newStart = clampViewStart(want, newRange, chartDataRef.current.length, touchMinRealVisible(zc.phone, newRange));
                    const nv: View = { start: newStart, end: newStart + newRange, priceOffset: tv.priceOffset };
                    viewRef.current = nv;
                    targetViewRef.current = nv;
                    setView(nv);
                    if (newStart < tv.start || newRange > range)
                        prefetchHistoryForTouch(newStart);
                    const prevMidY = touchRef.current.lastMidY;
                    const lk = touchPriceLockRef.current;
                    if (axes && prevMidY !== undefined && lk && !lk.blend && !lk.release) {
                        const ax = lockAxisInfo(lk);
                        const raw = frameRawRangeRef.current;
                        const bounds = raw && ax.log === raw.logScale ? priceLockHeightBounds({ lo: raw.lo, hi: raw.hi, logScale: raw.logScale }) : null;
                        touchPriceLockRef.current = lockPanZoom({ lock: lk, log: ax.log, invert: ax.invert, mainH: ax.mainH, y0: prevMidY, y1: midY, k: axes.ky, bounds });
                    }
                }
                touchRef.current = freePinch ? { lastDist: dist, lastMid: midX, lastSep: sep, lastMidY: midY } : { lastDist: dist, lastMid: midX };
            }
        };
        const nativeTouchEnd = (e: TouchEvent) => {
            e.preventDefault();
            const left = e.targetTouches;
            const rc = replayCutRef.current;
            if (rc && left.length === 0) {
                clearReplayCut();
                const ttR = touchTapRef.current;
                const upR = e.changedTouches[0];
                let cutX: number | null = null;
                if (e.type === 'touchend' && replaySelectingNow()) {
                    if (rc.mode === 'drag')
                        cutX = replayTouchLineRef.current;
                    else if (ttR && upR && ttR.region === 'plot' && isTap(ttR.down, { x: upR.clientX, y: upR.clientY, at: performance.now() }, ttR.travel)) {
                        cutX = clampReplayLineX(upR.clientX - canvas.getBoundingClientRect().left, replayCaw());
                    }
                }
                if (rc.mode === 'drag' || cutX !== null) {
                    touchTapRef.current = null;
                    lastPlotTapRef.current = null;
                    if (rc.mode !== 'drag')
                        dropPanForReplayLine();
                    setCross(null);
                    if (cutX !== null)
                        cutReplayAtX(cutX);
                    return;
                }
            }
            if (left.length === 0) {
                const tt = touchTapRef.current;
                const up = e.changedTouches[0];
                touchTapRef.current = null;
                if (e.type === 'touchend' && tt && up && tt.region === 'priceAxis') {
                    const now: TapInfo = { x: up.clientX, y: up.clientY, at: performance.now() };
                    if (isTap(tt.down, now, tt.travel)) {
                        if (isDoubleTap(lastAxisTapRef.current, now)) {
                            lastAxisTapRef.current = null;
                            setPriceScale(1.0);
                            setViewAnimated(v => ({ ...v, priceOffset: 0 }));
                        }
                        else {
                            lastAxisTapRef.current = now;
                        }
                    }
                    else {
                        lastAxisTapRef.current = null;
                    }
                }
                const fr = touchFreeRef.current;
                const hadDrag = !!dragRef.current;
                dragRef.current = null;
                touchRef.current = null;
                setCross(null);
                if (fr) {
                    touchFreeRef.current = null;
                    if (e.type === 'touchend' && tt && up && tt.region === 'plot') {
                        const now: TapInfo = { x: up.clientX, y: up.clientY, at: performance.now() };
                        if (isTap(tt.down, now, tt.travel)) {
                            if (isDoubleTap(lastPlotTapRef.current, now)) {
                                lastPlotTapRef.current = null;
                                goLiveAuto();
                                return;
                            }
                            lastPlotTapRef.current = now;
                        }
                        else {
                            lastPlotTapRef.current = null;
                        }
                    }
                    if (fr.intent === 'pending' && fr.auto)
                        blendLockToAuto();
                    else if (fr.pinched && fr.auto && fr.lockStart) {
                        const lkE = touchPriceLockRef.current;
                        if (lkE && !lkE.blend && !lkE.release && lockBackToAuto({ start: fr.lockStart, end: lkE, log: lockAxisInfo(lkE).log }))
                            blendLockToAuto();
                    }
                    const v = hadDrag && !fr.pinched && e.type === 'touchend' && !reducedMotion() ? releaseVelocity(fr.samples, performance.now()) : null;
                    if (v) {
                        const freeY = fr.lock0 !== null && fr.yAnchor !== null && !(fr.intent === 'pending' && fr.auto);
                        startTouchInertia(v.vx, freeY ? v.vy : 0, freeY);
                        return;
                    }
                    finishFreeGesture();
                    return;
                }
                if (touchNoLiveSnapRef.current) {
                    const N = chartDataRef.current.length;
                    const t = targetViewRef.current;
                    if (t.end >= N - chartLiveSnapZone(t.end - t.start) && t.end < N)
                        setViewAnimated({ ...t, start: t.start + (N - t.end), end: N });
                }
            }
            else if (left.length === 1) {
                const touch = left[0];
                const cv = viewRef.current;
                const pr = visiblePriceRange(chartData, cv.start, cv.end);
                const cy0 = touch.clientY - canvas.getBoundingClientRect().top;
                const lockY = !touchPanMovesY(priceScaleRef.current, cv.priceOffset);
                dragRef.current = { x: touch.clientX, y: touch.clientY, s0: cv.start, e0: cv.end, po0: cv.priceOffset, lockY, touch: true, priceRange: pr, scale0: frameScaleRef.current, cy0 };
                touchRef.current = { lastDist: null };
                const fr = touchFreeRef.current;
                if (fr && touchFreeOnRef.current) {
                    const cur = currentLock();
                    touchPriceLockRef.current = cur ? { ...cur } : null;
                    fr.intent = 'free';
                    fr.lock0 = cur;
                    fr.yAnchor = cy0;
                    fr.samples = [];
                }
            }
        };
        canvas.addEventListener('wheel', nativeWheel, { passive: false });
        canvas.addEventListener('touchstart', nativeTouchStart, { passive: false });
        canvas.addEventListener('touchmove', nativeTouchMove, { passive: false });
        canvas.addEventListener('touchend', nativeTouchEnd, { passive: false });
        canvas.addEventListener('touchcancel', nativeTouchEnd, { passive: false });
        canvas.addEventListener('mousedown', nativeMouseDown);
        return () => {
            canvas.removeEventListener('wheel', nativeWheel);
            canvas.removeEventListener('touchstart', nativeTouchStart);
            canvas.removeEventListener('touchmove', nativeTouchMove);
            canvas.removeEventListener('touchend', nativeTouchEnd);
            canvas.removeEventListener('touchcancel', nativeTouchEnd);
            canvas.removeEventListener('mousedown', nativeMouseDown);
        };
    }, [chartData, size.w, size.h, getLayout, getPaneAt, setView, setViewAnimated]);
    const [alertCtxMenu, setAlertCtxMenu] = useState<{
        x: number;
        y: number;
        price: number;
    } | null>(null);
    const [chartCtxMenu, setChartCtxMenu] = useState<{
        x: number;
        y: number;
        price: number;
        time: number;
        indicatorHit: {
            name: string;
            level: number;
            instanceId: string;
        } | null;
    } | null>(null);
    const onContextMenu = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const { mainH } = getLayout(size.w, size.h);
        const inPriceAxis = px >= size.w - PRICE_W;
        const inMainChart = px < size.w - PRICE_W && py < mainH;
        if (!inPriceAxis && !inMainChart)
            return;
        const rangeP = priceRange.max - priceRange.min;
        if (rangeP <= 0)
            return;
        const scale = frameScaleRef.current;
        const price = scale ? scale.yToP(py) : priceRange.min + ((mainH - py) / mainH) * rangeP;
        let time = 0;
        if (chartData.length > 0) {
            const ci = xToCI(px);
            const idx = Math.max(0, Math.min(chartData.length - 1, ci));
            time = chartData[idx]?.time ?? 0;
        }
        if (inPriceAxis) {
            setAlertCtxMenu({ x: e.clientX, y: e.clientY, price });
            setChartCtxMenu(null);
        }
        else {
            let indicatorHit: {
                name: string;
                level: number;
                instanceId: string;
            } | null = null;
            {
                const ph = hitTestPatternAt(px, py);
                if (ph && ph.line && ph.level != null && isFinite(ph.level)) {
                    const nm = patternNames[ph.item.p.family] ?? ph.item.p.name;
                    indicatorHit = {
                        name: ph.line.kind === 'neckline' ? `${nm} · ${t('chart.autoPatterns.neckline')}` : nm,
                        level: ph.level,
                        instanceId: ph.item.instanceId,
                    };
                }
            }
            const hit = indicatorHit ? null : hitTestIndicatorAt(px, py);
            if (hit && !hit.isSubPane && hit.level != null && isFinite(hit.level)) {
                const rmeta = INDICATOR_BY_ID[hit.ind.id]?.render;
                const isOscillator = !!(rmeta?.paneLevels || rmeta?.histogram);
                const inPriceScale = hit.level >= priceRange.min && hit.level <= priceRange.max;
                if (!isOscillator && inPriceScale && hit.ind.id !== 'volume_profile') {
                    indicatorHit = {
                        name: INDICATOR_BY_ID[hit.ind.id]?.name ?? hit.ind.id,
                        level: hit.level,
                        instanceId: hit.ind.instanceId,
                    };
                }
            }
            if (!indicatorHit) {
                const VP_HIT = 6;
                let best: {
                    name: string;
                    level: number;
                    instanceId: string;
                    d: number;
                } | null = null;
                for (const [instanceId, prof] of indicatorProfileRef.current) {
                    if (!prof)
                        continue;
                    const levels: Array<[
                        string,
                        number
                    ]> = [['POC', prof.poc], ['VAH', prof.vah], ['VAL', prof.val]];
                    for (const [lbl, lv] of levels) {
                        if (lv == null || !isFinite(lv))
                            continue;
                        const ly = scale ? scale.pToY(lv) : mainH - ((lv - priceRange.min) / rangeP) * mainH;
                        const d = Math.abs(ly - py);
                        if (d < VP_HIT && (!best || d < best.d))
                            best = { name: lbl, level: lv, instanceId, d };
                    }
                }
                if (best)
                    indicatorHit = { name: best.name, level: best.level, instanceId: best.instanceId };
            }
            setChartCtxMenu({ x: e.clientX, y: e.clientY, price, time, indicatorHit });
            setAlertCtxMenu(null);
        }
    }, [size, priceRange, chartData, xToCI, getLayout, hitTestIndicatorAt, hitTestPatternAt, patternNames, t]);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const tag = (document.activeElement as HTMLElement | null)?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT')
                return;
            if ((document.activeElement as HTMLElement | null)?.isContentEditable)
                return;
            if (e.altKey || e.ctrlKey || e.metaKey)
                return;
            if (chartData.length < 2 || size.w === 0)
                return;
            const isLeft = e.key === 'ArrowLeft';
            const isRight = e.key === 'ArrowRight';
            const isUp = e.key === 'ArrowUp';
            const isDown = e.key === 'ArrowDown';
            if (!isLeft && !isRight && !isUp && !isDown)
                return;
            if (chartArrowsTaken(e))
                return;
            e.preventDefault();
            const { mainH } = getLayout(size.w, size.h);
            const chartW = size.w - PRICE_W;
            const candleAreaW = chartW - rightPadRef.current;
            const Nview = Math.max(1, view.end - view.start);
            const spacing = candleAreaW / Nview;
            const xForCi = (absoluteCi: number) => {
                const sFloor = Math.floor(view.start);
                const subFrac = view.start - sFloor;
                const visIdx = absoluteCi - sFloor;
                return (visIdx - subFrac) * spacing + spacing / 2;
            };
            const prev = cross;
            const baseCi = prev?.ci ?? Math.max(0, Math.ceil(view.end) - 1);
            if (isLeft || isRight) {
                const delta = isLeft ? -1 : 1;
                let newCi = baseCi + delta;
                newCi = Math.max(0, Math.min(chartData.length - 1, newCi));
                let newView = view;
                if (newCi < Math.ceil(view.start)) {
                    const shift = Math.ceil(view.start) - newCi;
                    newView = {
                        ...view,
                        start: Math.max(0, view.start - shift),
                        end: view.end - shift,
                    };
                }
                else if (newCi >= Math.floor(view.end)) {
                    const shift = newCi - Math.floor(view.end) + 1;
                    const cap = chartData.length;
                    newView = {
                        ...view,
                        start: view.start + shift,
                        end: Math.min(cap, view.end + shift),
                    };
                }
                if (newView !== view)
                    setView(newView);
                const newCx = xForCi(newCi);
                const pane = prev?.pane ?? 'main';
                const cy = prev?.cy ?? mainH / 2;
                setCross({ cx: newCx, cy, pane, ci: newCi });
                return;
            }
            if (isUp || isDown) {
                const stepPx = Math.max(2, Math.round(mainH * 0.015));
                const cy0 = prev?.cy ?? mainH / 2;
                const cy = Math.max(0, Math.min(mainH - 1, cy0 + (isUp ? -stepPx : stepPx)));
                const cx = prev?.cx ?? xForCi(baseCi);
                const pane = prev?.pane ?? 'main';
                setCross({ cx, cy, pane, ci: prev?.ci });
                return;
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [cross, view, size, chartData.length, getLayout, setView]);
    useEffect(() => {
        if (rightStrip.w <= 0 || size.w <= 0)
            return;
        const maxRange = (size.w - PRICE_W - rightPadRef.current) / (touchZoomUsedRef.current ? TOUCH_MIN_SLOT : CHART_MIN_SLOT);
        if (!(maxRange > 0))
            return;
        setView(v => (v.end - v.start > maxRange ? { ...v, start: v.end - maxRange } : v));
    }, [rightStrip.w]);
    const resetChartView = useCallback(() => {
        if (chartData.length === 0 || size.w === 0)
            return;
        const caw = size.w - PRICE_W - rightPadRef.current;
        const initialRange = Math.min(200, Math.max(20, Math.floor(caw / 9)));
        const end = chartData.length;
        const start = Math.max(0, end - initialRange);
        setView({ start, end, priceOffset: 0 });
        setCross(null);
    }, [chartData.length, size.w, setView]);
    const setRangeWindow = useCallback((rangeKey: string) => {
        if (chartData.length < 2)
            return;
        const intervalMs = TF_MS[timeframe] || 3600000;
        const total = chartData.length;
        const lastTime = chartData[total - 1].time;
        let candlesNeeded: number;
        if (rangeKey === 'All') {
            candlesNeeded = total;
        }
        else if (rangeKey === 'YTD') {
            const yearStart = new Date(new Date(lastTime).getFullYear(), 0, 1).getTime();
            candlesNeeded = Math.ceil((lastTime - yearStart) / intervalMs);
        }
        else {
            const DAY = 86400000;
            const rangeMs: Record<string, number> = {
                '1D': 1 * DAY,
                '5D': 5 * DAY,
                '1M': 30 * DAY,
                '3M': 90 * DAY,
                '6M': 180 * DAY,
                '1Y': 365 * DAY,
                '3Y': 3 * 365 * DAY,
                '5Y': 5 * 365 * DAY,
            };
            const ms = rangeMs[rangeKey] ?? DAY;
            candlesNeeded = Math.ceil(ms / intervalMs);
        }
        candlesNeeded = Math.max(5, Math.min(total, candlesNeeded));
        const end = total;
        const start = end - candlesNeeded;
        setView({ start, end, priceOffset: 0 });
        setCross(null);
    }, [chartData, timeframe, setView]);
    const _ovlLayout = getLayout(size.w, size.h);
    const overlayBottomPad = _ovlLayout.volH + _ovlLayout.subTotal + _ovlLayout.rowPad;
    const inBottomBar = isDesktop && bottomBarEl !== null;
    const axisRow = !inBottomBar && !m2Phone;
    const axisRangesFull = size.w >= 640;
    const bottomBar = (node: React.ReactNode): React.ReactNode => inBottomBar && bottomBarEl
        ? createPortal(<BottomBarContext.Provider value={true}>{node}</BottomBarContext.Provider>, bottomBarEl) as unknown as React.ReactNode
        : node;
    return (<div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative', background: 'var(--nx-bg-primary)', overflow: 'hidden' }}>
      
      {chartData.length === 0 && error && (<div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12, zIndex: 5 }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" strokeWidth="1.5" style={{ stroke: 'var(--nx-accent-red)' }}>
            <path d="M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          </svg>
          <span style={{ color: 'var(--nx-accent-red)', fontSize: 13, fontWeight: 600 }}>{t('chart.overlay.loadError')}</span>
          <span style={{ color: 'var(--nx-text-secondary)', fontSize: 11, maxWidth: 300, textAlign: 'center' }}>{error}</span>
          <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
        </div>)}
      
      {chartData.length < 2 && !error && (<div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" strokeWidth="1.5" style={{ stroke: 'var(--nx-accent-blue)', animation: 'spin 1.5s linear infinite' }}>
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
          </svg>
          <span style={{ color: 'var(--nx-text-secondary)', fontSize: 13 }}>{t('chart.overlay.loadingMarket')}</span>
          <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
        </div>)}
      
      {isLoadingHistory && (<div style={{
                position: 'absolute',
                ...(isDesktop ? { top: 8, right: PRICE_W + 8 }
                    : frame0212 ? { top: `calc(26px + var(${OF2_PHONE_LEGEND_VAR}, 0px))`, right: PRICE_W + 8 }
                        : { top: 8, left: 60 }),
                zIndex: 10,
                background: palette.overlayBg85, border: '1px solid var(--nx-border)',
                borderRadius: 6, padding: '4px 10px',
                display: 'flex', alignItems: 'center', gap: 7,
                pointerEvents: 'none',
            }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" strokeWidth="2" style={{ stroke: 'var(--nx-accent-blue)', animation: 'spin 1.2s linear infinite', flexShrink: 0 }}>
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
          </svg>
          <span style={{ color: 'var(--nx-text-secondary)', fontSize: 11, fontFamily: 'monospace' }}>
            {'\u21a4'} {candles.length > 0
                ? t('chart.overlay.loadingHistoryFrom', { timeframe, date: formatChartDate(candles[0].time, timeframe, canvasTexts.dateLocale, { month: 'short', year: 'numeric' }, intlTimeZoneOf(chartTimezone, timeframe)) })
                : t('chart.overlay.loadingHistory', { timeframe })}
          </span>
        </div>)}
      {!isLoadingHistory && !hasMoreHistory && candles.length > 0 && (<div style={{
                position: 'absolute',
                ...(isDesktop ? { top: 8, right: PRICE_W + 8 }
                    : frame0212 ? { top: `calc(26px + var(${OF2_PHONE_LEGEND_VAR}, 0px))`, right: PRICE_W + 8 }
                        : { top: 52, right: PRICE_W + 8 }),
                zIndex: 10,
                background: palette.overlayBg75, border: `1px solid ${palette.blueBorder30}`,
                borderRadius: 6, padding: '3px 9px',
                display: 'flex', alignItems: 'center', gap: 6,
                pointerEvents: 'none',
            }}>
          <span style={{ color: palette.zoomHintText, fontSize: 10, fontFamily: 'monospace' }}>
            
            {'\u25c4'} {phoneSpace0303 || !isDesktop ? null : <>{openSymbolLabel(symbol) ?? symbol} &middot; </>}{canvasTexts.historyStart} &middot; {formatChartDate(oldestAvailableTime ?? candles[0].time, timeframe, canvasTexts.dateLocale, { day: 'numeric', month: 'short', year: 'numeric' }, intlTimeZoneOf(chartTimezone, timeframe))}
          </span>
        </div>)}
      
      {lazyLoadError && (<div className="lazy-load-error-banner" style={{
                position: 'absolute',
                top: 8,
                left: 60,
                right: 88,
                zIndex: 200,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                backgroundColor: 'var(--nx-accent-red-dim)',
                border: '1px solid var(--nx-accent-red)',
                borderRadius: 6,
                color: 'var(--nx-accent-red)',
                fontSize: 13,
            }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 1a7 7 0 100 14A7 7 0 008 1zM7 5a1 1 0 112 0v3a1 1 0 11-2 0V5zm1 7a1 1 0 100-2 1 1 0 000 2z"/>
            </svg>
            <span>{t('chart.overlay.historyError', { error: lazyLoadError.error })}</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => {
                clearLazyLoadError();
                const oldest = chartData[0]?.time;
                if (oldest)
                    requestHistoryBefore(oldest);
            }} style={{
                padding: '4px 12px',
                backgroundColor: 'var(--nx-accent-red)',
                color: 'white',
                border: 'none',
                borderRadius: 4,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 500,
            }}>
              {t('chart.overlay.retry')}
            </button>
            <button onClick={() => clearLazyLoadError()} aria-label={t('chart.overlay.dismiss')} style={{
                padding: '4px 8px',
                backgroundColor: 'transparent',
                color: 'var(--nx-accent-red)',
                border: '1px solid var(--nx-accent-red)',
                borderRadius: 4,
                cursor: 'pointer',
                fontSize: 12,
            }}>
              X
            </button>
          </div>
        </div>)}
      <canvas ref={canvasRef} data-tp-main-canvas="" style={{
            position: 'absolute', top: 0, left: 0, display: 'block', cursor: 'grab',
            touchAction: 'none',
        }} onMouseMove={onMouseMove} onMouseDown={onMouseDown} onMouseUp={onMouseUp} onMouseLeave={onMouseLeave} onDoubleClick={onDblClick} onContextMenu={onContextMenu}/>
      
      <ChartLayerHost slot="under"/>
      
      {size.w > 0 && size.h > 0 && (<DrawingCanvas size={size} view={view} chartData={chartData} PRICE_W={PRICE_W} RIGHT_PAD={rightPadEff} TIME_H={TIME_H} VOL_H={overlayBottomPad} priceMin={priceRange.min} priceMax={priceRange.max} xView={xView} frameSyncRef={drawingsFrameSync} axisLabels={axisLabelsRef.current}/>)}
      
      {size.w > 0 && size.h > 0 && priceRange.max > priceRange.min && (<AlertCanvas size={size} view={view} PRICE_W={PRICE_W} TIME_H={TIME_H} VOL_H={overlayBottomPad} symbol={symbol ?? 'BTCUSDT'} minPrice={priceRange.min} maxPrice={priceRange.max} percentBase={axisPctBase} axisLabels={axisLabelsRef.current}/>)}
      
      {TRADING_PANEL_ENABLED && size.w > 0 && size.h > 0 && priceRange.max > priceRange.min && (<OrderLinesCanvas size={size} view={view} PRICE_W={PRICE_W} TIME_H={TIME_H} VOL_H={overlayBottomPad} symbol={symbol ?? 'BTCUSDT'} minPrice={priceRange.min} maxPrice={priceRange.max} chartData={chartData} RIGHT_PAD={rightPadEff} xView={xView}/>)}
      
      <ChartLayerHost slot="over"/>
      
      {isDesktop && <ChartLegendHeader />}
      
      <IndicatorLegendChips />
      
      {frame0212 && !isDesktop && <OrderFlow2Slot where="legendPhone"/>}
      
      {size.w > 0 && size.h > 0 && priceRange.max > priceRange.min && (<AgentActionCanvas size={size} view={view} chartData={chartData} PRICE_W={PRICE_W} RIGHT_PAD={rightPadEff} TIME_H={TIME_H} VOL_H={overlayBottomPad} minPrice={priceRange.min} maxPrice={priceRange.max} xView={xView}/>)}
      
      {size.w > 0 && size.h > 0 && priceRange.max > priceRange.min && (<AgentModeOverlay size={size} view={view} chartData={chartData} PRICE_W={PRICE_W} RIGHT_PAD={rightPadEff} TIME_H={TIME_H} VOL_H={overlayBottomPad} minPrice={priceRange.min} maxPrice={priceRange.max} xView={xView}/>)}
      
      {!isDesktop && <DrawingToolbar />}
      
      <AlertToastContainer toasts={toasts} onDismiss={dismissToast}/>
      
      {alertCtxMenu && (<AlertContextMenu x={alertCtxMenu.x} y={alertCtxMenu.y} price={alertCtxMenu.price} symbol={symbol ?? 'BTCUSDT'} onClose={() => setAlertCtxMenu(null)}/>)}
      
      {chartCtxMenu && (<ChartContextMenu x={chartCtxMenu.x} y={chartCtxMenu.y} price={chartCtxMenu.price} time={chartCtxMenu.time} indicatorHit={chartCtxMenu.indicatorHit} symbol={symbol ?? 'BTCUSDT'} onResetView={() => { resetChartView(); setChartCtxMenu(null); }} onClose={() => setChartCtxMenu(null)}/>)}
      
      {patternTooltip && (() => {
            const p = patternTooltip.p;
            const startTime = p.points[0]?.time;
            const left = Math.min(patternTooltip.x + 14, window.innerWidth - 250);
            const top = Math.min(patternTooltip.y + 14, window.innerHeight - 170);
            const row: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 16 };
            const kk: React.CSSProperties = { color: 'var(--nx-text-muted)' };
            const confirmed = p.status === 'confirmed';
            return (<div style={{
                    position: 'fixed', left, top, zIndex: 9998, pointerEvents: 'none',
                    minWidth: 190, background: 'var(--nx-bg-secondary)',
                    border: '1px solid var(--nx-border)', borderRadius: 6,
                    boxShadow: '0 8px 24px rgba(0,0,0,0.6)', padding: '8px 10px',
                    fontSize: 11, color: 'var(--nx-text-primary)',
                    display: 'flex', flexDirection: 'column', gap: 4, fontFamily: 'inherit',
                }}>
            <div style={{ ...row, fontWeight: 700 }}>
              <span>{patternNames[p.family] ?? p.name}</span>
              <span style={{ color: p.direction === 'bull' ? 'var(--nx-accent-green)' : 'var(--nx-accent-red)' }}>
                {p.accuracy}%
              </span>
            </div>
            <div style={row}>
              <span style={kk}>{t('chart.autoPatterns.tooltip.status')}</span>
              <span style={{ color: confirmed ? 'var(--nx-accent-blue)' : 'var(--nx-text-muted)' }}>
                {confirmed ? t('chart.autoPatterns.tooltip.statusConfirmed') : t('chart.autoPatterns.tooltip.statusInProgress')}
              </span>
            </div>
            <div style={row}>
              <span style={kk}>{t('chart.autoPatterns.tooltip.timeframe')}</span>
              <span>{timeframe}</span>
            </div>
            {startTime != null && (<div style={row}>
                <span style={kk}>{t('chart.autoPatterns.tooltip.start')}</span>
                <span>{fmtTime(startTime, timeframe)}</span>
              </div>)}
            <div style={row}>
              <span style={kk}>{t('chart.autoPatterns.tooltip.breakout')}</span>
              <span>{patternTooltip.breakoutTime != null ? fmtTime(patternTooltip.breakoutTime, timeframe) : '—'}</span>
            </div>
            <div style={row}>
              <span style={kk}>{t('chart.autoPatterns.tooltip.target')}</span>
              <span>{fmt(p.target)}</span>
            </div>
          </div>);
        })()}
      
      <ChartSettingsPanel />
      
      <ObjectTreePanel />

      
      {bottomBar(<>
      
      
      {axisRow && (<div ref={axisLeftRef} data-ui="range.axisLeft" style={{ position: 'absolute', left: 0, bottom: 0, height: TIME_H, zIndex: 90, display: 'flex', alignItems: 'center', paddingLeft: 2 }}>
          {axisRangesFull
                    ? (chartData.length > 1 && <BottomBarContext.Provider value={true}><QuickRangeBar onPick={setRangeWindow}/></BottomBarContext.Provider>)
                    : <QuickRangeDropdown inline onPick={setRangeWindow} bottom={0} viewKey={`${view.start}:${view.end}`} disabled={chartData.length < 2}/>}
        </div>)}
      {!axisRow && size.w > 320 && (m2Phone && !inBottomBar
                ? <QuickRangeDropdown onPick={setRangeWindow} bottom={TIME_H + 4} viewKey={`${view.start}:${view.end}`} disabled={chartData.length < 2}/>
                : inBottomBar && frame0212
                    ? chartData.length > 1 && <>
              <span className={DOCK_RANGE_FULL}><QuickRangeBar onPick={setRangeWindow}/></span>
              <span className={DOCK_RANGE_COMPACT}><QuickRangeDropdown inline onPick={setRangeWindow} bottom={0} viewKey={`${view.start}:${view.end}`}/></span>
            </>
                    : chartData.length > 1 && <QuickRangeBar onPick={setRangeWindow}/>)}
      {inBottomBar && <div className="flex-1" aria-hidden/>}
      
      {!axisRow && <ChartTimezoneClock chartWidth={size.w} timeAxisH={TIME_H} priceAxisW={PRICE_W}/>}
      {axisRow && (<div ref={axisRightRef} data-ui="range.axisRight" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} style={{ position: 'absolute', right: 0, bottom: 0, height: TIME_H, zIndex: 92, display: 'flex', alignItems: 'center', gap: 2, paddingRight: 2, background: 'var(--nx-bg-primary)', borderLeft: '1px solid var(--nx-border-muted)' }}>
          <BottomBarContext.Provider value={true}>
            <ChartTimezoneClock chartWidth={size.w} timeAxisH={TIME_H} priceAxisW={PRICE_W}/>
            <div data-ui="range.scale" className="flex items-center gap-0.5">
              <ChartScaleButtons />
            </div>
          </BottomBarContext.Provider>
          
          {chartData.length > 1 && <span aria-hidden style={{ width: 24, flexShrink: 0 }}/>}
        </div>)}
      {inBottomBar && (<div data-ui="range.scale" className="flex items-center gap-0.5">
          
          <ChartScaleButtons />
        </div>)}

      
      {chartData.length > 1 && (() => {
                const scaleIsManual = activePaneBar !== null ? paneScaleManual : (priceScale !== 1 || view.priceOffset !== 0);
                return (<div onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onPointerDownCapture={touchFree ? dropTouchFree : undefined} onClickCapture={activePaneBar !== null ? (e) => { if (runPaneCommand(activePaneBar, { kind: 'autoFit' }))
                    e.stopPropagation(); } : undefined} data-nx-m2-float={m2Phone ? 'autofit' : undefined} style={inBottomBar
                        ? { position: 'relative', zIndex: 92, userSelect: 'none' }
                        : axisRow
                            ? { position: 'absolute', bottom: (TIME_H - 22) / 2, right: 3, zIndex: 93, userSelect: 'none' }
                            : { position: 'absolute', bottom: TIME_H + 6, right: 8, zIndex: 92, userSelect: 'none' }}>
            <style>{`@keyframes nxAutoPulse{0%,100%{box-shadow:0 0 0 0 var(--nx-accent-blue)}50%{box-shadow:0 0 8px 1px var(--nx-accent-blue)}}`}</style>
            <button onClick={() => { setPriceScale(1.0); setViewAnimated(v => ({ ...v, priceOffset: 0 })); }} title={scaleIsManual ? t('chart.autoFit.reset') : t('chart.autoFit.active')} aria-label={t('chart.autoFit.aria')} style={{
                        width: 22, height: 22,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: scaleIsManual ? palette.blueActiveBg : palette.overlayBg85,
                        border: `1px solid ${scaleIsManual ? 'var(--nx-accent-blue)' : 'var(--nx-border-muted)'}`,
                        borderRadius: 5,
                        color: scaleIsManual ? 'var(--nx-accent-blue)' : 'var(--nx-text-secondary)',
                        cursor: 'pointer',
                        fontSize: 11, fontWeight: 700, fontFamily: 'monospace', lineHeight: 1,
                        padding: 0,
                        boxShadow: scaleIsManual ? undefined : '0 2px 8px rgba(0,0,0,0.4)',
                        animation: scaleIsManual ? 'nxAutoPulse 1.4s ease-in-out infinite' : 'none',
                        transition: 'background 0.12s, color 0.12s, border-color 0.12s',
                    }} onMouseEnter={(e) => {
                        e.currentTarget.style.background = palette.blueActiveBg;
                        e.currentTarget.style.color = 'var(--nx-accent-blue)';
                    }} onMouseLeave={(e) => {
                        e.currentTarget.style.background = scaleIsManual ? palette.blueActiveBg : palette.overlayBg85;
                        e.currentTarget.style.color = scaleIsManual ? 'var(--nx-accent-blue)' : 'var(--nx-text-secondary)';
                    }}>
              A
            </button>
          </div>);
            })()}
      
      {touchFree && chartData.length > 1 && viewFarFromLive(view.end, chartData.length) && (m2Phone || (!objectTreeOpen && !drawingSelected)) && (<button type="button" data-ui="chart.touch.backToLive" data-nx-m2-float={m2Phone ? 'backtolive' : undefined} onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onClick={() => {
                    dropTouchFree();
                    setPriceScale(1.0);
                    const N = chartData.length;
                    setViewAnimated(tv => { const r = tv.end - tv.start; return { start: N - r, end: N, priceOffset: 0 }; });
                }} aria-label={t('chart.touchBackToLive.aria')} style={{
                    position: 'absolute', bottom: m2Phone ? TIME_H + 6 : TIME_H + 37, right: PRICE_W + 44, zIndex: 92,
                    minWidth: 44, height: 44, padding: '0 14px', borderRadius: 22,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: palette.overlayBg85, border: '1px solid var(--nx-accent-blue)',
                    color: 'var(--nx-accent-blue)', fontSize: 13, fontWeight: 600, lineHeight: 1,
                    cursor: 'pointer', userSelect: 'none', boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
                }}>
          {t('chart.touchBackToLive.label')}
        </button>)}
      </>)}
    </div>);
}
export default TradingChart;
function QuickRangeBar({ onPick }: {
    onPick: (range: string) => void;
}) {
    const inBar = useContext(BottomBarContext);
    const RANGES = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'All'];
    const { palette } = useChartTheme();
    const t = useTranslations('common');
    const activePane = useActivePane();
    const pickRange = (r: string) => {
        if (activePane !== null && runPaneCommand(activePane, { kind: 'quickRange', rangeKey: r }))
            return;
        onPick(r);
    };
    return (<div onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} data-ui="range.ranges" style={inBar ? {
            position: 'relative',
            display: 'flex',
            gap: 2,
            padding: 2,
            userSelect: 'none',
            fontFamily: 'inherit',
        } : {
            position: 'absolute',
            bottom: TIME_H + 4,
            left: 8,
            zIndex: 90,
            display: 'flex',
            gap: 2,
            background: palette.overlayBg85,
            border: '1px solid var(--nx-border-muted)',
            borderRadius: 5,
            padding: 2,
            boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
            userSelect: 'none',
            fontFamily: 'inherit',
        }}>
      {RANGES.map(r => (<button key={r} onClick={() => pickRange(r)} title={r === 'All' ? t('chart.quickRange.showAll') : t('chart.quickRange.showLast', { range: r })} style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--nx-text-secondary)',
                cursor: 'pointer',
                fontSize: 10,
                fontFamily: 'monospace',
                fontWeight: 600,
                padding: '3px 7px',
                borderRadius: 3,
                transition: 'background 0.12s, color 0.12s',
            }} onMouseEnter={(e) => {
                e.currentTarget.style.background = palette.blueActiveBg;
                e.currentTarget.style.color = 'var(--nx-accent-blue)';
            }} onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = 'var(--nx-text-secondary)';
            }}>
          {r === 'All' ? t('chart.quickRange.all') : r}
        </button>))}
    </div>);
}
function ChartContextMenu({ x, y, price, time, symbol, indicatorHit, onResetView, onClose, }: {
    x: number;
    y: number;
    price: number;
    time: number;
    symbol: string;
    indicatorHit?: {
        name: string;
        level: number;
        instanceId: string;
    } | null;
    onResetView: () => void;
    onClose: () => void;
}) {
    const { palette } = useChartTheme();
    const t = useTranslations('common');
    useEffect(() => {
        const handler = (e: MouseEvent | TouchEvent) => {
            const t = e.target as HTMLElement;
            if (t && t.closest('[data-chart-ctx-menu]'))
                return;
            onClose();
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            onClose(); };
        document.addEventListener('mousedown', handler);
        document.addEventListener('touchstart', handler, { passive: true });
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', handler);
            document.removeEventListener('touchstart', handler);
            document.removeEventListener('keydown', onKey);
        };
    }, [onClose]);
    const drawingCount = useDrawingStore.getState().drawings.length;
    const replayActive = useReplayStore(s => s.active);
    const orderEntryOffered = chartOrderEntryOffered({ tradingPanelEnabled: TRADING_PANEL_ENABLED, replayActive });
    const alertsOff = alertsUnavailableFor(symbol);
    const pricePrecision = useChartStore(s => s.pricePrecision);
    const autoPrec = autoQuotePrecisionFor(symbol);
    const fmtPrice = (p: number) => autoPrec != null
        ? p.toFixed(pricePrecision >= 0 ? pricePrecision : autoPrec)
        : p >= 1000 ? p.toFixed(2) : p >= 1 ? p.toFixed(4) : p.toPrecision(5);
    const item: React.CSSProperties = {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        padding: '6px 14px', fontSize: 12, color: palette.textMenu,
        cursor: 'pointer', userSelect: 'none',
        background: 'transparent', border: 'none', width: '100%', textAlign: 'left',
        fontFamily: 'inherit',
    };
    const itemDanger: React.CSSProperties = { ...item, color: 'var(--nx-accent-red)' };
    const sep: React.CSSProperties = { height: 1, background: 'var(--nx-border-muted)', margin: '4px 0' };
    const handleCopyPrice = async () => {
        try {
            await navigator.clipboard.writeText(fmtPrice(price));
        }
        catch { }
        onClose();
    };
    const handleAddAlert = () => {
        const cs = useChartStore.getState();
        const currentPrice = (cs.liveCandle && cs.liveCandle.close > 0)
            ? cs.liveCandle.close
            : (cs.candles[cs.candles.length - 1]?.close ?? price);
        const condition: 'above' | 'below' = price >= currentPrice ? 'above' : 'below';
        useAlertStore.getState().addAlert({
            symbol,
            price,
            condition,
            label: t('chart.contextMenu.alertLabel', { price: fmtPrice(price) }),
            sound: true,
            notify: true,
        });
        onClose();
    };
    const handleAddIndicatorAlert = () => {
        if (!indicatorHit) {
            onClose();
            return;
        }
        const cs = useChartStore.getState();
        const currentPrice = (cs.liveCandle && cs.liveCandle.close > 0)
            ? cs.liveCandle.close
            : (cs.candles[cs.candles.length - 1]?.close ?? indicatorHit.level);
        const condition: 'above' | 'below' = indicatorHit.level >= currentPrice ? 'above' : 'below';
        useAlertStore.getState().addAlert({
            symbol,
            price: indicatorHit.level,
            condition,
            label: `${indicatorHit.name} @ ${fmtPrice(indicatorHit.level)}`,
            sound: true,
            notify: true,
        });
        onClose();
    };
    const handleTrade = (side: 'buy' | 'sell') => {
        const last = chartLastPrice();
        const ref = pendingRefForChartSymbol(symbol) ?? (last !== null ? { bid: last, ask: last } : null);
        const level = parseTicketNumber(ticketPriceValue(price, autoPrec)) ?? price;
        useTradingStore.getState().openTicket({ side, type: ticketTypeForChartClick(side, level, ref), price });
        onClose();
    };
    const handleRemoveDrawings = () => {
        if (drawingCount === 0) {
            onClose();
            return;
        }
        if (window.confirm(t('chart.contextMenu.removeDrawingsConfirm', { count: drawingCount }))) {
            useDrawingStore.getState().clearDrawings();
        }
        onClose();
    };
    const handleSettings = () => {
        useChartStore.getState().setChartSettingsOpen(true);
        onClose();
    };
    const isLocked = useChartStore.getState().verticalCursorLockTime != null;
    const handleLockTime = () => {
        if (isLocked) {
            useChartStore.getState().setVerticalCursorLockTime(null);
        }
        else if (time > 0) {
            useChartStore.getState().setVerticalCursorLockTime(time);
        }
        onClose();
    };
    const dataWindowOpen = useChartStore.getState().dataWindowOpen;
    const handleDataWindow = () => {
        useChartStore.getState().setDataWindowOpen(!dataWindowOpen);
        onClose();
    };
    const menuRef = useRef<HTMLDivElement>(null);
    const [menuBox, setMenuBox] = useState<MenuBox | null>(null);
    useLayoutEffect(() => {
        const el = menuRef.current;
        if (!el)
            return;
        const width = el.offsetWidth;
        const height = el.offsetHeight;
        setMenuBox(prev => (prev && prev.width === width && prev.height === height) ? prev : { width, height });
    });
    const { left, top } = clampMenuToViewport(x, y, menuBox ?? { width: 230, height: 280 }, { width: window.innerWidth, height: window.innerHeight });
    return (<div ref={menuRef} data-chart-ctx-menu onContextMenu={(e) => e.preventDefault()} className="nx-glass-panel" style={{
            position: 'fixed',
            left, top,
            zIndex: 9999,
            width: 'max-content',
            minWidth: 220,
            maxWidth: `calc(100vw - ${MENU_VIEWPORT_MARGIN * 2}px)`,
            borderRadius: 6,
            padding: '4px 0',
            fontFamily: 'inherit',
        }}>
      <button style={item} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--nx-bg-tertiary)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')} onClick={onResetView}>
        <span>{t('chart.contextMenu.resetView')}</span>
        
      </button>
      <button style={item} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--nx-bg-tertiary)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')} onClick={handleCopyPrice}>
        <span>{t.rich('chart.contextMenu.copyPrice', { price: fmtPrice(price), b: (c) => <strong style={{ color: 'var(--nx-text-primary)' }}>{c}</strong> })}</span>
      </button>

      <div style={sep}/>

      {alertsOff ? (<div style={{ padding: '6px 14px', maxWidth: 260 }}>
          <IndexAlertsUnavailable fontSize={11}/>
        </div>) : (<button style={item} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--nx-bg-tertiary)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')} onClick={handleAddAlert}>
          <span>{t.rich('chart.contextMenu.addAlertAt', { price: fmtPrice(price), b: (c) => <strong style={{ color: 'var(--nx-text-primary)' }}>{c}</strong> })}</span>
        </button>)}

      {indicatorHit && !alertsOff && (<button style={item} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--nx-bg-tertiary)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')} onClick={handleAddIndicatorAlert}>
          <span>{t.rich('chart.contextMenu.addAlertOn', {
                name: indicatorHit.name,
                price: fmtPrice(indicatorHit.level),
                ind: (c) => <strong style={{ color: 'var(--nx-accent-blue)' }}>{c}</strong>,
                b: (c) => <strong style={{ color: 'var(--nx-text-primary)' }}>{c}</strong>,
            })}</span>
        </button>)}

      {orderEntryOffered && (<>
        <div style={sep}/>
        <button style={item} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--nx-bg-tertiary)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')} onClick={() => handleTrade('buy')}>
          <span><strong style={{ color: 'var(--nx-accent-blue)' }}>{t('trading.ticket.ctxBuy')}</strong> <strong style={{ color: 'var(--nx-text-primary)' }}>{fmtPrice(price)}</strong></span>
        </button>
        <button style={item} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--nx-bg-tertiary)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')} onClick={() => handleTrade('sell')}>
          <span><strong style={{ color: 'var(--nx-accent-red)' }}>{t('trading.ticket.ctxSell')}</strong> <strong style={{ color: 'var(--nx-text-primary)' }}>{fmtPrice(price)}</strong></span>
        </button>
      </>)}

      <div style={sep}/>

      <button style={item} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--nx-bg-tertiary)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')} onClick={handleLockTime}>
        <span>{isLocked ? t('chart.contextMenu.unlockCursor') : t('chart.contextMenu.lockCursor')}</span>
        {isLocked && <span style={{ color: 'var(--nx-accent-blue)', fontSize: 10 }}>{t('chart.contextMenu.locked')}</span>}
      </button>

      <button style={item} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--nx-bg-tertiary)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')} onClick={handleDataWindow}>
        <span>{t('chart.dataWindow.menuToggle')}</span>
        {dataWindowOpen && <span style={{ color: 'var(--nx-accent-blue)', fontSize: 10 }}>{t('chart.contextMenu.on')}</span>}
      </button>

      <div style={sep}/>

      <button style={drawingCount > 0 ? itemDanger : { ...item, color: 'var(--nx-text-muted)', cursor: 'default' }} onMouseEnter={(e) => { if (drawingCount > 0)
        e.currentTarget.style.background = 'var(--nx-bg-tertiary)'; }} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')} onClick={handleRemoveDrawings} disabled={drawingCount === 0}>
        <span>{t('chart.contextMenu.removeDrawings', { count: drawingCount })}</span>
      </button>
    </div>);
}
