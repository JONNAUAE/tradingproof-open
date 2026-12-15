import { indicatorVisibleForSymbol, type ActiveIndicator, type ChartType, type Timeframe } from '@/stores/chartStore';
import type { LiquidationsSettings } from '@/stores/orderFlow/liquidationsSlice';
import type { TradeBubblesSettings } from '@/stores/orderFlow/tradeBubblesSlice';
import type { SweepsSettings } from '@/stores/orderFlow/sweepsSlice';
import type { StopRunSettings } from '@/stores/orderFlow/stopRunSlice';
import type { ClusterMagnifierSettings } from '@/stores/orderFlow/clusterMagnifierSlice';
import type { FootprintStyleSettings } from '@/stores/orderFlow/footprintStyleSlice';
import { LIQUIDATIONS_DEFAULTS } from '@/stores/orderFlow/liquidationsSlice';
import { TRADE_BUBBLES_DEFAULTS } from '@/stores/orderFlow/tradeBubblesSlice';
import { SWEEPS_DEFAULTS } from '@/stores/orderFlow/sweepsSlice';
import { STOP_RUN_DEFAULTS } from '@/stores/orderFlow/stopRunSlice';
import { CLUSTER_MAGNIFIER_DEFAULTS } from '@/stores/orderFlow/clusterMagnifierSlice';
import { FOOTPRINT_STYLE_DEFAULTS } from '@/stores/orderFlow/footprintStyleSlice';
import { normalizeChartTypeParam, panePriceScaleOf, secondaryCountFor, GRID_LAYOUTS, MAX_SECONDARY_PANES, type GridLayout } from '@/lib/multichart/gridLayout';
import { INDICATOR_PALETTE } from '@/lib/designTokens';
import { isTimeframeAvailableFor, parseTimeframe, sourceFor, toCatalogTimeframe, TF_MS } from '@tp/types';
import { isFootprintTfFactor } from '@/lib/footprint/mergeCandles';
import { isMagnifierSymbol } from '@/lib/orderflow/clusterMagnifier/gate';
import { isDeltaCandlesIndicator } from '@/lib/footprint/deltaCandles';
import type { IndicatorCategory, IndicatorParam, IndicatorSourceRef } from '@tp/indicators';
import { mergeSeriesOpacity, parseSeriesOpacityMap } from '@tp/indicators';
import { parsePriceScaleMode, priceScaleModeOf, type PriceScaleMode } from '@/lib/percentPriceScale';
import { keepsSourceScale, sourceOutputsOf, sourceRefProblem } from '@tp/indicators';
import { defaultIndicatorPane, type PaneOccupant } from '@tp/indicators';
import { COMPARE_COLOR_RE, type CompareAddResult, type CompareOverlay } from '@/lib/compareOverlay';
import { applyPaneLayoutInput, applyPlacementInput, capturePanePrev, capturePlacementPrev, nextFreePane, restorePane, restorePlacement, type PaneApplyResult, type PaneLayoutTarget, } from '@/lib/paneLayout';
export const CHART_COMMAND_EVENT = 'chart:command';
export const CHART_COMMAND_RESULT_EVENT = 'chart:command:result';
export const CHART_COMMAND_KINDS = ['layer', 'view', 'indicator', 'pane', 'placement', 'compare'] as const;
export type ChartCommandKind = (typeof CHART_COMMAND_KINDS)[number];
export const LAYER_TARGETS = [
    'liquidations', 'trade_bubbles', 'sweeps', 'stop_run',
    'cluster_magnifier', 'footprint_style', 'volume', 'crosshair_sync',
] as const;
export type LayerTarget = (typeof LAYER_TARGETS)[number];
export const LAYER_OPS = ['enable', 'disable', 'toggle', 'set_params'] as const;
export type LayerOp = (typeof LAYER_OPS)[number];
export const VIEW_TARGETS = ['symbol', 'timeframe', 'chart_type', 'log_scale', 'go_to_date', 'price_scale', 'alert_markers'] as const;
export type ViewTarget = (typeof VIEW_TARGETS)[number];
export const INDICATOR_OPS = ['add', 'remove', 'toggle', 'update'] as const;
export type IndicatorOp = (typeof INDICATOR_OPS)[number];
export const COMPARE_OPS = ['add', 'remove', 'toggle', 'update', 'clear'] as const;
export type CompareOp = (typeof COMPARE_OPS)[number];
export const PLACEMENT_COMMAND_OPS = ['set', 'restore'] as const;
export type PlacementCommandOp = (typeof PLACEMENT_COMMAND_OPS)[number];
export const SYMBOL_RE = /^[a-z0-9]{5,20}$/;
export const INSTANCE_ID_RE = /^[A-Za-z0-9_:.-]{1,80}$/;
export const ACTION_ID_MEMORY_CAP = 200;
export type ChartCommandReason = 'invalid_payload' | 'unknown_kind' | 'unknown_layer' | 'unknown_op' | 'invalid_params' | 'unknown_view_target' | 'invalid_symbol' | 'invalid_timeframe' | 'timeframe_unavailable_for_source' | 'invalid_chart_type' | 'feature_disabled' | 'upgrade_required' | 'timeframe_unsupported' | 'invalid_value' | 'unchanged' | 'unknown_indicator' | 'cap_reached' | 'duplicate_instance' | 'not_active' | 'instance_mismatch' | 'duplicate_action' | 'internal_error' | 'not_placeable' | 'unsupported_pane' | 'z_conflict' | 'invalid_source' | 'compare_full' | 'already_compared';
export interface ChartCommandResult {
    applied: boolean;
    reason?: ChartCommandReason;
    actionId?: string;
}
export interface ChartCommandPrev {
    kind: ChartCommandKind;
    target: string;
    op: string;
    state: Record<string, unknown>;
}
export interface ChartCommandAck {
    actionId: string;
    ok: boolean;
    origin: 'mcp';
    prev: ChartCommandPrev | null;
    reason?: ChartCommandReason;
    unchanged?: true;
}
export interface OrderFlowCommandTarget {
    liquidations: Pick<LiquidationsSettings, 'enabled'>;
    tradeBubbles: Pick<TradeBubblesSettings, 'enabled'>;
    sweeps: Pick<SweepsSettings, 'enabled'>;
    stopRun: Pick<StopRunSettings, 'enabled'>;
    clusterMagnifier: Pick<ClusterMagnifierSettings, 'enabled'>;
    setLiquidations(patch: Partial<LiquidationsSettings>): void;
    setTradeBubbles(patch: Partial<TradeBubblesSettings>): void;
    setSweeps(patch: Partial<SweepsSettings>): void;
    setStopRun(patch: Partial<StopRunSettings>): void;
    setClusterMagnifier(patch: Partial<ClusterMagnifierSettings>): void;
    setFootprintStyle(patch: Partial<FootprintStyleSettings>): void;
}
export interface ChartCommandChartTarget {
    symbol: string;
    timeframe: Timeframe;
    chartType: ChartType;
    logScale: boolean;
    percentScale?: boolean;
    showVolume: boolean;
    activeIndicators: readonly ActiveIndicator[];
    setSymbol(symbol: string): void;
    setTimeframe(tf: Timeframe): void;
    setChartType(ct: ChartType): void;
    setLogScale(v: boolean): void;
    setPercentScale?(v: boolean): void;
    showAlertMarkers?: boolean;
    setShowAlertMarkers?(v: boolean): void;
    setShowVolume(v: boolean): void;
    navigateToTimestamp(time: number, tf?: string): void;
    addIndicator(indicator: Omit<ActiveIndicator, 'instanceId'> & {
        instanceId?: string;
    }): void;
    removeIndicator(instanceId: string): void;
    updateIndicator(instanceId: string, updates: Partial<ActiveIndicator>): void;
    toggleIndicator(instanceId: string): void;
    compareOverlays?: readonly CompareOverlay[];
    addCompareOverlay?(symbol: string, color?: string): CompareAddResult;
    removeCompareOverlay?(symbol: string): void;
    updateCompareOverlay?(symbol: string, patch: {
        color?: string;
        visible?: boolean;
    }): void;
    clearCompareOverlays?(): void;
}
export interface GridCommandTarget {
    syncCrosshair: boolean;
    syncCrosshairPrice: boolean;
    setSyncCrosshair(on: boolean): void;
    setSyncCrosshairPrice(on: boolean): void;
    layout?: unknown;
    panes?: unknown;
    setPanePriceScale?(i: number, mode: string): void;
}
export interface IndicatorMetaLike {
    params: readonly IndicatorParam[];
    category: IndicatorCategory | string;
    outputs?: readonly string[];
}
export interface ChartCommandDeps {
    orderFlow: OrderFlowCommandTarget;
    chart: ChartCommandChartTarget;
    grid: GridCommandTarget;
    registryHas(id: string): boolean;
    indicatorMeta?(id: string): IndicatorMetaLike | undefined;
    tierCap?: number;
    footprintFlagOn?: boolean;
    footprintTierOk?: boolean;
    orderFlowTierOk?: boolean;
    derivativesFlagOn?: boolean;
    footprintClusterFlagOn?: boolean;
    deltaCandlesFlagOn?: boolean;
    paneLayout?: PaneLayoutTarget;
    paneLayoutEnabled?: boolean;
}
function isPlainObject(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function finiteOrNull(v: unknown): number | null {
    if (typeof v === 'number')
        return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && v.trim() !== '') {
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }
    return null;
}
function boolOrNull(v: unknown): boolean | null {
    if (typeof v === 'boolean')
        return v;
    if (v === 1 || v === 0)
        return v === 1;
    if (typeof v === 'string') {
        const s = v.trim().toLowerCase();
        if (s === 'true' || s === 'on' || s === '1')
            return true;
        if (s === 'false' || s === 'off' || s === '0')
            return false;
    }
    return null;
}
function strOrNull(v: unknown): string | null {
    return typeof v === 'string' ? v : null;
}
const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
function coerceByDefaults<T extends object>(raw: unknown, defaults: object, allowed: readonly string[]): Partial<T> {
    const out: Record<string, unknown> = {};
    if (!isPlainObject(raw))
        return out as Partial<T>;
    const types = defaults as Record<string, unknown>;
    for (const k of allowed) {
        if (!hasOwn(raw, k) || raw[k] === undefined)
            continue;
        const v = raw[k];
        switch (typeof types[k]) {
            case 'boolean': {
                const b = boolOrNull(v);
                if (b !== null)
                    out[k] = b;
                break;
            }
            case 'number': {
                const n = finiteOrNull(v);
                if (n !== null)
                    out[k] = n;
                break;
            }
            case 'string': {
                if (typeof v === 'string')
                    out[k] = v;
                break;
            }
            default: break;
        }
    }
    return out as Partial<T>;
}
const seenActionIds = new Set<string>();
const seenActionOrder: string[] = [];
function rememberActionId(id: string): void {
    if (seenActionIds.has(id))
        return;
    seenActionIds.add(id);
    seenActionOrder.push(id);
    while (seenActionOrder.length > ACTION_ID_MEMORY_CAP) {
        const old = seenActionOrder.shift();
        if (old !== undefined)
            seenActionIds.delete(old);
    }
}
export function hasAppliedActionId(id: string): boolean {
    return seenActionIds.has(id);
}
let chartTypeBeforeFootprint: ChartType | null = null;
export function _resetChartCommandStateForTests(): void {
    seenActionIds.clear();
    seenActionOrder.length = 0;
    chartTypeBeforeFootprint = null;
}
type SliceLayerTarget = 'liquidations' | 'trade_bubbles' | 'sweeps' | 'stop_run' | 'cluster_magnifier';
const SLICE_DEFAULTS: Record<SliceLayerTarget, object> = {
    liquidations: LIQUIDATIONS_DEFAULTS,
    trade_bubbles: TRADE_BUBBLES_DEFAULTS,
    sweeps: SWEEPS_DEFAULTS,
    stop_run: STOP_RUN_DEFAULTS,
    cluster_magnifier: CLUSTER_MAGNIFIER_DEFAULTS,
};
const SLICE_PARAM_KEYS: Record<SliceLayerTarget, readonly string[]> = {
    liquidations: Object.keys(LIQUIDATIONS_DEFAULTS),
    trade_bubbles: Object.keys(TRADE_BUBBLES_DEFAULTS),
    sweeps: Object.keys(SWEEPS_DEFAULTS),
    stop_run: Object.keys(STOP_RUN_DEFAULTS),
    cluster_magnifier: Object.keys(CLUSTER_MAGNIFIER_DEFAULTS),
};
const FOOTPRINT_STYLE_KEYS: readonly string[] = Object.keys(FOOTPRINT_STYLE_DEFAULTS);
export function layerParamKeys(target: LayerTarget): readonly string[] {
    switch (target) {
        case 'liquidations':
        case 'trade_bubbles':
        case 'sweeps':
        case 'stop_run':
        case 'cluster_magnifier':
            return SLICE_PARAM_KEYS[target].filter((k) => k !== 'enabled');
        case 'footprint_style':
            return FOOTPRINT_STYLE_KEYS;
        case 'crosshair_sync':
            return ['time', 'price'];
        case 'volume':
            return [];
    }
}
function sliceEnabled(of: OrderFlowCommandTarget, target: SliceLayerTarget): boolean {
    switch (target) {
        case 'liquidations': return of.liquidations.enabled;
        case 'trade_bubbles': return of.tradeBubbles.enabled;
        case 'sweeps': return of.sweeps.enabled;
        case 'stop_run': return of.stopRun.enabled;
        case 'cluster_magnifier': return of.clusterMagnifier.enabled;
    }
}
function sliceSet(of: OrderFlowCommandTarget, target: SliceLayerTarget, patch: Record<string, unknown>): void {
    switch (target) {
        case 'liquidations':
            of.setLiquidations(patch as Partial<LiquidationsSettings>);
            return;
        case 'trade_bubbles':
            of.setTradeBubbles(patch as Partial<TradeBubblesSettings>);
            return;
        case 'sweeps':
            of.setSweeps(patch as Partial<SweepsSettings>);
            return;
        case 'stop_run':
            of.setStopRun(patch as Partial<StopRunSettings>);
            return;
        case 'cluster_magnifier':
            of.setClusterMagnifier(patch as Partial<ClusterMagnifierSettings>);
            return;
    }
}
function sliceEntryGate(deps: ChartCommandDeps, target: SliceLayerTarget): ChartCommandReason | null {
    if (target === 'liquidations' && deps.derivativesFlagOn === false)
        return 'feature_disabled';
    if (target === 'cluster_magnifier' && deps.footprintClusterFlagOn === false)
        return 'feature_disabled';
    if (deps.orderFlowTierOk === false)
        return 'upgrade_required';
    return null;
}
function applySliceLayer(deps: ChartCommandDeps, target: SliceLayerTarget, op: LayerOp, params: unknown): ChartCommandResult {
    const extra = coerceByDefaults<Record<string, unknown>>(params, SLICE_DEFAULTS[target], layerParamKeys(target));
    if (op === 'set_params') {
        if (Object.keys(extra).length === 0)
            return { applied: false, reason: 'invalid_params' };
        sliceSet(deps.orderFlow, target, extra);
        return { applied: true };
    }
    const cur = sliceEnabled(deps.orderFlow, target);
    const enabled = op === 'enable' ? true : op === 'disable' ? false : !cur;
    if (enabled) {
        const gate = sliceEntryGate(deps, target);
        if (gate !== null)
            return { applied: false, reason: gate };
    }
    sliceSet(deps.orderFlow, target, { ...extra, enabled });
    return { applied: true };
}
function footprintEntryGate(deps: ChartCommandDeps): ChartCommandReason | null {
    if (deps.footprintFlagOn === false)
        return 'feature_disabled';
    if (deps.footprintTierOk === false)
        return 'upgrade_required';
    if (!isFootprintTf(deps.chart.timeframe))
        return 'timeframe_unsupported';
    return null;
}
function isFootprintTf(tf: string): boolean {
    const minutes = Math.round(((TF_MS as Record<string, number>)[tf] ?? 0) / 60000);
    return isFootprintTfFactor(minutes);
}
function setFootprintOn(chart: ChartCommandChartTarget, on: boolean): boolean {
    const isFp = chart.chartType === 'footprint';
    if (on) {
        if (isFp)
            return false;
        chartTypeBeforeFootprint = chart.chartType;
        chart.setChartType('footprint');
        return true;
    }
    if (!isFp)
        return false;
    const prev = chartTypeBeforeFootprint ?? 'candlestick';
    chartTypeBeforeFootprint = null;
    chart.setChartType(prev === 'footprint' ? 'candlestick' : prev);
    return true;
}
function applyFootprintStyle(deps: ChartCommandDeps, op: LayerOp, params: unknown): ChartCommandResult {
    const patch = coerceByDefaults<FootprintStyleSettings>(params, FOOTPRINT_STYLE_DEFAULTS, FOOTPRINT_STYLE_KEYS);
    const hasPatch = Object.keys(patch).length > 0;
    if (op === 'set_params') {
        if (!hasPatch)
            return { applied: false, reason: 'invalid_params' };
        deps.orderFlow.setFootprintStyle(patch);
        return { applied: true };
    }
    const isFp = deps.chart.chartType === 'footprint';
    const on = op === 'enable' ? true : op === 'disable' ? false : !isFp;
    if (on && !isFp) {
        const gate = footprintEntryGate(deps);
        if (gate !== null)
            return { applied: false, reason: gate };
    }
    setFootprintOn(deps.chart, on);
    if (hasPatch)
        deps.orderFlow.setFootprintStyle(patch);
    return { applied: true };
}
function applyVolume(deps: ChartCommandDeps, op: LayerOp): ChartCommandResult {
    if (op === 'set_params')
        return { applied: false, reason: 'invalid_params' };
    const cur = deps.chart.showVolume;
    const next = op === 'enable' ? true : op === 'disable' ? false : !cur;
    deps.chart.setShowVolume(next);
    return { applied: true };
}
function crosshairPatch(params: unknown): {
    time: boolean | null;
    price: boolean | null;
} {
    if (!isPlainObject(params))
        return { time: null, price: null };
    const time = boolOrNull(params.time ?? params.syncCrosshair);
    const price = boolOrNull(params.price ?? params.syncCrosshairPrice);
    return { time, price };
}
function applyCrosshairSync(deps: ChartCommandDeps, op: LayerOp, params: unknown): ChartCommandResult {
    const { time, price } = crosshairPatch(params);
    if (op === 'set_params') {
        if (time === null && price === null)
            return { applied: false, reason: 'invalid_params' };
        if (time !== null)
            deps.grid.setSyncCrosshair(time);
        if (price !== null)
            deps.grid.setSyncCrosshairPrice(price);
        return { applied: true };
    }
    const cur = deps.grid.syncCrosshair;
    const next = op === 'enable' ? true : op === 'disable' ? false : !cur;
    deps.grid.setSyncCrosshair(next);
    if (price !== null)
        deps.grid.setSyncCrosshairPrice(price);
    return { applied: true };
}
function applyLayer(deps: ChartCommandDeps, target: string, op: string, params: unknown): ChartCommandResult {
    if (!(LAYER_TARGETS as readonly string[]).includes(target))
        return { applied: false, reason: 'unknown_layer' };
    if (!(LAYER_OPS as readonly string[]).includes(op))
        return { applied: false, reason: 'unknown_op' };
    const t = target as LayerTarget;
    const o = op as LayerOp;
    switch (t) {
        case 'liquidations':
        case 'trade_bubbles':
        case 'sweeps':
        case 'stop_run':
        case 'cluster_magnifier':
            return applySliceLayer(deps, t, o, params);
        case 'footprint_style':
            return applyFootprintStyle(deps, o, params);
        case 'volume':
            return applyVolume(deps, o);
        case 'crosshair_sync':
            return applyCrosshairSync(deps, o, params);
    }
}
function viewValue(raw: Record<string, unknown>, params: unknown): unknown {
    if (isPlainObject(params) && 'value' in params)
        return params.value;
    return raw.value;
}
function viewPane(raw: Record<string, unknown>, params: unknown): number | null | undefined {
    const v = isPlainObject(params) && 'pane' in params ? params.pane : raw.pane;
    if (v === undefined || v === null)
        return undefined;
    return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_SECONDARY_PANES ? v : null;
}
function paneAt(grid: GridCommandTarget, pane: number): {
    priceScale?: Exclude<PriceScaleMode, 'linear'>;
} | undefined {
    const list = Array.isArray(grid.panes) ? grid.panes : [];
    const p = list[pane - 1];
    return isPlainObject(p) ? (p as {
        priceScale?: Exclude<PriceScaleMode, 'linear'>;
    }) : undefined;
}
function applyPaneScale(deps: ChartCommandDeps, target: string, value: unknown, pane: number): ChartCommandResult {
    if (target !== 'price_scale' && target !== 'log_scale')
        return { applied: false, reason: 'unsupported_pane' };
    const grid = deps.grid;
    if (typeof grid.setPanePriceScale !== 'function')
        return { applied: false, reason: 'feature_disabled' };
    const layout = GRID_LAYOUTS.includes(grid.layout as GridLayout) ? (grid.layout as GridLayout) : '1';
    if (pane > secondaryCountFor(layout))
        return { applied: false, reason: 'unsupported_pane' };
    let mode: PriceScaleMode | null;
    if (target === 'log_scale') {
        const b = boolOrNull(value);
        if (b === false && panePriceScaleOf(paneAt(grid, pane)) === 'percent') {
            return { applied: false, reason: 'unchanged' };
        }
        mode = b === null ? null : b ? 'log' : 'linear';
    }
    else {
        mode = parsePriceScaleMode(value);
    }
    if (mode === null)
        return { applied: false, reason: 'invalid_value' };
    if (panePriceScaleOf(paneAt(grid, pane)) === mode) {
        return { applied: false, reason: 'unchanged' };
    }
    grid.setPanePriceScale(pane - 1, mode);
    return { applied: true };
}
function applyView(deps: ChartCommandDeps, target: string, op: string, value: unknown): ChartCommandResult {
    if (!(VIEW_TARGETS as readonly string[]).includes(target))
        return { applied: false, reason: 'unknown_view_target' };
    if (op !== 'set')
        return { applied: false, reason: 'unknown_op' };
    const chart = deps.chart;
    switch (target as ViewTarget) {
        case 'symbol': {
            const s = strOrNull(value)?.trim().toLowerCase() ?? null;
            if (s === null || !SYMBOL_RE.test(s))
                return { applied: false, reason: 'invalid_symbol' };
            if (s === (chart.symbol ?? '').toLowerCase())
                return { applied: false, reason: 'unchanged' };
            if (chart.chartType === 'footprint' && !isMagnifierSymbol(s))
                setFootprintOn(chart, false);
            chart.setSymbol(s);
            return { applied: true };
        }
        case 'timeframe': {
            const tf = parseTimeframe(strOrNull(value));
            if (tf === null)
                return { applied: false, reason: 'invalid_timeframe' };
            if (!isTimeframeAvailableFor(tf, sourceFor(chart.symbol))) {
                return { applied: false, reason: 'timeframe_unavailable_for_source' };
            }
            if (tf === chart.timeframe)
                return { applied: false, reason: 'unchanged' };
            if (chart.chartType === 'footprint' && !isFootprintTf(tf)) {
                return { applied: false, reason: 'timeframe_unsupported' };
            }
            chart.setTimeframe(tf);
            return { applied: true };
        }
        case 'chart_type': {
            const ct = normalizeChartTypeParam(typeof value === 'string' ? value.trim().toLowerCase() : value);
            if (ct === null)
                return { applied: false, reason: 'invalid_chart_type' };
            if (ct === 'footprint') {
                if (chart.chartType !== 'footprint') {
                    const gate = footprintEntryGate(deps);
                    if (gate !== null)
                        return { applied: false, reason: gate };
                }
                setFootprintOn(chart, true);
                return { applied: true };
            }
            chartTypeBeforeFootprint = null;
            chart.setChartType(ct);
            return { applied: true };
        }
        case 'log_scale': {
            const b = boolOrNull(value);
            if (b === null)
                return { applied: false, reason: 'invalid_value' };
            chart.setLogScale(b);
            return { applied: true };
        }
        case 'price_scale': {
            const mode = parsePriceScaleMode(value);
            if (mode === null)
                return { applied: false, reason: 'invalid_value' };
            if (mode === 'percent') {
                if (typeof chart.setPercentScale !== 'function')
                    return { applied: false, reason: 'feature_disabled' };
                chart.setPercentScale(true);
            }
            else if (mode === 'log') {
                chart.setLogScale(true);
                if (chart.percentScale === true)
                    chart.setPercentScale?.(false);
            }
            else {
                chart.setPercentScale?.(false);
                chart.setLogScale(false);
            }
            return { applied: true };
        }
        case 'alert_markers': {
            const b = boolOrNull(value);
            if (b === null)
                return { applied: false, reason: 'invalid_value' };
            if (typeof chart.setShowAlertMarkers !== 'function')
                return { applied: false, reason: 'feature_disabled' };
            chart.setShowAlertMarkers(b);
            return { applied: true };
        }
        case 'go_to_date': {
            let ms = finiteOrNull(value);
            if (ms === null && typeof value === 'string') {
                const parsed = Date.parse(value);
                ms = Number.isFinite(parsed) ? parsed : null;
            }
            if (ms === null || ms <= 0)
                return { applied: false, reason: 'invalid_value' };
            chart.navigateToTimestamp(Math.floor(ms));
            return { applied: true };
        }
    }
}
export const INDICATOR_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
export const INDICATOR_PANE_MAX = 32;
export function isValidIndicatorPane(v: unknown): v is number {
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= INDICATOR_PANE_MAX;
}
export const INDICATOR_LINE_WIDTH_MIN = 1;
export const INDICATOR_LINE_WIDTH_MAX = 10;
export function isValidIndicatorLineWidth(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v) && v >= INDICATOR_LINE_WIDTH_MIN && v <= INDICATOR_LINE_WIDTH_MAX;
}
export const INDICATOR_HIDDEN_OUTPUTS_MAX = 32;
const OUTPUT_SUFFIX_RE = /^[A-Za-z0-9_]{1,64}$/;
export function parseHiddenOutputs(v: unknown, _outputs?: readonly string[] | undefined): string[] | null {
    if (!Array.isArray(v) || v.length > INDICATOR_HIDDEN_OUTPUTS_MAX)
        return null;
    const out: string[] = [];
    for (const o of v) {
        if (typeof o !== 'string')
            return null;
        if (!OUTPUT_SUFFIX_RE.test(o))
            return null;
        out.push(o);
    }
    return out;
}
export function defaultPaneFor(id: string, category: string | undefined, occupants?: readonly PaneOccupant[]): number {
    if (id.startsWith('custom:'))
        return 0;
    return defaultIndicatorPane(id, category, occupants);
}
export function paneForNestedIndicator(id: string, category: string | undefined, sourcePane: number | undefined, currentPane: number | undefined, panesInUse: readonly number[]): number {
    const src = typeof sourcePane === 'number' && sourcePane > 0 ? sourcePane : 0;
    if (keepsSourceScale(id))
        return src;
    const def = defaultPaneFor(id, category);
    for (const p of [currentPane, def]) {
        if (typeof p === 'number' && Number.isInteger(p) && p > 0 && p <= INDICATOR_PANE_MAX && p !== src)
            return p;
    }
    const fresh = nextFreePane(panesInUse.filter((p) => typeof p === 'number' && p > 0));
    return fresh !== null && fresh <= INDICATOR_PANE_MAX ? fresh : def;
}
export function paneForPriceSource(id: string, category: string | undefined, currentPane: number | undefined): number {
    if (keepsSourceScale(id))
        return 0;
    return typeof currentPane === 'number' && Number.isInteger(currentPane) && currentPane > 0 && currentPane <= INDICATOR_PANE_MAX
        ? currentPane
        : defaultPaneFor(id, category);
}
function subPanesInUse(active: readonly ActiveIndicator[], exceptInstanceId: string | null): number[] {
    const out: number[] = [];
    for (const a of active) {
        if (a && a.instanceId !== exceptInstanceId && typeof a.pane === 'number' && a.pane > 0)
            out.push(a.pane);
    }
    return out;
}
export function sanitizeIndicatorParams(defs: readonly IndicatorParam[] | undefined, raw: unknown): Record<string, number | boolean | string> {
    const out: Record<string, number | boolean | string> = {};
    if (!defs || !isPlainObject(raw))
        return out;
    for (const d of defs) {
        if (!(d.key in raw))
            continue;
        const v = raw[d.key];
        if (d.type === 'number') {
            const n = finiteOrNull(v);
            if (n === null)
                continue;
            let c = n;
            if (typeof d.min === 'number')
                c = Math.max(d.min, c);
            if (typeof d.max === 'number')
                c = Math.min(d.max, c);
            out[d.key] = c;
        }
        else if (d.type === 'boolean') {
            const b = boolOrNull(v);
            if (b !== null)
                out[d.key] = b;
        }
        else if (d.type === 'select') {
            if (typeof v === 'string' && Array.isArray(d.options) && d.options.includes(v))
                out[d.key] = v;
        }
    }
    return out;
}
function resolveInstance(active: readonly ActiveIndicator[], id: string, instanceId: string | null): {
    inst: ActiveIndicator;
} | {
    reason: 'not_active' | 'instance_mismatch';
} {
    if (instanceId !== null) {
        const byInstance = active.find((a) => a.instanceId === instanceId);
        if (!byInstance)
            return { reason: 'not_active' };
        if (byInstance.id !== id)
            return { reason: 'instance_mismatch' };
        return { inst: byInstance };
    }
    const first = active.find((a) => a.id === id);
    return first ? { inst: first } : { reason: 'not_active' };
}
const NEW_INSTANCE_PLACEHOLDER = '\u0000new';
function parseCommandSource(raw: unknown, active: readonly ActiveIndicator[]): IndicatorSourceRef | null | undefined | 'invalid' {
    if (raw === undefined)
        return undefined;
    if (raw === null)
        return null;
    if (!isPlainObject(raw))
        return 'invalid';
    const instanceId = strOrNull(raw.instanceId);
    if (instanceId === null || !INSTANCE_ID_RE.test(instanceId))
        return 'invalid';
    let output: string | null = null;
    if (raw.output !== undefined && raw.output !== null) {
        output = strOrNull(raw.output);
        if (output === null)
            return 'invalid';
    }
    else {
        const src = active.find((a) => a.instanceId === instanceId);
        output = src ? (sourceOutputsOf(src.id)[0] ?? null) : null;
        if (output === null)
            return 'invalid';
    }
    return { instanceId, output };
}
function validSourceFor(active: readonly ActiveIndicator[], target: {
    instanceId: string;
    id: string;
}, ref: IndicatorSourceRef, symbol: string): ActiveIndicator | null {
    const src = active.find((a) => a.instanceId === ref.instanceId);
    if (!src || !indicatorVisibleForSymbol(src, symbol))
        return null;
    const candidate = { ...target, source: ref };
    const list = active.some((a) => a.instanceId === target.instanceId)
        ? active.map((a) => (a.instanceId === target.instanceId ? { ...a, source: ref } : a))
        : [...active, candidate];
    return sourceRefProblem(list, candidate, ref) === null ? src : null;
}
function applyIndicator(deps: ChartCommandDeps, id: string, op: string, params: unknown): ChartCommandResult {
    if (!(INDICATOR_OPS as readonly string[]).includes(op))
        return { applied: false, reason: 'unknown_op' };
    if (!deps.registryHas(id))
        return { applied: false, reason: 'unknown_indicator' };
    const p = isPlainObject(params) ? params : {};
    let instanceId: string | null = null;
    if (p.instanceId !== undefined && p.instanceId !== null) {
        const rawInstance = strOrNull(p.instanceId);
        if (rawInstance === null || !INSTANCE_ID_RE.test(rawInstance))
            return { applied: false, reason: 'invalid_params' };
        instanceId = rawInstance;
    }
    const chart = deps.chart;
    const active = Array.isArray(chart.activeIndicators) ? chart.activeIndicators : [];
    const meta = deps.indicatorMeta?.(id);
    switch (op as IndicatorOp) {
        case 'add': {
            const cap = typeof deps.tierCap === 'number' ? deps.tierCap : Infinity;
            let symbol: string | null = null;
            if (p.symbol !== undefined && p.symbol !== null) {
                if (typeof p.symbol !== 'string' || !SYMBOL_RE.test(p.symbol))
                    return { applied: false, reason: 'invalid_params' };
                symbol = p.symbol;
            }
            let global = false;
            if (p.global !== undefined && p.global !== null) {
                if (typeof p.global !== 'boolean')
                    return { applied: false, reason: 'invalid_params' };
                global = p.global;
            }
            if (global && (symbol !== null || instanceId === null))
                return { applied: false, reason: 'invalid_params' };
            let lineWidth: number | null = null;
            if (p.lineWidth !== undefined && p.lineWidth !== null) {
                if (!isValidIndicatorLineWidth(p.lineWidth))
                    return { applied: false, reason: 'invalid_params' };
                lineWidth = p.lineWidth;
            }
            let hiddenOutputs: string[] | null = null;
            if (p.hiddenOutputs !== undefined && p.hiddenOutputs !== null) {
                hiddenOutputs = parseHiddenOutputs(p.hiddenOutputs, meta?.outputs);
                if (hiddenOutputs === null)
                    return { applied: false, reason: 'invalid_params' };
            }
            let outputOpacity: Record<string, number> | undefined;
            if (p.opacity !== undefined && p.opacity !== null) {
                const parsed = parseSeriesOpacityMap(p.opacity, { allowNull: true });
                if (parsed === null)
                    return { applied: false, reason: 'invalid_params' };
                outputOpacity = mergeSeriesOpacity(undefined, parsed);
            }
            const srcParsed = parseCommandSource(p.source, active);
            if (srcParsed === 'invalid')
                return { applied: false, reason: 'invalid_source' };
            const capSymbol = symbol ?? chart.symbol;
            const activeOnSymbol = active.filter((a) => indicatorVisibleForSymbol(a, capSymbol)).length;
            if (activeOnSymbol >= cap)
                return { applied: false, reason: 'cap_reached' };
            if (instanceId !== null && active.some((a) => a.instanceId === instanceId)) {
                return { applied: false, reason: 'duplicate_instance' };
            }
            let visible = true;
            if (p.visible !== undefined && p.visible !== null) {
                if (typeof p.visible !== 'boolean')
                    return { applied: false, reason: 'invalid_params' };
                visible = p.visible;
            }
            let color = INDICATOR_PALETTE[active.length % INDICATOR_PALETTE.length];
            if (p.color !== undefined && p.color !== null) {
                if (typeof p.color !== 'string' || !INDICATOR_COLOR_RE.test(p.color))
                    return { applied: false, reason: 'invalid_params' };
                color = p.color;
            }
            const occupants = global ? active : active.filter((a) => indicatorVisibleForSymbol(a, capSymbol));
            let pane = defaultPaneFor(id, meta?.category, occupants);
            if (p.pane !== undefined && p.pane !== null) {
                if (!isValidIndicatorPane(p.pane))
                    return { applied: false, reason: 'invalid_params' };
                pane = p.pane;
            }
            let source: IndicatorSourceRef | null = null;
            if (srcParsed) {
                const srcInst = validSourceFor(active, { instanceId: instanceId ?? NEW_INSTANCE_PLACEHOLDER, id }, srcParsed, capSymbol);
                if (!srcInst)
                    return { applied: false, reason: 'invalid_source' };
                source = srcParsed;
                if (p.pane === undefined || p.pane === null) {
                    pane = paneForNestedIndicator(id, meta?.category, srcInst.pane, undefined, subPanesInUse(active, null));
                }
            }
            const defaults: Record<string, number | boolean | string> = {};
            for (const d of meta?.params ?? [])
                defaults[d.key] = d.default;
            const overrides = sanitizeIndicatorParams(meta?.params, p.params);
            chart.addIndicator({
                id,
                params: { ...defaults, ...overrides },
                visible,
                color,
                pane,
                ...(lineWidth !== null ? { lineWidth } : {}),
                ...(hiddenOutputs !== null ? { hiddenOutputs } : {}),
                ...(outputOpacity !== undefined ? { outputOpacity } : {}),
                ...(symbol !== null ? { symbol } : {}),
                ...(instanceId !== null ? { instanceId } : {}),
                ...(source !== null ? { source } : {}),
            });
            if (global && instanceId !== null)
                chart.updateIndicator(instanceId, { symbol: undefined });
            return { applied: true };
        }
        case 'remove': {
            const r = resolveInstance(active, id, instanceId);
            if (!('inst' in r))
                return { applied: false, reason: r.reason };
            chart.removeIndicator(r.inst.instanceId);
            return { applied: true };
        }
        case 'toggle': {
            const r = resolveInstance(active, id, instanceId);
            if (!('inst' in r))
                return { applied: false, reason: r.reason };
            chart.toggleIndicator(r.inst.instanceId);
            return { applied: true };
        }
        case 'update': {
            const r = resolveInstance(active, id, instanceId);
            if (!('inst' in r))
                return { applied: false, reason: r.reason };
            const inst = r.inst;
            const overrides = sanitizeIndicatorParams(meta?.params, p.params);
            const visible = boolOrNull(p.visible);
            const updates: Partial<ActiveIndicator> = {};
            if (Object.keys(overrides).length > 0)
                updates.params = { ...inst.params, ...overrides };
            if (visible !== null)
                updates.visible = visible;
            if (p.opacity !== undefined && p.opacity !== null) {
                const parsed = parseSeriesOpacityMap(p.opacity, { allowNull: true });
                if (parsed === null)
                    return { applied: false, reason: 'invalid_params' };
                if (Object.keys(parsed).length > 0)
                    updates.outputOpacity = mergeSeriesOpacity(inst.outputOpacity, parsed);
            }
            if (p.deltaCandles !== undefined && p.deltaCandles !== null) {
                if (typeof p.deltaCandles !== 'boolean' || !isDeltaCandlesIndicator(id))
                    return { applied: false, reason: 'invalid_params' };
                if (p.deltaCandles) {
                    if (deps.deltaCandlesFlagOn !== true)
                        return { applied: false, reason: 'feature_disabled' };
                    if (deps.orderFlowTierOk === false)
                        return { applied: false, reason: 'upgrade_required' };
                }
                updates.deltaCandles = p.deltaCandles;
            }
            let sourceUnchanged = false;
            if ('source' in p) {
                const sp = parseCommandSource(p.source, active);
                if (sp === 'invalid' || sp === undefined)
                    return { applied: false, reason: 'invalid_source' };
                const cur = inst.source ?? null;
                const same = sp === null ? cur === null : (cur !== null && cur.instanceId === sp.instanceId && cur.output === sp.output);
                if (same) {
                    sourceUnchanged = true;
                }
                else if (sp === null) {
                    updates.source = undefined;
                    updates.pane = paneForPriceSource(id, meta?.category, inst.pane);
                }
                else {
                    const srcInst = validSourceFor(active, inst, sp, inst.symbol ?? chart.symbol);
                    if (!srcInst)
                        return { applied: false, reason: 'invalid_source' };
                    updates.source = sp;
                    updates.pane = paneForNestedIndicator(id, meta?.category, srcInst.pane, inst.pane, subPanesInUse(active, inst.instanceId));
                }
            }
            if (p.pane !== undefined && p.pane !== null) {
                if (!isValidIndicatorPane(p.pane))
                    return { applied: false, reason: 'invalid_params' };
                if (p.pane !== inst.pane || updates.pane !== undefined)
                    updates.pane = p.pane;
            }
            if (Object.keys(updates).length === 0)
                return { applied: false, reason: sourceUnchanged ? 'unchanged' : 'invalid_params' };
            chart.updateIndicator(inst.instanceId, updates);
            return { applied: true };
        }
    }
}
function applyCompare(deps: ChartCommandDeps, target: string, op: string, params: unknown): ChartCommandResult {
    if (!(COMPARE_OPS as readonly string[]).includes(op))
        return { applied: false, reason: 'unknown_op' };
    const chart = deps.chart;
    if (!chart.addCompareOverlay || !chart.removeCompareOverlay || !chart.updateCompareOverlay || !chart.clearCompareOverlays) {
        return { applied: false, reason: 'feature_disabled' };
    }
    const list = Array.isArray(chart.compareOverlays) ? chart.compareOverlays : [];
    const p = isPlainObject(params) ? params : {};
    if (op === 'clear') {
        if (list.length === 0)
            return { applied: false, reason: 'unchanged' };
        chart.clearCompareOverlays();
        return { applied: true };
    }
    const symbol = target.trim().toLowerCase();
    if (!SYMBOL_RE.test(symbol))
        return { applied: false, reason: 'invalid_symbol' };
    let color: string | undefined;
    if (p.color !== undefined && p.color !== null) {
        if (typeof p.color !== 'string' || !COMPARE_COLOR_RE.test(p.color))
            return { applied: false, reason: 'invalid_params' };
        color = p.color;
    }
    let visible: boolean | undefined;
    if (p.visible !== undefined && p.visible !== null) {
        if (typeof p.visible !== 'boolean')
            return { applied: false, reason: 'invalid_params' };
        visible = p.visible;
    }
    const cur = list.find((o) => o.symbol === symbol);
    switch (op as CompareOp) {
        case 'add': {
            const r = chart.addCompareOverlay(symbol, color);
            if (r === 'full')
                return { applied: false, reason: 'compare_full' };
            if (r === 'duplicate')
                return { applied: false, reason: 'already_compared' };
            if (r !== 'added')
                return { applied: false, reason: 'invalid_symbol' };
            if (visible === false)
                chart.updateCompareOverlay(symbol, { visible: false });
            return { applied: true };
        }
        case 'remove':
            if (!cur)
                return { applied: false, reason: 'not_active' };
            chart.removeCompareOverlay(symbol);
            return { applied: true };
        case 'toggle':
            if (!cur)
                return { applied: false, reason: 'not_active' };
            chart.updateCompareOverlay(symbol, { visible: !cur.visible });
            return { applied: true };
        case 'update': {
            if (!cur)
                return { applied: false, reason: 'not_active' };
            if (color === undefined && visible === undefined)
                return { applied: false, reason: 'invalid_params' };
            chart.updateCompareOverlay(symbol, { ...(color !== undefined ? { color } : {}), ...(visible !== undefined ? { visible } : {}) });
            return { applied: true };
        }
        default:
            return { applied: false, reason: 'unknown_op' };
    }
}
function placementActionId(raw: Record<string, unknown>): string | undefined {
    return strOrNull(raw.actionId) ?? strOrNull(raw.id) ?? undefined;
}
function placementOp(raw: Record<string, unknown>): PlacementCommandOp | null {
    if (raw.op === undefined || raw.op === null)
        return 'set';
    const op = strOrNull(raw.op);
    return op !== null && (PLACEMENT_COMMAND_OPS as readonly string[]).includes(op) ? (op as PlacementCommandOp) : null;
}
function placementParams(raw: Record<string, unknown>): unknown | null {
    const params = raw.params;
    const target = strOrNull(raw.target);
    if (!isPlainObject(params))
        return params;
    if (params.layer === undefined && target !== null)
        return { ...params, layer: target };
    if (target !== null && params.layer !== target)
        return null;
    return params;
}
function applyPlacementKind(kind: 'pane' | 'placement', raw: Record<string, unknown>, deps: ChartCommandDeps): ChartCommandResult {
    const actionId = placementActionId(raw);
    const withId = (r: ChartCommandResult): ChartCommandResult => (actionId !== undefined ? { ...r, actionId } : r);
    if (actionId !== undefined && seenActionIds.has(actionId))
        return withId({ applied: false, reason: 'duplicate_action' });
    const target = deps.paneLayout;
    if (!target || deps.paneLayoutEnabled !== true)
        return withId({ applied: false, reason: 'feature_disabled' });
    const op = placementOp(raw);
    if (op === null)
        return withId({ applied: false, reason: 'unknown_op' });
    let res: PaneApplyResult;
    if (kind === 'pane') {
        res = op === 'set' ? applyPaneLayoutInput(raw.params, target, deps.chart) : restorePane(raw.params, target, deps.chart);
    }
    else {
        const params = placementParams(raw);
        if (params === null)
            return withId({ applied: false, reason: 'invalid_params' });
        res = op === 'set' ? applyPlacementInput(params, target, deps.chart) : restorePlacement(params, target, deps.chart);
    }
    const out: ChartCommandResult = res.applied ? { applied: true } : { applied: false, reason: res.reason ?? 'invalid_params' };
    if (out.applied && actionId !== undefined)
        rememberActionId(actionId);
    return withId(out);
}
export function applyChartCommand(raw: unknown, deps: ChartCommandDeps): ChartCommandResult {
    try {
        if (!isPlainObject(raw))
            return { applied: false, reason: 'invalid_payload' };
        const kind = strOrNull(raw.kind);
        if (kind === null)
            return { applied: false, reason: 'invalid_payload' };
        const actionId = strOrNull(raw.actionId) ?? undefined;
        const withId = (r: ChartCommandResult): ChartCommandResult => (actionId !== undefined ? { ...r, actionId } : r);
        if (!(CHART_COMMAND_KINDS as readonly string[]).includes(kind))
            return withId({ applied: false, reason: 'unknown_kind' });
        if (kind === 'pane' || kind === 'placement')
            return applyPlacementKind(kind, raw, deps);
        if (actionId !== undefined && seenActionIds.has(actionId))
            return withId({ applied: false, reason: 'duplicate_action' });
        const target = strOrNull(raw.target);
        const op = strOrNull(raw.op) ?? (kind === 'view' ? 'set' : null);
        if (target === null)
            return withId({ applied: false, reason: 'invalid_payload' });
        if (op === null)
            return withId({ applied: false, reason: 'unknown_op' });
        let res: ChartCommandResult;
        switch (kind as Exclude<ChartCommandKind, 'pane' | 'placement'>) {
            case 'layer':
                res = applyLayer(deps, target, op, raw.params);
                break;
            case 'view': {
                const pane = viewPane(raw, raw.params);
                if (pane === null) {
                    res = { applied: false, reason: 'unsupported_pane' };
                    break;
                }
                if (pane !== undefined) {
                    res = op !== 'set' ? { applied: false, reason: 'unknown_op' }
                        : !(VIEW_TARGETS as readonly string[]).includes(target) ? { applied: false, reason: 'unknown_view_target' }
                            : applyPaneScale(deps, target, viewValue(raw, raw.params), pane);
                    break;
                }
                res = applyView(deps, target, op, viewValue(raw, raw.params));
                break;
            }
            case 'indicator':
                res = applyIndicator(deps, target, op, raw.params);
                break;
            case 'compare':
                res = applyCompare(deps, target, op, raw.params);
                break;
        }
        if (res.applied && actionId !== undefined)
            rememberActionId(actionId);
        return withId(res);
    }
    catch {
        return { applied: false, reason: 'internal_error' };
    }
}
function prevOf(kind: ChartCommandKind, target: string, op: string, state: Record<string, unknown>): ChartCommandPrev {
    return { kind, target, op, state };
}
function capturePrevLayer(deps: ChartCommandDeps, target: string, op: string): ChartCommandPrev | null {
    if (!(LAYER_TARGETS as readonly string[]).includes(target))
        return null;
    if (!(LAYER_OPS as readonly string[]).includes(op))
        return null;
    const t = target as LayerTarget;
    switch (t) {
        case 'liquidations':
        case 'trade_bubbles':
        case 'sweeps':
        case 'stop_run':
        case 'cluster_magnifier':
            if (op === 'set_params')
                return null;
            return prevOf('layer', target, op, { enabled: sliceEnabled(deps.orderFlow, t) });
        case 'footprint_style':
            if (op === 'set_params')
                return null;
            return prevOf('layer', target, op, { chartType: deps.chart.chartType });
        case 'volume':
            if (op === 'set_params')
                return null;
            return prevOf('layer', target, op, { showVolume: deps.chart.showVolume });
        case 'crosshair_sync':
            return prevOf('layer', target, op, {
                syncCrosshair: deps.grid.syncCrosshair,
                syncCrosshairPrice: deps.grid.syncCrosshairPrice,
            });
    }
}
function capturePrevView(deps: ChartCommandDeps, target: string): ChartCommandPrev | null {
    if (!(VIEW_TARGETS as readonly string[]).includes(target))
        return null;
    const chart = deps.chart;
    switch (target as ViewTarget) {
        case 'symbol':
            return prevOf('view', target, 'set', { symbol: chart.symbol, chartType: chart.chartType });
        case 'timeframe':
            return prevOf('view', target, 'set', { timeframe: toCatalogTimeframe(chart.timeframe) });
        case 'chart_type':
            return prevOf('view', target, 'set', { chartType: chart.chartType });
        case 'log_scale':
            return prevOf('view', target, 'set', { logScale: chart.logScale });
        case 'price_scale':
            return prevOf('view', target, 'set', { priceScale: priceScaleModeOf(chart) });
        case 'alert_markers':
            return prevOf('view', target, 'set', { alertMarkers: chart.showAlertMarkers !== false });
        case 'go_to_date':
            return null;
    }
}
function capturePrevIndicator(deps: ChartCommandDeps, id: string, op: string, params: unknown): ChartCommandPrev | null {
    if (!(INDICATOR_OPS as readonly string[]).includes(op))
        return null;
    const active = Array.isArray(deps.chart.activeIndicators) ? deps.chart.activeIndicators : [];
    const p = isPlainObject(params) ? params : {};
    let instanceId: string | null = null;
    if (p.instanceId !== undefined && p.instanceId !== null) {
        const rawInstance = strOrNull(p.instanceId);
        if (rawInstance === null || !INSTANCE_ID_RE.test(rawInstance))
            return null;
        instanceId = rawInstance;
    }
    switch (op as IndicatorOp) {
        case 'add':
            return null;
        case 'remove': {
            const r = resolveInstance(active, id, instanceId);
            if (!('inst' in r))
                return null;
            return prevOf('indicator', id, op, { indicator: { ...r.inst } });
        }
        case 'toggle': {
            const r = resolveInstance(active, id, instanceId);
            if (!('inst' in r))
                return null;
            return prevOf('indicator', id, op, { instanceId: r.inst.instanceId, visible: r.inst.visible });
        }
        case 'update': {
            const r = resolveInstance(active, id, instanceId);
            if (!('inst' in r))
                return null;
            return prevOf('indicator', id, op, {
                instanceId: r.inst.instanceId,
                params: { ...r.inst.params },
                visible: r.inst.visible,
                ...(r.inst.outputOpacity ? { outputOpacity: { ...r.inst.outputOpacity } } : {}),
                ...('source' in p ? { source: r.inst.source ? { ...r.inst.source } : null } : {}),
                ...('source' in p && typeof r.inst.pane === 'number' ? { pane: r.inst.pane } : {}),
            });
        }
    }
}
function capturePrevPlacementKind(kind: 'pane' | 'placement', raw: Record<string, unknown>, deps: ChartCommandDeps): ChartCommandPrev | null {
    const target = deps.paneLayout;
    if (!target || deps.paneLayoutEnabled !== true)
        return null;
    if (placementOp(raw) === null)
        return null;
    if (kind === 'pane') {
        return prevOf('pane', 'layout', 'restore', capturePanePrev(target, deps.chart) as unknown as Record<string, unknown>);
    }
    const params = placementParams(raw);
    if (params === null)
        return null;
    const st = capturePlacementPrev(params, target, deps.chart);
    if (st === null)
        return null;
    return prevOf('placement', st.layer, 'restore', st as unknown as Record<string, unknown>);
}
export function capturePrevState(raw: unknown, deps: ChartCommandDeps): ChartCommandPrev | null {
    try {
        if (!isPlainObject(raw))
            return null;
        const kind = strOrNull(raw.kind);
        if (kind === 'pane' || kind === 'placement')
            return capturePrevPlacementKind(kind, raw, deps);
        const target = strOrNull(raw.target);
        if (kind === null || target === null)
            return null;
        const op = strOrNull(raw.op) ?? (kind === 'view' ? 'set' : null);
        if (op === null)
            return null;
        switch (kind) {
            case 'layer': return capturePrevLayer(deps, target, op);
            case 'view': {
                const pane = viewPane(raw, raw.params);
                if (pane === null)
                    return null;
                if (pane !== undefined) {
                    if (target !== 'price_scale' && target !== 'log_scale')
                        return null;
                    const cur = panePriceScaleOf(paneAt(deps.grid, pane));
                    return prevOf('view', 'price_scale', 'set', { priceScale: cur, pane });
                }
                return capturePrevView(deps, target);
            }
            case 'indicator': return capturePrevIndicator(deps, target, op, raw.params);
            default: return null;
        }
    }
    catch {
        return null;
    }
}
export function buildChartCommandAck(res: ChartCommandResult, prev: ChartCommandPrev | null, raw?: unknown): ChartCommandAck | null {
    if (res.actionId === undefined)
        return null;
    if (res.applied)
        return { actionId: res.actionId, ok: true, origin: 'mcp', prev: prev ?? null };
    if (!isPlainObject(raw) || raw.kind !== 'view')
        return null;
    if (res.reason === undefined || res.reason === 'duplicate_action')
        return null;
    if (res.reason === 'unchanged') {
        return { actionId: res.actionId, ok: true, origin: 'mcp', prev: prev ?? null, unchanged: true };
    }
    return { actionId: res.actionId, ok: false, origin: 'mcp', prev: null, reason: res.reason };
}
