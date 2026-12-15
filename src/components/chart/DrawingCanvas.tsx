'use client';
import React, { useRef, useEffect, useLayoutEffect, useCallback, useMemo, useState } from 'react';
import { useDrawingStore, ZONE_COLORS, DEFAULT_FIB_LEVELS, drawingVisibleForSymbol, drawingTvRailOn, isDrawingLocked, beginDrawingHistoryGesture, endDrawingHistoryGesture, } from '@/stores/drawingStore';
import type { Drawing, DrawingPoint, AnyDrawingTool as DrawingTool, DrawingStyle, FibLevel, PositionParams, VolumeProfileToolParams, DraftDrawing } from '@/stores/drawingStore';
import type { OHLCV, VolumeProfileData } from '@tp/types';
import { DEFAULT_VP_TOOL_PARAMS } from '@/lib/volumeProfileTool';
import { resolveVpRange, vpEffectivePoints, vpHandleCount, vpAnchorMode, vpTickSize, computeVpDrawingProfile, vpProfileKey, vpProfilePrefixKey, vpCanReuseLive, paintVpDevelopingLines, buildVpCreation, vpAutoRule, vpAutoLength, vpTicksPerRow, vpTickGrid, vpFormatVolume, vpBarGeometry, vpAnchoredBodyHit, vpSnapAnchorPoints, vpHasExtendedParams, VP_VALUE_LABELS_MAX, VP_VALUE_LABEL_MIN_ROW_PX, VP_AUTO_LENGTH_MIN, VP_AUTO_LENGTH_MAX, VP_AUTO_LENGTH_DEFAULT, VP_TICKS_PER_ROW_MIN, VP_TICKS_PER_ROW_MAX, VP_TICKS_PER_ROW_DEFAULT, VP_TICKS_MAX_ROWS, type VpDrawingProfile, } from '@/lib/volumeProfileModes';
import { VP_AUTO_RULES, vpAnchoredUiEnabled, type VpAnchorMode, type VpAutoAnchorRule } from '@/lib/volumeProfileTool';
import { Toggle } from '@/components/ui/Toggle';
import { parallelChannelGeometry, hitTestParallelChannel } from '@/lib/parallelChannelTool';
import { computePitchfork, type PitchforkVariant } from '@/lib/pitchforkTool';
import { pitchfanRays, DEFAULT_PITCHFAN_FRACTIONS } from '@/lib/pitchfanTool';
import { computeAnchoredVwap, DEFAULT_AVWAP_TOOL_PARAMS } from '@/lib/anchoredVwapTool';
const avwapPxCache = new Map<string, {
    x: number;
    y: number;
}[]>();
const vpProfileCache = new Map<string, {
    key: string;
    prefix: string;
    at: number;
    out: VpDrawingProfile;
}>();
import { useChartStore } from '@/stores/chartStore';
import { useChartTheme } from '@/hooks/useChartTheme';
import type { ChartPalette } from '@/lib/chartTheme';
import { fracToPxX, pxToFracX, timeToFracX, fracToTimeX } from '@/lib/chartXGeometry';
import { magnetExtraTargets, magnetSnapPrice, type MagnetMode } from '@/lib/magnetSnap';
import { priceToYScaled, yToPriceScaled, shiftPriceByPx, priceSpanAroundY } from '@/lib/drawingPriceScale';
import { fibLevelColor, fibBandAlphaEff, fibLabelX, fibLineBounds, GOLDEN_POCKET } from '@/lib/fibTools';
import { registerInstantPlacer } from '@/lib/instantPlace';
import { useTranslations } from 'next-intl';
import { getPositionHandlePoints, hitTestPosition, defaultPositionPrices, computePositionMetrics, positionZoneFill, positionZoneStroke, positionStatsVisible, positionUnitSupport, positionLineLabel, positionCenterLines, positionBoxContains, positionBadgeRect, positionPriceText, positionPriceEdit, positionPricePrecision, positionPipsOptionKey, } from '@/lib/positionTool';
import { useDropdownDismiss } from '@/hooks/useDropdownDismiss';
import type { DismissReason } from '@/lib/dropdownDismiss';
import { isMenuScopedEvent } from '@/hooks/useKeyboardShortcuts';
import type { PositionStatsMode, PositionDistanceUnit, PositionSizeUnit } from '@/lib/positionTool';
import { lineEndpointsWithExtend, computeLineStats, lineTextAnchor, isTfVisible, toggleTfVisibility, nearestCandleTime, toDatetimeLocal, parseDatetimeLocal, clampTextFontSize, SERVED_TIMEFRAMES, TEXT_FONT_MIN, TEXT_FONT_MAX, drawingTimeframe, } from '@/lib/trendlineTools';
import type { TextHAlign, TextVAlign } from '@/lib/trendlineTools';
import { formatDrawingTimeBadge, selectChartLabelZone } from '@/lib/chartTimezone';
import { SpringCollapse } from '@/components/ui/SpringCollapse';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { glass, motion, cssVars } from '@/lib/designTokens';
import { useAlertStore } from '@/stores/alertStore';
import { lineAlertPrice, lineAlertReferenceTime, ALERTABLE_TOOLS } from '@/lib/lineAlertPrice';
import { OBJECT_ALERTS_ENABLED } from '@/lib/tvParityFlags';
import { buildDrawingAlert, mergeLiveBar } from '@/lib/objectAlertClient';
import { isObjectAlertTool } from '@/lib/objectAlertGeometry';
import { ALERTS_INDEX_UNAVAILABLE_KEY, alertsUnavailableFor } from '@/lib/alertMarket';
import { DEFAULT_FIB_EXT_LEVELS, fibExtensionPrice, fibExtensionSpan, fibExtensionSynthC } from '@/lib/fibExtensionTool';
import { brushOpacity, clampBrushOpacity, clampBrushPx, compactLiveBrushPoints, finalizeBrushStroke, hitTestBrushStroke, paintBrushStroke, shouldSampleBrushPoint, translateBrushPoints, BRUSH_OPACITY_MIN, BRUSH_WIDTH_MAX, } from '@/lib/brushTool';
import { drawingGestureState } from '@/lib/dragCapture';
import { useDragCapture } from '@/hooks/useDragCapture';
import { Bell, GripVertical, MoreHorizontal, Plus, RotateCcw, X } from 'lucide-react';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useTvDrawingBar } from '@/hooks/useTvDrawingFlags';
import { M2_DRAWING_SEL_ATTR, mobileV2OnNow, selectMobileV2On, useMobileV2Store } from '@/stores/mobileV2Store';
import { fingerHit, FINGER_HIT_RADIUS } from '@/lib/drawingFingerHit';
import { useDrawingViewStore, selectActionBarPosDesktop, selectActionBarPosMobile, selectToolDefault, sanitizeToolDefault, type ToolDefault, } from '@/stores/drawingViewStore';
import { resolveActionBarPos, clampActionBarPos, nudgeActionBarPos, actionBarKeyTarget, actionBarMenuKeyTarget, ACTION_BAR_EDGE, type BarBox, type BarLayout, type BarPos, } from '@/lib/drawingActionBarPos';
import { TV_BAR_SWATCHES, applyToolDefault, drawingOpacity, effectiveToolDefault, hexForColorInput, parseHexColor, sameColor, toolDefaultFromDrawing, toolDefaultKey, tvBarHasOpacity, tvBarStyleKind, type RailTouched, } from '@/lib/drawingBarStyle';
import { DRAWING_OPACITY_MIN, clampDrawingOpacity } from '@/lib/drawingStyleValues';
import { FIB_LEVEL_MAX, FIB_LEVEL_MIN, FIB_LEVELS_MAX, addFibLevel, editableFibLevels, fibLevelEdit, formatFibLevelValue, isFibLevelObject, normalizeFibLevel, parseFibLevelValue, removeFibLevel, setFibLevelValue, } from '@/lib/fibLevelsEdit';
import { isV2DrawingTool, isV2ShapeTool, isV2StrokeTool, isMultiClickTool, decideMultiClick, applyMultiClick, canFinishMultiClick, hitTestDrawingV2Body, paintDrawingV2, v2HandlePoints, shapeFillAlpha, textNoteFontSize, DEFAULT_FIB_FAN_LEVELS, MULTI_CLICK_DUP_PX, TEXT_NOTE_FONT_DEFAULT, TEXT_NOTE_MAX_CHARS, multiClickTolerance, multiClickReleaseFixes, multiClickBlocksDoubleClick, isTouchPress, isEmptyTextNote, emptyTextNoteIds, type Box as TextNoteBox, } from '@/lib/drawingToolsV2';
import { drawingToolLabelKey } from '@/lib/drawingToolLabels';
import { useTvDrawingRail } from '@/hooks/useTvDrawingFlags';
import type { AxisLabelRegistry } from '@/lib/chart/axisLabelLayout';
import { useOrderPanelV2On } from '@/hooks/useQuickOrdersFlags';
import { selectHideAll, selectLockAll } from '@/stores/drawingViewStore';
import { selectPaneSelectionOwner, selectionOwnedByPane, usePaneSelectionStore } from '@/stores/paneSelectionStore';
import { paneArrowsOwnerNow } from '@/lib/multichart/paneArrows';
import { useDrawingCursorStore, selectEraser, selectZoomArea } from '@/stores/drawingCursorStore';
import { requestChartView } from '@/lib/chartLayers/viewRequestBus';
import { SQUARE_SHIFT_TOOLS, ZOOM_AREA_MIN_PX, arrowNudge, arrowsMoveDrawing, axisLockDelta, beyondClickSlop, hasModKey, modDragPlan, pointSnapMode, squareCorner, zoomAreaViewRequest, type ModDragPlan, isMacContextPress, } from '@/lib/drawingGestureMods';
import { detectPlatform } from '@/lib/hotkeys/resolve';
import { HISTORY_COALESCE_MS } from '@/lib/drawingHistory';
import { UI_ATTR } from '@/lib/frame/contract';
import { isEditingEvent } from '@/hooks/useKeyboardShortcuts';
import { isFreehandDrawingTool, isV3DrawingTool, isV3NoMagnetTool, isV3OneClickTool, isV3TextNoteTool } from '@/lib/drawingTools/v3Types';
import { drawingToolsV3OnNow } from '@/lib/drawingToolsV3Now';
import { hasV3ToolDef, v3BarStyleKind, v3CreateFields, v3DraftFields, v3FibBandAlphaDefault, v3FibDefaults, v3HandlePoints, v3HitBody, v3Paint, v3SettingsTitleKey, v3UsesFibSettings } from '@/lib/drawingTools/v3Registry';
import { V3ToolSettingsExtra, v3SettingsHidesStroke } from '@/components/drawingTools/V3ToolSettingsExtra';
const textNoteBoxCache = new Map<string, TextNoteBox>();
interface DrawingCanvasProps {
    size: {
        w: number;
        h: number;
    };
    view: {
        start: number;
        end: number;
        priceOffset: number;
    };
    chartData: OHLCV[];
    PRICE_W: number;
    RIGHT_PAD: number;
    TIME_H: number;
    VOL_H: number;
    priceMin?: number;
    priceMax?: number;
    xView?: {
        sFloat: number;
        eAdj: number;
    };
    frameSyncRef?: React.MutableRefObject<DrawingsFrameFn | null>;
    axisLabels?: AxisLabelRegistry | null;
}
export type DrawingsFrameFn = (f: {
    sFloat: number;
    eAdj: number;
    minP: number;
    maxP: number;
    priceOffset: number;
}) => void;
type InteractionMode = 'idle' | 'drawing' | 'moving' | 'resizing';
interface Interaction {
    mode: InteractionMode;
    drawingId: string | null;
    pointIndex: number;
    startPx: number;
    startPy: number;
    origPoints: DrawingPoint[];
}
interface HitResult {
    drawingId: string;
    zone: 'body' | 'point';
    pointIndex: number;
}
const FIB_LEVELS = [
    { r: 0.000, label: '0%', color: 'rgba(248,81,73,0.55)' },
    { r: 0.236, label: '23.6%', color: 'rgba(240,185,11,0.45)' },
    { r: 0.382, label: '38.2%', color: 'rgba(63,185,80,0.40)' },
    { r: 0.500, label: '50%', color: 'rgba(63,185,80,0.50)' },
    { r: 0.618, label: '61.8%', color: 'rgba(63,185,80,0.40)' },
    { r: 0.786, label: '78.6%', color: 'rgba(240,185,11,0.45)' },
    { r: 1.000, label: '100%', color: 'rgba(248,81,73,0.55)' },
];
const FIB_BANDS = [
    { from: 0, to: 1, fill: 'rgba(240,185,11,0.04)' },
    { from: 1, to: 2, fill: 'rgba(240,185,11,0.06)' },
    { from: 2, to: 4, fill: 'rgba(63,185,80,0.08)' },
    { from: 4, to: 5, fill: 'rgba(240,185,11,0.06)' },
    { from: 5, to: 6, fill: 'rgba(240,185,11,0.04)' },
];
const HANDLE_R = 7;
const HIT_BODY = 9;
const HIT_BODY_LINE = 11;
const HIT_POINT = 16;
const GLOW_ALPHA = 0.35;
const LINE_TEXT_TOOLS = new Set<DrawingTool>(['trendline', 'ray', 'extended', 'arrow']);
const MULTI_FINISH_GRACE_MS = 450;
const LINE_45_TOOLS = new Set<string>(['trendline', 'ray', 'extended', 'arrow']);
function timeToFrac(time: number, data: OHLCV[]): number {
    return timeToFracX(time, data);
}
function fracToPx(frac: number, view: {
    start: number;
    end: number;
}, areaW: number): number {
    return fracToPxX(frac, view.start, view.end, areaW);
}
function pxToFrac(px: number, view: {
    start: number;
    end: number;
}, areaW: number): number {
    return pxToFracX(px, view.start, view.end, areaW);
}
function pxToTime(px: number, view: {
    start: number;
    end: number;
}, data: OHLCV[], areaW: number): number {
    const frac = pxToFrac(px, view, areaW);
    return fracToTimeX(frac, data);
}
let DRAWING_LOG_SCALE = false;
export function setDrawingLogMode(v: boolean) { DRAWING_LOG_SCALE = v; }
let DRAWING_INVERT = false;
export function setDrawingInvertMode(v: boolean) { DRAWING_INVERT = v; }
let FIB_HIT_BY_LEVELS = false;
function setFibHitByLevels(v: boolean) { FIB_HIT_BY_LEVELS = v; }
const RAIL_TOUCHED: RailTouched = { color: 0, lineWidth: 0, style: 0 };
let railTracked = false;
function trackRailStyle(): void {
    if (railTracked)
        return;
    railTracked = true;
    useDrawingStore.subscribe((s, prev) => {
        const now = Date.now();
        if (s.activeColor !== prev.activeColor)
            RAIL_TOUCHED.color = now;
        if (s.activeLineWidth !== prev.activeLineWidth)
            RAIL_TOUCHED.lineWidth = now;
        if (s.activeStyle !== prev.activeStyle)
            RAIL_TOUCHED.style = now;
    });
}
export function withToolDefaultForNew<T extends {
    tool: string;
    vp?: {
        anchor?: unknown;
    } | null;
}>(d: T): T {
    trackRailStyle();
    const def = effectiveToolDefault(useDrawingViewStore.getState().toolDefaults[toolDefaultKey(d)], RAIL_TOUCHED);
    return applyToolDefault(d as T & {
        tool: string;
    }, def) as T;
}
let ARROW_CHART_READY = false;
function arrowMovable(d: Drawing): boolean {
    return !isDrawingLocked(d) && !(d.tool === 'vp_fixed_range' && vpAnchorMode(d.vp) === 'auto');
}
function arrowTargets(): Drawing[] {
    const st = useDrawingStore.getState();
    if (selectionOwnedByPane(usePaneSelectionStore.getState().owner, st.selectedDrawingId, st.multiSelectIds))
        return [];
    const ids = st.multiSelectIds.length > 0 ? st.multiSelectIds : (st.selectedDrawingId ? [st.selectedDrawingId] : []);
    if (ids.length === 0)
        return [];
    let cs: {
        symbol?: string;
        timeframe?: string;
    } = {};
    try {
        cs = useChartStore.getState();
    }
    catch { }
    const tf = drawingTimeframe((cs.timeframe ?? '') as Parameters<typeof drawingTimeframe>[0]);
    const want = new Set(ids);
    return st.drawings.filter(d => want.has(d.id)
        && d.visible && Array.isArray(d.points) && d.points.length > 0
        && drawingVisibleForSymbol(d, cs.symbol)
        && (st.showAllTimeframes || !d.tf || d.tf === tf)
        && isTfVisible(d.visibleTFs, tf));
}
export function drawingArrowsActive(e: KeyboardEvent): boolean {
    if (arrowNudge(e.key, false) === null || !drawingTvRailOn() || !ARROW_CHART_READY)
        return false;
    try {
        if ((useChartStore.getState().candles?.length ?? 0) < 2)
            return false;
    }
    catch {
        return false;
    }
    let hideAll = false;
    try {
        hideAll = useDrawingViewStore.getState().hideAll === true;
    }
    catch { }
    return arrowsMoveDrawing({
        railOn: true,
        hasSelection: !hideAll && arrowTargets().some(arrowMovable),
        hideAll,
        editing: isEditingEvent(e),
        menuScoped: isMenuScopedEvent(e),
        altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey,
    });
}
export function paneArrowsOwnerFor(e: KeyboardEvent): number | null {
    if (arrowNudge(e.key, false) === null || !drawingTvRailOn())
        return null;
    let hideAll = false;
    try {
        hideAll = useDrawingViewStore.getState().hideAll === true;
    }
    catch { }
    const ok = arrowsMoveDrawing({
        railOn: true,
        hasSelection: true,
        hideAll,
        editing: isEditingEvent(e),
        menuScoped: isMenuScopedEvent(e),
        altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey,
    });
    if (!ok)
        return null;
    return paneArrowsOwnerNow(drawingArrowsActive(e));
}
export function chartArrowsTaken(e: KeyboardEvent): boolean {
    return drawingArrowsActive(e) || paneArrowsOwnerFor(e) !== null;
}
export function useNativeColorHistoryGesture(rootRef: React.RefObject<HTMLElement | null>, active: boolean): void {
    useEffect(() => {
        const root = rootRef.current;
        if (!active || !root)
            return;
        let open: {
            id: number;
            el: EventTarget;
        } | null = null;
        const isColorInput = (t: EventTarget | null): boolean => !!t && (t as HTMLInputElement).tagName === 'INPUT' && (t as HTMLInputElement).type === 'color';
        const onInput = (e: Event) => {
            if (!isColorInput(e.target))
                return;
            if (open && open.el !== e.target)
                endDrawingHistoryGesture(open.id);
            open = { id: beginDrawingHistoryGesture(['style', 'move']), el: e.target as EventTarget };
        };
        const onChange = (e: Event) => {
            if (!open || e.target !== open.el)
                return;
            const id = open.id;
            open = null;
            endDrawingHistoryGesture(id);
        };
        root.addEventListener('input', onInput, true);
        root.addEventListener('change', onChange, true);
        return () => {
            root.removeEventListener('input', onInput, true);
            root.removeEventListener('change', onChange, true);
            if (open) {
                endDrawingHistoryGesture(open.id);
                open = null;
            }
        };
    }, [rootRef, active]);
}
export function inDrawingWindow(e: KeyboardEvent): boolean {
    const scoped = (n: unknown): boolean => {
        const el = n as {
            closest?: (s: string) => Element | null;
        } | null;
        if (!el || typeof el.closest !== 'function')
            return false;
        const m = el.closest('[data-hotkey-scope="menu"]');
        return !!m && !m.hasAttribute('data-drawing-action-bar');
    };
    return scoped(e.target) || (typeof document !== 'undefined' && scoped(document.activeElement));
}
const NO_DRAWINGS: Drawing[] = [];
const NO_IDS: string[] = [];
export const ERASER_CURSOR = 'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2724%27 height=%2724%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M7 21h10%27 stroke=%27%23fff%27 stroke-width=%273%27 stroke-linecap=%27round%27/%3E%3Cpath d=%27M4.5 15.5l9-9a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L13 19H8.5z%27 fill=%27%23F85149%27 stroke=%27%23fff%27 stroke-width=%271.5%27/%3E%3Cpath d=%27M7 21h10%27 stroke=%27%23222%27 stroke-width=%271.2%27 stroke-linecap=%27round%27/%3E%3C/svg%3E") 4 20, pointer';
export function priceToY(price: number, minP: number, maxP: number, mainH: number, _offset: number): number {
    return priceToYScaled(price, minP, maxP, mainH, DRAWING_LOG_SCALE, DRAWING_INVERT);
}
export function yToPrice(py: number, minP: number, maxP: number, mainH: number, _offset: number): number {
    return yToPriceScaled(py, minP, maxP, mainH, DRAWING_LOG_SCALE, DRAWING_INVERT);
}
function ptToPx(pt: DrawingPoint, view: {
    start: number;
    end: number;
    priceOffset: number;
}, data: OHLCV[], areaW: number, _PRICE_W: number, minP: number, maxP: number, mainH: number): {
    x: number;
    y: number;
} {
    const frac = timeToFrac(pt.time, data);
    const x = fracToPx(frac, view, areaW);
    const y = priceToY(pt.price, minP, maxP, mainH, view.priceOffset);
    return { x, y };
}
function distToLine(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.001)
        return Math.sqrt((px - x0) ** 2 + (py - y0) ** 2);
    return Math.abs((py - y0) * dx - (px - x0) * dy) / len;
}
function distToSegment(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
    const dx = x1 - x0, dy = y1 - y0;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 0.001)
        return Math.sqrt((px - x0) ** 2 + (py - y0) ** 2);
    const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / lenSq));
    return Math.sqrt((px - x0 - t * dx) ** 2 + (py - y0 - t * dy) ** 2);
}
function drawingSrcPoints(d: Drawing, data: OHLCV[]): DrawingPoint[] {
    return d.tool === 'vp_fixed_range' && vpAnchorMode(d.vp) !== 'fixed'
        ? vpEffectivePoints(d.points, d.vp, data, d.symbol)
        : d.points;
}
function hitTestAll(drawings: Drawing[], px: number, py: number, view: {
    start: number;
    end: number;
    priceOffset: number;
}, data: OHLCV[], areaW: number, PRICE_W: number, minP: number, maxP: number, mainH: number, canvasW: number, activeTf?: string): HitResult | null {
    for (let i = drawings.length - 1; i >= 0; i--) {
        const d = drawings[i];
        if (!d.visible || !Array.isArray(d.points) || d.points.length === 0)
            continue;
        if (activeTf && !isTfVisible(d.visibleTFs, activeTf))
            continue;
        const pts = drawingSrcPoints(d, data).map(p => ptToPx(p, view, data, areaW, PRICE_W, minP, maxP, mainH));
        if (d.tool === 'long_position' || d.tool === 'short_position') {
            const xEntry = pts[0]?.x ?? 0;
            const xEnd = d.position?.endTime
                ? ptToPx({ price: d.points[0].price, time: d.position.endTime }, view, data, areaW, PRICE_W, minP, maxP, mainH).x
                : canvasW;
            const hit = hitTestPosition(pts, xEntry, xEnd, px, py, HIT_POINT, HIT_BODY);
            if (hit) {
                return hit.zone === 'point'
                    ? { drawingId: d.id, zone: 'point', pointIndex: hit.pointIndex }
                    : { drawingId: d.id, zone: 'body', pointIndex: -1 };
            }
            continue;
        }
        const handlePts = getHandlePoints(d, pts);
        for (let pi = 0; pi < handlePts.length; pi++) {
            const dist = Math.sqrt((px - handlePts[pi].x) ** 2 + (py - handlePts[pi].y) ** 2);
            if (dist < HIT_POINT)
                return { drawingId: d.id, zone: 'point', pointIndex: pi };
        }
        const hit = hitTestBody(d, px, py, pts, minP, maxP, mainH, areaW, PRICE_W, view, canvasW);
        if (hit)
            return { drawingId: d.id, zone: 'body', pointIndex: -1 };
    }
    return null;
}
function positionStatsHoverId(drawings: Drawing[], px: number, py: number, view: {
    start: number;
    end: number;
    priceOffset: number;
}, data: OHLCV[], areaW: number, PRICE_W: number, minP: number, maxP: number, mainH: number, canvasW: number, activeTf?: string): string | null {
    for (let i = drawings.length - 1; i >= 0; i--) {
        const d = drawings[i];
        if (d.tool !== 'long_position' && d.tool !== 'short_position')
            continue;
        if (d.position?.statsMode !== 'hover')
            continue;
        if (!d.visible || !Array.isArray(d.points) || d.points.length === 0)
            continue;
        if (activeTf && !isTfVisible(d.visibleTFs, activeTf))
            continue;
        const pts = drawingSrcPoints(d, data).map(p => ptToPx(p, view, data, areaW, PRICE_W, minP, maxP, mainH));
        if (pts.length === 0)
            continue;
        const xEnd = d.position?.endTime
            ? ptToPx({ price: d.points[0].price, time: d.position.endTime }, view, data, areaW, PRICE_W, minP, maxP, mainH).x
            : canvasW;
        if (positionBoxContains(pts.map(p => p.y), pts[0].x, xEnd, px, py))
            return d.id;
    }
    return null;
}
function hitTestBody(d: Drawing, px: number, py: number, pts: {
    x: number;
    y: number;
}[], minP: number, maxP: number, mainH: number, areaW: number, PRICE_W: number, view: {
    start: number;
    end: number;
    priceOffset: number;
}, canvasW: number): boolean {
    if (pts.length === 0)
        return false;
    const p0 = pts[0];
    switch (d.tool) {
        case 'hline':
            return Math.abs(py - p0.y) < HIT_BODY;
        case 'vline':
            return Math.abs(px - p0.x) < HIT_BODY;
        case 'trendline': {
            if (pts.length < 2)
                return false;
            const e = lineEndpointsWithExtend(p0.x, p0.y, pts[1].x, pts[1].y, canvasW, !!d.extendLeft, !!d.extendRight);
            return distToSegment(px, py, e.ax, e.ay, e.bx, e.by) < HIT_BODY_LINE;
        }
        case 'ray': {
            if (pts.length < 2)
                return false;
            const ext = extendRay(p0.x, p0.y, pts[1].x, pts[1].y, canvasW, true);
            return distToSegment(px, py, p0.x, p0.y, ext.x, ext.y) < HIT_BODY_LINE;
        }
        case 'extended': {
            if (pts.length < 2)
                return false;
            const a = extendRay(p0.x, p0.y, pts[1].x, pts[1].y, canvasW, false);
            const b = extendRay(p0.x, p0.y, pts[1].x, pts[1].y, canvasW, true);
            return distToSegment(px, py, a.x, a.y, b.x, b.y) < HIT_BODY_LINE;
        }
        case 'rectangle': {
            if (pts.length < 2)
                return false;
            const x0 = Math.min(p0.x, pts[1].x), x1 = Math.max(p0.x, pts[1].x);
            const y0 = Math.min(p0.y, pts[1].y), y1 = Math.max(p0.y, pts[1].y);
            if (px >= x0 && px <= x1 && py >= y0 && py <= y1)
                return true;
            return false;
        }
        case 'fibonacci': {
            if (pts.length < 2)
                return false;
            const priceRange = d.points[0].price - d.points[1].price;
            if (FIB_HIT_BY_LEVELS) {
                const levels: readonly unknown[] = d.fibLevels && d.fibLevels.length > 0 ? d.fibLevels : DEFAULT_FIB_LEVELS;
                const useLog = !!d.fibLogScale && d.points[0].price > 0 && d.points[1].price > 0;
                const lo = useLog ? Math.log10(d.points[1].price) : 0;
                const hi = useLog ? Math.log10(d.points[0].price) : 0;
                const { x0: xL, x1: xR } = fibLineBounds(Math.min(p0.x, pts[1].x), Math.max(p0.x, pts[1].x), canvasW, !!d.fibExtendLeft, !!d.fibExtendRight);
                if (px < xL - HIT_BODY || px > xR + HIT_BODY)
                    return false;
                for (const l of levels) {
                    if (!isFibLevelObject(l) || !l.visible)
                        continue;
                    const lp = useLog ? Math.pow(10, lo + (hi - lo) * l.value) : d.points[1].price + priceRange * l.value;
                    const ly = priceToY(lp, minP, maxP, mainH, view.priceOffset);
                    if (Number.isFinite(ly) && Math.abs(py - ly) < HIT_BODY)
                        return true;
                }
                return false;
            }
            for (const fib of FIB_LEVELS) {
                const fibPrice = d.points[1].price + priceRange * fib.r;
                const fibY = priceToY(fibPrice, minP, maxP, mainH, view.priceOffset);
                if (Math.abs(py - fibY) < HIT_BODY)
                    return true;
            }
            return false;
        }
        case 'fib_extension': {
            if (pts.length < 3)
                return false;
            const levels = (d.fibLevels && d.fibLevels.length > 0 ? d.fibLevels : DEFAULT_FIB_EXT_LEVELS).filter(l => l.visible);
            const span = fibExtensionSpan(p0.x, pts[1].x, pts[2].x, canvasW, !!d.fibExtendLeft, !!d.fibExtendRight);
            if (px >= span.x0 - HIT_BODY && px <= span.x1 + HIT_BODY) {
                for (const l of levels) {
                    const lp = fibExtensionPrice(d.points[0].price, d.points[1].price, d.points[2].price, l.value, !!d.fibLogScale);
                    if (Math.abs(py - priceToY(lp, minP, maxP, mainH, view.priceOffset)) < HIT_BODY)
                        return true;
                }
            }
            return distToSegment(px, py, p0.x, p0.y, pts[1].x, pts[1].y) < HIT_BODY_LINE
                || distToSegment(px, py, pts[1].x, pts[1].y, pts[2].x, pts[2].y) < HIT_BODY_LINE;
        }
        case 'arrow':
            if (pts.length < 2)
                return false;
            return distToSegment(px, py, p0.x, p0.y, pts[1].x, pts[1].y) < HIT_BODY_LINE;
        case 'measure':
            if (pts.length < 2)
                return false;
            return distToSegment(px, py, p0.x, p0.y, pts[1].x, pts[1].y) < HIT_BODY_LINE + 2;
        case 'zone': {
            if (pts.length < 1)
                return false;
            const topP = pts.length >= 2
                ? Math.min(p0.y, pts[1].y)
                : p0.y - 4;
            const botP = pts.length >= 2
                ? Math.max(p0.y, pts[1].y)
                : p0.y + 4;
            return ((Math.abs(py - topP) < HIT_BODY) ||
                (Math.abs(py - botP) < HIT_BODY) ||
                (py >= topP && py <= botP && px >= 0));
        }
        case 'parallel_channel': {
            if (pts.length < 2)
                return false;
            if (pts.length < 3) {
                return distToSegment(px, py, p0.x, p0.y, pts[1].x, pts[1].y) < HIT_BODY_LINE;
            }
            return hitTestParallelChannel(p0, pts[1], pts[2], px, py, HIT_BODY_LINE);
        }
        case 'pitchfork': {
            if (pts.length < 3)
                return false;
            const variant = (d.pitchforkVariant ?? 'original') as PitchforkVariant;
            const g = computePitchfork(pts[0], pts[1], pts[2], canvasW, variant);
            const segs = [g.median, g.upperTine, g.lowerTine, g.baseLine];
            if (g.handle)
                segs.push(g.handle);
            for (const s of segs) {
                if (distToSegment(px, py, s.a.x, s.a.y, s.b.x, s.b.y) < HIT_BODY_LINE)
                    return true;
            }
            return false;
        }
        case 'pitchfan': {
            if (pts.length < 3)
                return false;
            const reach = (canvasW + mainH) * 2;
            const rays = pitchfanRays(p0, pts[1], pts[2], reach);
            for (const r of rays) {
                if (distToSegment(px, py, p0.x, p0.y, r.far.x, r.far.y) < HIT_BODY_LINE)
                    return true;
            }
            if (distToSegment(px, py, pts[1].x, pts[1].y, pts[2].x, pts[2].y) < HIT_BODY_LINE)
                return true;
            return false;
        }
        case 'anchored_vwap': {
            const poly = avwapPxCache.get(d.id);
            if (!poly || poly.length < 2)
                return false;
            for (let i = 1; i < poly.length; i++) {
                if (distToSegment(px, py, poly[i - 1].x, poly[i - 1].y, poly[i].x, poly[i].y) < HIT_BODY_LINE)
                    return true;
            }
            return false;
        }
        case 'vp_fixed_range': {
            if (pts.length < 2)
                return false;
            const x0 = Math.min(pts[0].x, pts[1].x), x1 = Math.max(pts[0].x, pts[1].x);
            if (vpAnchorMode(d.vp) === 'fixed') {
                return (Math.abs(px - x0) < HIT_BODY) || (Math.abs(px - x1) < HIT_BODY) || (px >= x0 && px <= x1);
            }
            return vpAnchoredBodyHit(px, py, vpProfileCache.get(d.id)?.out.profile, {
                xL: x0, xR: x1, placement: (d.vp ?? DEFAULT_VP_TOOL_PARAMS).placement,
                yOf: (p) => priceToY(p, minP, maxP, mainH, view.priceOffset), tol: HIT_BODY,
            });
        }
        case 'brush':
            return hitTestBrushStroke(px, py, pts, HIT_BODY_LINE, d.lineWidth);
        case 'text':
        case 'triangle':
        case 'ellipse':
        case 'polygon':
        case 'fib_fan':
        case 'elliott_impulse':
        case 'elliott_correction':
            return hitTestDrawingV2Body(d, pts, { x: px, y: py }, HIT_BODY_LINE, {
                yOfPrice: (p) => priceToY(p, minP, maxP, mainH, view.priceOffset),
                reach: (canvasW + mainH) * 2,
                textBox: textNoteBoxCache.get(d.id),
            });
        default:
            return v3HitBody(d, pts, { x: px, y: py }, { surface: 'main', yOfPrice: (p) => priceToY(p, minP, maxP, mainH, view.priceOffset), canvasW, areaW, mainH, tol: HIT_BODY_LINE });
    }
}
function withSyncedPosition(d: Drawing | undefined, points: DrawingPoint[]): Partial<Drawing> {
    if (d && (d.tool === 'long_position' || d.tool === 'short_position') && d.position) {
        return {
            points,
            position: {
                ...d.position,
                entry: points[0]?.price ?? d.position.entry,
                stop: points[1]?.price ?? d.position.stop,
                target: points[2]?.price ?? d.position.target,
            },
        };
    }
    return { points };
}
function extendRay(x0: number, y0: number, x1: number, y1: number, canvasW: number, forward: boolean): {
    x: number;
    y: number;
} {
    const dx = x1 - x0, dy = y1 - y0;
    const t = forward ? (canvasW - x0) / (dx || 0.0001) : -x0 / (dx || 0.0001);
    return { x: x0 + dx * t, y: y0 + dy * t };
}
function applyLineStyle(ctx: CanvasRenderingContext2D, style: DrawingStyle, w: number) {
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (style === 'dashed')
        ctx.setLineDash([8, 5]);
    else if (style === 'dotted')
        ctx.setLineDash([2, 4]);
    else
        ctx.setLineDash([]);
}
const brokenDrawingWarned = new Set<string>();
function warnBrokenDrawingOnce(id: unknown, err: unknown): void {
    const k = String(id);
    if (brokenDrawingWarned.has(k))
        return;
    if (brokenDrawingWarned.size >= 500)
        brokenDrawingWarned.clear();
    brokenDrawingWarned.add(k);
    console.warn('[TradingProof] dibujo que no se pudo pintar (se salta):', k, err);
}
type SaveDepth = {
    n: number;
};
const saveDepths = new WeakMap<CanvasRenderingContext2D, SaveDepth>();
function saveDepthOf(ctx: CanvasRenderingContext2D): SaveDepth {
    const known = saveDepths.get(ctx);
    if (known)
        return known;
    const depth: SaveDepth = { n: 0 };
    const save = ctx.save;
    const restore = ctx.restore;
    ctx.save = function (this: CanvasRenderingContext2D) { depth.n++; save.call(this); };
    ctx.restore = function (this: CanvasRenderingContext2D) { depth.n--; restore.call(this); };
    saveDepths.set(ctx, depth);
    return depth;
}
function unwindSaves(ctx: CanvasRenderingContext2D, depth: SaveDepth, at: number): void {
    for (let guard = 0; depth.n > at && guard < 256; guard++)
        ctx.restore();
}
type DeferAxisLabel = (paint: () => void, at?: AxisLabelHint) => void;
interface AxisLabelHint {
    y: number;
    h: number;
    text: string;
    anchor?: number;
}
function renderOneDrawing(ctx: CanvasRenderingContext2D, d: Drawing, view: {
    start: number;
    end: number;
    priceOffset: number;
}, data: OHLCV[], areaW: number, PRICE_W: number, minP: number, maxP: number, mainH: number, canvasW: number, isSelected: boolean, isHovered: boolean, isDraft: boolean, palette: ChartPalette, hoverPointIndex: number | null = null, barsLabel: string = 'bars', vpRuleLabel: (rule: string) => string = (r) => r, statsHover: boolean = false, lotsLabel: string = 'lots', deferAxisLabel: DeferAxisLabel | null = null, v3Tr: ((key: string, values?: Record<string, string | number>) => string) | null = null) {
    if (d.points.length === 0)
        return;
    const drawAlpha = drawingOpacity(d);
    const axisLabel = (paint: () => void, at?: AxisLabelHint) => {
        const ga = ctx.globalAlpha;
        if (drawAlpha < 1)
            ctx.globalAlpha = Math.min(1, ga / drawAlpha);
        if (deferAxisLabel)
            deferAxisLabel(paint, at);
        else
            paint();
        ctx.globalAlpha = ga;
    };
    const pts = drawingSrcPoints(d, data).map(p => ptToPx(p, view, data, areaW, PRICE_W, minP, maxP, mainH));
    const p0 = pts[0];
    ctx.save();
    ctx.strokeStyle = d.color;
    ctx.fillStyle = d.color;
    if (drawAlpha < 1)
        ctx.globalAlpha *= drawAlpha;
    if (isHovered || isSelected) {
        ctx.shadowColor = d.color;
        ctx.shadowBlur = isSelected ? 10 : 6;
    }
    applyLineStyle(ctx, d.style, d.lineWidth);
    switch (d.tool) {
        case 'hline': {
            ctx.beginPath();
            ctx.moveTo(0, p0.y);
            ctx.lineTo(canvasW, p0.y);
            ctx.stroke();
            ctx.shadowBlur = 0;
            axisLabel(() => drawPriceBadge(ctx, d.points[0].price, canvasW - 2, p0.y, d.color, palette.inkOnBright), { y: p0.y - 1, h: 14, text: fmt(d.points[0].price), anchor: p0.y });
            break;
        }
        case 'vline': {
            ctx.beginPath();
            ctx.moveTo(p0.x, 0);
            ctx.lineTo(p0.x, mainH);
            ctx.stroke();
            ctx.shadowBlur = 0;
            drawTimeBadge(ctx, d.points[0].time, p0.x, mainH - 20, d.color, palette.inkOnBright);
            break;
        }
        case 'trendline': {
            if (pts.length < 2)
                break;
            const e = lineEndpointsWithExtend(p0.x, p0.y, pts[1].x, pts[1].y, canvasW, !!d.extendLeft, !!d.extendRight);
            ctx.beginPath();
            ctx.moveTo(e.ax, e.ay);
            ctx.lineTo(e.bx, e.by);
            ctx.stroke();
            if (d.showStats) {
                const stats = computeLineStats({
                    frac0: timeToFrac(d.points[0].time, data),
                    frac1: timeToFrac(d.points[1].time, data),
                    price0: d.points[0].price,
                    price1: d.points[1].price,
                    x0: p0.x, y0: p0.y, x1: pts[1].x, y1: pts[1].y,
                });
                const sign = stats.priceChange >= 0 ? '+' : '-';
                const label = `${Math.abs(stats.bars)} ${barsLabel} · ${sign}${fmt(Math.abs(stats.priceChange))} (${sign}${Math.abs(stats.pricePct).toFixed(2)}%) · ${stats.angleDeg.toFixed(1)}°`;
                ctx.save();
                ctx.shadowBlur = 0;
                ctx.setLineDash([]);
                ctx.font = 'bold 10px monospace';
                const tw = ctx.measureText(label).width + 12;
                const bx = Math.max(4, Math.min(areaW - tw - 4, pts[1].x - tw / 2));
                const by = pts[1].y + 12 + 18 > mainH ? pts[1].y - 26 : pts[1].y + 12;
                ctx.fillStyle = palette.overlayBg85;
                roundRect(ctx, bx, by, tw, 18, 4);
                ctx.fill();
                ctx.strokeStyle = hexToRgba(d.color, 0.55);
                ctx.lineWidth = 1;
                roundRect(ctx, bx, by, tw, 18, 4);
                ctx.stroke();
                ctx.fillStyle = palette.text;
                ctx.textAlign = 'left';
                ctx.fillText(label, bx + 6, by + 13);
                ctx.restore();
            }
            break;
        }
        case 'ray': {
            if (pts.length < 2)
                break;
            const ext = extendRay(p0.x, p0.y, pts[1].x, pts[1].y, canvasW, true);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(ext.x, ext.y);
            ctx.stroke();
            break;
        }
        case 'extended': {
            if (pts.length < 2)
                break;
            const a = extendRay(p0.x, p0.y, pts[1].x, pts[1].y, canvasW, false);
            const b = extendRay(p0.x, p0.y, pts[1].x, pts[1].y, canvasW, true);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            break;
        }
        case 'rectangle': {
            if (pts.length < 2)
                break;
            const x0 = Math.min(p0.x, pts[1].x), x1 = Math.max(p0.x, pts[1].x);
            const y0 = Math.min(p0.y, pts[1].y), y1 = Math.max(p0.y, pts[1].y);
            ctx.fillStyle = d.color.replace(')', ',0.07)').replace('rgb', 'rgba').replace('#', '') === d.color
                ? hexToRgba(d.color, 0.07)
                : d.color;
            ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
            ctx.fillStyle = d.color;
            ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            if (x1 >= 0 && x0 <= areaW) {
                axisLabel(() => drawPriceBadge(ctx, d.points[0].price, canvasW - 2, p0.y, d.color, palette.inkOnBright), { y: p0.y - 1, h: 14, text: fmt(d.points[0].price), anchor: p0.y });
                axisLabel(() => drawPriceBadge(ctx, d.points[1].price, canvasW - 2, pts[1].y, d.color, palette.inkOnBright), { y: pts[1].y - 1, h: 14, text: fmt(d.points[1].price), anchor: pts[1].y });
            }
            break;
        }
        case 'fibonacci':
        case 'fib_extension': {
            if (pts.length < 2)
                break;
            const isExt = d.tool === 'fib_extension';
            if (isExt && pts.length < 3) {
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(pts[1].x, pts[1].y);
                ctx.stroke();
                break;
            }
            const levels: FibLevel[] = (d.fibLevels && d.fibLevels.length > 0)
                ? d.fibLevels
                : (isExt ? DEFAULT_FIB_EXT_LEVELS : DEFAULT_FIB_LEVELS);
            const useLog = !!d.fibLogScale && d.points[0].price > 0 && d.points[1].price > 0;
            const priceAtRatio = (r: number): number => {
                if (isExt)
                    return fibExtensionPrice(d.points[0].price, d.points[1].price, d.points[2].price, r, !!d.fibLogScale);
                if (useLog) {
                    const lo = Math.log10(d.points[1].price);
                    const hi = Math.log10(d.points[0].price);
                    return Math.pow(10, lo + (hi - lo) * r);
                }
                const priceRange = d.points[0].price - d.points[1].price;
                return d.points[1].price + priceRange * r;
            };
            const visibleLevels = levels.filter(l => l.visible);
            const fibCfg = { bandAlpha: d.fibBandAlpha, singleColor: d.fibSingleColor, gradient: d.fibGradient };
            const bandA = fibBandAlphaEff(fibCfg);
            const fibYs = visibleLevels.map(l => ({
                level: l,
                color: fibLevelColor(l, fibCfg),
                price: priceAtRatio(l.value),
                y: priceToY(priceAtRatio(l.value), minP, maxP, mainH, view.priceOffset),
            }));
            ctx.shadowBlur = 0;
            const xAnchL = Math.min(p0.x, pts[1].x);
            const xAnchR = Math.max(p0.x, pts[1].x);
            const { x0: xLeft, x1: xRight } = isExt
                ? fibExtensionSpan(p0.x, pts[1].x, pts[2].x, canvasW, !!d.fibExtendLeft, !!d.fibExtendRight)
                : fibLineBounds(xAnchL, xAnchR, canvasW, !!d.fibExtendLeft, !!d.fibExtendRight);
            const xWidth = xRight - xLeft;
            if (bandA > 0) {
                for (let i = 0; i < fibYs.length - 1; i++) {
                    const a = fibYs[i], b = fibYs[i + 1];
                    const yTop = Math.min(a.y, b.y);
                    const yBot = Math.max(a.y, b.y);
                    const c = a.color.startsWith('#') ? hexToRgba(a.color, bandA) : a.color.replace('rgb(', 'rgba(').replace(')', `,${bandA})`);
                    ctx.fillStyle = c;
                    ctx.fillRect(xLeft, yTop, xWidth, yBot - yTop);
                }
            }
            if (!isExt && visibleLevels.some(l => l.value === 0.618)) {
                const yA = priceToY(priceAtRatio(GOLDEN_POCKET.from), minP, maxP, mainH, view.priceOffset);
                const yB = priceToY(priceAtRatio(GOLDEN_POCKET.to), minP, maxP, mainH, view.priceOffset);
                ctx.fillStyle = hexToRgba(GOLDEN_POCKET.color, Math.min(0.35, Math.max(bandA * 3, 0.12)));
                ctx.fillRect(xLeft, Math.min(yA, yB), xWidth, Math.abs(yB - yA));
            }
            for (const fy of fibYs) {
                const lvl = fy.level;
                const isKey = lvl.value === 0.5 || lvl.value === 0.618 || lvl.value === 0 || lvl.value === 1;
                ctx.strokeStyle = fy.color;
                applyLineStyle(ctx, isKey ? 'solid' : 'dashed', lvl.lineWidth);
                ctx.beginPath();
                ctx.moveTo(xLeft, fy.y);
                ctx.lineTo(xRight, fy.y);
                ctx.stroke();
                ctx.fillStyle = fy.color;
                ctx.font = `${isKey ? 'bold ' : ''}11px monospace`;
                ctx.setLineDash([]);
                const pctLabel = `${(lvl.value * 100).toFixed(lvl.value === 0 || lvl.value === 1 ? 0 : 1)}%`;
                const lab = fibLabelX(xLeft, xRight, d.fibLabelAlign);
                const fibInView = xLeft < areaW && xRight > 0;
                const priceFont = ctx.font, priceColor = fy.color, priceY = fy.y - 3;
                const drawFibPrice = (text: string) => {
                    if (!fibInView)
                        return;
                    const paintPrice = () => {
                        ctx.fillStyle = priceColor;
                        ctx.font = priceFont;
                        ctx.textAlign = 'right';
                        ctx.fillText(text, xRight - 4, priceY);
                    };
                    if (xRight - 4 > areaW)
                        axisLabel(paintPrice, { y: priceY - 3, h: 12, text, anchor: fy.y });
                    else
                        paintPrice();
                };
                if (lab.textAlign === 'right') {
                    drawFibPrice(`${pctLabel} · ${fmt(fy.price)}`);
                }
                else {
                    ctx.textAlign = lab.textAlign;
                    ctx.fillText(pctLabel, lab.x, fy.y - 3);
                    drawFibPrice(fmt(fy.price));
                }
            }
            ctx.strokeStyle = hexToRgba(d.color, isExt ? 0.6 : 0.3);
            applyLineStyle(ctx, isExt ? 'dashed' : 'solid', 1);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(pts[1].x, pts[1].y);
            if (isExt)
                ctx.lineTo(pts[2].x, pts[2].y);
            ctx.stroke();
            break;
        }
        case 'parallel_channel': {
            if (pts.length < 2)
                break;
            if (pts.length < 3) {
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(pts[1].x, pts[1].y);
                ctx.stroke();
                break;
            }
            const g = parallelChannelGeometry(p0, pts[1], pts[2]);
            const fillA = d.zoneFillAlpha ?? 0.10;
            ctx.save();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(g.fill[0].x, g.fill[0].y);
            ctx.lineTo(g.fill[1].x, g.fill[1].y);
            ctx.lineTo(g.fill[2].x, g.fill[2].y);
            ctx.lineTo(g.fill[3].x, g.fill[3].y);
            ctx.closePath();
            ctx.fillStyle = hexToRgba(d.color, fillA);
            ctx.fill();
            ctx.restore();
            applyLineStyle(ctx, d.style, d.lineWidth);
            ctx.beginPath();
            ctx.moveTo(g.base[0].x, g.base[0].y);
            ctx.lineTo(g.base[1].x, g.base[1].y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(g.parallel[0].x, g.parallel[0].y);
            ctx.lineTo(g.parallel[1].x, g.parallel[1].y);
            ctx.stroke();
            ctx.save();
            ctx.setLineDash([6, 5]);
            ctx.globalAlpha = 0.55;
            ctx.lineWidth = Math.max(1, d.lineWidth - 1);
            ctx.beginPath();
            ctx.moveTo(g.median[0].x, g.median[0].y);
            ctx.lineTo(g.median[1].x, g.median[1].y);
            ctx.stroke();
            ctx.restore();
            break;
        }
        case 'pitchfork': {
            if (pts.length < 3)
                break;
            const variant = (d.pitchforkVariant ?? 'original') as PitchforkVariant;
            const g = computePitchfork(pts[0], pts[1], pts[2], canvasW, variant);
            ctx.shadowBlur = 0;
            ctx.save();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(g.upperTine.a.x, g.upperTine.a.y);
            ctx.lineTo(g.upperTine.b.x, g.upperTine.b.y);
            ctx.lineTo(g.lowerTine.b.x, g.lowerTine.b.y);
            ctx.lineTo(g.lowerTine.a.x, g.lowerTine.a.y);
            ctx.closePath();
            ctx.fillStyle = hexToRgba(d.color, 0.05);
            ctx.fill();
            ctx.restore();
            ctx.save();
            applyLineStyle(ctx, 'dashed', Math.max(1, d.lineWidth - 1));
            ctx.strokeStyle = d.color;
            ctx.beginPath();
            ctx.moveTo(g.baseLine.a.x, g.baseLine.a.y);
            ctx.lineTo(g.baseLine.b.x, g.baseLine.b.y);
            ctx.stroke();
            ctx.restore();
            applyLineStyle(ctx, d.style, d.lineWidth);
            ctx.strokeStyle = d.color;
            if (g.handle) {
                ctx.beginPath();
                ctx.moveTo(g.handle.a.x, g.handle.a.y);
                ctx.lineTo(g.handle.b.x, g.handle.b.y);
                ctx.stroke();
            }
            for (const seg of [g.median, g.upperTine, g.lowerTine]) {
                ctx.beginPath();
                ctx.moveTo(seg.a.x, seg.a.y);
                ctx.lineTo(seg.b.x, seg.b.y);
                ctx.stroke();
            }
            break;
        }
        case 'pitchfan': {
            if (pts.length < 3)
                break;
            const p1 = pts[1], p2 = pts[2];
            const reach = (canvasW + mainH) * 2;
            const rays = pitchfanRays(p0, p1, p2, reach);
            ctx.save();
            applyLineStyle(ctx, d.style, Math.max(1, d.lineWidth - 1));
            ctx.globalAlpha = 0.7;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
            ctx.restore();
            applyLineStyle(ctx, d.style, d.lineWidth);
            for (const r of rays) {
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(r.far.x, r.far.y);
                ctx.stroke();
            }
            ctx.save();
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            ctx.font = '10px monospace';
            ctx.fillStyle = hexToRgba(d.color, 0.9);
            ctx.textAlign = 'left';
            DEFAULT_PITCHFAN_FRACTIONS.forEach((f, i) => {
                const a = rays[i].anchor;
                ctx.fillText(f.toFixed(3), a.x + 4, a.y - 2);
            });
            ctx.restore();
            break;
        }
        case 'anchored_vwap': {
            if (pts.length < 1)
                break;
            const avParams = d.avwap ?? DEFAULT_AVWAP_TOOL_PARAMS;
            const anchorTime = d.points[0].time;
            const series = computeAnchoredVwap(data, anchorTime, avParams.source);
            const poly = series.map(s => ptToPx({ price: s.price, time: s.time }, view, data, areaW, PRICE_W, minP, maxP, mainH));
            avwapPxCache.set(d.id, poly);
            ctx.lineWidth = d.lineWidth;
            if (poly.length >= 2) {
                ctx.beginPath();
                ctx.moveTo(poly[0].x, poly[0].y);
                for (let i = 1; i < poly.length; i++)
                    ctx.lineTo(poly[i].x, poly[i].y);
                ctx.stroke();
            }
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            const av0 = pts[0];
            ctx.fillStyle = d.color;
            ctx.beginPath();
            ctx.arc(av0.x, av0.y, 4, 0, Math.PI * 2);
            ctx.fill();
            if (poly.length >= 1) {
                const lastPx = poly[poly.length - 1];
                axisLabel(() => {
                    drawPriceBadge(ctx, series[series.length - 1].price, canvasW - 2, lastPx.y, d.color, palette.inkOnBright);
                    ctx.font = 'bold 10px monospace';
                    ctx.fillStyle = d.color;
                    ctx.textAlign = 'left';
                    ctx.fillText('aVWAP', Math.min(lastPx.x + 6, canvasW - 46), lastPx.y - 6);
                }, { y: lastPx.y - 1, h: 14, text: fmt(series[series.length - 1].price), anchor: lastPx.y });
            }
            break;
        }
        case 'vp_fixed_range': {
            if (pts.length < 2)
                break;
            const vp = d.vp ?? DEFAULT_VP_TOOL_PARAMS;
            const range = resolveVpRange(d.points, vp, data, d.symbol);
            if (!range)
                break;
            const xL = Math.min(pts[0].x, pts[1].x), xR = Math.max(pts[0].x, pts[1].x);
            ctx.shadowBlur = isSelected ? 8 : isHovered ? 5 : 0;
            ctx.strokeStyle = d.color;
            ctx.lineWidth = d.lineWidth;
            ctx.beginPath();
            ctx.moveTo(xL, 0);
            ctx.lineTo(xL, mainH);
            if (range.mode === 'fixed') {
                ctx.moveTo(xR, 0);
                ctx.lineTo(xR, mainH);
            }
            ctx.stroke();
            ctx.shadowBlur = 0;
            if (range.mode === 'auto' && range.rule) {
                ctx.save();
                ctx.font = 'bold 10px sans-serif';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                ctx.fillStyle = d.color;
                ctx.fillText(vpRuleLabel(range.rule), xL + 4, 4);
                ctx.restore();
            }
            if (range.mode !== 'fixed' && (isSelected || isHovered)) {
                drawTimeBadge(ctx, range.t0, xL, mainH - 20, d.color, palette.inkOnBright);
            }
            const tick = vpTickSize(d.symbol, data[data.length - 1]?.close ?? 0);
            const paramKey = vpProfileKey(range, vp, data, tick);
            const prefixKey = vpProfilePrefixKey(range, vp, data, tick);
            const nowMs = performance.now();
            let cached = vpProfileCache.get(d.id);
            if (!cached || !vpCanReuseLive(cached, paramKey, prefixKey, range.end - range.start, nowMs)) {
                cached = { key: paramKey, prefix: prefixKey, at: nowMs, out: computeVpDrawingProfile(data.slice(range.start, range.end), vp, tick) };
                vpProfileCache.set(d.id, cached);
            }
            const prof = cached.out.profile;
            if (prof.bins.length) {
                const { x0, grow, maxBarW } = vpBarGeometry(xL, xR, vp.placement);
                const opacity = Math.max(0.05, Math.min(1, vp.opacity));
                const vpRgba = (hex: string, a: number) => {
                    const rr = parseInt(hex.slice(1, 3), 16), gg = parseInt(hex.slice(3, 5), 16), bb = parseInt(hex.slice(5, 7), 16);
                    return `rgba(${rr},${gg},${bb},${a})`;
                };
                const ORANGE = palette.accentOrange, BLUE = palette.accentBlue, GREEN = palette.accentGreen, RED = palette.accentRed;
                let maxVol = 0;
                for (const b of prof.bins)
                    if (b.volume > maxVol)
                        maxVol = b.volume;
                let valueLabels = 0;
                if (maxVol > 0) {
                    for (let bi = 0; bi < prof.bins.length; bi++) {
                        const b = prof.bins[bi];
                        if (b.volume <= 0)
                            continue;
                        const yTop = priceToY(b.high, minP, maxP, mainH, view.priceOffset);
                        const yBot = priceToY(b.low, minP, maxP, mainH, view.priceOffset);
                        if ((yTop > mainH && yBot > mainH) || (yTop < 0 && yBot < 0))
                            continue;
                        const rowH = Math.max(1, Math.abs(yBot - yTop));
                        const barH = rowH > 2 ? rowH - 1 : rowH;
                        const barLen = (b.volume / maxVol) * maxBarW;
                        const inVA = bi >= prof.vaLowIdx && bi <= prof.vaHighIdx;
                        const isPoc = bi === prof.pocIdx;
                        const yy = Math.min(yTop, yBot);
                        const alpha = inVA ? opacity : opacity * 0.22;
                        if (vp.composition === 'up_down' && b.volume > 0) {
                            const buyLen = (b.buyVol / b.volume) * barLen, sellLen = barLen - buyLen;
                            if (grow < 0) {
                                ctx.fillStyle = vpRgba(GREEN, alpha);
                                ctx.fillRect(x0 - buyLen, yy, buyLen, barH);
                                ctx.fillStyle = vpRgba(RED, alpha);
                                ctx.fillRect(x0 - barLen, yy, sellLen, barH);
                            }
                            else {
                                ctx.fillStyle = vpRgba(GREEN, alpha);
                                ctx.fillRect(x0, yy, buyLen, barH);
                                ctx.fillStyle = vpRgba(RED, alpha);
                                ctx.fillRect(x0 + buyLen, yy, sellLen, barH);
                            }
                        }
                        else {
                            const bx = grow < 0 ? x0 - barLen : x0;
                            ctx.fillStyle = isPoc ? vpRgba(ORANGE, opacity) : vpRgba(BLUE, alpha);
                            ctx.fillRect(bx, yy, barLen, barH);
                        }
                        if (vp.showValues && barH >= VP_VALUE_LABEL_MIN_ROW_PX && valueLabels < VP_VALUE_LABELS_MAX) {
                            valueLabels++;
                            ctx.save();
                            ctx.font = '9px monospace';
                            ctx.textBaseline = 'middle';
                            ctx.textAlign = grow < 0 ? 'right' : 'left';
                            ctx.fillStyle = palette.text;
                            ctx.fillText(vpFormatVolume(b.volume), grow < 0 ? x0 - 3 : x0 + 3, yy + barH / 2);
                            ctx.restore();
                        }
                    }
                    const yPoc = priceToY(prof.poc, minP, maxP, mainH, view.priceOffset);
                    ctx.strokeStyle = ORANGE;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    ctx.moveTo(xL, yPoc);
                    ctx.lineTo(xR, yPoc);
                    ctx.stroke();
                    const dev = cached.out.developing;
                    if (dev) {
                        paintVpDevelopingLines(ctx, dev, {
                            start: range.start,
                            visFrom: Math.floor(view.start) - 1,
                            visTo: Math.ceil(view.end) + 1,
                            xOfIdx: (abs) => fracToPx(abs, view, areaW),
                            yOf: (p) => priceToY(p, minP, maxP, mainH, view.priceOffset),
                            poc: vp.devPoc === true,
                            va: vp.devVa === true,
                            pocColor: ORANGE,
                            vaColor: BLUE,
                        });
                    }
                }
            }
            break;
        }
        case 'long_position':
        case 'short_position': {
            if (pts.length < 1)
                break;
            const isShort = d.tool === 'short_position';
            const entry = d.points[0];
            const stop = d.points[1];
            const target = d.points[2];
            const entryY = priceToY(entry.price, minP, maxP, mainH, view.priceOffset);
            const stopY = stop ? priceToY(stop.price, minP, maxP, mainH, view.priceOffset) : entryY;
            const targetY = target ? priceToY(target.price, minP, maxP, mainH, view.priceOffset) : entryY;
            const xL = pts[0].x;
            const xR = d.position?.endTime
                ? ptToPx({ price: entry.price, time: d.position.endTime }, view, data, areaW, PRICE_W, minP, maxP, mainH).x
                : canvasW;
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            const params = d.position;
            const hovAny = isHovered || isSelected;
            const boostProfit = hovAny && (hoverPointIndex === null || hoverPointIndex === 0 || hoverPointIndex === 2);
            const boostLoss = hovAny && (hoverPointIndex === null || hoverPointIndex === 0 || hoverPointIndex === 1);
            const profitLineColor = params?.profitColor ?? palette.accentGreen;
            const lossLineColor = params?.lossColor ?? palette.accentRed;
            const subLineW = Math.max(1, d.lineWidth - 1);
            if (target) {
                const yA = Math.min(entryY, targetY);
                const yB = Math.max(entryY, targetY);
                ctx.fillStyle = positionZoneFill(params?.profitColor, palette.posProfitFill, boostProfit);
                ctx.fillRect(xL, yA, xR - xL, yB - yA);
                ctx.strokeStyle = positionZoneStroke(params?.profitColor, palette.posProfitStroke);
                ctx.lineWidth = 1;
                ctx.strokeRect(xL, yA, xR - xL, yB - yA);
            }
            if (stop) {
                const yA = Math.min(entryY, stopY);
                const yB = Math.max(entryY, stopY);
                ctx.fillStyle = positionZoneFill(params?.lossColor, palette.posLossFill, boostLoss);
                ctx.fillRect(xL, yA, xR - xL, yB - yA);
                ctx.strokeStyle = positionZoneStroke(params?.lossColor, palette.posLossStroke);
                ctx.lineWidth = 1;
                ctx.strokeRect(xL, yA, xR - xL, yB - yA);
            }
            ctx.strokeStyle = palette.accentBlue;
            applyLineStyle(ctx, 'solid', d.lineWidth);
            ctx.beginPath();
            ctx.moveTo(xL, entryY);
            ctx.lineTo(xR, entryY);
            ctx.stroke();
            if (stop) {
                ctx.strokeStyle = lossLineColor;
                applyLineStyle(ctx, 'dashed', subLineW);
                ctx.beginPath();
                ctx.moveTo(xL, stopY);
                ctx.lineTo(xR, stopY);
                ctx.stroke();
            }
            if (target) {
                ctx.strokeStyle = profitLineColor;
                applyLineStyle(ctx, 'dashed', subLineW);
                ctx.beginPath();
                ctx.moveTo(xL, targetY);
                ctx.lineTo(xR, targetY);
                ctx.stroke();
            }
            ctx.setLineDash([]);
            ctx.shadowBlur = 0;
            if (!positionStatsVisible(params?.statsMode, isHovered || isSelected || isDraft || statsHover))
                break;
            const acct = params?.accountSize ?? 0;
            const riskP = params?.riskPct ?? 1;
            const entryPrice = entry.price;
            const metrics = computePositionMetrics({
                entry: entryPrice,
                stop: stop?.price ?? entryPrice,
                target: target?.price ?? entryPrice,
                accountSize: acct,
                riskPct: riskP,
                riskMode: params?.riskMode,
                riskFixed: params?.riskFixed,
            });
            const labelCtx = {
                prefs: params,
                units: positionUnitSupport(d.symbol),
                fmtPrice: fmt,
                lotsWord: lotsLabel,
            };
            const boxInView = Math.max(xL, xR) >= 0 && Math.min(xL, xR) <= areaW;
            const labelOnLine = (text: string, y: number, color: string) => {
                if (!boxInView)
                    return;
                axisLabel(() => {
                    ctx.font = 'bold 10px monospace';
                    ctx.textAlign = 'left';
                    const tw = ctx.measureText(text).width + 10;
                    ctx.fillStyle = color;
                    roundRect(ctx, canvasW - tw - 4, y - 8, tw, 16, 3);
                    ctx.fill();
                    ctx.fillStyle = palette.onAccentInk;
                    ctx.fillText(text, canvasW - tw + 1, y + 3);
                }, { y, h: 16, text });
            };
            labelOnLine(positionLineLabel('entry', entryPrice, entryPrice, isShort, labelCtx), entryY, palette.accentBlue);
            if (target) {
                labelOnLine(positionLineLabel('target', target.price, entryPrice, isShort, labelCtx), targetY, profitLineColor);
            }
            if (stop) {
                labelOnLine(positionLineLabel('stop', stop.price, entryPrice, isShort, labelCtx), stopY, lossLineColor);
            }
            if (target && stop) {
                const cx = (xL + xR) / 2;
                const cy = (entryY + targetY) / 2;
                const lines = positionCenterLines(metrics, labelCtx);
                ctx.font = 'bold 11px monospace';
                const longest = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
                const bw = longest + 16;
                const bh = 14 * lines.length + 8;
                const yTop = Math.min(entryY, stopY, targetY);
                const yBot = Math.max(entryY, stopY, targetY);
                const badge = positionBadgeRect(cx, cy, bw, bh, { x0: xL, x1: xR, y0: yTop, y1: yBot }, areaW, mainH);
                ctx.fillStyle = palette.overlayBg85;
                roundRect(ctx, badge.x, badge.y, bw, bh, 4);
                ctx.fill();
                ctx.strokeStyle = isShort ? palette.accentRed : palette.accentGreen;
                ctx.lineWidth = 1;
                roundRect(ctx, badge.x, badge.y, bw, bh, 4);
                ctx.stroke();
                ctx.fillStyle = palette.text;
                ctx.textAlign = 'center';
                lines.forEach((l, i) => {
                    ctx.fillText(l, badge.x + bw / 2, badge.y + 14 + i * 14);
                });
            }
            break;
        }
        case 'arrow': {
            if (pts.length < 2)
                break;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(pts[1].x, pts[1].y);
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            drawArrowhead(ctx, p0.x, p0.y, pts[1].x, pts[1].y, d.color, d.lineWidth);
            break;
        }
        case 'measure': {
            if (pts.length < 2)
                break;
            const x0 = p0.x, y0 = p0.y;
            const x1 = pts[1].x, y1 = pts[1].y;
            const priceDiff = d.points[1].price - d.points[0].price;
            const pct = (priceDiff / d.points[0].price) * 100;
            const bull = priceDiff >= 0;
            ctx.fillStyle = bull ? palette.measureBullFill : palette.measureBearFill;
            ctx.strokeStyle = bull ? palette.accentGreen : palette.accentRed;
            ctx.setLineDash([]);
            ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
            ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
            ctx.setLineDash([4, 3]);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y0);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x0, y1);
            ctx.lineTo(x1, y1);
            ctx.stroke();
            ctx.setLineDash([]);
            const midX = (x0 + x1) / 2;
            const midY = (y0 + y1) / 2;
            const sign = bull ? '▲' : '▼';
            const label = `${sign} ${fmt(Math.abs(priceDiff))} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
            ctx.shadowBlur = 0;
            ctx.font = 'bold 11px monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = palette.whiteOnColor;
            const tw = ctx.measureText(label).width + 12;
            ctx.fillStyle = bull ? palette.measureBullBadge : palette.measureBearBadge;
            roundRect(ctx, midX - tw / 2, midY - 9, tw, 18, 4);
            ctx.fill();
            ctx.fillStyle = palette.whiteOnColor;
            ctx.fillText(label, midX, midY + 4);
            break;
        }
        case 'brush': {
            paintBrushStroke(ctx, pts, {
                lineWidth: d.lineWidth,
                opacity: brushOpacity(d),
                haloColor: palette.accentBlue,
                haloAlpha: isDraft ? 0 : isSelected ? 0.5 : isHovered ? 0.28 : 0,
                viewW: canvasW, viewH: mainH,
            });
            break;
        }
        case 'zone': {
            if (pts.length < 1)
                break;
            const fillAlpha = d.zoneFillAlpha ?? 0.12;
            const topPrice = pts.length >= 2
                ? Math.max(d.points[0].price, d.points[1].price)
                : d.points[0].price;
            const botPrice = pts.length >= 2
                ? Math.min(d.points[0].price, d.points[1].price)
                : d.points[0].price - Math.abs(d.points[0].price) * 0.005;
            const yTop = priceToY(topPrice, minP, maxP, mainH, view.priceOffset);
            const yBot = priceToY(botPrice, minP, maxP, mainH, view.priceOffset);
            const zH = Math.max(2, Math.abs(yBot - yTop));
            ctx.setLineDash([]);
            ctx.fillStyle = hexToRgba(d.color, fillAlpha);
            ctx.fillRect(0, Math.min(yTop, yBot), canvasW, zH);
            ctx.strokeStyle = hexToRgba(d.color, 0.7);
            ctx.lineWidth = d.lineWidth;
            applyLineStyle(ctx, d.style, d.lineWidth);
            ctx.beginPath();
            ctx.moveTo(0, yTop);
            ctx.lineTo(canvasW, yTop);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, yBot);
            ctx.lineTo(canvasW, yBot);
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            const zoneLbl = d.zoneLabel ?? (d.zoneType ?? 'Zone');
            const labelTxt = typeof zoneLbl === 'string'
                ? zoneLbl.charAt(0).toUpperCase() + zoneLbl.slice(1)
                : 'Zone';
            ctx.font = `bold 11px -apple-system, sans-serif`;
            ctx.textAlign = 'left';
            const labelY = Math.min(yTop, yBot) + zH / 2 + 4;
            ctx.fillStyle = hexToRgba(d.color, 0.9);
            roundRect(ctx, 6, labelY - 10, ctx.measureText(labelTxt).width + 12, 18, 4);
            ctx.fill();
            ctx.fillStyle = palette.inkOnBright;
            ctx.fillText(labelTxt, 12, labelY + 2);
            ctx.shadowBlur = 0;
            axisLabel(() => drawPriceBadge(ctx, topPrice, canvasW - 2, yTop, d.color, palette.inkOnBright), { y: yTop - 1, h: 14, text: fmt(topPrice), anchor: yTop });
            if (pts.length >= 2) {
                axisLabel(() => drawPriceBadge(ctx, botPrice, canvasW - 2, yBot, d.color, palette.inkOnBright), { y: yBot - 1, h: 14, text: fmt(botPrice), anchor: yBot });
            }
            break;
        }
        case 'text':
        case 'triangle':
        case 'ellipse':
        case 'polygon':
        case 'fib_fan':
        case 'elliott_impulse':
        case 'elliott_correction': {
            const res = paintDrawingV2(ctx, d, pts, {
                isDraft,
                yOfPrice: (p) => priceToY(p, minP, maxP, mainH, view.priceOffset),
                reach: (canvasW + mainH) * 2,
                noteBg: palette.overlayBg85,
                noteInk: palette.text,
            });
            if (res.textBox && !isDraft)
                textNoteBoxCache.set(d.id, res.textBox);
            break;
        }
        default:
            v3Paint(ctx, d, pts, {
                surface: 'main', isDraft, isActive: isSelected || isHovered, isSelected, palette, axisLabel, candles: data,
                yOfPrice: (p) => priceToY(p, minP, maxP, mainH, view.priceOffset), canvasW, areaW, mainH,
                fracOfTime: (time) => timeToFrac(time, data), ...(v3Tr ? { tr: v3Tr } : {}),
            });
            break;
    }
    if (d.text && LINE_TEXT_TOOLS.has(d.tool) && pts.length >= 2) {
        const fs = clampTextFontSize(d.textFontSize ?? 12);
        const anchor = lineTextAnchor(p0.x, p0.y, pts[1].x, pts[1].y, d.textHAlign ?? 'center', d.textVAlign ?? 'top', fs);
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);
        ctx.font = `${fs}px -apple-system, sans-serif`;
        ctx.fillStyle = d.textColor ?? d.color;
        ctx.textAlign = anchor.textAlign;
        const prevBaseline = ctx.textBaseline;
        ctx.textBaseline = 'middle';
        ctx.fillText(d.text, anchor.x, anchor.y);
        ctx.textBaseline = prevBaseline;
    }
    ctx.restore();
    if ((isSelected || isHovered) && !isDraft) {
        const posXEnd = (d.tool === 'long_position' || d.tool === 'short_position')
            ? (d.position?.endTime
                ? ptToPx({ price: d.points[0].price, time: d.position.endTime }, view, data, areaW, PRICE_W, minP, maxP, mainH).x
                : canvasW)
            : undefined;
        const handlePts = getHandlePoints(d, pts, posXEnd);
        for (const hp of handlePts) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(hp.x, hp.y, HANDLE_R, 0, Math.PI * 2);
            ctx.fillStyle = palette.bg;
            ctx.fill();
            ctx.strokeStyle = isSelected ? d.color : hexToRgba(d.color, 0.6);
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
        }
    }
}
function getHandlePoints(d: Drawing, pts: {
    x: number;
    y: number;
}[], posXEnd?: number): {
    x: number;
    y: number;
}[] {
    switch (d.tool) {
        case 'hline': return pts.length > 0 ? [{ x: pts[0].x, y: pts[0].y }] : [];
        case 'vline': return pts.length > 0 ? [{ x: pts[0].x, y: pts[0].y }] : [];
        case 'zone':
            return pts.length >= 2
                ? [{ x: 10, y: pts[0].y }, { x: 10, y: pts[1].y }]
                : pts.length === 1 ? [{ x: 10, y: pts[0].y }] : [];
        case 'long_position':
        case 'short_position':
            return getPositionHandlePoints(pts, pts[0]?.x ?? 0, posXEnd ?? (pts[0]?.x ?? 0));
        case 'trendline':
        case 'ray':
        case 'extended':
        case 'arrow':
        case 'fibonacci':
        case 'measure':
        case 'rectangle':
            return pts.slice(0, 2);
        case 'parallel_channel':
        case 'pitchfork':
        case 'pitchfan':
        case 'fib_extension':
            return pts.slice(0, 3);
        case 'anchored_vwap':
            return pts.slice(0, 1);
        case 'vp_fixed_range':
            return pts.slice(0, vpHandleCount(d.vp));
        case 'brush':
            return [];
        case 'text':
        case 'triangle':
        case 'ellipse':
        case 'polygon':
        case 'fib_fan':
        case 'elliott_impulse':
        case 'elliott_correction':
            return v2HandlePoints(d.tool, pts);
        default:
            return v3HandlePoints(d, pts) ?? pts.slice(0, 2);
    }
}
function fmt(v: number): string {
    return v >= 1000 ? v.toFixed(2) : v >= 1 ? v.toFixed(3) : v.toFixed(6);
}
function hexToRgba(hex: string, alpha: number): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}
function drawArrowhead(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, lineW: number) {
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const size = 10 + lineW * 3;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - size * Math.cos(angle - Math.PI / 6), y1 - size * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x1 - size * Math.cos(angle + Math.PI / 6), y1 - size * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}
function drawPriceBadge(ctx: CanvasRenderingContext2D, price: number, rightX: number, y: number, color: string, ink: string) {
    const label = fmt(price);
    ctx.save();
    ctx.font = '11px monospace';
    ctx.textAlign = 'right';
    const tw = ctx.measureText(label).width + 8;
    ctx.fillStyle = color;
    roundRect(ctx, rightX - tw, y - 8, tw, 14, 3);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillText(label, rightX - 2, y + 3);
    ctx.restore();
}
function drawTimeBadge(ctx: CanvasRenderingContext2D, time: number, x: number, y: number, color: string, ink: string) {
    const lbl = formatDrawingTimeBadge(time, selectChartLabelZone(useChartStore.getState()));
    ctx.save();
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(lbl).width + 8;
    ctx.fillStyle = color;
    roundRect(ctx, x - tw / 2, y + 2, tw, 14, 3);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillText(lbl, x, y + 12);
    ctx.restore();
}
export const DrawingCanvas: React.FC<DrawingCanvasProps> = ({ size, view, chartData, PRICE_W, RIGHT_PAD, TIME_H, VOL_H, priceMin: propPriceMin, priceMax: propPriceMax, xView, frameSyncRef, axisLabels = null, }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const axisOrderV2 = useOrderPanelV2On();
    const axisReg = axisOrderV2 ? axisLabels : null;
    const axisPaintedRef = useRef<Map<string, number>>(new Map());
    const axisRepaintRef = useRef<(() => void) | null>(null);
    const axisLastArgsRef = useRef<{
        fx: {
            start: number;
            end: number;
            priceOffset: number;
        };
        minP: number;
        maxP: number;
    } | null>(null);
    useEffect(() => {
        if (!axisReg)
            return;
        return axisReg.subscribe(() => {
            for (const [key, y] of Array.from(axisPaintedRef.current.entries())) {
                const p = axisReg.placed(key);
                const ny = p && !p.hidden ? p.y : NaN;
                if (!(Math.abs(ny - y) <= 0.5) && !(Number.isNaN(ny) && Number.isNaN(y))) {
                    axisRepaintRef.current?.();
                    return;
                }
            }
        });
    }, [axisReg]);
    useEffect(() => {
        if (axisLabels && !axisReg)
            axisLabels.clear('drawings');
        return () => { axisLabels?.clear('drawings'); };
    }, [axisLabels, axisReg]);
    const [cursor, setCursor] = useState<string>('default');
    const t = useTranslations('common');
    const v3Tr = useCallback((key: string, values?: Record<string, string | number>): string => t(key as Parameters<typeof t>[0], values as Parameters<typeof t>[1]), [t]);
    const { palette } = useChartTheme();
    const activeTimeframe = drawingTimeframe(useChartStore(s => s.timeframe));
    const chartTimeframe = useChartStore(s => s.timeframe);
    const activeSymbol = useChartStore(s => s.symbol);
    const chartLogScale = useChartStore(s => s.logScale);
    const chartInvertScale = useChartStore(s => s.invertScale);
    const labelZone = useChartStore(selectChartLabelZone);
    useEffect(() => {
        setDrawingLogMode(chartLogScale);
        setDrawingInvertMode(chartInvertScale);
        return () => { setDrawingLogMode(false); setDrawingInvertMode(false); };
    }, [chartLogScale, chartInvertScale]);
    const activeTool = useDrawingStore(s => s.activeTool);
    const drawings = useDrawingStore(s => s.drawings);
    const selectedDrawingId = useDrawingStore(s => s.selectedDrawingId);
    const multiSelectIds = useDrawingStore(s => s.multiSelectIds);
    const isDrawing = useDrawingStore(s => s.isDrawing);
    const draftDrawing = useDrawingStore(s => s.draftDrawing);
    const highlightedDrawingId = useDrawingStore(s => s.highlightedDrawingId);
    const activeColor = useDrawingStore(s => s.activeColor);
    const magnetMode = useDrawingStore(s => s.magnetMode);
    const activeLineWidth = useDrawingStore(s => s.activeLineWidth);
    const activeStyle = useDrawingStore(s => s.activeStyle);
    const activeZoneType = useDrawingStore(s => s.activeZoneType);
    const showAllTimeframes = useDrawingStore(s => s.showAllTimeframes);
    const addDrawingToStore = useDrawingStore(s => s.addDrawing);
    const updateDrawing = useDrawingStore(s => s.updateDrawing);
    const deleteDrawing = useDrawingStore(s => s.deleteDrawing);
    const cloneDrawing = useDrawingStore(s => s.cloneDrawing);
    const toggleDrawingVisibility = useDrawingStore(s => s.toggleDrawingVisibility);
    const toggleDrawingLock = useDrawingStore(s => s.toggleDrawingLock);
    const bringToFront = useDrawingStore(s => s.bringToFront);
    const sendToBack = useDrawingStore(s => s.sendToBack);
    const [ctxMenu, setCtxMenu] = useState<{
        px: number;
        py: number;
        drawingId: string;
    } | null>(null);
    const toggleMultiSelectDrawing = useDrawingStore(s => s.toggleMultiSelectDrawing);
    const setIsDrawing = useDrawingStore(s => s.setIsDrawing);
    const setDraftInStore = useDrawingStore(s => s.setDraftDrawing);
    const selectDrawing = useDrawingStore(s => s.selectDrawing);
    const setActiveTool = useDrawingStore(s => s.setActiveTool);
    const finishDrawingReset = useDrawingStore(s => s.finishDrawingReset);
    const tvBar = useTvDrawingBar();
    useEffect(() => {
        setFibHitByLevels(tvBar);
        return () => setFibHitByLevels(false);
    }, [tvBar]);
    const tvRail = useTvDrawingRail();
    const hideAllRaw = useDrawingViewStore(selectHideAll);
    const lockAllRaw = useDrawingViewStore(selectLockAll);
    const eraserRaw = useDrawingCursorStore(selectEraser);
    const zoomRaw = useDrawingCursorStore(selectZoomArea);
    const hideAllOn = tvRail && hideAllRaw;
    const lockAllOn = tvRail && lockAllRaw;
    const eraserOn = tvRail && eraserRaw;
    const zoomAreaOn = tvRail && zoomRaw;
    const lockedNow = useCallback((d: Pick<Drawing, 'locked'> | null | undefined): boolean => (tvRail ? isDrawingLocked(d, lockAllOn) : !!d?.locked), [tvRail, lockAllOn]);
    const paneSelOwner = usePaneSelectionStore(selectPaneSelectionOwner);
    const paneOwnedSel = tvBar && selectionOwnedByPane(paneSelOwner, selectedDrawingId, multiSelectIds);
    const paintSelectedId = paneOwnedSel ? null : selectedDrawingId;
    const paintMultiIds = paneOwnedSel ? NO_IDS : multiSelectIds;
    useEffect(() => {
        if (tvBar)
            trackRailStyle();
    }, [tvBar]);
    const defaultFor = useCallback((d: {
        tool: string;
        vp?: {
            anchor?: unknown;
        } | null;
    }): ToolDefault | null => (effectiveToolDefault(useDrawingViewStore.getState().toolDefaults[toolDefaultKey(d)], RAIL_TOUCHED)), []);
    const addDrawing = useCallback((d: Omit<Drawing, 'id' | 'createdAt'>): string => {
        if (!tvBar)
            return addDrawingToStore(d);
        return addDrawingToStore(applyToolDefault(d, defaultFor(d)));
    }, [addDrawingToStore, tvBar, defaultFor]);
    const setDraftDrawing = useCallback((dd: DraftDrawing | null): void => {
        if (!tvBar || !dd) {
            setDraftInStore(dd);
            return;
        }
        setDraftInStore(applyToolDefault(dd, defaultFor(dd)));
    }, [setDraftInStore, tvBar, defaultFor]);
    const chartW = size.w - PRICE_W;
    const mainH = size.h - TIME_H - VOL_H;
    const areaW = chartW - RIGHT_PAD;
    const symbolDrawings = useMemo(() => drawings.filter(d => drawingVisibleForSymbol(d, activeSymbol)), [drawings, activeSymbol]);
    const hitDrawings = hideAllOn ? NO_DRAWINGS : symbolDrawings;
    useEffect(() => {
        const st = useDrawingStore.getState();
        if (selectionOwnedByPane(usePaneSelectionStore.getState().owner, st.selectedDrawingId, st.multiSelectIds))
            return;
        const stale = (id: string) => {
            const d = st.drawings.find(x => x.id === id);
            return !!d && !drawingVisibleForSymbol(d, activeSymbol);
        };
        if (st.selectedDrawingId && stale(st.selectedDrawingId)) {
            st.selectDrawing(null);
        }
        else if (st.multiSelectIds.some(stale)) {
            st.clearSelection();
        }
    }, [activeSymbol]);
    const interStore = useRef<Interaction>({
        mode: 'idle', drawingId: null, pointIndex: 0,
        startPx: 0, startPy: 0, origPoints: [],
    });
    const [gestureActive, setGestureActive] = useState(false);
    const floatBoxRef = useRef<HTMLDivElement>(null);
    const interRef = useMemo(() => ({
        get current(): Interaction { return interStore.current; },
        set current(v: Interaction) { interStore.current = v; setGestureActive(v.mode !== 'idle'); },
    }), []);
    const brushLastPxRef = useRef<{
        x: number;
        y: number;
    } | null>(null);
    const hoveredIdRef = useRef<string | null>(null);
    const hoveredPointRef = useRef<number | null>(null);
    const statsHoverIdRef = useRef<string | null>(null);
    const snapPreviewRef = useRef<{
        x: number;
        y: number;
    } | null>(null);
    const zoomRectRef = useRef<{
        x0: number;
        y0: number;
        x1: number;
        y1: number;
        mouse: boolean;
    } | null>(null);
    const modPressRef = useRef<{
        drawingId: string;
        pointIndex: number;
        startPx: number;
        startPy: number;
        plan: ModDragPlan;
    } | null>(null);
    const [hoverTick, setHoverTick] = useState(0);
    const { minPrice, maxPrice } = useMemo(() => {
        if (propPriceMin !== undefined && propPriceMax !== undefined && propPriceMax > propPriceMin) {
            return { minPrice: propPriceMin, maxPrice: propPriceMax };
        }
        const S = Math.max(0, Math.min(Math.floor(view.start), chartData.length - 2));
        const E = Math.max(S + 2, Math.min(Math.ceil(view.end), chartData.length));
        const slice = chartData.slice(S, E);
        let mn = Infinity, mx = -Infinity;
        for (const c of slice) {
            if (c.low < mn)
                mn = c.low;
            if (c.high > mx)
                mx = c.high;
        }
        const pad = (mx - mn) * 0.08;
        return { minPrice: mn - pad, maxPrice: mx + pad };
    }, [propPriceMin, propPriceMax, view.start, view.end, chartData]);
    const viewX = useMemo(() => {
        const len = chartData.length;
        if (xView && xView.eAdj > xView.sFloat) {
            return { start: xView.sFloat, end: xView.eAdj, priceOffset: view.priceOffset };
        }
        const sFloat = Math.max(0, Math.min(view.start, len - 2));
        const eFloat = Math.max(sFloat + 2, Math.min(view.end, len));
        const eAdj = view.end >= len - 2 ? len : eFloat;
        return { start: sFloat, end: eAdj, priceOffset: view.priceOffset };
    }, [xView, view.start, view.end, view.priceOffset, chartData.length]);
    useEffect(() => {
        if (canvasRef.current) {
            canvasRef.current.width = size.w;
            canvasRef.current.height = size.h;
        }
    }, [size.w, size.h]);
    const paint = useCallback((fx: {
        start: number;
        end: number;
        priceOffset: number;
    }, minP: number, maxP: number) => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx)
            return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, areaW, mainH);
        ctx.clip();
        const axisLabels: Array<{
            alpha: number;
            paint: () => void;
            at?: AxisLabelHint;
        }> = [];
        const deferAxisLabel: DeferAxisLabel = (p, at) => { axisLabels.push({ alpha: ctx.globalAlpha, paint: p, at }); };
        const labelOwners = new Map<object, unknown>();
        const multiSet = new Set(paintMultiIds);
        const saves = saveDepthOf(ctx);
        for (const d of hitDrawings) {
            const savesAt = saves.n;
            const labelsAt = axisLabels.length;
            ctx.save();
            try {
                if (!d.visible || !Array.isArray(d.points) || d.points.length === 0)
                    continue;
                if (!showAllTimeframes && d.tf && d.tf !== activeTimeframe)
                    continue;
                if (!isTfVisible(d.visibleTFs, activeTimeframe))
                    continue;
                const isSel = d.id === paintSelectedId || multiSet.has(d.id);
                const isHov = d.id === hoveredIdRef.current || d.id === highlightedDrawingId;
                const dd = tvBar || d.opacity === undefined || isFreehandDrawingTool(d.tool) ? d : { ...d, opacity: undefined };
                renderOneDrawing(ctx, dd, fx, chartData, areaW, PRICE_W, minP, maxP, mainH, size.w, isSel, isHov, false, palette, isHov ? hoveredPointRef.current : null, t('chart.drawing.statsBars'), (r) => t(`chart.vp.rules.${r}` as Parameters<typeof t>[0]), d.id === statsHoverIdRef.current, t('chart.position.lotsWord'), deferAxisLabel, v3Tr);
                for (let i = labelsAt; i < axisLabels.length; i++)
                    labelOwners.set(axisLabels[i], d.id);
            }
            catch (err) {
                axisLabels.length = labelsAt;
                warnBrokenDrawingOnce((d as {
                    id?: unknown;
                } | null | undefined)?.id, err);
            }
            finally {
                unwindSaves(ctx, saves, savesAt);
            }
        }
        if (draftDrawing && Array.isArray(draftDrawing.points) && draftDrawing.points.length > 0) {
            const dx = tvBar ? draftDrawing as DraftDrawing & Partial<Pick<Drawing, 'opacity' | 'fibLevels' | 'fibSingleColor' | 'fibGradient' | 'fibBandAlpha' | 'fibExtendLeft' | 'fibExtendRight' | 'fibLabelAlign' | 'fibLogScale'>> : null;
            const draft: Drawing = {
                id: 'draft', tool: draftDrawing.tool, points: draftDrawing.points,
                color: draftDrawing.color, lineWidth: draftDrawing.lineWidth,
                style: draftDrawing.style, visible: true, createdAt: 0,
                ...(dx && isFreehandDrawingTool(dx.tool) && dx.opacity !== undefined ? { opacity: dx.opacity } : {}),
                ...(dx && dx.fibLevels ? {
                    fibLevels: dx.fibLevels, fibSingleColor: dx.fibSingleColor, fibGradient: dx.fibGradient, fibBandAlpha: dx.fibBandAlpha,
                    fibExtendLeft: dx.fibExtendLeft, fibExtendRight: dx.fibExtendRight, fibLabelAlign: dx.fibLabelAlign, fibLogScale: dx.fibLogScale,
                } : {}),
            };
            ctx.save();
            ctx.globalAlpha = isFreehandDrawingTool(draftDrawing.tool) ? 1 : 0.4;
            renderOneDrawing(ctx, draft, fx, chartData, areaW, PRICE_W, minP, maxP, mainH, size.w, false, false, true, palette, null, t('chart.drawing.statsBars'), (r) => t(`chart.vp.rules.${r}` as Parameters<typeof t>[0]), false, t('chart.position.lotsWord'), deferAxisLabel, v3Tr);
            ctx.restore();
        }
        const sp = snapPreviewRef.current;
        if (sp) {
            ctx.save();
            ctx.strokeStyle = palette.accentBlue;
            ctx.globalAlpha = 0.8;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(sp.x - 14, sp.y);
            ctx.lineTo(sp.x + 14, sp.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 3, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
        const zr = zoomRectRef.current;
        if (zr) {
            const x = Math.min(zr.x0, zr.x1), y = Math.min(zr.y0, zr.y1);
            const w = Math.abs(zr.x1 - zr.x0), h = Math.abs(zr.y1 - zr.y0);
            ctx.save();
            ctx.fillStyle = palette.accentBlue;
            ctx.globalAlpha = 0.12;
            ctx.fillRect(x, y, w, h);
            ctx.globalAlpha = 0.9;
            ctx.strokeStyle = palette.accentBlue;
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(x + 0.5, y + 0.5, w, h);
            ctx.restore();
        }
        ctx.restore();
        const axisKeys: Array<string | null> = axisLabels.map((l, i) => (axisReg && l.at ? `drawings:${i}` : null));
        const axisPainted = new Map<string, number>();
        if (axisReg) {
            axisReg.publish('drawings', axisLabels.flatMap((l, i) => (l.at && l.at.y >= 0 && l.at.y <= mainH
                ? [{ key: `drawings:${i}`, y: l.at.y, h: l.at.h, mergeKey: `d:${l.at.text}`, anchor: l.at.anchor }] : [])), { top: 0, bottom: mainH });
        }
        if (axisLabels.length > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, size.w, mainH);
            ctx.clip();
            for (let li = 0; li < axisLabels.length; li++) {
                const l = axisLabels[li];
                const key = axisKeys[li];
                const placed = key && axisReg ? axisReg.placed(key) : undefined;
                if (key && placed)
                    axisPainted.set(key, placed.hidden ? NaN : placed.y);
                if (placed && placed.hidden)
                    continue;
                const savesAt = saves.n;
                ctx.save();
                try {
                    ctx.globalAlpha = l.alpha;
                    ctx.shadowBlur = 0;
                    if (placed && l.at && Math.abs(placed.y - l.at.y) > 0.01)
                        ctx.translate(0, placed.y - l.at.y);
                    l.paint();
                }
                catch (err) {
                    warnBrokenDrawingOnce(labelOwners.get(l) ?? 'draft', err);
                }
                finally {
                    unwindSaves(ctx, saves, savesAt);
                }
            }
            ctx.restore();
        }
        axisPaintedRef.current = axisPainted;
        axisLastArgsRef.current = { fx, minP, maxP };
    }, [hitDrawings, draftDrawing, highlightedDrawingId, chartData, areaW, PRICE_W,
        mainH, size.w, paintSelectedId, paintMultiIds,
        showAllTimeframes, activeTimeframe, palette, t, tvBar, v3Tr, axisReg]);
    useEffect(() => {
        axisRepaintRef.current = () => {
            const a = axisLastArgsRef.current;
            if (a)
                paint(a.fx, a.minP, a.maxP);
        };
        return () => { axisRepaintRef.current = null; };
    }, [paint]);
    useEffect(() => {
        paint(viewX, minPrice, maxPrice);
    }, [paint, viewX, minPrice, maxPrice, view, chartLogScale, chartInvertScale, hoverTick, labelZone]);
    useEffect(() => {
        if (!frameSyncRef)
            return;
        frameSyncRef.current = (f) => paint({ start: f.sFloat, end: f.eAdj, priceOffset: f.priceOffset }, f.minP, f.maxP);
        return () => { frameSyncRef.current = null; };
    }, [frameSyncRef, paint]);
    useEffect(() => {
        const onGlobalDown = (e: MouseEvent) => {
            const tgt = e.target as HTMLElement | null;
            if (!tgt)
                return;
            const isOtherCanvas = tgt instanceof HTMLCanvasElement && tgt !== canvasRef.current;
            if (!isOtherCanvas)
                return;
            const st = useDrawingStore.getState();
            if (st.selectedDrawingId && !selectionOwnedByPane(usePaneSelectionStore.getState().owner, st.selectedDrawingId, st.multiSelectIds))
                st.selectDrawing(null);
            setCtxMenu(null);
        };
        window.addEventListener('mousedown', onGlobalDown);
        return () => window.removeEventListener('mousedown', onGlobalDown);
    }, []);
    const getEventPos = useCallback((e: React.MouseEvent) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect)
            return { px: 0, py: 0 };
        return { px: e.clientX - rect.left, py: e.clientY - rect.top };
    }, []);
    const pxToPoint = useCallback((px: number, py: number, snap: boolean | 'magnet' = false, force?: MagnetMode): DrawingPoint => {
        const price0 = yToPrice(py, minPrice, maxPrice, mainH, view.priceOffset);
        const time = pxToTime(px, viewX, chartData, areaW);
        let price = price0;
        if (snap || force) {
            const mode: MagnetMode = force ?? (snap === 'magnet' ? magnetMode : (magnetMode === 'off' ? 'weak' : magnetMode));
            const idx = Math.round(timeToFracX(time, chartData));
            const candle = idx >= 0 && idx < chartData.length ? chartData[idx] : undefined;
            const weakThreshold = priceSpanAroundY(py, 10, minPrice, maxPrice, mainH, DRAWING_LOG_SCALE, DRAWING_INVERT);
            const extra = candle ? magnetExtraTargets({ symbol: activeSymbol, timeframe: chartTimeframe, time: candle.time }) : undefined;
            price = magnetSnapPrice(price0, candle, mode, weakThreshold, extra);
        }
        return { price, time };
    }, [minPrice, maxPrice, mainH, view, chartData, areaW, magnetMode, activeSymbol, chartTimeframe]);
    const snap45FromAnchor = useCallback((anchor: DrawingPoint, px: number, py: number): DrawingPoint => {
        const aPx = ptToPx(anchor, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH);
        const dx = px - aPx.x;
        const dy = py - aPx.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 1)
            return pxToPoint(px, py, false);
        const STEP = Math.PI / 4;
        const snappedAngle = Math.round(Math.atan2(dy, dx) / STEP) * STEP;
        return {
            price: yToPrice(aPx.y + dist * Math.sin(snappedAngle), minPrice, maxPrice, mainH, view.priceOffset),
            time: pxToTime(aPx.x + dist * Math.cos(snappedAngle), viewX, chartData, areaW),
        };
    }, [viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, view.priceOffset, pxToPoint]);
    const finalizeDraft = useCallback((): string | null => {
        const dd = useDrawingStore.getState().draftDrawing;
        let createdId: string | null = null;
        if (dd && isFreehandDrawingTool(dd.tool) && Array.isArray(dd.points)) {
            const points = finalizeBrushStroke(dd.points.map(p => ptToPx(p, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH)), (x, y) => pxToPoint(x, y, false));
            if (points.length > 0) {
                createdId = addDrawing({ ...dd, points, visible: true, tf: activeTimeframe, ...v3CreateFields(dd.tool, dd) });
                if (!useDrawingStore.getState().stickyMode)
                    selectDrawing(createdId);
                finishDrawingReset();
            }
        }
        else if (dd && Array.isArray(dd.points) && dd.points.length === 2) {
            const p0 = dd.points[0], p1 = dd.points[1];
            const moved = Math.abs(p1.price - p0.price) > 0 || p1.time !== p0.time;
            if (moved) {
                const zoneState = useDrawingStore.getState();
                const extraZoneFields = dd.tool === 'zone'
                    ? { zoneType: zoneState.activeZoneType, zoneLabel: zoneState.activeZoneType, zoneFillAlpha: 0.12 }
                    : {};
                const extraFibFields = dd.tool === 'fibonacci'
                    ? { fibLevels: DEFAULT_FIB_LEVELS, fibLogScale: false }
                    : {};
                const extraVpFields = dd.tool === 'vp_fixed_range'
                    ? { vp: { ...DEFAULT_VP_TOOL_PARAMS } }
                    : {};
                const synth3 = () => {
                    const a = dd.points[0], b = dd.points[1];
                    const dP = a.price - b.price;
                    const off = Math.abs(dP) > 0 ? dP : (Math.abs(b.price) * 0.02 || 1);
                    return { price: b.price - off, time: b.time };
                };
                const extraPCFields = dd.tool === 'parallel_channel'
                    ? { points: [dd.points[0], dd.points[1], synth3()], zoneFillAlpha: 0.10 }
                    : {};
                const extraPitchforkFields = dd.tool === 'pitchfork'
                    ? { points: [dd.points[0], dd.points[1], synth3()] }
                    : {};
                const extraPitchfanFields = dd.tool === 'pitchfan'
                    ? { points: [dd.points[0], dd.points[1], synth3()] }
                    : {};
                const extraFibExtFields = dd.tool === 'fib_extension'
                    ? { points: [dd.points[0], dd.points[1], fibExtensionSynthC(dd.points[0], dd.points[1])], fibLevels: DEFAULT_FIB_EXT_LEVELS, fibLogScale: false }
                    : {};
                const extraFibFanFields = dd.tool === 'fib_fan'
                    ? { fibLevels: DEFAULT_FIB_FAN_LEVELS.map(l => ({ ...l })) }
                    : {};
                const newDrawing: Omit<Drawing, 'id' | 'createdAt'> = { ...dd, ...extraZoneFields, ...extraFibFields, ...extraVpFields, ...extraPCFields, ...extraPitchforkFields, ...extraPitchfanFields, ...extraFibExtFields, ...extraFibFanFields, ...v3CreateFields(dd.tool, dd), visible: true, tf: activeTimeframe };
                const id = addDrawing(newDrawing);
                selectDrawing(id);
                finishDrawingReset();
                createdId = id;
            }
        }
        setIsDrawing(false);
        setDraftDrawing(null);
        interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
        return createdId;
    }, [addDrawing, selectDrawing, finishDrawingReset, setIsDrawing, setDraftDrawing, activeTimeframe,
        viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, pxToPoint]);
    const multiFinishRef = useRef<{
        at: number;
        x: number;
        y: number;
    } | null>(null);
    const justFinishedMultiAt = useCallback((x: number, y: number): boolean => {
        const f = multiFinishRef.current;
        return !!f && performance.now() - f.at < MULTI_FINISH_GRACE_MS && Math.hypot(x - f.x, y - f.y) <= MULTI_CLICK_DUP_PX * 2;
    }, []);
    const multiPressRef = useRef<{
        touch: boolean;
    } | null>(null);
    const finishMultiDraft = useCallback((dd: DraftDrawing, points: DrawingPoint[]): string | null => {
        let id: string | null = null;
        if (isMultiClickTool(dd.tool) && points.length >= 2) {
            id = addDrawing({ ...dd, points, visible: true, tf: activeTimeframe, ...v3CreateFields(dd.tool, dd) });
            selectDrawing(id);
            finishDrawingReset();
            const last = ptToPx(points[points.length - 1], viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH);
            multiFinishRef.current = { at: performance.now(), x: last.x, y: last.y };
        }
        multiPressRef.current = null;
        setIsDrawing(false);
        setDraftDrawing(null);
        interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
        return id;
    }, [addDrawing, selectDrawing, finishDrawingReset, setIsDrawing, setDraftDrawing, activeTimeframe,
        viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, interRef]);
    const finishMultiDraftRef = useRef(finishMultiDraft);
    finishMultiDraftRef.current = finishMultiDraft;
    const commitMultiClick = useCallback((pt: DrawingPoint, touch = false): void => {
        const dd = useDrawingStore.getState().draftDrawing;
        if (!dd || !isMultiClickTool(dd.tool) || dd.points.length === 0)
            return;
        const fixed = dd.points.slice(0, -1);
        const toPx = (p: DrawingPoint) => ptToPx(p, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH);
        const next = applyMultiClick(decideMultiClick(dd.tool, fixed.map(toPx), toPx(pt), multiClickTolerance(touch)), fixed, pt);
        if (next.final)
            finishMultiDraft(dd, next.final);
        else if (next.draft)
            setDraftDrawing({ ...dd, points: next.draft });
    }, [viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, finishMultiDraft, setDraftDrawing]);
    const openPopoverForRef = useRef<((d: Drawing, px: number, py: number) => void) | null>(null);
    const shiftMeasureRef = useRef(false);
    const ephemeralMeasureRef = useRef<string | null>(null);
    const hitAtRef = useRef<(px: number, py: number) => HitResult | null>(() => null);
    hitAtRef.current = (px, py) => {
        const h = hitTestAll(hitDrawings, px, py, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, activeTimeframe);
        if (!h)
            return null;
        const d = drawings.find(x => x.id === h.drawingId);
        if (!d || lockedNow(d))
            return null;
        if (h.zone === 'body' && d.tool === 'vp_fixed_range' && vpAnchorMode(d.vp) === 'auto')
            return null;
        return h;
    };
    const railModesRef = useRef({ rail: false, eraser: false, zoom: false });
    railModesRef.current = { rail: tvRail, eraser: eraserOn, zoom: zoomAreaOn };
    useEffect(() => {
        const onDocDown = (e: MouseEvent) => {
            if (ephemeralMeasureRef.current && e.button === 0) {
                useDrawingStore.getState().deleteDrawing(ephemeralMeasureRef.current);
                ephemeralMeasureRef.current = null;
            }
            if (!e.shiftKey || e.button !== 0)
                return;
            if (useDrawingStore.getState().activeTool !== 'none')
                return;
            const cvs = canvasRef.current;
            if (!cvs)
                return;
            const rect = cvs.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            if (px < 0 || py < 0 || px > areaW || py > mainH)
                return;
            const modes = railModesRef.current;
            if (modes.rail && (modes.eraser || modes.zoom || hitAtRef.current(px, py)))
                return;
            e.preventDefault();
            e.stopPropagation();
            const pt = pxToPoint(px, py, false);
            setIsDrawing(true);
            setDraftDrawing({ tool: 'measure', points: [pt], color: activeColor, lineWidth: activeLineWidth, style: activeStyle });
            interRef.current = { mode: 'drawing', drawingId: null, pointIndex: 1, startPx: px, startPy: py, origPoints: [pt] };
            shiftMeasureRef.current = true;
            cvs.style.pointerEvents = 'all';
        };
        document.addEventListener('mousedown', onDocDown, { capture: true });
        return () => document.removeEventListener('mousedown', onDocDown, { capture: true });
    }, [pxToPoint, setIsDrawing, setDraftDrawing, activeColor, activeLineWidth, activeStyle, areaW, mainH]);
    const revealHiddenDrawings = useCallback(() => {
        if (!tvRail)
            return;
        try {
            const v = useDrawingViewStore.getState();
            if (v.hideAll)
                v.setHideAll(false);
        }
        catch { }
    }, [tvRail]);
    const zoomDepsRef = useRef({ viewX, view, areaW, mainH });
    zoomDepsRef.current = { viewX, view, areaW, mainH };
    const repaintRef = useRef<() => void>(() => { });
    repaintRef.current = () => paint(viewX, minPrice, maxPrice);
    const zoomListenersRef = useRef<(() => void) | null>(null);
    const moveZoomRect = useCallback((px: number, py: number) => {
        const z = zoomRectRef.current;
        if (!z)
            return;
        const { areaW: aw, mainH: mh } = zoomDepsRef.current;
        z.x1 = Math.max(0, Math.min(aw, px));
        z.y1 = Math.max(0, Math.min(mh, py));
        repaintRef.current();
    }, []);
    const endZoomRect = useCallback((apply: boolean) => {
        const z = zoomRectRef.current;
        zoomRectRef.current = null;
        zoomListenersRef.current?.();
        zoomListenersRef.current = null;
        repaintRef.current();
        if (!z || !apply)
            return;
        if (Math.abs(z.x1 - z.x0) < ZOOM_AREA_MIN_PX)
            return;
        const { viewX: vx, view: v, areaW: aw } = zoomDepsRef.current;
        const span = vx.end - vx.start;
        const u0 = vx.start + (Math.min(z.x0, z.x1) / aw) * span;
        const u1 = vx.start + (Math.max(z.x0, z.x1) / aw) * span;
        const req = zoomAreaViewRequest(u0, u1, v, aw);
        useDrawingCursorStore.getState().setZoomArea(false);
        if (req)
            requestChartView({ ...req, source: 'drawing_zoom_area' });
    }, []);
    const startZoomRect = useCallback((px: number, py: number, mouse: boolean) => {
        zoomListenersRef.current?.();
        zoomRectRef.current = { x0: px, y0: py, x1: px, y1: py, mouse };
        if (mouse && typeof window !== 'undefined') {
            const onMove = (ev: MouseEvent) => {
                const r = canvasRef.current?.getBoundingClientRect();
                if (r)
                    moveZoomRect(ev.clientX - r.left, ev.clientY - r.top);
            };
            const onUp = () => endZoomRect(true);
            window.addEventListener('mousemove', onMove, true);
            window.addEventListener('mouseup', onUp, true);
            zoomListenersRef.current = () => {
                window.removeEventListener('mousemove', onMove, true);
                window.removeEventListener('mouseup', onUp, true);
            };
        }
        repaintRef.current();
    }, [moveZoomRect, endZoomRect]);
    useEffect(() => {
        if (!zoomAreaOn && zoomRectRef.current)
            endZoomRect(false);
    }, [zoomAreaOn, endZoomRect]);
    useEffect(() => () => { zoomListenersRef.current?.(); zoomListenersRef.current = null; }, []);
    const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        if (e.button !== 0)
            return;
        const { px, py } = getEventPos(e);
        if (py > mainH || px > areaW)
            return;
        if (zoomAreaOn && interRef.current.mode === 'idle') {
            e.preventDefault();
            startZoomRect(px, py, !isTouchPress(e));
            return;
        }
        if (interRef.current.mode === 'drawing') {
            const dd = useDrawingStore.getState().draftDrawing;
            if (dd && isMultiClickTool(dd.tool)) {
                if (tvRail && hasModKey(e)) {
                    multiPressRef.current = null;
                    commitMultiClick(pxToPoint(px, py, 'magnet', 'strong'), isTouchPress(e));
                    return;
                }
                multiPressRef.current = null;
                commitMultiClick(pxToPoint(px, py, e.shiftKey ? true : 'magnet'), isTouchPress(e));
                return;
            }
            finalizeDraft();
            return;
        }
        if (activeTool !== 'none') {
            if (isMultiClickTool(activeTool) && justFinishedMultiAt(px, py))
                return;
            revealHiddenDrawings();
            const pt = isFreehandDrawingTool(activeTool) || activeTool === 'text' || isV3NoMagnetTool(activeTool)
                ? pxToPoint(px, py, false)
                : (tvRail && hasModKey(e) ? pxToPoint(px, py, 'magnet', 'strong') : pxToPoint(px, py, 'magnet'));
            brushLastPxRef.current = { x: px, y: py };
            setIsDrawing(true);
            if (activeTool === 'text') {
                e.preventDefault();
                const id = addDrawing({
                    tool: 'text', points: [pt], color: activeColor, lineWidth: activeLineWidth, style: activeStyle,
                    visible: true, tf: activeTimeframe, text: '', textFontSize: TEXT_NOTE_FONT_DEFAULT,
                });
                selectDrawing(id);
                setIsDrawing(false);
                finishDrawingReset();
                interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
                const created = useDrawingStore.getState().drawings.find(x => x.id === id);
                if (created)
                    openPopoverForRef.current?.(created, px, py);
                return;
            }
            if (isV3OneClickTool(activeTool) && hasV3ToolDef(activeTool)) {
                const note = isV3TextNoteTool(activeTool);
                if (note)
                    e.preventDefault();
                const base = { color: activeColor, lineWidth: activeLineWidth, style: activeStyle };
                const id = addDrawing({ tool: activeTool, points: [pt], ...base, visible: true, tf: activeTimeframe, ...v3CreateFields(activeTool, base) });
                selectDrawing(id);
                setIsDrawing(false);
                finishDrawingReset();
                interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
                const created = note ? useDrawingStore.getState().drawings.find(x => x.id === id) : undefined;
                if (created)
                    openPopoverForRef.current?.(created, px, py);
                return;
            }
            if (isMultiClickTool(activeTool)) {
                setDraftDrawing({ tool: activeTool, points: [pt, { ...pt }], color: activeColor, lineWidth: activeLineWidth, style: activeStyle });
                interRef.current = { mode: 'drawing', drawingId: null, pointIndex: 1, startPx: px, startPy: py, origPoints: [pt] };
                multiPressRef.current = { touch: isTouchPress(e) };
                return;
            }
            if (activeTool === 'hline' || activeTool === 'vline') {
                addDrawing({ tool: activeTool, points: [pt], color: activeColor, lineWidth: activeLineWidth, style: activeStyle, visible: true, tf: activeTimeframe });
                setIsDrawing(false);
                finishDrawingReset();
                return;
            }
            if (activeTool === 'crossline') {
                addDrawingToStore({ tool: 'hline', points: [pt], color: activeColor, lineWidth: activeLineWidth, style: activeStyle, visible: true, tf: activeTimeframe });
                addDrawingToStore({ tool: 'vline', points: [pt], color: activeColor, lineWidth: activeLineWidth, style: activeStyle, visible: true, tf: activeTimeframe });
                setIsDrawing(false);
                finishDrawingReset();
                return;
            }
            if (activeTool === 'anchored_vwap') {
                const id = addDrawing({
                    tool: 'anchored_vwap',
                    points: [pt],
                    color: activeColor,
                    lineWidth: activeLineWidth,
                    style: activeStyle,
                    visible: true,
                    tf: activeTimeframe,
                    avwap: { ...DEFAULT_AVWAP_TOOL_PARAMS },
                });
                selectDrawing(id);
                setIsDrawing(false);
                finishDrawingReset();
                interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
                return;
            }
            if (activeTool === 'vp_anchored' || activeTool === 'vp_auto_anchored') {
                const created = buildVpCreation(activeTool === 'vp_anchored' ? 'anchored' : 'auto', pt, chartData, DEFAULT_VP_TOOL_PARAMS, { symbol: activeSymbol });
                const id = addDrawing({
                    tool: 'vp_fixed_range',
                    points: created.points,
                    color: activeColor,
                    lineWidth: activeLineWidth,
                    style: activeStyle,
                    visible: true,
                    tf: activeTimeframe,
                    vp: created.vp,
                });
                selectDrawing(id);
                setIsDrawing(false);
                finishDrawingReset();
                interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
                return;
            }
            if (activeTool === 'long_position' || activeTool === 'short_position') {
                const isShort = activeTool === 'short_position';
                const baseColor = isShort ? '#F85149' : '#3FB950';
                const { stop, target } = defaultPositionPrices(pt.price, isShort);
                const iv = chartData.length >= 2
                    ? Number(chartData[chartData.length - 1].time) - Number(chartData[chartData.length - 2].time)
                    : 3600000;
                const id = addDrawing({
                    tool: activeTool,
                    points: [pt, { price: stop, time: pt.time }, { price: target, time: pt.time }],
                    color: baseColor,
                    lineWidth: activeLineWidth,
                    style: activeStyle,
                    visible: true,
                    tf: activeTimeframe,
                    position: {
                        isShort,
                        entry: pt.price, stop, target,
                        accountSize: 10000,
                        riskPct: 1,
                        endTime: pt.time + 30 * iv,
                    },
                });
                selectDrawing(id);
                setIsDrawing(false);
                finishDrawingReset();
                interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
                return;
            }
            const zoneColor = activeTool === 'zone' ? ZONE_COLORS[activeZoneType] : activeColor;
            const draft: DraftDrawing = {
                tool: activeTool, points: [pt],
                color: zoneColor,
                lineWidth: activeLineWidth, style: activeStyle,
                ...(activeTool === 'zone' ? { zoneType: activeZoneType, zoneLabel: activeZoneType } : {}),
            };
            setDraftDrawing({ ...draft, ...v3DraftFields(activeTool, draft) });
            interRef.current = { mode: 'drawing', drawingId: null, pointIndex: 1, startPx: px, startPy: py, origPoints: [pt] };
            return;
        }
        const hit = hitTestAll(hitDrawings, px, py, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, activeTimeframe);
        if (!hit) {
            selectDrawing(null);
            setCtxMenu(null);
            if (canvasRef.current) {
                canvasRef.current.style.pointerEvents = 'none';
                const underlying = document.elementFromPoint(e.clientX, e.clientY);
                if (underlying && underlying !== canvasRef.current) {
                    underlying.dispatchEvent(new MouseEvent('mousedown', {
                        clientX: e.clientX, clientY: e.clientY,
                        button: e.button, bubbles: true, cancelable: true,
                    }));
                }
            }
            return;
        }
        if (eraserOn) {
            if (isMacContextPress(e, detectPlatform())) {
                interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
                return;
            }
            useDrawingStore.getState().deleteDrawing(hit.drawingId);
            setCtxMenu(null);
            interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
            return;
        }
        if (e.ctrlKey || e.metaKey) {
            if (tvRail) {
                const d0 = drawings.find(x => x.id === hit.drawingId);
                const draggable = !!d0 && !(hit.zone === 'body' && d0.tool === 'vp_fixed_range' && vpAnchorMode(d0.vp) === 'auto');
                modPressRef.current = { drawingId: hit.drawingId, pointIndex: hit.pointIndex, startPx: px, startPy: py, plan: modDragPlan(hit.zone, lockedNow(d0), draggable) };
                interRef.current = { mode: 'moving', drawingId: null, pointIndex: -1, startPx: px, startPy: py, origPoints: [] };
                return;
            }
            toggleMultiSelectDrawing(hit.drawingId);
            interRef.current = { mode: 'idle', drawingId: hit.drawingId, pointIndex: 0, startPx: px, startPy: py, origPoints: [] };
            return;
        }
        selectDrawing(hit.drawingId);
        const d = drawings.find(d => d.id === hit.drawingId);
        if (!d)
            return;
        if (lockedNow(d)) {
            interRef.current = { mode: 'idle', drawingId: hit.drawingId, pointIndex: 0, startPx: px, startPy: py, origPoints: [] };
            return;
        }
        if (hit.zone === 'body' && d.tool === 'vp_fixed_range' && vpAnchorMode(d.vp) === 'auto') {
            interRef.current = { mode: 'idle', drawingId: hit.drawingId, pointIndex: 0, startPx: px, startPy: py, origPoints: [] };
            return;
        }
        if (hit.zone === 'body') {
            interRef.current = {
                mode: 'moving', drawingId: hit.drawingId, pointIndex: -1,
                startPx: px, startPy: py, origPoints: [...d.points],
            };
        }
        else {
            interRef.current = {
                mode: 'resizing', drawingId: hit.drawingId, pointIndex: hit.pointIndex,
                startPx: px, startPy: py, origPoints: [...d.points],
            };
        }
    }, [activeTool, drawings, hitDrawings, view, chartData, areaW, PRICE_W, mainH, minPrice, maxPrice,
        size.w, activeColor, activeLineWidth, activeStyle, pxToPoint, addDrawing, addDrawingToStore,
        setIsDrawing, setDraftDrawing, selectDrawing, getEventPos, finishDrawingReset,
        finalizeDraft, activeTimeframe, activeSymbol, commitMultiClick, justFinishedMultiAt,
        tvRail, eraserOn, zoomAreaOn, lockedNow, magnetMode, startZoomRect, revealHiddenDrawings]);
    const squareFromAnchor = useCallback((anchor: DrawingPoint, px: number, py: number): DrawingPoint => {
        const a = ptToPx(anchor, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH);
        const c = squareCorner(a, { x: px, y: py });
        return pxToPoint(c.x, c.y, false);
    }, [viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, pxToPoint]);
    const movingPoint = useCallback((px: number, py: number, e: {
        shiftKey?: boolean;
        ctrlKey?: boolean;
        metaKey?: boolean;
    }): DrawingPoint => (tvRail ? pxToPoint(px, py, 'magnet', pointSnapMode(magnetMode, e)) : pxToPoint(px, py, e.shiftKey ? true : 'magnet')), [tvRail, pxToPoint, magnetMode]);
    const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const { px, py } = getEventPos(e);
        let inter = interRef.current;
        if (zoomRectRef.current) {
            moveZoomRect(px, py);
            return;
        }
        const mp = modPressRef.current;
        if (mp && inter.mode === 'moving' && !inter.drawingId) {
            if (!beyondClickSlop(px - mp.startPx, py - mp.startPy))
                return;
            modPressRef.current = null;
            const d0 = useDrawingStore.getState().drawings.find(x => x.id === mp.drawingId);
            const cloneBlocked = mp.plan === 'clone' && !!d0 && isV3DrawingTool(d0.tool) && !drawingToolsV3OnNow();
            if (!d0 || mp.plan === 'none' || cloneBlocked) {
                interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
                return;
            }
            if (mp.plan === 'clone') {
                const { id: _id, createdAt: _at, updatedAt: _up, ...rest } = d0;
                const copyId = addDrawingToStore(rest);
                selectDrawing(copyId);
                interRef.current = { mode: 'moving', drawingId: copyId, pointIndex: -1, startPx: mp.startPx, startPy: mp.startPy, origPoints: [...d0.points] };
            }
            else {
                selectDrawing(d0.id);
                interRef.current = { mode: 'resizing', drawingId: d0.id, pointIndex: mp.pointIndex, startPx: mp.startPx, startPy: mp.startPy, origPoints: [...d0.points] };
            }
            inter = interRef.current;
        }
        if (inter.mode === 'drawing') {
            const prev = useDrawingStore.getState().draftDrawing;
            if (!prev || !Array.isArray(prev.points) || prev.points.length === 0)
                return;
            if (isFreehandDrawingTool(prev.tool)) {
                const c = clampBrushPx({ x: px, y: py }, areaW, mainH);
                if (!shouldSampleBrushPoint(brushLastPxRef.current, c))
                    return;
                brushLastPxRef.current = c;
                const live = compactLiveBrushPoints(prev.points, p => ptToPx(p, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH));
                setDraftDrawing({ ...prev, points: [...live, pxToPoint(c.x, c.y, false)] });
                return;
            }
            if (isMultiClickTool(prev.tool)) {
                const follow = movingPoint(px, py, e);
                setDraftDrawing({ ...prev, points: [...prev.points.slice(0, -1), follow] });
                return;
            }
            let pt: DrawingPoint;
            if (e.shiftKey && LINE_45_TOOLS.has(prev.tool)) {
                pt = snap45FromAnchor(prev.points[0], px, py);
            }
            else if (tvRail && e.shiftKey && SQUARE_SHIFT_TOOLS.has(prev.tool)) {
                pt = squareFromAnchor(prev.points[0], px, py);
            }
            else {
                pt = movingPoint(px, py, e);
            }
            setDraftDrawing({ ...prev, points: [prev.points[0], pt] });
            return;
        }
        if (inter.mode === 'moving' && inter.drawingId) {
            const lock = tvRail && e.shiftKey ? axisLockDelta(px - inter.startPx, py - inter.startPy) : null;
            const dpx = lock ? lock.dx : px - inter.startPx;
            const dpy = lock ? lock.dy : py - inter.startPy;
            const dFrac = (dpx / areaW) * (view.end - view.start);
            const movingId = inter.drawingId;
            const moved = drawings.find(d => d.id === movingId) ?? useDrawingStore.getState().drawings.find(d => d.id === movingId);
            const newPoints = moved && isFreehandDrawingTool(moved.tool)
                ? translateBrushPoints(inter.origPoints, dpx, dpy, p => ptToPx(p, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH), (x, y) => pxToPoint(x, y, false))
                : inter.origPoints.map(op => {
                    const origFrac = timeToFrac(op.time, chartData);
                    const newFrac = origFrac + dFrac;
                    const nearIdx = Math.max(0, Math.min(Math.round(newFrac), chartData.length - 1));
                    const price = shiftPriceByPx(op.price, dpy, minPrice, maxPrice, mainH, DRAWING_LOG_SCALE, DRAWING_INVERT);
                    return { price, time: chartData[nearIdx]?.time ?? op.time };
                });
            updateDrawing(inter.drawingId, withSyncedPosition(moved, newPoints));
            return;
        }
        if (inter.mode === 'resizing' && inter.drawingId) {
            const resizingId = inter.drawingId;
            const d = drawings.find(d => d.id === resizingId) ?? useDrawingStore.getState().drawings.find(d => d.id === resizingId);
            if (!d)
                return;
            const line45 = e.shiftKey && LINE_45_TOOLS.has(d.tool)
                && inter.origPoints.length === 2
                && (inter.pointIndex === 0 || inter.pointIndex === 1);
            const square = tvRail && e.shiftKey && SQUARE_SHIFT_TOOLS.has(d.tool)
                && inter.origPoints.length >= 2
                && (inter.pointIndex === 0 || inter.pointIndex === 1);
            const pt = line45
                ? snap45FromAnchor(inter.origPoints[1 - inter.pointIndex], px, py)
                : square
                    ? squareFromAnchor(inter.origPoints[1 - inter.pointIndex], px, py)
                    : movingPoint(px, py, e);
            if (d.tool === 'long_position' || d.tool === 'short_position') {
                const pi = inter.pointIndex;
                const minEnd = d.points[0].time;
                if (pi === 3) {
                    updateDrawing(inter.drawingId, {
                        position: { ...d.position!, endTime: Math.max(pt.time, minEnd) },
                    });
                    return;
                }
                const newPoints = [...inter.origPoints];
                if (pi === 0) {
                    newPoints[0] = pt;
                    if (newPoints[1])
                        newPoints[1] = { ...newPoints[1], time: pt.time };
                    if (newPoints[2])
                        newPoints[2] = { ...newPoints[2], time: pt.time };
                    updateDrawing(inter.drawingId, withSyncedPosition(d, newPoints));
                }
                else {
                    newPoints[pi] = { ...newPoints[pi], price: pt.price };
                    const synced = withSyncedPosition(d, newPoints);
                    updateDrawing(inter.drawingId, {
                        ...synced,
                        position: { ...(synced.position ?? d.position!), endTime: Math.max(pt.time, minEnd) },
                    });
                }
                return;
            }
            const newPoints = [...inter.origPoints];
            newPoints[inter.pointIndex] = pt;
            updateDrawing(inter.drawingId, withSyncedPosition(d, vpSnapAnchorPoints(d, newPoints, chartData)));
            return;
        }
        const hit = hitTestAll(hitDrawings, px, py, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, activeTimeframe);
        const newHovId = hit?.drawingId ?? null;
        const newHovPt = hit && hit.zone === 'point' ? hit.pointIndex : null;
        if (newHovId !== hoveredIdRef.current || newHovPt !== hoveredPointRef.current) {
            hoveredIdRef.current = newHovId;
            hoveredPointRef.current = newHovPt;
            setHoverTick(t => t + 1);
        }
        if (activeTool !== 'none' && !isFreehandDrawingTool(activeTool) && activeTool !== 'text' && !isV3NoMagnetTool(activeTool) && magnetMode !== 'off' && py <= mainH && px <= areaW) {
            const raw = pxToPoint(px, py, false);
            const snapped = pxToPoint(px, py, 'magnet');
            if (snapped.price !== raw.price) {
                const yTop = priceToY(snapped.price, minPrice, maxPrice, mainH, view.priceOffset);
                snapPreviewRef.current = { x: px, y: yTop };
            }
            else {
                snapPreviewRef.current = null;
            }
            paint(viewX, minPrice, maxPrice);
        }
        else if (snapPreviewRef.current) {
            snapPreviewRef.current = null;
            paint(viewX, minPrice, maxPrice);
        }
        if (activeTool !== 'none') {
            setCursor('crosshair');
        }
        else if (zoomAreaOn) {
            setCursor('zoom-in');
        }
        else if (hit && tvRail) {
            const hd = drawings.find(x => x.id === hit.drawingId);
            if (eraserOn)
                setCursor(lockedNow(hd) ? 'not-allowed' : ERASER_CURSOR);
            else if (lockedNow(hd))
                setCursor('pointer');
            else
                setCursor(hit.zone === 'body' ? 'move' : 'crosshair');
        }
        else if (hit) {
            setCursor(hit.zone === 'body' ? 'move' : 'crosshair');
        }
        else {
            setCursor('default');
        }
    }, [activeTool, magnetMode, paint, drawings, hitDrawings, view, chartData, areaW, PRICE_W, mainH, minPrice, maxPrice,
        size.w, pxToPoint, snap45FromAnchor, setDraftDrawing, updateDrawing, getEventPos, activeTimeframe,
        tvRail, eraserOn, zoomAreaOn, lockedNow, moveZoomRect, movingPoint, squareFromAnchor, addDrawingToStore, selectDrawing]);
    const handleMouseUp = useCallback(() => {
        const inter = interRef.current;
        if (zoomRectRef.current) {
            endZoomRect(true);
            return;
        }
        const mp = modPressRef.current;
        if (mp) {
            modPressRef.current = null;
            toggleMultiSelectDrawing(mp.drawingId);
            interRef.current = { mode: 'idle', drawingId: mp.drawingId, pointIndex: 0, startPx: mp.startPx, startPy: mp.startPy, origPoints: [] };
            return;
        }
        if (inter.mode === 'drawing') {
            const dd = useDrawingStore.getState().draftDrawing;
            if (dd && isFreehandDrawingTool(dd.tool)) {
                finalizeDraft();
                return;
            }
            if (dd && isMultiClickTool(dd.tool) && dd.points.length >= 2) {
                const press = multiPressRef.current;
                multiPressRef.current = null;
                const touch = press?.touch === true;
                const toPx = (p: DrawingPoint) => ptToPx(p, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH);
                const lastFixed = toPx(dd.points[dd.points.length - 2]);
                const follower = toPx(dd.points[dd.points.length - 1]);
                if (multiClickReleaseFixes(press !== null, Math.hypot(follower.x - lastFixed.x, follower.y - lastFixed.y), touch)) {
                    commitMultiClick(dd.points[dd.points.length - 1], touch);
                }
                if (useDrawingStore.getState().draftDrawing)
                    setGestureActive(false);
                return;
            }
            const p0 = dd?.points?.[0], p1 = dd?.points?.[1];
            const moved = !!(p0 && p1 && (Math.abs(p1.price - p0.price) > 0 || p1.time !== p0.time));
            if (moved) {
                const id = finalizeDraft();
                if (shiftMeasureRef.current) {
                    ephemeralMeasureRef.current = id;
                    shiftMeasureRef.current = false;
                    if (canvasRef.current && useDrawingStore.getState().activeTool === 'none') {
                        canvasRef.current.style.pointerEvents = 'none';
                    }
                }
                return;
            }
            if (shiftMeasureRef.current) {
                shiftMeasureRef.current = false;
                setIsDrawing(false);
                setDraftDrawing(null);
                interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
                if (canvasRef.current && useDrawingStore.getState().activeTool === 'none') {
                    canvasRef.current.style.pointerEvents = 'none';
                }
                return;
            }
            setGestureActive(false);
            return;
        }
        interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
    }, [finalizeDraft, setIsDrawing, setDraftDrawing,
        commitMultiClick, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH,
        endZoomRect, toggleMultiSelectDrawing]);
    const handleMouseLeave = useCallback(() => {
        if (snapPreviewRef.current) {
            snapPreviewRef.current = null;
            paint(viewX, minPrice, maxPrice);
        }
    }, [paint, viewX, minPrice, maxPrice]);
    useDragCapture({
        getState: () => drawingGestureState(interRef.current.mode, useDrawingStore.getState().draftDrawing?.tool),
        isSurface: (el) => el === canvasRef.current || !!floatBoxRef.current?.contains(el as Node | null),
        onMove: (e) => handleMouseMove(e as unknown as React.MouseEvent<HTMLCanvasElement>),
        onEnd: () => handleMouseUp(),
    });
    useEffect(() => {
        if (!draftDrawing)
            multiPressRef.current = null;
        if (!draftDrawing && interRef.current.mode === 'drawing') {
            interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
        }
    }, [draftDrawing, interRef]);
    const [fibPopover, setFibPopover] = useState<{
        drawingId: string;
        px: number;
        py: number;
    } | null>(null);
    const [posPopover, setPosPopover] = useState<{
        drawingId: string;
        px: number;
        py: number;
    } | null>(null);
    const [genericPopover, setGenericPopover] = useState<{
        drawingId: string;
        px: number;
        py: number;
    } | null>(null);
    const [vpPopover, setVpPopover] = useState<{
        drawingId: string;
        px: number;
        py: number;
    } | null>(null);
    const closeAllPopovers = useCallback(() => {
        setFibPopover(null);
        setPosPopover(null);
        setGenericPopover(null);
        setVpPopover(null);
    }, []);
    const anyPopoverOpen = !!(fibPopover || posPopover || genericPopover || vpPopover);
    const dismissPopovers = useCallback((reason?: DismissReason) => {
        const ae = typeof document !== 'undefined' ? document.activeElement : null;
        if (reason !== 'key' && ae instanceof HTMLElement && floatBoxRef.current?.contains(ae))
            ae.blur();
        closeAllPopovers();
    }, [closeAllPopovers]);
    useDropdownDismiss({ active: anyPopoverOpen, wrapRef: floatBoxRef, onDismiss: dismissPopovers });
    const openPopoverKey = fibPopover ? `fib:${fibPopover.drawingId}`
        : posPopover ? `pos:${posPopover.drawingId}`
            : vpPopover ? `vp:${vpPopover.drawingId}`
                : genericPopover ? `gen:${genericPopover.drawingId}`
                    : null;
    useEffect(() => {
        if (!openPopoverKey)
            return;
        const win = floatBoxRef.current?.querySelector<HTMLElement>(DRAWING_POPOVER_SELECTOR);
        if (win && !win.contains(document.activeElement))
            win.focus({ preventScroll: true });
    }, [openPopoverKey]);
    const openPopoverFor = useCallback((drawing: Drawing, px: number, py: number) => {
        if (drawing.tool === 'fibonacci' || drawing.tool === 'fib_extension' || drawing.tool === 'fib_fan' || v3UsesFibSettings(drawing.tool)) {
            setFibPopover({ drawingId: drawing.id, px, py });
            setPosPopover(null);
            setGenericPopover(null);
            setVpPopover(null);
        }
        else if (drawing.tool === 'long_position' || drawing.tool === 'short_position') {
            setPosPopover({ drawingId: drawing.id, px, py });
            setFibPopover(null);
            setGenericPopover(null);
            setVpPopover(null);
        }
        else if (drawing.tool === 'vp_fixed_range') {
            setVpPopover({ drawingId: drawing.id, px, py });
            setFibPopover(null);
            setPosPopover(null);
            setGenericPopover(null);
        }
        else {
            setGenericPopover({ drawingId: drawing.id, px, py });
            setFibPopover(null);
            setPosPopover(null);
            setVpPopover(null);
        }
    }, []);
    openPopoverForRef.current = openPopoverFor;
    const editedNoteIdRef = useRef<string | null>(null);
    useEffect(() => {
        const prevId = editedNoteIdRef.current;
        const curId = genericPopover?.drawingId ?? null;
        if (prevId && prevId !== curId) {
            const st = useDrawingStore.getState();
            const d = st.drawings.find(x => x.id === prevId);
            if (d && isEmptyTextNote(d))
                st.deleteDrawing(prevId);
        }
        editedNoteIdRef.current = curId;
    }, [genericPopover]);
    useEffect(() => {
        const st = useDrawingStore.getState();
        for (const id of emptyTextNoteIds(st.drawings, [st.selectedDrawingId]))
            st.deleteDrawing(id);
        return () => {
            const id = editedNoteIdRef.current;
            if (!id)
                return;
            const s = useDrawingStore.getState();
            if (isEmptyTextNote(s.drawings.find(x => x.id === id)))
                s.deleteDrawing(id);
        };
    }, []);
    const handleDoubleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const { px, py } = getEventPos(e);
        if (multiClickBlocksDoubleClick(interRef.current.mode, useDrawingStore.getState().draftDrawing?.tool, justFinishedMultiAt(px, py)))
            return;
        if (eraserOn || zoomAreaOn)
            return;
        const hit = hitTestAll(hitDrawings, px, py, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, activeTimeframe);
        if (!hit)
            return;
        const d = drawings.find(x => x.id === hit.drawingId);
        if (!d)
            return;
        openPopoverFor(d, px, py);
    }, [drawings, hitDrawings, view, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, getEventPos, openPopoverFor, activeTimeframe,
        interRef, justFinishedMultiAt, eraserOn, zoomAreaOn]);
    const handleContextMenu = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        if (modPressRef.current) {
            modPressRef.current = null;
            interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
        }
        const { px, py } = getEventPos(e);
        const hit = hitTestAll(hitDrawings, px, py, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, activeTimeframe);
        if (hit) {
            selectDrawing(hit.drawingId);
            setCtxMenu({ px, py, drawingId: hit.drawingId });
        }
        else {
            setCtxMenu(null);
        }
    }, [hitDrawings, view, chartData, areaW, PRICE_W, mainH, minPrice, maxPrice, size.w, selectDrawing, getEventPos, activeTimeframe]);
    const objectAlertMenu = useCallback((d: Drawing): {
        onClick?: () => void;
        disabledReason?: string;
    } => {
        const cs = useChartStore.getState();
        const bars = mergeLiveBar(cs.candles, cs.liveCandle);
        const res = buildDrawingAlert(d, cs.symbol, {
            tf: drawingTimeframe(activeTimeframe),
            log: DRAWING_LOG_SCALE,
            cross: 'any',
            frequency: 'once',
        }, { candles: bars, livePrice: bars[bars.length - 1]?.close });
        if (!res.ok) {
            return { disabledReason: t(res.reason === 'out_of_span' ? 'chart.drawing.menu.alertObjectEnded' : 'chart.drawing.menu.alertObjectNoData') };
        }
        return {
            onClick: () => {
                const toolName = t(`chart.objectAlert.tools.${res.anchor.tool}`);
                useAlertStore.getState().addAlert({
                    symbol: cs.symbol,
                    price: res.level,
                    condition: res.condition,
                    label: t('chart.objectAlert.label', { tool: toolName }),
                    sound: true,
                    notify: true,
                    anchor: res.anchor,
                });
                setCtxMenu(null);
            },
        };
    }, [activeTimeframe, t]);
    const addAlertOnLine = useCallback((d: Drawing): boolean => {
        const cs = useChartStore.getState();
        const lastTime = lineAlertReferenceTime(chartData, cs.candles, Date.now());
        const proj = {
            toX: (time: number) => fracToPx(timeToFrac(time, chartData), viewX, areaW),
            toY: (p: number) => priceToY(p, minPrice, maxPrice, mainH, 0),
            toPrice: (y: number) => yToPrice(y, minPrice, maxPrice, mainH, 0),
        };
        const price = lineAlertPrice(d, lastTime, proj);
        if (price == null || !Number.isFinite(price) || price <= 0)
            return false;
        const currentPrice = (cs.liveCandle && cs.liveCandle.close > 0)
            ? cs.liveCandle.close
            : (cs.candles[cs.candles.length - 1]?.close ?? price);
        const digits = price >= 1000 ? 2 : price >= 1 ? 4 : 8;
        useAlertStore.getState().addAlert({
            symbol: cs.symbol,
            price,
            condition: price >= currentPrice ? 'above' : 'below',
            label: t('chart.drawing.menu.alertLabel', { price: price.toFixed(digits) }),
            sound: true,
            notify: true,
        });
        return true;
    }, [chartData, viewX, areaW, minPrice, maxPrice, mainH, t]);
    const runBarAlert = useCallback((d: Drawing): {
        ok: boolean;
        message: string;
    } => {
        if (OBJECT_ALERTS_ENABLED && isObjectAlertTool(d.tool)) {
            const r = objectAlertMenu(d);
            if (!r.onClick)
                return { ok: false, message: r.disabledReason ?? t('chart.drawing.actionBar.alertFailed') };
            r.onClick();
            return { ok: true, message: t('chart.drawing.actionBar.alertCreated') };
        }
        return addAlertOnLine(d)
            ? { ok: true, message: t('chart.drawing.actionBar.alertCreated') }
            : { ok: false, message: t('chart.drawing.actionBar.alertFailed') };
    }, [objectAlertMenu, addAlertOnLine, t]);
    const synthMouse = useCallback((touch: React.Touch, currentTarget: HTMLCanvasElement, button = 0): React.MouseEvent<HTMLCanvasElement> => {
        return {
            button,
            clientX: touch.clientX,
            clientY: touch.clientY,
            shiftKey: false,
            ctrlKey: false,
            metaKey: false,
            altKey: false,
            currentTarget,
            target: currentTarget,
            preventDefault: () => { },
            stopPropagation: () => { },
        } as unknown as React.MouseEvent<HTMLCanvasElement>;
    }, []);
    const handleTouchStart = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
        if (e.touches.length !== 1)
            return;
        const t = e.touches[0];
        if (!t)
            return;
        if (activeTool !== 'none')
            e.preventDefault();
        handleMouseDown(synthMouse(t, e.currentTarget as HTMLCanvasElement));
    }, [activeTool, handleMouseDown, synthMouse]);
    const handleTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
        if (e.touches.length !== 1)
            return;
        const t = e.touches[0];
        if (!t)
            return;
        if (activeTool !== 'none' || interRef.current.mode !== 'idle') {
            e.preventDefault();
        }
        handleMouseMove(synthMouse(t, e.currentTarget as HTMLCanvasElement));
    }, [activeTool, handleMouseMove, synthMouse]);
    const handleTouchEnd = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
        if (activeTool !== 'none' || interRef.current.mode !== 'idle') {
            e.preventDefault();
        }
        handleMouseUp();
    }, [activeTool, handleMouseUp]);
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const nativeTouchStart = (e: TouchEvent) => {
            if (e.touches.length !== 1)
                return;
            const t = e.touches[0];
            if (!t)
                return;
            const currentTool = useDrawingStore.getState().activeTool;
            if (currentTool !== 'none')
                e.preventDefault();
            const rect = canvas.getBoundingClientRect();
            const synth = {
                clientX: t.clientX,
                clientY: t.clientY,
                button: 0,
                currentTarget: canvas,
                target: canvas,
                nativeEvent: e,
                stopPropagation: () => { },
                preventDefault: () => { },
            } as unknown as React.MouseEvent<HTMLCanvasElement>;
            handleMouseDown(synth);
        };
        const nativeTouchMove = (e: TouchEvent) => {
            if (e.touches.length !== 1)
                return;
            const t = e.touches[0];
            if (!t)
                return;
            const currentTool = useDrawingStore.getState().activeTool;
            if (currentTool !== 'none' || interRef.current.mode !== 'idle') {
                e.preventDefault();
            }
            const rect = canvas.getBoundingClientRect();
            const synth = {
                clientX: t.clientX,
                clientY: t.clientY,
                button: 0,
                currentTarget: canvas,
                target: canvas,
                nativeEvent: e,
                stopPropagation: () => { },
                preventDefault: () => { },
            } as unknown as React.MouseEvent<HTMLCanvasElement>;
            handleMouseMove(synth);
        };
        const nativeTouchEnd = (e: TouchEvent) => {
            const currentTool = useDrawingStore.getState().activeTool;
            if (currentTool !== 'none' || interRef.current.mode !== 'idle') {
                e.preventDefault();
            }
            handleMouseUp();
        };
        canvas.addEventListener('touchstart', nativeTouchStart, { passive: false });
        canvas.addEventListener('touchmove', nativeTouchMove, { passive: false });
        canvas.addEventListener('touchend', nativeTouchEnd, { passive: false });
        canvas.addEventListener('touchcancel', nativeTouchEnd, { passive: false });
        return () => {
            canvas.removeEventListener('touchstart', nativeTouchStart);
            canvas.removeEventListener('touchmove', nativeTouchMove);
            canvas.removeEventListener('touchend', nativeTouchEnd);
            canvas.removeEventListener('touchcancel', nativeTouchEnd);
        };
    }, [handleMouseDown, handleMouseMove, handleMouseUp]);
    const touchGrabRef = useRef<{
        id: number;
        drawingId: string;
        before: Partial<Drawing>;
        dx: number;
        dy: number;
    } | null>(null);
    const touchGrabDeps = useRef({
        handleMouseDown, handleMouseMove, handleMouseUp, hit: (_px: number, _py: number): string | null => null, areaW, mainH,
        locked: (_d: Drawing): boolean => false, eraser: false,
    });
    touchGrabDeps.current = {
        handleMouseDown, handleMouseMove, handleMouseUp, areaW, mainH,
        hit: (px, py) => hitTestAll(hitDrawings, px, py, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, activeTimeframe)?.drawingId ?? null,
        locked: (d) => lockedNow(d),
        eraser: eraserOn,
    };
    useEffect(() => {
        if (!tvBar && !tvRail)
            return;
        const cvs = canvasRef.current;
        const host = cvs?.parentElement;
        if (!cvs || !host)
            return;
        const synth = (t: Touch, type: string, dx = 0, dy = 0) => ({
            button: 0, clientX: t.clientX + dx, clientY: t.clientY + dy,
            shiftKey: false, ctrlKey: false, metaKey: false, altKey: false,
            currentTarget: cvs, target: cvs, nativeEvent: { type },
            preventDefault: () => { }, stopPropagation: () => { },
        }) as unknown as React.MouseEvent<HTMLCanvasElement>;
        const cancel = () => {
            const g = touchGrabRef.current;
            if (!g)
                return;
            touchGrabRef.current = null;
            touchGrabDeps.current.handleMouseUp();
            const st = useDrawingStore.getState();
            if (st.drawings.some(x => x.id === g.drawingId))
                st.updateDrawing(g.drawingId, g.before);
        };
        let tap: {
            id: number;
            x: number;
            y: number;
            at: number;
            hitId: string | null;
        } | null = null;
        const TAP_SLOP_PX = 10, TAP_MAX_MS = 500;
        const onStart = (e: TouchEvent) => {
            if (touchGrabRef.current) {
                if (e.touches.length > 1)
                    cancel();
                return;
            }
            tap = null;
            if (e.touches.length !== 1)
                return;
            const st = useDrawingStore.getState();
            if (st.activeTool !== 'none')
                return;
            const tgt = e.target;
            if (!(tgt instanceof HTMLCanvasElement) || tgt === cvs || !host.contains(tgt))
                return;
            const t = e.touches[0];
            if (!t)
                return;
            const r = cvs.getBoundingClientRect();
            const px = t.clientX - r.left, py = t.clientY - r.top;
            const d = touchGrabDeps.current;
            if (px < 0 || py < 0 || px > d.areaW || py > d.mainH)
                return;
            const fh = fingerHit(d.hit, px, py, mobileV2OnNow() ? FINGER_HIT_RADIUS : 0, {
                prefer: st.selectedDrawingId, bounds: { w: d.areaW, h: d.mainH },
            });
            const hitId = fh ? fh.value : null;
            const drawing = hitId && hitId === st.selectedDrawingId ? st.drawings.find(x => x.id === hitId) : undefined;
            if (!drawing || d.locked(drawing) || d.eraser) {
                tap = { id: t.identifier, x: t.clientX, y: t.clientY, at: performance.now(), hitId };
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            touchGrabRef.current = {
                id: t.identifier, drawingId: drawing.id,
                before: { points: drawing.points, ...(drawing.position ? { position: drawing.position } : {}) },
                dx: fh?.dx ?? 0, dy: fh?.dy ?? 0,
            };
            d.handleMouseDown(synth(t, 'touchstart', fh?.dx ?? 0, fh?.dy ?? 0));
        };
        const onMove = (e: TouchEvent) => {
            if (tap) {
                const t = Array.from(e.touches).find(x => x.identifier === tap!.id);
                if (!t || e.touches.length > 1 || Math.hypot(t.clientX - tap.x, t.clientY - tap.y) > TAP_SLOP_PX)
                    tap = null;
            }
            const g = touchGrabRef.current;
            if (!g)
                return;
            if (e.touches.length > 1) {
                cancel();
                return;
            }
            const t = Array.from(e.touches).find(x => x.identifier === g.id);
            if (!t)
                return;
            e.preventDefault();
            e.stopPropagation();
            touchGrabDeps.current.handleMouseMove(synth(t, 'touchmove', g.dx, g.dy));
        };
        const onEnd = (e: TouchEvent) => {
            if (e.type === 'touchcancel')
                tap = null;
            if (tap && e.touches.length === 0 && Array.from(e.changedTouches).some(x => x.identifier === tap!.id)) {
                const done = tap;
                tap = null;
                const st = useDrawingStore.getState();
                if (performance.now() - done.at <= TAP_MAX_MS && st.activeTool === 'none') {
                    if (done.hitId && touchGrabDeps.current.eraser)
                        st.deleteDrawing(done.hitId);
                    else if (done.hitId)
                        st.selectDrawing(done.hitId);
                    else if (st.selectedDrawingId)
                        st.selectDrawing(null);
                }
            }
            const g = touchGrabRef.current;
            if (!g || !Array.from(e.changedTouches).some(x => x.identifier === g.id))
                return;
            e.preventDefault();
            e.stopPropagation();
            touchGrabRef.current = null;
            touchGrabDeps.current.handleMouseUp();
        };
        const opts: AddEventListenerOptions = { capture: true, passive: false };
        host.addEventListener('touchstart', onStart, opts);
        host.addEventListener('touchmove', onMove, opts);
        host.addEventListener('touchend', onEnd, opts);
        host.addEventListener('touchcancel', onEnd, opts);
        return () => {
            host.removeEventListener('touchstart', onStart, opts);
            host.removeEventListener('touchmove', onMove, opts);
            host.removeEventListener('touchend', onEnd, opts);
            host.removeEventListener('touchcancel', onEnd, opts);
            if (touchGrabRef.current) {
                touchGrabRef.current = null;
                touchGrabDeps.current.handleMouseUp();
            }
        };
    }, [tvBar, tvRail]);
    const lastCursorRef = useRef<{
        px: number;
        py: number;
    } | null>(null);
    useEffect(() => {
        const onMove = (e: MouseEvent) => {
            const rect = canvasRef.current?.getBoundingClientRect();
            if (!rect) {
                lastCursorRef.current = null;
                return;
            }
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            lastCursorRef.current = (px >= 0 && py >= 0 && px <= rect.width && py <= rect.height)
                ? { px, py } : null;
        };
        document.addEventListener('mousemove', onMove, { passive: true });
        return () => document.removeEventListener('mousemove', onMove);
    }, []);
    useEffect(() => {
        return registerInstantPlacer((tool) => {
            const cur = lastCursorRef.current;
            if (!cur || cur.py > mainH || cur.px > areaW)
                return false;
            const pt = pxToPoint(cur.px, cur.py, 'magnet');
            revealHiddenDrawings();
            addDrawing({ tool, points: [pt], color: activeColor, lineWidth: activeLineWidth, style: activeStyle, visible: true, tf: activeTimeframe });
            return true;
        });
    }, [pxToPoint, addDrawing, activeColor, activeLineWidth, activeStyle, activeTimeframe, mainH, areaW, revealHiddenDrawings]);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const tgt = e.target as HTMLElement | null;
            const inField = !!tgt && (tgt.tagName === 'INPUT' ||
                tgt.tagName === 'TEXTAREA' ||
                tgt.tagName === 'SELECT' ||
                (tgt as HTMLElement).isContentEditable === true);
            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (inField)
                    return;
                if (railModesRef.current.rail && (useDrawingViewStore.getState().hideAll || isEditingEvent(e) || inDrawingWindow(e)))
                    return;
                useDrawingStore.getState().deleteSelectedDrawings();
                return;
            }
            if (e.key === 'Escape') {
                if (isMenuScopedEvent(e))
                    return;
                modPressRef.current = null;
                if (useDrawingCursorStore.getState().zoomArea)
                    useDrawingCursorStore.getState().setZoomArea(false);
                setActiveTool('none');
                setIsDrawing(false);
                setDraftDrawing(null);
                selectDrawing(null);
                interRef.current = { mode: 'idle', drawingId: null, pointIndex: 0, startPx: 0, startPy: 0, origPoints: [] };
                return;
            }
            if (e.key === 'Enter') {
                if (inField)
                    return;
                const dd = useDrawingStore.getState().draftDrawing;
                if (dd && canFinishMultiClick(dd.tool, dd.points.length - 1)) {
                    e.preventDefault();
                    finishMultiDraftRef.current(dd, dd.points.slice(0, -1));
                }
                return;
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [deleteDrawing, setActiveTool, setIsDrawing, setDraftDrawing, selectDrawing]);
    const arrowGestureRef = useRef<{
        id: number;
        timer: ReturnType<typeof setTimeout> | null;
    } | null>(null);
    const nudgeRef = useRef<(bars: number, dpx: number) => void>(() => { });
    nudgeRef.current = (bars, dpx) => {
        if (chartData.length < 2)
            return;
        const slot = areaW / Math.max(1e-9, viewX.end - viewX.start);
        for (const d of arrowTargets()) {
            if (lockedNow(d))
                continue;
            if (d.tool === 'vp_fixed_range' && vpAnchorMode(d.vp) === 'auto')
                continue;
            const points = isFreehandDrawingTool(d.tool)
                ? translateBrushPoints(d.points, bars * slot, dpx, p => ptToPx(p, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH), (x, y) => pxToPoint(x, y, false))
                : d.points.map(p => ({
                    price: dpx !== 0 ? shiftPriceByPx(p.price, dpx, minPrice, maxPrice, mainH, DRAWING_LOG_SCALE, DRAWING_INVERT) : p.price,
                    time: bars !== 0 ? fracToTimeX(timeToFracX(p.time, chartData) + bars, chartData) : p.time,
                }));
            const patch = withSyncedPosition(d, points);
            if (bars !== 0 && d.position && typeof d.position.endTime === 'number') {
                patch.position = { ...(patch.position ?? d.position), endTime: fracToTimeX(timeToFracX(d.position.endTime, chartData) + bars, chartData) };
            }
            updateDrawing(d.id, patch);
        }
    };
    useEffect(() => {
        if (!tvRail)
            return;
        const close = () => {
            const g = arrowGestureRef.current;
            if (!g)
                return;
            arrowGestureRef.current = null;
            if (g.timer)
                clearTimeout(g.timer);
            endDrawingHistoryGesture(g.id);
        };
        const onKey = (e: KeyboardEvent) => {
            if (!drawingArrowsActive(e)) {
                if (arrowNudge(e.key, false) === null && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key))
                    close();
                return;
            }
            const n = arrowNudge(e.key, e.shiftKey);
            if (!n)
                return;
            e.preventDefault();
            const id = beginDrawingHistoryGesture(['move']);
            const prev = arrowGestureRef.current;
            if (prev?.timer)
                clearTimeout(prev.timer);
            const g = { id, timer: null as ReturnType<typeof setTimeout> | null };
            g.timer = setTimeout(close, HISTORY_COALESCE_MS);
            arrowGestureRef.current = g;
            nudgeRef.current(n.bars, n.px);
        };
        window.addEventListener('keydown', onKey);
        return () => { window.removeEventListener('keydown', onKey); close(); };
    }, [tvRail]);
    useEffect(() => {
        ARROW_CHART_READY = chartData.length >= 2 && size.w > 0;
        return () => { ARROW_CHART_READY = false; };
    }, [chartData.length, size.w]);
    useEffect(() => {
        if (!hideAllOn)
            return;
        const st = useDrawingStore.getState();
        if (st.selectedDrawingId || st.multiSelectIds.length > 0)
            st.clearSelection();
        setCtxMenu(null);
        setFibPopover(null);
        setPosPopover(null);
        setGenericPopover(null);
        setVpPopover(null);
    }, [hideAllOn]);
    useEffect(() => {
        if (!paneOwnedSel)
            return;
        setCtxMenu(null);
        closeAllPopovers();
    }, [paneOwnedSel, closeAllPopovers]);
    useNativeColorHistoryGesture(floatBoxRef, tvRail);
    const basePointerEvents = activeTool !== 'none' || zoomAreaOn ? 'all' : 'none';
    useEffect(() => {
        const capture = activeTool !== 'none' || zoomAreaOn;
        if (!capture && hitDrawings.length === 0) {
            if (canvasRef.current)
                canvasRef.current.style.pointerEvents = 'none';
            return;
        }
        const onDocMove = (e: MouseEvent) => {
            if (!canvasRef.current)
                return;
            const rect = canvasRef.current.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const inArea = px >= 0 && py >= 0 && px < areaW && py <= mainH;
            const statsId = inArea
                ? positionStatsHoverId(hitDrawings, px, py, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, activeTimeframe)
                : null;
            if (statsId !== statsHoverIdRef.current) {
                statsHoverIdRef.current = statsId;
                setHoverTick(t => t + 1);
            }
            if (px < 0 || py < 0 || px > rect.width || py > rect.height) {
                canvasRef.current.style.pointerEvents = 'none';
                return;
            }
            if (px >= areaW || py > mainH) {
                canvasRef.current.style.pointerEvents = 'none';
                return;
            }
            if (capture) {
                canvasRef.current.style.pointerEvents = 'all';
                return;
            }
            if (interRef.current.mode !== 'idle') {
                canvasRef.current.style.pointerEvents = 'all';
                return;
            }
            const hit = hitTestAll(hitDrawings, px, py, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, activeTimeframe);
            canvasRef.current.style.pointerEvents = hit ? 'all' : 'none';
        };
        document.addEventListener('mousemove', onDocMove, { passive: true });
        return () => document.removeEventListener('mousemove', onDocMove);
    }, [activeTool, hitDrawings, view, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH, size.w, activeTimeframe, zoomAreaOn]);
    const noDrawings = drawings.length === 0;
    useEffect(() => {
        if (canvasRef.current)
            canvasRef.current.style.pointerEvents = basePointerEvents;
    }, [basePointerEvents, noDrawings]);
    const fibDrawing = fibPopover ? drawings.find(d => d.id === fibPopover.drawingId) : null;
    const posDrawing = posPopover ? drawings.find(d => d.id === posPopover.drawingId) : null;
    const selectedDrawing = selectedDrawingId && !hideAllOn && !paneOwnedSel
        ? symbolDrawings.find(d => d.id === selectedDrawingId)
        : null;
    const selectedToolbarPos = useMemo(() => {
        if (!selectedDrawing || selectedDrawing.points.length === 0)
            return null;
        const pts = drawingSrcPoints(selectedDrawing, chartData).map(p => ptToPx(p, viewX, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH));
        let minY = Infinity, sumX = 0;
        for (const p of pts) {
            if (p.y < minY)
                minY = p.y;
            sumX += p.x;
        }
        let cx = sumX / pts.length;
        const halfW = (LINE_TEXT_TOOLS.has(selectedDrawing.tool) || selectedDrawing.tool === 'brush' || isV2StrokeTool(selectedDrawing.tool) || v3BarStyleKind(selectedDrawing.tool) === 'line') ? 150 : 80;
        if (areaW >= halfW * 2) {
            cx = Math.max(halfW, Math.min(areaW - halfW, cx));
        }
        else {
            cx = areaW / 2;
        }
        let topY = minY - 38;
        if (topY < 4) {
            let maxY = -Infinity;
            for (const p of pts)
                if (p.y > maxY)
                    maxY = p.y;
            topY = Math.max(4, Math.min(mainH - 36, maxY + 8));
        }
        return { x: cx, y: topY };
    }, [selectedDrawing, view, chartData, areaW, PRICE_W, minPrice, maxPrice, mainH]);
    const m2On = useMobileV2Store(selectMobileV2On);
    const actionBarShown = !!selectedDrawing && (tvBar || !!selectedToolbarPos);
    useEffect(() => {
        if (!m2On || !actionBarShown)
            return;
        const root = document.documentElement;
        root.setAttribute(M2_DRAWING_SEL_ATTR, '');
        return () => root.removeAttribute(M2_DRAWING_SEL_ATTR);
    }, [m2On, actionBarShown]);
    const openSettingsForSelected = useCallback(() => {
        if (tvBar && selectedDrawing) {
            const bar = floatBoxRef.current?.querySelector<HTMLElement>('[data-drawing-action-bar]');
            const cvs = canvasRef.current;
            if (bar && cvs) {
                const b = bar.getBoundingClientRect(), c = cvs.getBoundingClientRect();
                const top = b.top - c.top;
                const below = top + b.height + 340 <= size.h;
                openPopoverFor(selectedDrawing, b.left - c.left, below ? top + b.height + 2 : Math.max(4, top - 340));
                return;
            }
        }
        if (!selectedDrawing || !selectedToolbarPos)
            return;
        const px = selectedToolbarPos.x;
        const py = selectedToolbarPos.y + 30;
        openPopoverFor(selectedDrawing, px, py);
    }, [selectedDrawing, selectedToolbarPos, openPopoverFor, tvBar, size.h]);
    return (<>
      <canvas ref={canvasRef} style={{
            position: 'absolute', top: 0, left: 0, display: 'block',
            cursor,
            pointerEvents: basePointerEvents,
            touchAction: 'none',
        }} onMouseDown={handleMouseDown} onMouseMove={(e) => { if (interRef.current.mode === 'idle')
        handleMouseMove(e); }} onMouseLeave={handleMouseLeave} onDoubleClick={handleDoubleClick} onContextMenu={handleContextMenu}/>

      
      <div ref={floatBoxRef} style={{ display: 'contents', pointerEvents: gestureActive ? 'none' : 'auto' }}>

      

      {fibPopover && fibDrawing && (fibDrawing.tool === 'fibonacci' || fibDrawing.tool === 'fib_extension' || fibDrawing.tool === 'fib_fan' || v3UsesFibSettings(fibDrawing.tool)) && (tvBar ? (<FibConfigPopover drawing={fibDrawing} x={Math.max(4, Math.min(fibPopover.px + 12, size.w - FIB_BOX_W_EDITABLE - 6))} y={Math.max(4, Math.min(fibPopover.py + 12, size.h - 360))} maxHeight={Math.max(240, size.h - Math.max(4, Math.min(fibPopover.py + 12, size.h - 360)) - 8)} editableLevels onChange={(updates) => updateDrawing(fibDrawing.id, updates)} onClose={() => setFibPopover(null)}/>) : (<FibConfigPopover drawing={fibDrawing} x={Math.min(fibPopover.px + 12, size.w - 280)} y={Math.min(fibPopover.py + 12, size.h - 360)} onChange={(updates) => updateDrawing(fibDrawing.id, updates)} onClose={() => setFibPopover(null)}/>))}

      {posPopover && posDrawing && (posDrawing.tool === 'long_position' || posDrawing.tool === 'short_position') && (<PositionConfigPopover drawing={posDrawing} x={Math.min(posPopover.px + 12, size.w - 260)} y={Math.max(4, Math.min(posPopover.py + 12, size.h - 300))} maxHeight={Math.max(240, size.h - Math.max(4, Math.min(posPopover.py + 12, size.h - 300)) - 8)} chartSymbol={activeSymbol} onChange={(updates) => updateDrawing(posDrawing.id, updates)} onClose={() => setPosPopover(null)}/>)}

      
      {vpPopover && (() => {
            const d = drawings.find(x => x.id === vpPopover.drawingId);
            if (!d || d.tool !== 'vp_fixed_range')
                return null;
            return (<VPConfigPopover drawing={d} x={Math.max(4, Math.min(vpPopover.px + 12, size.w - 260))} y={Math.max(4, Math.min(vpPopover.py + 12, size.h - 300))} maxHeight={Math.max(240, size.h - Math.max(4, Math.min(vpPopover.py + 12, size.h - 300)) - 8)} chartData={chartData} onChange={(updates) => updateDrawing(d.id, updates)} onClose={() => setVpPopover(null)}/>);
        })()}

      {genericPopover && (() => {
            const d = drawings.find(x => x.id === genericPopover.drawingId);
            if (!d)
                return null;
            return (<GenericConfigPopover key={d.tool === 'text' || isV3TextNoteTool(d.tool) ? d.id : undefined} drawing={d} x={Math.max(4, Math.min(genericPopover.px + 12, size.w - 290))} y={Math.max(4, Math.min(genericPopover.py + 12, size.h - 320))} maxHeight={Math.max(240, size.h - 24)} chartData={chartData} chartSymbol={activeSymbol} onChange={(updates) => updateDrawing(d.id, updates)} onClose={() => setGenericPopover(null)}/>);
        })()}

      
      {ctxMenu && (() => {
            const d = drawings.find(x => x.id === ctxMenu.drawingId);
            if (!d)
                return null;
            return (<DrawingContextMenu drawing={d} x={Math.max(4, Math.min(ctxMenu.px + 4, size.w - 200))} y={Math.max(4, Math.min(ctxMenu.py + 4, size.h - 300))} t={t} onClone={() => { cloneDrawing(d.id); setCtxMenu(null); }} onToggleLock={() => { toggleDrawingLock(d.id); setCtxMenu(null); }} onToggleVisibility={() => { toggleDrawingVisibility(d.id); setCtxMenu(null); }} onFront={() => { bringToFront(d.id); setCtxMenu(null); }} onBack={() => { sendToBack(d.id); setCtxMenu(null); }} onAlert={(OBJECT_ALERTS_ENABLED && isObjectAlertTool(d.tool))
                    ? undefined
                    : ALERTABLE_TOOLS.has(d.tool) ? () => { addAlertOnLine(d); setCtxMenu(null); } : undefined} objectAlert={(OBJECT_ALERTS_ENABLED && isObjectAlertTool(d.tool)) ? objectAlertMenu(d) : undefined} alertsUnavailable={alertsUnavailableFor(activeSymbol) ? t(ALERTS_INDEX_UNAVAILABLE_KEY) : undefined} onDelete={lockedNow(d) ? undefined : () => { deleteDrawing(d.id); setCtxMenu(null); }} deleteDisabledHint={tvRail && lockedNow(d) ? t('chart.drawing.unlockToDelete') : undefined} onClose={() => setCtxMenu(null)}/>);
        })()}

      
      {selectedDrawing && (tvBar || selectedToolbarPos) && (() => {
            const sd = selectedDrawing;
            const bar = drawingActionBarProps(sd, {
                tvBar,
                tvRail,
                locked: lockedNow(sd),
                unlockToDeleteText: t('chart.drawing.unlockToDelete'),
                alertsUnavailableText: alertsUnavailableFor(activeSymbol) ? t(ALERTS_INDEX_UNAVAILABLE_KEY) : undefined,
                update: updateDrawing,
                clone: cloneDrawing,
                toggleVisible: toggleDrawingVisibility,
                toggleLock: toggleDrawingLock,
                remove: deleteDrawing,
                runAlert: runBarAlert,
            });
            return tvBar
                ? <TvActionBarHost {...bar} onSettings={openSettingsForSelected} chartW={size.w} chartH={size.h} inert={!!draftDrawing} {...tvBarDefaultFor(sd)}/>
                : selectedToolbarPos && <DrawingActionToolbar x={selectedToolbarPos.x} y={selectedToolbarPos.y} {...bar} onSettings={openSettingsForSelected}/>;
        })()}
      </div>
    </>);
};
const QUICK_COLORS = ['#F0B90B', '#3FB950', '#F85149', '#388BFD', '#A371F7', '#8B949E'];
export const DrawingContextMenu: React.FC<{
    drawing: Drawing;
    x: number;
    y: number;
    t: ReturnType<typeof useTranslations>;
    onClone: () => void;
    onToggleLock: () => void;
    onToggleVisibility: () => void;
    onFront: () => void;
    onBack: () => void;
    onAlert?: () => void;
    objectAlert?: {
        onClick?: () => void;
        disabledReason?: string;
    };
    alertsUnavailable?: string;
    onDelete?: () => void;
    deleteDisabledHint?: string;
    onClose: () => void;
}> = ({ drawing, x, y, t, onClone, onToggleLock, onToggleVisibility, onFront, onBack, onAlert, objectAlert, alertsUnavailable, onDelete, deleteDisabledHint, onClose }) => {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            onClose(); };
        const onDown = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node))
                onClose();
        };
        window.addEventListener('keydown', onKey);
        window.addEventListener('mousedown', onDown);
        return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', onDown); };
    }, [onClose]);
    const items: Array<{
        key: string;
        label: string;
        onClick: () => void;
        danger?: boolean;
        disabled?: boolean;
        hint?: string;
    } | 'sep'> = [
        { key: 'clone', label: t('chart.drawing.menu.clone'), onClick: onClone },
        { key: 'lock', label: drawing.locked ? t('chart.drawing.menu.unlock') : t('chart.drawing.menu.lock'), onClick: onToggleLock },
        { key: 'hide', label: drawing.visible ? t('chart.drawing.menu.hide') : t('chart.drawing.menu.show'), onClick: onToggleVisibility },
        'sep',
        { key: 'front', label: t('chart.drawing.menu.front'), onClick: onFront },
        { key: 'back', label: t('chart.drawing.menu.back'), onClick: onBack },
        ...(onAlert ? ['sep' as const, { key: 'alert', label: t('chart.drawing.menu.alert'), onClick: onAlert, disabled: !!alertsUnavailable, hint: alertsUnavailable }] : []),
        ...(objectAlert ? ['sep' as const, {
                key: 'alertObject',
                label: t('chart.drawing.menu.alertObject'),
                onClick: objectAlert.onClick ?? (() => { }),
                disabled: !!alertsUnavailable || !objectAlert.onClick,
                hint: alertsUnavailable ?? objectAlert.disabledReason,
            }] : []),
        ...(onDelete ? ['sep' as const, { key: 'del', label: t('chart.drawing.menu.del'), onClick: onDelete, danger: true }] : []),
        ...(!onDelete && deleteDisabledHint ? ['sep' as const, { key: 'del', label: t('chart.drawing.menu.del'), onClick: () => { }, disabled: true, hint: deleteDisabledHint }] : []),
    ];
    return (<div ref={ref} role="menu" aria-label={t('chart.drawing.menu.menuAria')} style={{ position: 'absolute', left: x, top: y, zIndex: 40 }}>
      <GlassSurface strong style={{ padding: 4, minWidth: 180 }}>
        {items.map((it, i) => it === 'sep' ? (<div key={`sep-${i}`} style={{ height: 1, margin: '4px 8px', background: glass.border }}/>) : (<button key={it.key} role="menuitem" onClick={it.disabled ? undefined : it.onClick} disabled={it.disabled} aria-disabled={it.disabled || undefined} title={it.hint} className="nx-ctx-item" style={{
                display: 'block', width: '100%', textAlign: 'left',
                padding: '7px 12px', borderRadius: 8, border: 'none', background: 'transparent',
                fontSize: 12.5, fontWeight: 500, cursor: it.disabled ? 'default' : 'pointer',
                color: it.danger ? 'var(--nx-accent-red)' : it.disabled ? 'var(--nx-text-muted)' : 'var(--nx-text-primary)',
                transition: `background ${motion.durFast} ${motion.easeOut}`,
            }} onMouseEnter={(e) => { if (!it.disabled)
            e.currentTarget.style.background = 'var(--nx-bg-hover)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
              {it.label}
              {it.disabled && it.hint && (<span style={{ display: 'block', marginTop: 2, fontSize: 11, fontWeight: 400, color: 'var(--nx-text-muted)' }}>{it.hint}</span>)}
            </button>))}
      </GlassSurface>
      <style jsx>{`
        .nx-ctx-item:focus-visible { outline: 2px solid var(--nx-focus-ring); outline-offset: -2px; }
      `}</style>
    </div>);
};
export interface TvActionBarProps {
    layout: BarLayout;
    saved: BarPos | null;
    chartW: number;
    chartH: number;
    inert: boolean;
    onMove: (pos: BarPos | null) => void;
    top?: number;
}
const BAR_ITEM = 'data-bar-item';
type BarMenu = 'width' | 'style' | 'color' | 'more';
const BAR_NOTE_MS = 2600;
const SWATCH_COLS = 6;
const BAR_MENU_OWN_KEYS: ReadonlySet<string> = new Set(['Home', 'End']);
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
function measureBottomInset(el: HTMLElement): number {
    if (typeof window === 'undefined' || typeof document === 'undefined')
        return 0;
    const chart = el.offsetParent as HTMLElement | null;
    if (!chart)
        return 0;
    let probe = document.getElementById('nx-tvbar-bottom-probe');
    if (!probe) {
        probe = document.createElement('div');
        probe.id = 'nx-tvbar-bottom-probe';
        probe.setAttribute('aria-hidden', 'true');
        probe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;visibility:hidden;pointer-events:none;'
            + 'height:max(env(safe-area-inset-bottom, 0px), var(--nx-mtb-h, 0px));';
        document.body.appendChild(probe);
    }
    const covered = probe.getBoundingClientRect().height || 0;
    const box = chart.getBoundingClientRect();
    let inset = box.bottom - (window.innerHeight - covered);
    if (document.documentElement.getAttribute('data-nx-m2') === 'on')
        return Math.max(0, Math.round(inset));
    const pencil = chart.querySelector<HTMLElement>('[data-tour="draw"]');
    const p = pencil?.getBoundingClientRect();
    if (p && p.height > 0 && p.top > box.top + box.height / 2)
        inset = Math.max(inset, box.bottom - p.top);
    return Math.max(0, Math.round(inset));
}
const TV_BAR_CSS = '.nx-tvbar-grip{width:16px;height:26px}'
    + '@media (pointer: coarse){.nx-tvbar-grip{width:44px;height:44px}}'
    + '.nx-tvbar-grip:focus-visible,.nx-tvbar [data-bar-item]:focus-visible,.nx-tvbar [data-bar-menu] button:focus-visible'
    + '{outline:2px solid var(--nx-focus-ring);outline-offset:-2px}';
export interface ActionBarProps {
    isHidden: boolean;
    isLocked: boolean;
    hasSettings: boolean;
    isLineTool: boolean;
    showSwatches?: boolean;
    isVpTool?: boolean;
    vpParams?: VolumeProfileToolParams;
    onChangeVpParams?: (patch: Partial<VolumeProfileToolParams>) => void;
    color: string;
    lineWidth: number;
    lineStyle: DrawingStyle;
    onChangeColor: (c: string) => void;
    onChangeWidth: (w: number) => void;
    onChangeStyle: (s: DrawingStyle) => void;
    onSettings: () => void;
    onClone: () => void;
    onToggleVisible: () => void;
    onToggleLock: () => void;
    onDelete: () => void;
    selectionKey?: string;
    opacity?: number;
    onChangeOpacity?: (a: number) => void;
    alert?: {
        run: () => {
            ok: boolean;
            message: string;
        };
        disabledReason?: string;
    };
    toolDefault?: {
        has: boolean;
        onSave: () => boolean;
        onReset: () => void;
    };
    deleteBlockedHint?: string;
}
export interface DrawingBarContext {
    tvBar: boolean;
    tvRail: boolean;
    locked: boolean;
    unlockToDeleteText: string;
    alertsUnavailableText?: string;
    update: (id: string, updates: Partial<Drawing>) => void;
    clone: (id: string) => unknown;
    toggleVisible: (id: string) => void;
    toggleLock: (id: string) => void;
    remove: (id: string) => void;
    runAlert: (d: Drawing) => {
        ok: boolean;
        message: string;
    };
}
export function drawingActionBarProps(sd: Drawing, c: DrawingBarContext): Omit<ActionBarProps, 'onSettings'> {
    const fibColor = sd.tool === 'fibonacci' || sd.tool === 'fib_extension' || sd.tool === 'fib_fan' || v3UsesFibSettings(sd.tool);
    const bar: Omit<ActionBarProps, 'onSettings'> = {
        isHidden: !sd.visible,
        isLocked: !!sd.locked,
        hasSettings: true,
        isLineTool: c.tvBar
            ? tvBarStyleKind(sd.tool) === 'line'
            : LINE_TEXT_TOOLS.has(sd.tool) || sd.tool === 'brush' || isV2StrokeTool(sd.tool) || v3BarStyleKind(sd.tool) === 'line',
        showSwatches: c.tvBar
            ? tvBarStyleKind(sd.tool) === 'swatches'
            : sd.tool === 'fibonacci' || sd.tool === 'fib_extension' || sd.tool === 'vp_fixed_range'
                || sd.tool === 'fib_fan' || sd.tool === 'text' || v3BarStyleKind(sd.tool) === 'swatches',
        isVpTool: sd.tool === 'vp_fixed_range',
        vpParams: sd.vp ?? DEFAULT_VP_TOOL_PARAMS,
        onChangeVpParams: (patch) => c.update(sd.id, { vp: { ...(sd.vp ?? DEFAULT_VP_TOOL_PARAMS), ...patch } }),
        color: fibColor ? (sd.fibSingleColor ?? sd.color) : sd.color,
        lineWidth: sd.lineWidth,
        lineStyle: sd.style,
        onChangeColor: (col) => c.update(sd.id, fibColor ? { fibSingleColor: col } : { color: col }),
        onChangeWidth: (w) => c.update(sd.id, { lineWidth: w }),
        onChangeStyle: (s) => c.update(sd.id, { style: s }),
        onClone: () => { c.clone(sd.id); },
        onToggleVisible: () => c.toggleVisible(sd.id),
        onToggleLock: () => c.toggleLock(sd.id),
        onDelete: () => c.remove(sd.id),
        ...(c.tvRail && c.locked ? { deleteBlockedHint: c.unlockToDeleteText } : {}),
    };
    const tvExtras: Pick<ActionBarProps, 'selectionKey' | 'opacity' | 'onChangeOpacity' | 'alert'> = c.tvBar ? {
        selectionKey: sd.id,
        ...(tvBarHasOpacity(sd.tool) ? {
            opacity: isFreehandDrawingTool(sd.tool) ? brushOpacity(sd) : drawingOpacity(sd),
            onChangeOpacity: (a: number) => {
                const v = clampDrawingOpacity(a);
                c.update(sd.id, { opacity: v >= 1 ? undefined : v });
            },
        } : {}),
        ...(((OBJECT_ALERTS_ENABLED && isObjectAlertTool(sd.tool)) || ALERTABLE_TOOLS.has(sd.tool)) ? {
            alert: {
                run: () => c.runAlert(sd),
                disabledReason: c.alertsUnavailableText,
            },
        } : {}),
    } : {};
    return { ...bar, ...tvExtras };
}
export function tvBarDefaultFor(sd: Drawing): {
    defaultTool?: string;
    makeDefault: () => ToolDefault;
} {
    return {
        defaultTool: tvBarStyleKind(sd.tool) !== null ? toolDefaultKey(sd) : undefined,
        makeDefault: () => toolDefaultFromDrawing(sd),
    };
}
export interface TvActionBarPlace {
    saved: BarPos | null;
    onMove: (pos: BarPos | null) => void;
    top?: number;
}
export function TvActionBarHost({ chartW, chartH, inert, defaultTool, makeDefault, place, ...bar }: ActionBarProps & {
    chartW: number;
    chartH: number;
    inert: boolean;
    defaultTool?: string;
    makeDefault?: () => ToolDefault;
    place?: TvActionBarPlace;
}) {
    const isDesktop = useIsDesktop();
    const layout: BarLayout = isDesktop ? 'desktop' : 'mobile';
    const savedMain = useDrawingViewStore(isDesktop ? selectActionBarPosDesktop : selectActionBarPosMobile);
    const saved = place ? place.saved : savedMain;
    const setActionBarPos = useDrawingViewStore(s => s.setActionBarPos);
    const hasDefault = useDrawingViewStore(selectToolDefault(defaultTool ?? '')) !== null;
    const setToolDefault = useDrawingViewStore(s => s.setToolDefault);
    const toolDefault = defaultTool && makeDefault
        ? {
            has: hasDefault,
            onSave: () => {
                const clean = sanitizeToolDefault({ ...makeDefault(), savedAt: Date.now() });
                if (!clean)
                    return false;
                setToolDefault(defaultTool, clean);
                return true;
            },
            onReset: () => setToolDefault(defaultTool, null),
        }
        : undefined;
    return (<DrawingActionToolbar x={0} y={0} {...bar} toolDefault={toolDefault} tv={{
            layout, saved, chartW, chartH, inert,
            onMove: place ? place.onMove : (p) => setActionBarPos(layout, p),
            ...(place?.top !== undefined ? { top: place.top } : {}),
        }}/>);
}
export const DrawingActionToolbar: React.FC<ActionBarProps & {
    x: number;
    y: number;
    tv?: TvActionBarProps;
}> = ({ x, y, tv, isHidden, isLocked, hasSettings, isLineTool, showSwatches, isVpTool, vpParams, onChangeVpParams, color, lineWidth, lineStyle, onChangeColor, onChangeWidth, onChangeStyle, onSettings, onClone, onToggleVisible, onToggleLock, onDelete, selectionKey, opacity, onChangeOpacity, alert, toolDefault, deleteBlockedHint }) => {
    const { palette } = useChartTheme();
    const t = useTranslations('common');
    const [openMenu, setOpenMenu] = useState<BarMenu | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const widthBtnRef = useRef<HTMLButtonElement>(null);
    const styleBtnRef = useRef<HTMLButtonElement>(null);
    const colorBtnRef = useRef<HTMLButtonElement>(null);
    const moreBtnRef = useRef<HTMLButtonElement>(null);
    const widthWrapRef = useRef<HTMLDivElement>(null);
    const styleWrapRef = useRef<HTMLDivElement>(null);
    const colorWrapRef = useRef<HTMLDivElement>(null);
    const moreWrapRef = useRef<HTMLDivElement>(null);
    const [note, setNote] = useState<{
        text: string;
        ok: boolean;
    } | null>(null);
    const [measured, setMeasured] = useState<{
        w: number;
        h: number;
    } | null>(null);
    const [bottomInset, setBottomInset] = useState(0);
    const [dragging, setDragging] = useState(false);
    const [rove, setRove] = useState(0);
    const dragRef = useRef<{
        sx: number;
        sy: number;
        x0: number;
        y0: number;
        x: number;
        y: number;
        moved: boolean;
        raf: number;
    } | null>(null);
    const box: BarBox | null = tv && measured
        ? { w: tv.chartW, h: tv.chartH, barW: measured.w, barH: measured.h, bottomInset, ...(tv.top !== undefined ? { top: tv.top } : {}) }
        : null;
    const at: BarPos | null = tv && box ? resolveActionBarPos(tv.saved, tv.layout, box) : null;
    const pos: BarPos | null = dragging && dragRef.current ? { x: dragRef.current.x, y: dragRef.current.y } : at;
    const tvLayout = tv?.layout, tvW = tv?.chartW, tvH = tv?.chartH, tvSaved = !!tv?.saved;
    const hasAlert = !!(tv && alert), hasMore = !!(tv && toolDefault), deleteBlocked = !!(tv && deleteBlockedHint);
    useIsoLayoutEffect(() => {
        if (!tv)
            return;
        const el = rootRef.current;
        if (!el)
            return;
        const r = el.getBoundingClientRect();
        const w = Math.round(r.width), h = Math.round(r.height);
        setMeasured((cur) => (cur && cur.w === w && cur.h === h ? cur : { w, h }));
        const inset = tv.layout === 'mobile' ? measureBottomInset(el) : 0;
        setBottomInset((cur) => (cur === inset ? cur : inset));
        const items = Array.from(el.querySelectorAll<HTMLElement>(`[${BAR_ITEM}]`));
        const cur = Math.min(Math.max(0, rove), items.length - 1);
        items.forEach((it, i) => { it.tabIndex = i === cur ? 0 : -1; });
    }, [tvLayout, tvW, tvH, tvSaved, isLineTool, showSwatches, isVpTool, isHidden, isLocked, rove, measured, hasAlert, hasMore, deleteBlocked]);
    useEffect(() => {
        if (tvLayout !== 'mobile' || typeof window === 'undefined')
            return;
        const remeasure = () => {
            const el = rootRef.current;
            if (!el)
                return;
            const inset = measureBottomInset(el);
            setBottomInset((cur) => (cur === inset ? cur : inset));
        };
        window.addEventListener('resize', remeasure);
        window.visualViewport?.addEventListener('resize', remeasure);
        return () => {
            window.removeEventListener('resize', remeasure);
            window.visualViewport?.removeEventListener('resize', remeasure);
        };
    }, [tvLayout]);
    const tvOn = !!tv;
    useEffect(() => {
        if (!tvOn || !openMenu)
            return;
        const menu = rootRef.current?.querySelector<HTMLElement>('[data-bar-menu]');
        const target = menu?.querySelector<HTMLElement>('[aria-checked="true"], [aria-pressed="true"]') ?? menu?.querySelector<HTMLElement>('button');
        target?.focus({ preventScroll: true });
    }, [tvOn, openMenu]);
    const menuWrap = { width: widthWrapRef, style: styleWrapRef, color: colorWrapRef, more: moreWrapRef };
    const menuTrigger = { width: widthBtnRef, style: styleBtnRef, color: colorBtnRef, more: moreBtnRef };
    const discardEditsRef = useRef(false);
    useDropdownDismiss({
        active: tvOn && openMenu !== null,
        wrapRef: menuWrap[openMenu ?? 'width'],
        ownKeys: BAR_MENU_OWN_KEYS,
        onDismiss: (reason) => {
            const m = openMenu ?? 'width';
            const ae = typeof document !== 'undefined' ? document.activeElement : null;
            const inside = ae instanceof HTMLElement && !!menuWrap[m].current?.contains(ae);
            if (reason === 'key') {
                if (inside) {
                    discardEditsRef.current = true;
                    try {
                        menuTrigger[m].current?.focus({ preventScroll: true });
                    }
                    finally {
                        discardEditsRef.current = false;
                    }
                }
            }
            else if (inside) {
                ae.blur();
            }
            setOpenMenu(null);
        },
    });
    const lastInputPointerRef = useRef(false);
    const closeMenuTo = (m: BarMenu) => {
        setOpenMenu(null);
        if (tvOn && !lastInputPointerRef.current)
            menuTrigger[m].current?.focus({ preventScroll: true });
    };
    useEffect(() => {
        if (!tvOn)
            return;
        setOpenMenu(null);
        setNote(null);
    }, [tvOn, selectionKey]);
    useEffect(() => {
        if (!note)
            return;
        const h = setTimeout(() => setNote(null), BAR_NOTE_MS);
        return () => clearTimeout(h);
    }, [note]);
    useEffect(() => () => {
        const d = dragRef.current;
        if (d?.raf)
            cancelAnimationFrame(d.raf);
        dragRef.current = null;
    }, []);
    const onGripDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!tv || !at)
            return;
        if (e.pointerType === 'mouse' && e.button !== 0)
            return;
        e.preventDefault();
        e.stopPropagation();
        dragRef.current = { sx: e.clientX, sy: e.clientY, x0: at.x, y0: at.y, x: at.x, y: at.y, moved: false, raf: 0 };
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        }
        catch { }
        setDragging(true);
    };
    const onGripMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        if (!d || !box)
            return;
        const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2)
            d.moved = true;
        const c = clampActionBarPos({ x: d.x0 + dx, y: d.y0 + dy }, box);
        d.x = c.x;
        d.y = c.y;
        if (!d.raf) {
            d.raf = requestAnimationFrame(() => {
                d.raf = 0;
                const el = rootRef.current;
                if (el) {
                    el.style.left = `${d.x}px`;
                    el.style.top = `${d.y}px`;
                }
            });
        }
    };
    const endGrip = (e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        if (!d)
            return;
        dragRef.current = null;
        if (d.raf)
            cancelAnimationFrame(d.raf);
        try {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
        catch { }
        setDragging(false);
        if (d.moved && tv)
            tv.onMove({ x: d.x, y: d.y });
    };
    const onGripKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (!tv || !at || !box)
            return;
        const next = nudgeActionBarPos(at, e.key, box);
        if (next) {
            e.preventDefault();
            e.stopPropagation();
            tv.onMove(next);
        }
        else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.blur();
        }
        else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
        }
    };
    const onBarKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (!tv)
            return;
        const el = e.target as HTMLElement;
        if (el.closest('[data-bar-grip]') || el.closest('[data-bar-menu]') || el.tagName === 'INPUT')
            return;
        const root = rootRef.current;
        if (!root)
            return;
        const items = Array.from(root.querySelectorAll<HTMLElement>(`[${BAR_ITEM}]`));
        const idx = items.indexOf(el.closest(`[${BAR_ITEM}]`) as HTMLElement);
        const next = actionBarKeyTarget(e.key, idx, items.length);
        if (next !== null) {
            e.preventDefault();
            e.stopPropagation();
            items[next]?.focus();
            setRove(next);
            return;
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (openMenu)
                setOpenMenu(null);
            else
                el.blur();
        }
    };
    const onBarFocus = (e: React.FocusEvent<HTMLDivElement>) => {
        if (!tv)
            return;
        const root = rootRef.current;
        const item = (e.target as HTMLElement).closest?.(`[${BAR_ITEM}]`) as HTMLElement | null;
        if (!root || !item)
            return;
        const idx = Array.from(root.querySelectorAll(`[${BAR_ITEM}]`)).indexOf(item);
        if (idx >= 0 && idx !== rove)
            setRove(idx);
    };
    const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, which: 'width' | 'style' | 'more') => {
        const opts = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button'));
        const next = actionBarMenuKeyTarget(e.key, opts.indexOf(e.target as HTMLElement), opts.length);
        if (next !== null) {
            e.preventDefault();
            e.stopPropagation();
            opts[next]?.focus();
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            setOpenMenu(null);
            menuTrigger[which].current?.focus({ preventScroll: true });
            return;
        }
        if (e.key === 'Tab')
            setOpenMenu(null);
    };
    const onColorMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        const el = e.target as HTMLElement;
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            setOpenMenu(null);
            discardEditsRef.current = true;
            try {
                colorBtnRef.current?.focus({ preventScroll: true });
            }
            finally {
                discardEditsRef.current = false;
            }
            return;
        }
        if (el.tagName === 'INPUT') {
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key))
                e.stopPropagation();
            return;
        }
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key))
            return;
        e.stopPropagation();
        const swatches = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-bar-swatch]'));
        const idx = swatches.indexOf(el);
        if (idx < 0)
            return;
        const step = e.key === 'ArrowUp' ? -SWATCH_COLS : e.key === 'ArrowDown' ? SWATCH_COLS : 0;
        const target = step !== 0
            ? Math.min(swatches.length - 1, Math.max(0, idx + step))
            : actionBarKeyTarget(e.key, idx, swatches.length);
        e.preventDefault();
        if (target !== null && target !== undefined)
            swatches[target]?.focus();
    };
    const toggleMenu = (m: BarMenu) => setOpenMenu((cur) => (cur === m ? null : m));
    const menuUp = !!(tv && pos && pos.y + (measured?.h ?? 0) / 2 > tv.chartH / 2);
    const panelPlace: React.CSSProperties = menuUp ? { top: 'auto', bottom: 30 } : {};
    const item = (label?: string, extra?: Record<string, unknown>): Record<string, unknown> => (tv ? { [BAR_ITEM]: '', ...(label ? { 'aria-label': label } : {}), ...extra } : {});
    const btnStyle: React.CSSProperties = {
        width: 26, height: 26, padding: 0,
        background: 'transparent', border: 'none',
        color: palette.textMenu, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: 4,
    };
    const sep: React.CSSProperties = { width: 1, height: 16, background: 'var(--nx-border)', margin: '0 1px' };
    const menuPanelStyle: React.CSSProperties = {
        position: 'absolute', top: 30, zIndex: 160,
        display: 'flex', flexDirection: 'column', gap: 2,
        background: glass.bgStrong,
        border: `1px solid ${glass.border}`,
        borderRadius: 8,
        boxShadow: glass.shadow,
        backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
        WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
        padding: 4,
    };
    const menuRowStyle = (active: boolean): React.CSSProperties => ({
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '4px 8px', borderRadius: 4, cursor: 'pointer',
        background: active ? palette.blueActiveBg : 'transparent',
        border: 'none', color: active ? 'var(--nx-accent-blue)' : palette.textMenu,
    });
    const STYLE_OPTS: {
        value: DrawingStyle;
        dash: string;
        label: string;
    }[] = [
        { value: 'solid', dash: '', label: t('chart.drawing.styleSolid') },
        { value: 'dashed', dash: '6,4', label: t('chart.drawing.styleDashed') },
        { value: 'dotted', dash: '2,3', label: t('chart.drawing.styleDotted') },
    ];
    return (<div onMouseDown={(e) => {
            e.stopPropagation();
            if (!(e.target as HTMLElement).closest?.('input, select, textarea'))
                e.preventDefault();
        }} onTouchStart={(e) => e.stopPropagation()} ref={rootRef} {...(tv ? {
        role: 'toolbar',
        'aria-label': t('chart.drawing.actionBar.toolbar'),
        'aria-orientation': 'horizontal' as const,
        'data-drawing-action-bar': '',
        [UI_ATTR]: 'draw.actionBar',
        'data-hotkey-scope': 'menu',
        className: 'nx-tvbar',
        onKeyDown: onBarKeyDown,
        onFocus: onBarFocus,
        onPointerDownCapture: () => { lastInputPointerRef.current = true; },
        onKeyDownCapture: () => { lastInputPointerRef.current = false; },
    } : {})} style={tv ? {
            position: 'absolute',
            left: pos?.x ?? 0,
            top: pos?.y ?? 0,
            visibility: pos ? 'visible' : 'hidden',
            zIndex: 150,
            display: 'flex',
            flexWrap: 'wrap',
            width: 'max-content',
            maxWidth: Math.max(0, tv.chartW - 2 * ACTION_BAR_EDGE),
            alignItems: 'center',
            background: glass.bgStrong,
            border: `1px solid ${glass.border}`,
            borderRadius: 8,
            padding: '2px 4px',
            boxShadow: glass.shadow,
            backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            pointerEvents: tv.inert ? 'none' : 'inherit',
            opacity: tv.inert ? 0.5 : 1,
            transition: `opacity ${motion.durFast} ${motion.easeOut}`,
            userSelect: 'none',
            fontFamily: 'inherit',
        } : {
            position: 'absolute',
            left: x,
            transform: 'translateX(-50%)',
            top: y,
            zIndex: 150,
            display: 'flex',
            alignItems: 'center',
            background: glass.bgStrong,
            border: `1px solid ${glass.border}`,
            borderRadius: 8,
            padding: '2px 4px',
            boxShadow: glass.shadow,
            backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            pointerEvents: 'inherit',
            userSelect: 'none',
            fontFamily: 'inherit',
        }}>
      
      {tv && (<>
          <div role="button" tabIndex={0} data-bar-grip="" className="nx-tvbar-grip" aria-label={t('chart.drawing.actionBar.move')} title={t('chart.drawing.actionBar.moveHint')} onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={endGrip} onPointerCancel={endGrip} onDoubleClick={() => tv.onMove(null)} onKeyDown={onGripKey} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                color: palette.textMenu, cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', borderRadius: 4,
            }}>
            <GripVertical size={13} aria-hidden/>
          </div>
          {tv.saved && (<button type="button" {...item(t('chart.drawing.actionBar.reset'))} title={t('chart.drawing.actionBar.reset')} onClick={() => tv.onMove(null)} style={btnStyle}>
              <RotateCcw size={13} aria-hidden/>
            </button>)}
          <span style={sep}/>
        </>)}
      
      {tv && (isLineTool || showSwatches) && (<div ref={colorWrapRef} style={{ position: 'relative' }}>
          <button type="button" ref={colorBtnRef} title={t('chart.drawing.actionBar.color')} {...item(t('chart.drawing.actionBar.color'), { 'aria-haspopup': 'dialog', 'aria-expanded': openMenu === 'color' })} onClick={() => toggleMenu('color')} style={btnStyle}>
            <span aria-hidden data-bar-color-chip="" style={{
                width: 14, height: 14, borderRadius: '50%', display: 'block',
                background: color, opacity: opacity ?? 1,
                boxShadow: `0 0 0 1px ${glass.border}`,
            }}/>
          </button>
          {openMenu === 'color' && (<BarColorMenu color={color} opacity={opacity} onChangeColor={onChangeColor} onChangeOpacity={onChangeOpacity} onKeyDown={onColorMenuKeyDown} discardRef={discardEditsRef} style={{ ...menuPanelStyle, ...panelPlace, left: -4, width: 196, gap: 8, padding: 8 }}/>)}
        </div>)}
      
      {!tv && (isLineTool || showSwatches) && (<div style={{ display: 'flex', alignItems: 'center', gap: 3, padding: '0 3px' }}>
          {QUICK_COLORS.map(c => {
                const active = c.toLowerCase() === color.toLowerCase();
                return (<button key={c} title={t('chart.drawing.quickColor')} aria-label={`${t('chart.drawing.quickColor')} ${c}`} {...item(undefined, { 'aria-pressed': active })} onClick={() => onChangeColor(c)} style={{
                        width: 14, height: 14, padding: 0, borderRadius: '50%',
                        background: c, cursor: 'pointer',
                        border: active ? `2px solid ${palette.textMenu}` : `1px solid ${glass.border}`,
                        transform: active ? 'scale(1.15)' : 'scale(1)',
                        transition: `transform ${motion.durFast} ${motion.easeOut}`,
                    }}/>);
            })}
        </div>)}
      {(isLineTool || showSwatches) && <span style={sep}/>}
      
      {isVpTool && vpParams && onChangeVpParams && (<>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 4px' }}>
            <span style={{ fontSize: 10, color: palette.textMenu, opacity: 0.7 }}>◧</span>
            <input type="range" min={5} max={100} step={5} value={Math.round((vpParams.opacity ?? 0.55) * 100)} onChange={(e) => onChangeVpParams({ opacity: (parseInt(e.target.value) || 55) / 100 })} title={t('chart.vp.opacity')} aria-label={t('chart.vp.opacity')} style={{ width: 52 }}/>
          </div>
          <span style={sep}/>
          <button title={t('chart.vp.composition')} {...item(t('chart.vp.composition'))} onClick={() => onChangeVpParams({ composition: vpParams.composition === 'up_down' ? 'total' : 'up_down' })} style={{ ...btnStyle, width: 36, fontSize: 10, fontWeight: 700,
                color: vpParams.composition === 'up_down' ? 'var(--nx-accent-blue)' : palette.textMenu }}>{vpParams.composition === 'up_down' ? 'U/D' : 'Σ'}</button>
          <span style={sep}/>
          <button title={t('chart.vp.placement')} {...item(t('chart.vp.placement'))} onClick={() => onChangeVpParams({ placement: vpParams.placement === 'left' ? 'right' : 'left' })} style={{ ...btnStyle, width: 26, fontSize: 11, fontWeight: 700 }}>{vpParams.placement === 'left' ? 'L' : 'R'}</button>
          <span style={sep}/>
        </>)}
      {isLineTool && (<>

          
          <div ref={widthWrapRef} style={{ position: 'relative' }}>
            <button title={t('chart.drawing.width')} ref={widthBtnRef} {...item(t('chart.drawing.width'), { 'aria-haspopup': 'menu', 'aria-expanded': openMenu === 'width' })} onClick={() => setOpenMenu(m => m === 'width' ? null : 'width')} style={{ ...btnStyle, color: openMenu === 'width' ? 'var(--nx-accent-blue)' : palette.textMenu }}>
              <svg width={16} height={14} viewBox="0 0 16 14">
                <line x1="1" y1="3" x2="15" y2="3" stroke="currentColor" strokeWidth="1"/>
                <line x1="1" y1="7" x2="15" y2="7" stroke="currentColor" strokeWidth="2"/>
                <line x1="1" y1="11.5" x2="15" y2="11.5" stroke="currentColor" strokeWidth="3"/>
              </svg>
            </button>
            {openMenu === 'width' && (<div style={{ ...menuPanelStyle, ...panelPlace, left: -20, width: 76 }} {...(tv ? { role: 'menu', 'aria-label': t('chart.drawing.width'), 'data-bar-menu': '', 'data-hotkey-scope': 'menu', onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => onMenuKeyDown(e, 'width') } : {})}>
                {[1, 2, 3, 4].map(w => (<button key={w} {...(tv ? { role: 'menuitemradio', 'aria-checked': lineWidth === w, tabIndex: -1 } : {})} onClick={() => { onChangeWidth(w); closeMenuTo('width'); }} style={menuRowStyle(lineWidth === w)}>
                    <svg width={32} height={8} viewBox="0 0 32 8">
                      <line x1="1" y1="4" x2="31" y2="4" stroke="currentColor" strokeWidth={w} strokeLinecap="round"/>
                    </svg>
                    <span style={{ fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>{w}</span>
                  </button>))}
              </div>)}
          </div>

          
          <div ref={styleWrapRef} style={{ position: 'relative' }}>
            <button title={t('chart.drawing.style')} ref={styleBtnRef} {...item(t('chart.drawing.style'), { 'aria-haspopup': 'menu', 'aria-expanded': openMenu === 'style' })} onClick={() => setOpenMenu(m => m === 'style' ? null : 'style')} style={{ ...btnStyle, color: openMenu === 'style' ? 'var(--nx-accent-blue)' : palette.textMenu }}>
              <svg width={16} height={14} viewBox="0 0 16 14">
                <line x1="1" y1="3" x2="15" y2="3" stroke="currentColor" strokeWidth="1.5"/>
                <line x1="1" y1="7" x2="15" y2="7" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4,2.5"/>
                <line x1="1" y1="11" x2="15" y2="11" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1.5,2.5"/>
              </svg>
            </button>
            {openMenu === 'style' && (<div style={{ ...menuPanelStyle, ...panelPlace, left: -34, width: 104 }} {...(tv ? { role: 'menu', 'aria-label': t('chart.drawing.style'), 'data-bar-menu': '', 'data-hotkey-scope': 'menu', onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => onMenuKeyDown(e, 'style') } : {})}>
                {STYLE_OPTS.map(s => (<button key={s.value} {...(tv ? { role: 'menuitemradio', 'aria-checked': lineStyle === s.value, tabIndex: -1 } : {})} onClick={() => { onChangeStyle(s.value); closeMenuTo('style'); }} style={menuRowStyle(lineStyle === s.value)}>
                    <svg width={28} height={6} viewBox="0 0 28 6">
                      <line x1="2" y1="3" x2="26" y2="3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeDasharray={s.dash}/>
                    </svg>
                    <span style={{ fontSize: 10 }}>{s.label}</span>
                  </button>))}
              </div>)}
          </div>

          <span style={sep}/>
        </>)}

      
      {tv && alert && (<>
          <button type="button" title={alert.disabledReason ?? t('chart.drawing.actionBar.alert')} {...item(t('chart.drawing.actionBar.alert'), alert.disabledReason ? { 'aria-disabled': true } : undefined)} onClick={() => {
                if (alert.disabledReason) {
                    setNote({ text: alert.disabledReason, ok: false });
                    return;
                }
                const r = alert.run();
                setNote({ text: r.message, ok: r.ok });
            }} style={{ ...btnStyle, opacity: alert.disabledReason ? 0.4 : 1, cursor: alert.disabledReason ? 'default' : 'pointer' }}>
            <Bell size={14} strokeWidth={1.8} aria-hidden/>
          </button>
          <span style={sep}/>
        </>)}

      
      <button title={t('chart.drawing.settings')} {...item(t('chart.drawing.settings'))} onClick={onSettings} disabled={!hasSettings} style={{ ...btnStyle, opacity: hasSettings ? 1 : 0.4, cursor: hasSettings ? 'pointer' : 'default' }}>
        <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3"/>
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/>
        </svg>
      </button>

      <span style={sep}/>

      
      <button title={t('chart.drawing.clone')} {...item(t('chart.drawing.clone'))} onClick={onClone} style={btnStyle}>
        <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
          <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>
        </svg>
      </button>

      <span style={sep}/>

      
      <button title={isHidden ? t('chart.drawing.show') : t('chart.drawing.hide')} {...item(isHidden ? t('chart.drawing.show') : t('chart.drawing.hide'))} onClick={onToggleVisible} style={btnStyle}>
        {isHidden ? (<svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/>
            <line x1="1" y1="1" x2="23" y2="23"/>
          </svg>) : (<svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
            <circle cx="12" cy="12" r="3"/>
          </svg>)}
      </button>

      <span style={sep}/>

      
      <button title={isLocked ? t('chart.drawing.unlock') : t('chart.drawing.lock')} {...item(isLocked ? t('chart.drawing.unlock') : t('chart.drawing.lock'))} onClick={onToggleLock} style={{ ...btnStyle, color: isLocked ? palette.chromeGold : palette.textMenu }}>
        {isLocked ? (<svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0110 0v4"/>
          </svg>) : (<svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 019.9-1"/>
          </svg>)}
      </button>

      <span style={sep}/>

      
      {deleteBlockedHint ? (<button type="button" title={deleteBlockedHint} aria-disabled aria-label={t('chart.drawing.delete')} data-delete-locked="" {...item(t('chart.drawing.delete'), { 'aria-disabled': true })} onClick={() => { if (tv)
            setNote({ text: deleteBlockedHint, ok: false }); }} style={{ ...btnStyle, color: 'var(--nx-accent-red)', opacity: 0.35, cursor: 'not-allowed' }}>
          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
          </svg>
        </button>) : (<button title={t('chart.drawing.delete')} {...item(t('chart.drawing.delete'))} onClick={onDelete} style={{ ...btnStyle, color: 'var(--nx-accent-red)' }}>
        <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
        </svg>
      </button>)}
      
      {tv && toolDefault && (<>
          <span style={sep}/>
          <div ref={moreWrapRef} style={{ position: 'relative' }}>
            <button type="button" ref={moreBtnRef} title={t('chart.drawing.actionBar.more')} {...item(t('chart.drawing.actionBar.more'), { 'aria-haspopup': 'menu', 'aria-expanded': openMenu === 'more' })} onClick={() => toggleMenu('more')} style={{ ...btnStyle, color: openMenu === 'more' ? 'var(--nx-accent-blue)' : palette.textMenu }}>
              <MoreHorizontal size={15} strokeWidth={1.8} aria-hidden/>
            </button>
            {openMenu === 'more' && (<BarMoreMenu hasDefault={toolDefault.has} onSave={() => {
                    const ok = toolDefault.onSave();
                    closeMenuTo('more');
                    setNote({ text: t(ok ? 'chart.drawing.actionBar.defaultSaved' : 'chart.drawing.actionBar.defaultFailed'), ok });
                }} onReset={() => {
                    toolDefault.onReset();
                    closeMenuTo('more');
                    setNote({ text: t('chart.drawing.actionBar.defaultReset'), ok: true });
                }} onKeyDown={(e) => onMenuKeyDown(e, 'more')} rowStyle={{ ...menuRowStyle(false), fontSize: 12, whiteSpace: 'nowrap' }} style={{ ...menuPanelStyle, ...panelPlace, left: 'auto', right: -4, width: 'max-content', minWidth: 200 }}/>)}
          </div>
        </>)}
      
      {tv && (<div role="status" aria-live="polite" data-bar-note="" style={note ? {
                position: 'absolute', left: '50%', transform: 'translateX(-50%)',
                ...(menuUp ? { bottom: 'calc(100% + 6px)' } : { top: 'calc(100% + 6px)' }),
                zIndex: 161, whiteSpace: 'nowrap', pointerEvents: 'none',
                maxWidth: Math.max(0, tv.chartW - 16), overflow: 'hidden', textOverflow: 'ellipsis',
                padding: '4px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: 500,
                background: cssVars.surfaceEl, border: `1px solid ${glass.border}`, boxShadow: glass.shadow,
                color: note.ok ? 'var(--nx-text-primary)' : 'var(--nx-accent-red)',
            } : { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', pointerEvents: 'none' }}>
          {note?.text ?? ''}
        </div>)}
      {tv && <style>{TV_BAR_CSS}</style>}
    </div>);
};
export function BarMoreMenu({ hasDefault, onSave, onReset, onKeyDown, rowStyle, style }: {
    hasDefault: boolean;
    onSave: () => void;
    onReset: () => void;
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
    rowStyle: React.CSSProperties;
    style: React.CSSProperties;
}) {
    const t = useTranslations('common');
    return (<div role="menu" aria-label={t('chart.drawing.actionBar.more')} data-bar-menu="" data-hotkey-scope="menu" onKeyDown={onKeyDown} style={style}>
      <button type="button" role="menuitem" tabIndex={-1} onClick={onSave} style={rowStyle}>
        {t('chart.drawing.actionBar.saveDefault')}
      </button>
      {hasDefault && (<button type="button" role="menuitem" tabIndex={-1} onClick={onReset} style={rowStyle}>
          {t('chart.drawing.actionBar.resetDefault')}
        </button>)}
    </div>);
}
export function BarColorMenu({ color, opacity, onChangeColor, onChangeOpacity, onKeyDown, style, discardRef }: {
    color: string;
    opacity?: number;
    onChangeColor: (c: string) => void;
    onChangeOpacity?: (a: number) => void;
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
    style: React.CSSProperties;
    discardRef?: React.MutableRefObject<boolean>;
}) {
    const { palette } = useChartTheme();
    const t = useTranslations('common');
    const shownHex = parseHexColor(color) ?? '';
    const [hex, setHex] = useState(shownHex);
    const [dirty, setDirty] = useState(false);
    useEffect(() => { setHex(shownHex); setDirty(false); }, [shownHex]);
    const hexOk = !dirty || parseHexColor(hex) !== null;
    const commitHex = () => {
        if (!dirty)
            return;
        setDirty(false);
        const c = discardRef?.current ? null : parseHexColor(hex);
        if (c && !sameColor(c, color))
            onChangeColor(c);
        else
            setHex(shownHex);
    };
    const anyPressed = TV_BAR_SWATCHES.some((c) => sameColor(c, color));
    const pct = Math.round((opacity ?? 1) * 100);
    const label: React.CSSProperties = { fontSize: 11, color: 'var(--nx-text-secondary)', whiteSpace: 'nowrap' };
    const hexErrId = 'nx-tvbar-hex-error';
    return (<div role="dialog" aria-label={t('chart.drawing.actionBar.color')} data-bar-menu="" data-hotkey-scope="menu" onKeyDown={onKeyDown} style={style}>
      
      <div role="group" aria-label={t('chart.drawing.actionBar.palette')} style={{ display: 'grid', gridTemplateColumns: `repeat(${SWATCH_COLS}, 22px)`, gap: 6, justifyContent: 'space-between' }}>
        {TV_BAR_SWATCHES.map((c, i) => {
            const active = sameColor(c, color);
            return (<button key={c} type="button" aria-pressed={active} aria-label={`${t('chart.drawing.quickColor')} ${c}`} title={c} data-bar-swatch="" tabIndex={active || (!anyPressed && i === 0) ? 0 : -1} onClick={() => onChangeColor(c)} style={{
                    width: 22, height: 22, padding: 0, borderRadius: '50%', background: c, cursor: 'pointer',
                    border: active ? `2px solid ${palette.textMenu}` : `1px solid ${glass.border}`,
                    boxShadow: active ? `0 0 0 2px ${cssVars.surfaceEl}` : 'none',
                }}/>);
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={label}>{t('chart.drawing.actionBar.colorCustom')}</span>
        <input type="color" value={hexForColorInput(color)} onChange={(e) => { const c = parseHexColor(e.target.value); if (c)
        onChangeColor(c); }} aria-label={t('chart.drawing.actionBar.colorCustom')} style={{ width: 24, height: 22, padding: 0, border: `1px solid ${glass.border}`, borderRadius: 4, background: 'transparent', cursor: 'pointer', flexShrink: 0 }}/>
        <input type="text" value={hex} maxLength={7} spellCheck={false} autoComplete="off" placeholder="#RRGGBB" aria-label={t('chart.drawing.actionBar.colorHex')} aria-invalid={!hexOk || undefined} aria-describedby={hexOk ? undefined : hexErrId} onChange={(e) => { setDirty(true); setHex(e.target.value); }} onBlur={commitHex} onKeyDown={(e) => { if (e.key === 'Enter') {
        e.preventDefault();
        commitHex();
    } }} style={{
            flex: 1, minWidth: 0, padding: '3px 6px', fontSize: 11, fontFamily: 'inherit', fontVariantNumeric: 'tabular-nums',
            background: 'var(--nx-bg-primary)', color: 'var(--nx-text-primary)', borderRadius: 4,
            border: `1px solid ${hexOk ? 'var(--nx-border)' : 'var(--nx-accent-red)'}`,
        }}/>
      </div>
      {!hexOk && (<div id={hexErrId} style={{ fontSize: 10.5, color: 'var(--nx-accent-red)' }}>{t('chart.drawing.actionBar.colorHexInvalid')}</div>)}
      {onChangeOpacity && (<div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={label}>{t('chart.drawing.actionBar.opacity')}</span>
          <input type="range" min={Math.round(DRAWING_OPACITY_MIN * 100)} max={100} step={5} value={pct} onChange={(e) => onChangeOpacity(clampDrawingOpacity((parseInt(e.target.value, 10) || 100) / 100))} aria-label={t('chart.drawing.actionBar.opacity')} aria-valuetext={`${pct}%`} style={{ flex: 1, minWidth: 0 }}/>
          <span style={{ width: 32, textAlign: 'right', fontSize: 10.5, color: 'var(--nx-text-muted)', fontVariantNumeric: 'tabular-nums' }}>{pct}%</span>
        </div>)}
    </div>);
}
const DRAWING_POPOVER_SURFACE: React.CSSProperties = {
    outline: 'none',
};
const DRAWING_POPOVER_SELECTOR = '[data-hotkey-scope="menu"]';
function focusPopoverOf(el: HTMLElement): void {
    const win = el.closest<HTMLElement>(DRAWING_POPOVER_SELECTOR);
    if (win)
        win.focus({ preventScroll: true });
    else
        el.blur();
}
const FIB_LEVEL_ERROR_ID = 'nx-fib-level-error';
const FIB_BOX_W_EDITABLE = 296;
const FibLevelValueField: React.FC<{
    value: number;
    label: string;
    onCommit: (v: number) => void;
    onValidity: (ok: boolean) => void;
}> = ({ value, label, onCommit, onValidity }) => {
    const shown = formatFibLevelValue(value);
    const [txt, setTxt] = useState(shown);
    const [dirty, setDirty] = useState(false);
    useEffect(() => { setTxt(shown); setDirty(false); }, [shown]);
    const ok = !dirty || parseFibLevelValue(txt) !== null;
    const validityRef = useRef(onValidity);
    validityRef.current = onValidity;
    useEffect(() => { validityRef.current(ok); }, [ok]);
    useEffect(() => () => validityRef.current(true), []);
    const commit = () => {
        const edit = fibLevelEdit(txt, dirty, value);
        setDirty(false);
        if (edit.kind === 'commit')
            onCommit(edit.value);
        else if (edit.kind === 'reset')
            setTxt(shown);
    };
    return (<input type="text" inputMode="text" autoComplete="off" spellCheck={false} data-fib-value="" value={txt} aria-label={label} aria-invalid={!ok || undefined} aria-describedby={ok ? undefined : FIB_LEVEL_ERROR_ID} onChange={(e) => { setDirty(true); setTxt(e.target.value); }} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') {
        e.preventDefault();
        focusPopoverOf(e.currentTarget);
    } }} style={{
            width: 58, flexShrink: 0, padding: '3px 5px', fontSize: 11, fontFamily: 'inherit',
            fontVariantNumeric: 'tabular-nums', textAlign: 'right',
            background: 'var(--nx-bg-primary)', color: 'var(--nx-text-primary)', borderRadius: 4,
            border: `1px solid ${ok ? 'var(--nx-border)' : 'var(--nx-accent-red)'}`,
        }}/>);
};
export const FibConfigPopover: React.FC<{
    drawing: Drawing;
    x: number;
    y: number;
    onChange: (updates: Partial<Drawing>) => void;
    onClose: () => void;
    editableLevels?: boolean;
    maxHeight?: number;
}> = ({ drawing, x, y, onChange, onClose, editableLevels = false, maxHeight }) => {
    const t = useTranslations('common');
    const isFan = drawing.tool === 'fib_fan' || v3UsesFibSettings(drawing.tool);
    const defaultLevels = drawing.tool === 'fib_extension' ? DEFAULT_FIB_EXT_LEVELS
        : drawing.tool === 'fib_fan' ? DEFAULT_FIB_FAN_LEVELS
            : v3FibDefaults(drawing.tool) ?? DEFAULT_FIB_LEVELS;
    const savedLevels = drawing.fibLevels && drawing.fibLevels.length > 0
        ? drawing.fibLevels
        : defaultLevels;
    const levels = editableLevels ? editableFibLevels(savedLevels, defaultLevels) : savedLevels;
    const levelKeys = useRef(new WeakMap<FibLevel, string>());
    const keySeq = useRef(0);
    const keyOf = (l: FibLevel): string => {
        let k = levelKeys.current.get(l);
        if (!k) {
            k = `lv${keySeq.current++}`;
            levelKeys.current.set(l, k);
        }
        return k;
    };
    const carryKey = (from: FibLevel | undefined, to: FibLevel | undefined) => {
        if (from && to)
            levelKeys.current.set(to, keyOf(from));
    };
    const rootRef = useRef<HTMLDivElement>(null);
    const pendingFocus = useRef<{
        key: string;
        what: 'value' | 'remove';
    } | null>(null);
    useEffect(() => {
        const p = pendingFocus.current;
        if (!p)
            return;
        pendingFocus.current = null;
        const el = rootRef.current?.querySelector<HTMLElement>(`[data-fib-level="${p.key}"] [data-fib-${p.what}]`);
        el?.focus();
        if (el instanceof HTMLInputElement)
            el.select();
    });
    const [invalidKey, setInvalidKey] = useState<string | null>(null);
    const writeLevels = (next: readonly FibLevel[]) => {
        const clean = next.map((l) => {
            const n = normalizeFibLevel(l);
            if (n !== l)
                carryKey(l, n);
            return n;
        });
        onChange({ fibLevels: clean });
    };
    const updateLevel = (idx: number, patch: Partial<FibLevel>) => {
        const next = levels.map((l, i) => i === idx ? { ...l, ...patch } : l);
        if (!editableLevels) {
            onChange({ fibLevels: next as FibLevel[] });
            return;
        }
        carryKey(levels[idx], next[idx]);
        writeLevels(next);
    };
    const commitLevelValue = (idx: number, value: number) => {
        const r = setFibLevelValue(levels, idx, value);
        if (!r)
            return;
        carryKey(levels[idx], r.levels[r.index]);
        writeLevels(r.levels);
    };
    const addLevel = () => {
        const r = addFibLevel(levels);
        if (!r)
            return;
        pendingFocus.current = { key: keyOf(r.levels[r.index]), what: 'value' };
        writeLevels(r.levels);
    };
    const removeLevel = (idx: number) => {
        const next = removeFibLevel(levels, idx);
        if (!next)
            return;
        pendingFocus.current = { key: keyOf(next[Math.min(idx, next.length - 1)]), what: 'remove' };
        writeLevels(next);
    };
    const atMax = levels.length >= FIB_LEVELS_MAX;
    const lastOne = levels.length <= 1;
    const fibTemplates = useDrawingStore(s => s.fibTemplates);
    const saveFibTemplate = useDrawingStore(s => s.saveFibTemplate);
    const applyFibTemplate = useDrawingStore(s => s.applyFibTemplate);
    const deleteFibTemplate = useDrawingStore(s => s.deleteFibTemplate);
    const [tplName, setTplName] = useState('');
    const bandAlpha = drawing.fibBandAlpha ?? v3FibBandAlphaDefault(drawing.tool) ?? 0.05;
    const v3TitleKey = v3SettingsTitleKey(drawing.tool);
    const rowStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--nx-text-secondary)', cursor: 'pointer' };
    return (<div ref={rootRef} tabIndex={-1} data-hotkey-scope="menu" className="nx-glass-panel" {...(editableLevels ? { 'data-fib-box': '' } : {})} onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} style={{
            position: 'absolute', left: x, top: y, zIndex: 200,
            width: editableLevels ? FIB_BOX_W_EDITABLE : 270,
            ...(maxHeight !== undefined ? { maxHeight, overflowY: 'auto' as const } : {}),
            ...DRAWING_POPOVER_SURFACE,
            borderRadius: 10, padding: 10,
            fontFamily: 'inherit', color: 'var(--nx-text-primary)',
            touchAction: 'auto',
        }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong style={{ fontSize: 12 }}>{v3TitleKey ? t(v3TitleKey as Parameters<typeof t>[0]) : t('chart.drawing.fibBox.title')}</strong>
        <button onClick={onClose} aria-label={t('chart.drawing.fibBox.close')} title={t('chart.drawing.fibBox.close')} style={{ background: 'transparent', border: 'none', color: 'var(--nx-text-secondary)', cursor: 'pointer', fontSize: 14, lineHeight: 1 }}>×</button>
      </div>

      {!isFan && (<label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--nx-text-secondary)', marginBottom: 8, cursor: 'pointer' }}>
        <input type="checkbox" checked={!!drawing.fibLogScale} onChange={(e) => onChange({ fibLogScale: e.target.checked })}/>
        {t('chart.drawing.fibBox.logScale')}
      </label>)}

      
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8, paddingBottom: 8, borderBottom: '1px solid var(--nx-border)' }}>
        <label style={rowStyle}>
          <span style={{ width: 96, flexShrink: 0 }}>{t('chart.drawing.fibOpacity')}</span>
          <input type="range" min={0} max={100} value={Math.round(bandAlpha * 100)} onChange={(e) => onChange({ fibBandAlpha: parseInt(e.target.value) / 100 })} style={{ flex: 1 }} aria-label={t('chart.drawing.fibOpacity')}/>
          <span style={{ width: 30, textAlign: 'right', fontSize: 10, color: 'var(--nx-text-muted)' }}>{Math.round(bandAlpha * 100)}%</span>
        </label>
        <label style={rowStyle}>
          <input type="checkbox" checked={!!drawing.fibSingleColor} onChange={(e) => onChange({ fibSingleColor: e.target.checked ? (drawing.fibSingleColor || drawing.color || '#F0B90B') : null })}/>
          {t('chart.drawing.fibSingleColor')}
          {drawing.fibSingleColor && (<input type="color" value={drawing.fibSingleColor} onChange={(e) => onChange({ fibSingleColor: e.target.value })} style={{ width: 22, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', marginLeft: 'auto' }}/>)}
        </label>
        <label style={rowStyle}>
          <input type="checkbox" checked={!!drawing.fibGradient} onChange={(e) => onChange({ fibGradient: e.target.checked })}/>
          {t('chart.drawing.fibGradient')}
        </label>
        {!isFan && (<>
        <div style={{ display: 'flex', gap: 12 }}>
          <label style={rowStyle}>
            <input type="checkbox" checked={!!drawing.fibExtendLeft} onChange={(e) => onChange({ fibExtendLeft: e.target.checked })}/>
            {t('chart.drawing.extendLeft')}
          </label>
          <label style={rowStyle}>
            <input type="checkbox" checked={!!drawing.fibExtendRight} onChange={(e) => onChange({ fibExtendRight: e.target.checked })}/>
            {t('chart.drawing.extendRight')}
          </label>
        </div>
        <label style={rowStyle}>
          <span style={{ width: 96, flexShrink: 0 }}>{t('chart.drawing.fibLabels')}</span>
          <select value={drawing.fibLabelAlign ?? 'left'} onChange={(e) => onChange({ fibLabelAlign: e.target.value as 'left' | 'center' | 'right' })} style={{ flex: 1, background: 'var(--nx-bg-primary)', color: 'var(--nx-text-primary)', border: '1px solid var(--nx-border)', borderRadius: 4, fontSize: 11, padding: '2px 4px' }}>
            <option value="left">{t('chart.drawing.alignLeft')}</option>
            <option value="center">{t('chart.drawing.alignCenter')}</option>
            <option value="right">{t('chart.drawing.alignRight')}</option>
          </select>
        </label>
        </>)}
      </div>

      {editableLevels ? (<>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--nx-text-secondary)' }}>{t('chart.drawing.fibBox.levels')}</span>
            <span style={{ fontSize: 10.5, color: 'var(--nx-text-muted)' }}>{t('chart.drawing.fibBox.levelsHint')}</span>
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {levels.map((lvl, i, all) => {
                const k = all.indexOf(lvl) === i ? keyOf(lvl) : `${keyOf(lvl)}~${i}`;
                const v = formatFibLevelValue(lvl.value);
                return (<React.Fragment key={k}>
                <div data-fib-level={k} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={!!lvl.visible} onChange={(e) => updateLevel(i, { visible: e.target.checked })} aria-label={t('chart.drawing.fibBox.levelVisible', { value: v })} style={{ flexShrink: 0 }}/>
                  <FibLevelValueField value={lvl.value} label={t('chart.drawing.fibBox.levelValue', { n: i + 1 })} onCommit={(nv) => commitLevelValue(i, nv)} onValidity={(ok) => setInvalidKey((cur) => (ok ? (cur === k ? null : cur) : k))}/>
                  <input type="color" value={hexForColorInput(lvl.color)} onChange={(e) => updateLevel(i, { color: e.target.value })} aria-label={t('chart.drawing.fibBox.levelColor', { value: v })} style={{ width: 22, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', flexShrink: 0 }}/>
                  <input type="range" min={1} max={4} value={Number.isFinite(lvl.lineWidth) ? lvl.lineWidth : 1} onChange={(e) => updateLevel(i, { lineWidth: parseInt(e.target.value) })} aria-label={t('chart.drawing.fibBox.levelWidth', { value: v })} style={{ flex: 1, minWidth: 0 }}/>
                  <span style={{ width: 12, textAlign: 'right', fontSize: 10, color: 'var(--nx-text-muted)', flexShrink: 0 }}>{Number.isFinite(lvl.lineWidth) ? lvl.lineWidth : 1}</span>
                  <button type="button" data-fib-remove="" onClick={() => removeLevel(i)} disabled={lastOne} aria-label={t('chart.drawing.fibBox.removeLevel', { value: v })} title={lastOne ? t('chart.drawing.fibBox.minLevels') : t('chart.drawing.fibBox.removeLevel', { value: v })} style={{
                        width: 20, height: 20, padding: 0, flexShrink: 0, borderRadius: 4,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: 'transparent', border: 'none', color: 'var(--nx-text-muted)',
                        cursor: lastOne ? 'default' : 'pointer', opacity: lastOne ? 0.35 : 1,
                    }}>
                    <X size={13} aria-hidden/>
                  </button>
                </div>
                
                {invalidKey === k && (<div id={FIB_LEVEL_ERROR_ID} data-fib-error="" style={{ margin: '-1px 0 2px 19px', fontSize: 10.5, color: 'var(--nx-accent-red)' }}>
                    {t('chart.drawing.fibBox.levelInvalid', { min: FIB_LEVEL_MIN, max: FIB_LEVEL_MAX })}
                  </div>)}
                </React.Fragment>);
            })}
          </div>
          <button type="button" data-fib-add="" onClick={addLevel} disabled={atMax} title={atMax ? t('chart.drawing.fibBox.maxLevels', { max: FIB_LEVELS_MAX }) : undefined} style={{
                marginTop: 6, width: '100%', padding: '5px 8px',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                background: 'transparent', border: '1px dashed var(--nx-border)', borderRadius: 4,
                color: atMax ? 'var(--nx-text-muted)' : 'var(--nx-text-secondary)',
                cursor: atMax ? 'default' : 'pointer', fontSize: 11, fontFamily: 'inherit',
            }}>
            <Plus size={12} aria-hidden/>
            {atMax ? t('chart.drawing.fibBox.maxLevels', { max: FIB_LEVELS_MAX }) : t('chart.drawing.fibBox.addLevel')}
          </button>
        </>) : (<div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 280, overflowY: 'auto' }}>
        {levels.map((lvl, i) => (<div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={lvl.visible} onChange={(e) => updateLevel(i, { visible: e.target.checked })} style={{ flexShrink: 0 }}/>
            <span style={{ width: 50, fontSize: 11, color: lvl.visible ? 'var(--nx-text-primary)' : 'var(--nx-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              {(lvl.value * 100).toFixed(lvl.value === 0 || lvl.value === 1 ? 0 : 1)}%
            </span>
            <input type="color" value={lvl.color} onChange={(e) => updateLevel(i, { color: e.target.value })} style={{ width: 22, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}/>
            <input type="range" min={1} max={4} value={lvl.lineWidth} onChange={(e) => updateLevel(i, { lineWidth: parseInt(e.target.value) })} style={{ flex: 1 }}/>
            <span style={{ width: 16, textAlign: 'right', fontSize: 10, color: 'var(--nx-text-muted)' }}>{lvl.lineWidth}</span>
          </div>))}
      </div>)}

      
      {!isFan && (<div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--nx-border)' }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--nx-text-secondary)', marginBottom: 6 }}>{t('chart.drawing.fibTemplates')}</div>
        {fibTemplates.length > 0 && (<div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 6, maxHeight: 90, overflowY: 'auto' }}>
            {fibTemplates.map(tpl => (<div key={tpl.name} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button onClick={() => applyFibTemplate(tpl.name, drawing.id)} style={{ flex: 1, textAlign: 'left', padding: '4px 6px', background: 'transparent', border: '1px solid var(--nx-border)', borderRadius: 4, color: 'var(--nx-text-primary)', cursor: 'pointer', fontSize: 11 }}>
                  {tpl.name}
                </button>
                <button onClick={() => deleteFibTemplate(tpl.name)} aria-label={`${t('chart.drawing.fibTemplates')}: × ${tpl.name}`} style={{ padding: '2px 6px', background: 'transparent', border: 'none', color: 'var(--nx-text-muted)', cursor: 'pointer', fontSize: 12 }}>
                  ×
                </button>
              </div>))}
          </div>)}
        <div style={{ display: 'flex', gap: 4 }}>
          <input type="text" value={tplName} placeholder={t('chart.drawing.fibTemplateName')} onChange={(e) => setTplName(e.target.value)} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === 'Return') && tplName.trim()) {
            saveFibTemplate(tplName, drawing.id);
            setTplName('');
        } }} style={{ flex: 1, padding: '4px 6px', background: 'var(--nx-bg-primary)', border: '1px solid var(--nx-border)', borderRadius: 4, color: 'var(--nx-text-primary)', fontSize: 11 }}/>
          <button onClick={() => { if (tplName.trim()) {
            saveFibTemplate(tplName, drawing.id);
            setTplName('');
        } }} disabled={!tplName.trim()} style={{ padding: '4px 10px', background: 'var(--nx-accent-blue)', border: 'none', borderRadius: 4, color: '#fff', cursor: tplName.trim() ? 'pointer' : 'default', fontSize: 11, opacity: tplName.trim() ? 1 : 0.5 }}>
            {t('chart.drawing.fibTemplateSave')}
          </button>
        </div>
      </div>)}

      <button onClick={() => onChange({ fibLevels: defaultLevels, fibBandAlpha: undefined, fibSingleColor: null, fibGradient: false })} style={{
            marginTop: 10, width: '100%', padding: '6px 8px',
            background: 'transparent', border: '1px solid var(--nx-border)',
            borderRadius: 4, color: 'var(--nx-text-secondary)', cursor: 'pointer', fontSize: 11,
        }}>
        {t('chart.drawing.fibBox.reset')}
      </button>
    </div>);
};
const posInputStyle: React.CSSProperties = {
    width: 90, padding: '4px 6px', textAlign: 'right',
    background: 'var(--nx-bg-primary)', border: '1px solid var(--nx-border)',
    color: 'var(--nx-text-primary)', borderRadius: 4, fontSize: 11,
};
function PosSegmented<V extends string>({ label, value, options, onPick }: {
    label: string;
    value: V;
    options: ReadonlyArray<{
        value: V;
        text: string;
        disabled?: boolean;
        title?: string;
    }>;
    onPick: (v: V) => void;
}) {
    return (<div role="radiogroup" aria-label={label}>
      <div style={{ color: 'var(--nx-text-secondary)', marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', gap: 4 }}>
        {options.map(o => {
            const active = o.value === value;
            return (<button key={o.value} role="radio" aria-checked={active} disabled={o.disabled} title={o.title ?? o.text} onClick={() => onPick(o.value)} style={{
                    flex: 1, padding: '3px 0', fontSize: 11, fontFamily: 'inherit',
                    cursor: o.disabled ? 'not-allowed' : 'pointer',
                    opacity: o.disabled ? 0.4 : 1,
                    background: active ? 'var(--nx-bg-primary)' : 'transparent',
                    border: `1px solid ${active ? 'var(--nx-accent-blue)' : 'var(--nx-border)'}`,
                    color: active ? 'var(--nx-accent-blue)' : 'var(--nx-text-secondary)',
                    borderRadius: 4,
                }}>{o.text}</button>);
        })}
      </div>
    </div>);
}
const PosPriceField: React.FC<{
    label: string;
    value: number;
    autoPrecision: number | null;
    accent?: string;
    onCommit: (v: number) => void;
    lockedHint?: string;
}> = ({ label, value, autoPrecision, accent, onCommit, lockedHint }) => {
    const shown = positionPriceText(value, autoPrecision);
    const [txt, setTxt] = useState<string>(shown);
    const edited = useRef(false);
    useEffect(() => { setTxt(shown); edited.current = false; }, [shown]);
    const commit = () => {
        const edit = positionPriceEdit(txt, edited.current, value);
        edited.current = false;
        if (edit.kind === 'commit')
            onCommit(edit.value);
        else if (edit.kind === 'revert')
            setTxt(shown);
    };
    if (lockedHint) {
        return (<label title={lockedHint} data-pos-locked="" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, cursor: 'not-allowed' }}>
        <span style={{ color: accent ?? 'var(--nx-text-secondary)' }}>{label}</span>
        <input type="number" value={shown} disabled readOnly aria-description={lockedHint} style={{ ...posInputStyle, opacity: 0.5, cursor: 'not-allowed' }}/>
      </label>);
    }
    return (<label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
      <span style={{ color: accent ?? 'var(--nx-text-secondary)' }}>{label}</span>
      <input type="number" step="any" value={txt} onChange={(e) => { edited.current = true; setTxt(e.target.value); }} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter')
        focusPopoverOf(e.currentTarget); }} style={posInputStyle}/>
    </label>);
};
export const PositionConfigPopover: React.FC<{
    drawing: Drawing;
    x: number;
    y: number;
    onChange: (updates: Partial<Drawing>) => void;
    onClose: () => void;
    maxHeight?: number;
    chartSymbol?: string;
}> = ({ drawing, x, y, onChange, onClose, maxHeight, chartSymbol }) => {
    const t = useTranslations('common');
    const params: PositionParams = drawing.position ?? {
        isShort: drawing.tool === 'short_position',
        entry: drawing.points[0]?.price ?? 0,
        stop: drawing.points[1]?.price ?? 0,
        target: drawing.points[2]?.price ?? 0,
        accountSize: 10000,
        riskPct: 1,
    };
    const riskMode = params.riskMode ?? 'pct';
    const units = positionUnitSupport(drawing.symbol);
    const autoPrecision = positionPricePrecision(drawing.symbol, chartSymbol);
    const railOn = useTvDrawingRail();
    const lockAllNow = useDrawingViewStore(selectLockAll);
    const priceLockedHint = railOn && isDrawingLocked(drawing, lockAllNow) ? t('chart.drawing.unlockToMove') : undefined;
    const updateParam = (patch: Partial<PositionParams>) => {
        onChange({ position: { ...params, ...patch } });
    };
    const setPointPrice = (idx: 0 | 1 | 2, price: number) => {
        if (drawing.points.length <= idx)
            return;
        const points = drawing.points.map((p, i) => i === idx ? { ...p, price } : p);
        onChange(withSyncedPosition(drawing, points));
    };
    const entryPrice = drawing.points[0]?.price ?? params.entry;
    const stopPrice = drawing.points[1]?.price ?? params.stop;
    const targetPrice = drawing.points[2]?.price ?? params.target;
    const modeBtn = (active: boolean): React.CSSProperties => ({
        width: 28, padding: '3px 0', fontSize: 11, cursor: 'pointer',
        background: active ? 'var(--nx-bg-primary)' : 'transparent',
        border: `1px solid ${active ? 'var(--nx-accent-blue)' : 'var(--nx-border)'}`,
        color: active ? 'var(--nx-accent-blue)' : 'var(--nx-text-secondary)',
        borderRadius: 4, fontFamily: 'inherit',
    });
    return (<div tabIndex={-1} data-hotkey-scope="menu" className="nx-glass-panel nx-glass-dense" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()} style={{
            position: 'absolute', left: x, top: y, zIndex: 200,
            width: 240,
            maxHeight: maxHeight ?? 'min(560px, calc(100vh - 32px))',
            overflowY: 'auto',
            ...DRAWING_POPOVER_SURFACE,
            borderRadius: 10, padding: 10,
            fontFamily: 'inherit', color: 'var(--nx-text-primary)',
            touchAction: 'auto',
        }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <strong style={{ fontSize: 12 }}>
          {params.isShort ? t('chart.position.shortTitle') : t('chart.position.longTitle')}
        </strong>
        <button onClick={onClose} aria-label={t('chart.position.close')} title={t('chart.position.close')} style={{ background: 'transparent', border: 'none', color: 'var(--nx-text-secondary)', cursor: 'pointer', fontSize: 14, lineHeight: 1 }}>×</button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11 }}>
        
        <PosPriceField label={t('chart.position.entry')} value={entryPrice} autoPrecision={autoPrecision} onCommit={(v) => setPointPrice(0, v)} lockedHint={priceLockedHint}/>
        <PosPriceField label={t('chart.position.takeProfit')} accent="var(--nx-accent-green)" value={targetPrice} autoPrecision={autoPrecision} onCommit={(v) => setPointPrice(2, v)} lockedHint={priceLockedHint}/>
        <PosPriceField label={t('chart.position.stopLoss')} accent="var(--nx-accent-red)" value={stopPrice} autoPrecision={autoPrecision} onCommit={(v) => setPointPrice(1, v)} lockedHint={priceLockedHint}/>

        <div style={{ borderTop: '1px solid var(--nx-border)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ color: 'var(--nx-text-secondary)' }}>{t('chart.position.accountSize')}</span>
            <input type="number" value={params.accountSize ?? 0} onChange={(e) => updateParam({ accountSize: parseFloat(e.target.value) || 0 })} style={posInputStyle}/>
          </label>

          
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ color: 'var(--nx-text-secondary)' }}>{t('chart.position.riskPerTrade')}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button title={t('chart.position.riskPctTooltip')} onClick={() => updateParam({ riskMode: 'pct' })} style={modeBtn(riskMode === 'pct')}>%</button>
              <button title={t('chart.position.riskFixedTooltip')} onClick={() => updateParam({ riskMode: 'fixed', riskFixed: params.riskFixed ?? Math.round((params.accountSize ?? 0) * ((params.riskPct ?? 1) / 100)) })} style={modeBtn(riskMode === 'fixed')}>$</button>
              {riskMode === 'pct' ? (<input type="number" step="0.1" min="0.1" max="100" value={params.riskPct ?? 1} onChange={(e) => updateParam({ riskPct: parseFloat(e.target.value) || 0 })} style={{ ...posInputStyle, width: 54 }}/>) : (<input type="number" step="1" min="0" value={params.riskFixed ?? 0} onChange={(e) => updateParam({ riskFixed: parseFloat(e.target.value) || 0 })} style={{ ...posInputStyle, width: 54 }}/>)}
            </div>
          </div>
        </div>

        
        <div style={{ borderTop: '1px solid var(--nx-border)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <PosSegmented<PositionStatsMode> label={t('chart.position.statsMode')} value={params.statsMode ?? 'always'} options={[
            { value: 'always', text: t('chart.position.statsAlways') },
            { value: 'hover', text: t('chart.position.statsHover'), title: t('chart.position.statsHoverTooltip') },
            { value: 'never', text: t('chart.position.statsNever') },
        ]} onPick={(v) => updateParam({ statsMode: v })}/>
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, cursor: 'pointer' }}>
            <span style={{ color: 'var(--nx-text-secondary)' }}>{t('chart.position.compactLabels')}</span>
            <input type="checkbox" checked={!!params.compactLabels} onChange={(e) => updateParam({ compactLabels: e.target.checked })}/>
          </label>
          <PosSegmented<PositionDistanceUnit> label={t('chart.position.distanceUnit')} value={params.distanceUnit ?? 'pct'} options={[
            { value: 'pct', text: '%' },
            { value: 'pips', text: t(positionPipsOptionKey(units)), disabled: units.pipSize == null, title: units.pipSize == null ? t('chart.position.pipsUnavailable') : undefined },
            { value: 'both', text: t('chart.position.unitBoth'), disabled: units.pipSize == null, title: units.pipSize == null ? t('chart.position.pipsUnavailable') : undefined },
        ]} onPick={(v) => updateParam({ distanceUnit: v })}/>
          <PosSegmented<PositionSizeUnit> label={t('chart.position.sizeUnit')} value={params.sizeUnit ?? 'units'} options={[
            { value: 'units', text: t('chart.position.unitUnits') },
            { value: 'lots', text: t('chart.position.unitLots'), disabled: units.lotSize == null, title: units.lotSize == null ? t('chart.position.lotsUnavailable') : undefined },
            { value: 'both', text: t('chart.position.unitBoth'), disabled: units.lotSize == null, title: units.lotSize == null ? t('chart.position.lotsUnavailable') : undefined },
        ]} onPick={(v) => updateParam({ sizeUnit: v })}/>
        </div>

        
        <div style={{ borderTop: '1px solid var(--nx-border)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ color: 'var(--nx-text-secondary)' }}>{t('chart.position.profitZone')}</span>
            <input type="color" value={params.profitColor ?? '#3FB950'} onChange={(e) => updateParam({ profitColor: e.target.value })} style={{ width: 32, height: 22, padding: 0, border: '1px solid var(--nx-border)', borderRadius: 4, background: 'transparent', cursor: 'pointer' }}/>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ color: 'var(--nx-text-secondary)' }}>{t('chart.position.lossZone')}</span>
            <input type="color" value={params.lossColor ?? '#F85149'} onChange={(e) => updateParam({ lossColor: e.target.value })} style={{ width: 32, height: 22, padding: 0, border: '1px solid var(--nx-border)', borderRadius: 4, background: 'transparent', cursor: 'pointer' }}/>
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--nx-text-secondary)', marginBottom: 4 }}>
              <span>{t('chart.position.lineWidth')}</span>
              <span style={{ color: 'var(--nx-text-primary)', fontVariantNumeric: 'tabular-nums' }}>{drawing.lineWidth}px</span>
            </div>
            <input type="range" min={1} max={5} step={1} value={drawing.lineWidth} onChange={(e) => onChange({ lineWidth: parseInt(e.target.value) })} style={{ width: '100%' }}/>
          </div>
        </div>
      </div>
    </div>);
};
export const VPConfigPopover: React.FC<{
    drawing: Drawing;
    x: number;
    y: number;
    onChange: (updates: Partial<Drawing>) => void;
    onClose: () => void;
    chartData?: ReadonlyArray<OHLCV>;
    maxHeight?: number;
}> = ({ drawing, x, y, onChange, onClose, chartData, maxHeight }) => {
    const t = useTranslations('common');
    const vp: VolumeProfileToolParams = drawing.vp ?? DEFAULT_VP_TOOL_PARAMS;
    const patchVp = (patch: Partial<VolumeProfileToolParams>) => onChange({ vp: { ...vp, ...patch } });
    const mode = vpAnchorMode(vp);
    const autoRule = vpAutoRule(vp);
    const usesTicks = vp.rowsMode === 'ticks';
    const candles = chartData ?? EMPTY_CANDLES;
    const range = useMemo(() => resolveVpRange(drawing.points, vp, candles, drawing.symbol), [drawing.points, vp, candles, drawing.symbol]);
    const showExtended = vpAnchoredUiEnabled() || vpHasExtendedParams(vp);
    const effTicks = useMemo(() => {
        if (!usesTicks || !range || range.end <= range.start)
            return null;
        let lo = Infinity, hi = -Infinity;
        for (let i = range.start; i < range.end; i++) {
            const c = candles[i];
            if (c.low < lo)
                lo = c.low;
            if (c.high > hi)
                hi = c.high;
        }
        const g = vpTickGrid(lo, hi, vpTickSize(drawing.symbol, candles[range.end - 1]?.close ?? 0), vpTicksPerRow(vp));
        return g?.ticksPerRow ?? null;
    }, [usesTicks, range, candles, drawing.symbol, vp]);
    const setMode = (next: VpAnchorMode) => {
        if (next === mode)
            return;
        const p0 = drawing.points[0]?.price ?? 0;
        const p1 = drawing.points[1]?.price ?? p0;
        const nextVp: VolumeProfileToolParams = { ...vp, anchor: next };
        if (next === 'auto' && !vp.autoRule)
            nextVp.autoRule = 'auto';
        if (range && next !== 'auto') {
            onChange({ vp: nextVp, points: [{ price: p0, time: range.t0 }, { price: p1, time: range.t1 }] });
        }
        else {
            onChange({ vp: nextVp });
        }
    };
    const seg = (active: boolean): React.CSSProperties => ({
        flex: 1, padding: '4px 2px', fontSize: 10, fontFamily: 'inherit', cursor: 'pointer',
        background: active ? 'var(--nx-bg-primary)' : 'transparent',
        border: `1px solid ${active ? 'var(--nx-accent-blue)' : 'var(--nx-border)'}`,
        color: active ? 'var(--nx-accent-blue)' : 'var(--nx-text-secondary)', borderRadius: 4,
    });
    const rowLabel: React.CSSProperties = { color: 'var(--nx-text-secondary)' };
    const hint: React.CSSProperties = { fontSize: 10, color: 'var(--nx-text-muted)', marginTop: 4, lineHeight: 1.35 };
    const ruleLabel = (r: VpAutoAnchorRule) => t(`chart.vp.rules.${r}` as Parameters<typeof t>[0]);
    const needsLength = autoRule === 'highest_high' || autoRule === 'lowest_low' || autoRule === 'highest_volume';
    return (<div tabIndex={-1} data-hotkey-scope="menu" className="nx-glass-panel" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()} style={{
            position: 'absolute', left: x, top: y, zIndex: 200,
            width: 248,
            maxHeight: maxHeight ?? 'min(560px, calc(100vh - 32px))',
            overflowY: 'auto',
            ...DRAWING_POPOVER_SURFACE,
            borderRadius: 10, padding: 10,
            fontFamily: 'inherit', color: 'var(--nx-text-primary)',
            touchAction: 'auto',
        }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <strong style={{ fontSize: 12 }}>{t('chart.vp.title')}</strong>
        <button onClick={onClose} aria-label={t('chart.vp.close')} title={t('chart.vp.close')} style={{ background: 'transparent', border: 'none', color: 'var(--nx-text-secondary)', cursor: 'pointer', fontSize: 14, lineHeight: 1 }}>×</button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 11 }}>
        
        {showExtended && <div>
          <div style={{ ...rowLabel, marginBottom: 4 }}>{t('chart.vp.range')}</div>
          <div style={{ display: 'flex', gap: 4 }} role="group" aria-label={t('chart.vp.range')}>
            <button style={seg(mode === 'fixed')} aria-pressed={mode === 'fixed'} onClick={() => setMode('fixed')}>{t('chart.vp.rangeFixed')}</button>
            <button style={seg(mode === 'anchored')} aria-pressed={mode === 'anchored'} onClick={() => setMode('anchored')}>{t('chart.vp.rangeAnchored')}</button>
            <button style={seg(mode === 'auto')} aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>{t('chart.vp.rangeAuto')}</button>
          </div>
          {mode === 'anchored' && <div style={hint}>{t('chart.vp.anchoredHint')}</div>}
        </div>}

        {showExtended && mode === 'auto' && (<div>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span style={rowLabel}>{t('chart.vp.autoRule')}</span>
              <select value={autoRule} onChange={(e) => patchVp({ autoRule: e.target.value as VpAutoAnchorRule })} style={{ ...posInputStyle, width: 130, textAlign: 'left' }}>
                {VP_AUTO_RULES.map(r => <option key={r} value={r}>{ruleLabel(r)}</option>)}
              </select>
            </label>
            {needsLength && (<label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 8 }}>
                <span style={rowLabel}>{t('chart.vp.autoLength')}</span>
                <input type="number" min={VP_AUTO_LENGTH_MIN} max={VP_AUTO_LENGTH_MAX} step={1} value={vpAutoLength(vp)} onChange={(e) => patchVp({ autoLength: Math.max(VP_AUTO_LENGTH_MIN, Math.min(VP_AUTO_LENGTH_MAX, parseInt(e.target.value) || VP_AUTO_LENGTH_DEFAULT)) })} style={posInputStyle}/>
              </label>)}
            {autoRule === 'auto' && (<div style={hint}>
                {range?.rule ? t('chart.vp.autoEffective', { rule: ruleLabel(range.rule) }) + ' · ' : ''}
                {t('chart.vp.autoHint')}
              </div>)}
          </div>)}

        
        {showExtended && <div>
          <div style={{ ...rowLabel, marginBottom: 4 }}>{t('chart.vp.rowsLayout')}</div>
          <div style={{ display: 'flex', gap: 4 }} role="group" aria-label={t('chart.vp.rowsLayout')}>
            <button style={seg(!usesTicks)} aria-pressed={!usesTicks} onClick={() => patchVp({ rowsMode: 'rows' })}>{t('chart.vp.rowsByCount')}</button>
            <button style={seg(usesTicks)} aria-pressed={usesTicks} onClick={() => patchVp({ rowsMode: 'ticks' })}>{t('chart.vp.rowsByTicks')}</button>
          </div>
        </div>}
        {!usesTicks ? (<label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={rowLabel}>{t('chart.vp.rows')}</span>
            <input type="number" min={10} max={400} step={1} value={vp.rows} onChange={(e) => patchVp({ rows: Math.max(10, Math.min(400, parseInt(e.target.value) || 24)) })} style={posInputStyle}/>
          </label>) : (<div>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span style={rowLabel}>{t('chart.vp.ticksPerRow')}</span>
              <input type="number" min={VP_TICKS_PER_ROW_MIN} max={VP_TICKS_PER_ROW_MAX} step={1} value={vpTicksPerRow(vp)} onChange={(e) => patchVp({ ticksPerRow: Math.max(VP_TICKS_PER_ROW_MIN, Math.min(VP_TICKS_PER_ROW_MAX, parseInt(e.target.value) || VP_TICKS_PER_ROW_DEFAULT)) })} style={posInputStyle}/>
            </label>
            {effTicks !== null && effTicks > vpTicksPerRow(vp) && (<div style={hint}>{t('chart.vp.ticksAdjusted', { n: effTicks, max: VP_TICKS_MAX_ROWS })}</div>)}
          </div>)}

        
        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span style={rowLabel}>{t('chart.vp.valueArea')}</span>
          <input type="number" min={1} max={100} step={1} value={vp.valueArea} onChange={(e) => patchVp({ valueArea: Math.max(1, Math.min(100, parseInt(e.target.value) || 70)) })} style={posInputStyle}/>
        </label>

        
        <div>
          <div style={{ ...rowLabel, marginBottom: 4 }}>{t('chart.vp.composition')}</div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button style={seg(vp.composition === 'total')} onClick={() => patchVp({ composition: 'total' })}>{t('chart.vp.compTotal')}</button>
            <button style={seg(vp.composition === 'up_down')} onClick={() => patchVp({ composition: 'up_down' })}>{t('chart.vp.compUpDown')}</button>
          </div>
        </div>

        
        <div>
          <div style={{ ...rowLabel, marginBottom: 4 }}>{t('chart.vp.placement')}</div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button style={seg(vp.placement === 'left')} onClick={() => patchVp({ placement: 'left' })}>{t('chart.vp.placeLeft')}</button>
            <button style={seg(vp.placement === 'right')} onClick={() => patchVp({ placement: 'right' })}>{t('chart.vp.placeRight')}</button>
          </div>
        </div>

        
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={rowLabel}>{t('chart.vp.opacity')}</span>
            <span style={{ color: 'var(--nx-text-primary)', fontVariantNumeric: 'tabular-nums' }}>{Math.round(vp.opacity * 100)}%</span>
          </div>
          <input type="range" min={5} max={100} step={5} value={Math.round(vp.opacity * 100)} onChange={(e) => patchVp({ opacity: (parseInt(e.target.value) || 55) / 100 })} style={{ width: '100%' }}/>
        </div>

        
        {showExtended && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span style={rowLabel}>{t('chart.vp.showValues')}</span>
          <Toggle checked={vp.showValues === true} onChange={(v) => patchVp({ showValues: v })} aria-label={t('chart.vp.showValues')}/>
        </div>}

        
        {showExtended && <div>
          <div style={{ ...rowLabel, marginBottom: 6 }}>{t('chart.vp.developing')}</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 6 }}>
            <span>{t('chart.vp.devPoc')}</span>
            <Toggle checked={vp.devPoc === true} onChange={(v) => patchVp({ devPoc: v })} aria-label={t('chart.vp.devPoc')}/>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span>{t('chart.vp.devVa')}</span>
            <Toggle checked={vp.devVa === true} onChange={(v) => patchVp({ devVa: v })} aria-label={t('chart.vp.devVa')}/>
          </div>
        </div>}
      </div>
    </div>);
};
const EMPTY_CANDLES: ReadonlyArray<OHLCV> = [];
type ConfigSection = 'style' | 'text' | 'coords' | 'visibility';
const SectionHeader: React.FC<{
    id: string;
    label: string;
    open: boolean;
    onToggle: () => void;
}> = ({ id, label, open, onToggle }) => (<button onClick={onToggle} aria-expanded={open} aria-controls={id} style={{
        width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '7px 2px', background: 'transparent', border: 'none',
        borderTop: `1px solid var(--nx-border)`,
        color: open ? 'var(--nx-text-primary)' : 'var(--nx-text-secondary)',
        cursor: 'pointer', fontSize: 11, fontWeight: 600, fontFamily: 'inherit',
        letterSpacing: 0.3, textTransform: 'uppercase' as const,
    }}>
    <span>{label}</span>
    <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: `transform ${motion.durFast} ${motion.easeOut}` }}>
      <polyline points="6 9 12 15 18 9"/>
    </svg>
  </button>);
const SegmentedRow: React.FC<{
    options: {
        value: string;
        label: string;
    }[];
    value: string;
    onSelect: (v: string) => void;
    paletteBlueBg: string;
    paletteTextMenu: string;
}> = ({ options, value, onSelect, paletteBlueBg, paletteTextMenu }) => (<div style={{ display: 'flex', gap: 4 }}>
    {options.map(o => {
        const active = o.value === value;
        return (<button key={o.value} onClick={() => onSelect(o.value)} style={{
                flex: 1, padding: '4px 2px', fontSize: 10, fontFamily: 'inherit',
                background: active ? paletteBlueBg : 'transparent',
                border: `1px solid ${active ? 'var(--nx-accent-blue)' : 'var(--nx-border)'}`,
                borderRadius: 4, cursor: 'pointer',
                color: active ? 'var(--nx-accent-blue)' : paletteTextMenu,
            }}>
          {o.label}
        </button>);
    })}
  </div>);
export const GenericConfigPopover: React.FC<{
    drawing: Drawing;
    x: number;
    y: number;
    maxHeight: number;
    chartData: OHLCV[];
    onChange: (updates: Partial<Drawing>) => void;
    onClose: () => void;
    chartSymbol?: string;
}> = ({ drawing, x, y, maxHeight, chartData, onChange, onClose, chartSymbol }) => {
    const { palette } = useChartTheme();
    const t = useTranslations('common');
    const labelZone = useChartStore(selectChartLabelZone);
    const autoPrecision = positionPricePrecision(drawing.symbol, chartSymbol);
    const isTextNote = drawing.tool === 'text' || isV3TextNoteTool(drawing.tool);
    const [openSection, setOpenSection] = useState<ConfigSection | null>(isTextNote ? 'text' : 'style');
    const toggleSection = (s: ConfigSection) => setOpenSection(cur => cur === s ? null : s);
    const isLineTool = LINE_TEXT_TOOLS.has(drawing.tool);
    const isTrendline = drawing.tool === 'trendline';
    const isBrush = isFreehandDrawingTool(drawing.tool);
    const isV2Shape = isV2ShapeTool(drawing.tool);
    const STYLES: {
        value: DrawingStyle;
        label: string;
        dash: string;
    }[] = [
        { value: 'solid', label: t('chart.drawing.styleSolid'), dash: '' },
        { value: 'dashed', label: t('chart.drawing.styleDashed'), dash: '6,4' },
        { value: 'dotted', label: t('chart.drawing.styleDotted'), dash: '2,3' },
    ];
    const v2LabelKey = isV2DrawingTool(drawing.tool) || isV3DrawingTool(drawing.tool) ? drawingToolLabelKey(drawing.tool) : null;
    const labelText = drawing.tool === 'brush'
        ? t('chart.drawing.toolBrush')
        : v2LabelKey
            ? t(v2LabelKey as Parameters<typeof t>[0])
            : drawing.tool.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
    const candleTimes = useMemo(() => chartData.map(c => c.time), [chartData]);
    const setPointPrice = (idx: number, price: number) => {
        const points = drawing.points.map((p, i) => i === idx ? { ...p, price } : p);
        onChange({ points });
    };
    const setPointTime = (idx: number, ms: number) => {
        const snapped = nearestCandleTime(ms, candleTimes);
        const points = drawing.points.map((p, i) => i === idx ? { ...p, time: snapped } : p);
        onChange({ points });
    };
    const rowStyle: React.CSSProperties = {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 6, fontSize: 11,
    };
    const labelStyle: React.CSSProperties = { color: 'var(--nx-text-secondary)' };
    const checkLabel: React.CSSProperties = {
        display: 'flex', alignItems: 'center', gap: 6, fontSize: 11,
        color: 'var(--nx-text-secondary)', cursor: 'pointer',
    };
    const sectionBody: React.CSSProperties = {
        display: 'flex', flexDirection: 'column', gap: 8, padding: '2px 2px 10px',
    };
    return (<GlassSurface strong rounded="lg" tabIndex={-1} data-hotkey-scope="menu" className="nx-glass-panel" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} style={{
            ...DRAWING_POPOVER_SURFACE,
            position: 'absolute', left: x, top: y, zIndex: 200,
            width: 280, maxHeight, overflowY: 'auto',
            padding: 12, touchAction: 'auto',
            fontFamily: 'inherit', color: 'var(--nx-text-primary)',
        }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong style={{ fontSize: 12 }}>{t('chart.drawing.settingsFor', { tool: labelText })}</strong>
        <button onClick={onClose} aria-label={t('chart.drawing.close')} title={t('chart.drawing.close')} style={{ background: 'transparent', border: 'none', color: 'var(--nx-text-secondary)', cursor: 'pointer', fontSize: 14, lineHeight: 1 }}>×</button>
      </div>

      
      <SectionHeader id="nx-drawing-section-style" label={t('chart.drawing.sectionStyle')} open={openSection === 'style'} onToggle={() => toggleSection('style')}/>
      <SpringCollapse open={openSection === 'style'} id="nx-drawing-section-style">
        <div style={sectionBody}>
          
          <V3ToolSettingsExtra drawing={drawing} onChange={onChange}/>
          
          <div style={rowStyle}>
            <span style={labelStyle}>{t('chart.drawing.color')}</span>
            <input type="color" value={drawing.color} onChange={(e) => onChange({ color: e.target.value })} style={{ width: 32, height: 24, padding: 0, border: '1px solid var(--nx-border)', borderRadius: 4, background: 'transparent', cursor: 'pointer' }}/>
          </div>

          
          {!isTextNote && !v3SettingsHidesStroke(drawing.tool) && (<div>
            <div style={{ ...rowStyle, marginBottom: 4 }}>
              <span style={labelStyle}>{t('chart.drawing.lineWidth')}</span>
              <span style={{ color: 'var(--nx-text-primary)', fontVariantNumeric: 'tabular-nums' }}>{drawing.lineWidth}px</span>
            </div>
            <input type="range" min={1} max={isBrush ? BRUSH_WIDTH_MAX : 5} step={1} value={drawing.lineWidth} onChange={(e) => onChange({ lineWidth: parseInt(e.target.value) })} style={{ width: '100%' }}/>
          </div>)}

          
          {isV2Shape && (<div>
              <div style={{ ...rowStyle, marginBottom: 4 }}>
                <span style={labelStyle}>{t('chart.drawing.v2.fillOpacity')}</span>
                <span style={{ color: 'var(--nx-text-primary)', fontVariantNumeric: 'tabular-nums' }}>{Math.round(shapeFillAlpha(drawing) * 100)}%</span>
              </div>
              <input type="range" min={0} max={100} step={5} value={Math.round(shapeFillAlpha(drawing) * 100)} onChange={(e) => onChange({ zoneFillAlpha: Math.max(0, Math.min(1, parseInt(e.target.value) / 100)) })} aria-label={t('chart.drawing.v2.fillOpacity')} style={{ width: '100%' }}/>
            </div>)}

          
          {isBrush && (<div>
              <div style={{ ...rowStyle, marginBottom: 4 }}>
                <span style={labelStyle}>{t('chart.drawing.opacity')}</span>
                <span style={{ color: 'var(--nx-text-primary)', fontVariantNumeric: 'tabular-nums' }}>{Math.round(brushOpacity(drawing) * 100)}%</span>
              </div>
              <input type="range" min={Math.round(BRUSH_OPACITY_MIN * 100)} max={100} step={5} value={Math.round(brushOpacity(drawing) * 100)} onChange={(e) => onChange({ opacity: clampBrushOpacity(parseInt(e.target.value) / 100) })} aria-label={t('chart.drawing.opacity')} style={{ width: '100%' }}/>
            </div>)}

          
          {!isTextNote && !v3SettingsHidesStroke(drawing.tool) && (<div>
            <div style={{ ...labelStyle, fontSize: 11, marginBottom: 4 }}>{t('chart.drawing.lineStyle')}</div>
            <div style={{ display: 'flex', gap: 4 }}>
              {STYLES.map(s => {
                const active = drawing.style === s.value;
                return (<button key={s.value} onClick={() => onChange({ style: s.value })} style={{
                        flex: 1, padding: '5px 4px',
                        background: active ? palette.blueActiveBg : 'transparent',
                        border: `1px solid ${active ? 'var(--nx-accent-blue)' : 'var(--nx-border)'}`,
                        borderRadius: 4, cursor: 'pointer',
                        color: active ? 'var(--nx-accent-blue)' : palette.textMenu,
                        fontSize: 10, fontFamily: 'inherit',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                    }} title={s.label}>
                    <svg width={28} height={6} viewBox="0 0 28 6">
                      <line x1="2" y1="3" x2="26" y2="3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeDasharray={s.dash}/>
                    </svg>
                    <span>{s.label}</span>
                  </button>);
            })}
            </div>
          </div>)}

          
          {isTrendline && (<div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 6, borderTop: '1px solid var(--nx-border)' }}>
              <label style={checkLabel}>
                <input type="checkbox" checked={!!drawing.extendLeft} onChange={(e) => onChange({ extendLeft: e.target.checked })}/>
                {t('chart.drawing.extendLeft')}
              </label>
              <label style={checkLabel}>
                <input type="checkbox" checked={!!drawing.extendRight} onChange={(e) => onChange({ extendRight: e.target.checked })}/>
                {t('chart.drawing.extendRight')}
              </label>
              <label style={checkLabel}>
                <input type="checkbox" checked={!!drawing.showStats} onChange={(e) => onChange({ showStats: e.target.checked })}/>
                {t('chart.drawing.showStats')}
              </label>
            </div>)}
        </div>
      </SpringCollapse>

      
      {(isLineTool || isTextNote) && (<>
          <SectionHeader id="nx-drawing-section-text" label={t('chart.drawing.sectionText')} open={openSection === 'text'} onToggle={() => toggleSection('text')}/>
          <SpringCollapse open={openSection === 'text'} id="nx-drawing-section-text">
            <div style={sectionBody}>
              {isTextNote ? (<textarea autoFocus rows={4} maxLength={TEXT_NOTE_MAX_CHARS} value={drawing.text ?? ''} placeholder={t('chart.drawing.v2.notePlaceholder')} aria-label={t('chart.drawing.v2.noteLabel')} onFocus={(e) => { const n = e.currentTarget.value.length; e.currentTarget.setSelectionRange(n, n); }} onChange={(e) => onChange({ text: e.target.value })} style={{
                    width: '100%', boxSizing: 'border-box', padding: '5px 8px', resize: 'vertical',
                    background: 'var(--nx-bg-primary)', border: '1px solid var(--nx-border)',
                    color: 'var(--nx-text-primary)', borderRadius: 4, fontSize: 11, fontFamily: 'inherit',
                }}/>) : (<input type="text" value={drawing.text ?? ''} placeholder={t('chart.drawing.textPlaceholder')} onChange={(e) => onChange({ text: e.target.value })} style={{
                    width: '100%', boxSizing: 'border-box', padding: '5px 8px',
                    background: 'var(--nx-bg-primary)', border: '1px solid var(--nx-border)',
                    color: 'var(--nx-text-primary)', borderRadius: 4, fontSize: 11, fontFamily: 'inherit',
                }}/>)}
              <div>
                <div style={{ ...rowStyle, marginBottom: 4 }}>
                  <span style={labelStyle}>{t('chart.drawing.fontSize')}</span>
                  <span style={{ color: 'var(--nx-text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                    {isTextNote ? textNoteFontSize(drawing) : clampTextFontSize(drawing.textFontSize ?? 12)}pt
                  </span>
                </div>
                <input type="range" min={TEXT_FONT_MIN} max={TEXT_FONT_MAX} step={1} value={isTextNote ? textNoteFontSize(drawing) : clampTextFontSize(drawing.textFontSize ?? 12)} onChange={(e) => onChange({ textFontSize: clampTextFontSize(parseInt(e.target.value)) })} style={{ width: '100%' }}/>
              </div>
              <div style={rowStyle}>
                <span style={labelStyle}>{t('chart.drawing.textColor')}</span>
                <input type="color" value={drawing.textColor ?? (isTextNote ? palette.text : drawing.color)} onChange={(e) => onChange({ textColor: e.target.value })} style={{ width: 32, height: 24, padding: 0, border: '1px solid var(--nx-border)', borderRadius: 4, background: 'transparent', cursor: 'pointer' }}/>
              </div>
              {!isTextNote && (<>
              <div>
                <div style={{ ...labelStyle, marginBottom: 4 }}>{t('chart.drawing.hAlign')}</div>
                <SegmentedRow options={[
                    { value: 'left', label: t('chart.drawing.alignLeft') },
                    { value: 'center', label: t('chart.drawing.alignCenter') },
                    { value: 'right', label: t('chart.drawing.alignRight') },
                ]} value={drawing.textHAlign ?? 'center'} onSelect={(v) => onChange({ textHAlign: v as TextHAlign })} paletteBlueBg={palette.blueActiveBg} paletteTextMenu={palette.textMenu}/>
              </div>
              <div>
                <div style={{ ...labelStyle, marginBottom: 4 }}>{t('chart.drawing.vAlign')}</div>
                <SegmentedRow options={[
                    { value: 'top', label: t('chart.drawing.alignTop') },
                    { value: 'center', label: t('chart.drawing.alignMiddle') },
                    { value: 'bottom', label: t('chart.drawing.alignBottom') },
                ]} value={drawing.textVAlign ?? 'top'} onSelect={(v) => onChange({ textVAlign: v as TextVAlign })} paletteBlueBg={palette.blueActiveBg} paletteTextMenu={palette.textMenu}/>
              </div>
              </>)}
            </div>
          </SpringCollapse>
        </>)}

      
      {!isBrush && <SectionHeader id="nx-drawing-section-coords" label={t('chart.drawing.sectionCoordinates')} open={openSection === 'coords'} onToggle={() => toggleSection('coords')}/>}
      <SpringCollapse open={!isBrush && openSection === 'coords'} id="nx-drawing-section-coords">
        <div style={sectionBody}>
          {!isBrush && drawing.points.map((p, i) => (<div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ ...labelStyle, fontWeight: 600 }}>
                {t('chart.drawing.anchor', { n: i + 1 })}
              </div>
              <PosPriceField label={t('chart.drawing.price')} value={p.price} autoPrecision={autoPrecision} onCommit={(v) => setPointPrice(i, v)}/>
              <label style={rowStyle}>
                <span style={labelStyle}>{t('chart.drawing.time')}</span>
                <input type="datetime-local" value={toDatetimeLocal(p.time, labelZone)} onChange={(e) => {
                const ms = parseDatetimeLocal(e.target.value, labelZone);
                if (ms !== null)
                    setPointTime(i, ms);
            }} style={{
                padding: '4px 6px', background: 'var(--nx-bg-primary)',
                border: '1px solid var(--nx-border)', color: 'var(--nx-text-primary)',
                borderRadius: 4, fontSize: 10, fontFamily: 'inherit',
            }}/>
              </label>
            </div>))}
        </div>
      </SpringCollapse>

      
      <SectionHeader id="nx-drawing-section-visibility" label={t('chart.drawing.sectionVisibility')} open={openSection === 'visibility'} onToggle={() => toggleSection('visibility')}/>
      <SpringCollapse open={openSection === 'visibility'} id="nx-drawing-section-visibility">
        <div style={sectionBody}>
          <div style={{ display: 'flex', gap: 6 }}>
            <label style={{ ...checkLabel, flex: 1 }}>
              <input type="checkbox" checked={drawing.visible} onChange={(e) => onChange({ visible: e.target.checked })}/>
              {t('chart.drawing.visible')}
            </label>
            <label style={{ ...checkLabel, flex: 1 }}>
              <input type="checkbox" checked={!!drawing.locked} onChange={(e) => onChange({ locked: e.target.checked })}/>
              {t('chart.drawing.locked')}
            </label>
          </div>

          
          <div style={{ paddingTop: 6, borderTop: '1px solid var(--nx-border)' }}>
            <div style={{ ...labelStyle, marginBottom: 6 }}>{t('chart.drawing.visibleOnTfs')}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
              {SERVED_TIMEFRAMES.map(tf => (<label key={tf} style={{ ...checkLabel, gap: 4 }}>
                  <input type="checkbox" checked={isTfVisible(drawing.visibleTFs, tf)} onChange={() => onChange({ visibleTFs: toggleTfVisibility(drawing.visibleTFs, tf) })}/>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{tf}</span>
                </label>))}
            </div>
          </div>
        </div>
      </SpringCollapse>
    </GlassSurface>);
};
