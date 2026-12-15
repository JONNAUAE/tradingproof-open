import { indicatorVisibleForSymbol, normalizeIndicatorSymbol, type ActiveIndicator, type ChartState, type ChartType, } from '@/stores/chartStore';
import { toCatalogTimeframe, type TimeframeId as Timeframe } from '@tp/types';
import { colors } from '@/lib/designTokens';
import { mergeSeriesOpacity, parseSeriesOpacityMap } from '@tp/indicators';
import { INDICATOR_BY_ID, defaultIndicatorPane, type PaneOccupant } from '@tp/indicators';
import { DEEP_LINK_TIMEFRAMES } from '@/lib/deepLink';
import { parseSourceRef } from '@tp/indicators';
import { applyCompareOverlayList, sanitizeCompareOverlays, type CompareOverlay } from '@/lib/compareOverlay';
import { PANE_CHART_TYPES, sanitizePersistedGrid, type GridLayout, type GridPane, } from '@/lib/multichart/gridLayout';
import { layoutOrderFlow2FromBlob, sanitizeLayoutOrderFlow2, type LayoutOrderFlow2 } from '@/lib/orderflow2/layout';
export const WORKSPACE_LAYOUT_CAP = 10;
export const LAYOUT_SCHEMA_VERSION = 3 as const;
const SUPPORTED_LAYOUT_VERSIONS: ReadonlySet<number> = new Set([1, 2, 3]);
const LEGACY_LAYOUT_VERSIONS: ReadonlySet<number> = new Set([1, 2]);
export const LAYOUT_TIMEFRAMES: readonly Timeframe[] = DEEP_LINK_TIMEFRAMES;
export const LAYOUT_CHART_TYPES: readonly ChartType[] = PANE_CHART_TYPES;
export interface LayoutPanels {
    sidebarOpen: boolean;
    orderBookOpen: boolean;
    alertsPanelOpen: boolean;
    objectTreeOpen: boolean;
    dataWindowOpen: boolean;
}
export interface LayoutAppearance {
    bullColor: string;
    bearColor: string;
    pricePrecision: number;
    showGrid: boolean;
    showCountdown: boolean;
    showLastPriceLine: boolean;
    showBidAsk: boolean;
    showStatusOHLCV: boolean;
    showIndicatorValues: boolean;
    logScale: boolean;
    percentScale: boolean;
    invertScale: boolean;
    wheelMode: 'zoom' | 'scroll';
}
export interface LayoutGrid {
    layout: GridLayout;
    panes: GridPane[];
    syncCrosshair: boolean;
    syncCrosshairPrice: boolean;
}
export interface WorkspaceLayoutState {
    v: typeof LAYOUT_SCHEMA_VERSION;
    symbol: string;
    timeframe: Timeframe;
    chartType: ChartType;
    activeIndicators: ActiveIndicator[];
    panels: LayoutPanels;
    appearance?: LayoutAppearance;
    grid?: LayoutGrid;
    compareOverlays?: CompareOverlay[];
    orderflow2?: LayoutOrderFlow2;
}
export interface ApplyScope {
    chart: boolean;
    panels: boolean;
    grid: boolean;
}
export const FULL_APPLY_SCOPE: ApplyScope = Object.freeze({ chart: true, panels: true, grid: true });
export type LayoutCaptureSource = Pick<ChartState, 'symbol' | 'timeframe' | 'chartType' | 'activeIndicators' | 'sidebarOpen' | 'orderBookOpen' | 'alertsPanelOpen' | 'objectTreeOpen' | 'dataWindowOpen'> & Partial<Pick<ChartState, 'compareOverlays'>>;
export type LayoutAppearanceSource = Pick<ChartState, 'bullColor' | 'bearColor' | 'pricePrecision' | 'showGrid' | 'showCountdown' | 'showLastPriceLine' | 'showBidAsk' | 'showStatusOHLCV' | 'showIndicatorValues' | 'logScale' | 'invertScale' | 'wheelMode'> & Partial<Pick<ChartState, 'percentScale'>>;
export interface LayoutCaptureExtras {
    appearance?: LayoutAppearanceSource;
    grid?: unknown;
    orderflow2?: unknown;
}
export type LayoutApplyTarget = Pick<ChartState, 'symbol' | 'timeframe' | 'chartType' | 'activeIndicators' | 'setSymbol' | 'setTimeframe' | 'setChartType' | 'addIndicator' | 'removeIndicator' | 'setSidebarOpen' | 'setOrderBookOpen' | 'setAlertsPanelOpen' | 'setObjectTreeOpen' | 'setDataWindowOpen'> & Partial<Pick<ChartState, 'bullColor' | 'bearColor' | 'pricePrecision' | 'showGrid' | 'showCountdown' | 'showLastPriceLine' | 'showBidAsk' | 'showStatusOHLCV' | 'showIndicatorValues' | 'logScale' | 'invertScale' | 'wheelMode' | 'percentScale' | 'setPercentScale' | 'setBullColor' | 'setBearColor' | 'setPricePrecision' | 'setShowGrid' | 'setShowCountdown' | 'setShowLastPriceLine' | 'setShowBidAsk' | 'setShowStatusOHLCV' | 'setShowIndicatorValues' | 'setLogScale' | 'setInvertScale' | 'setWheelMode' | 'compareOverlays' | 'addCompareOverlay' | 'removeCompareOverlay' | 'updateCompareOverlay'>>;
function isPlainObject(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}
const SYMBOL_RE = /^[a-z0-9]{3,20}$/;
export function sanitizeIndicator(raw: unknown): ActiveIndicator | null {
    if (!isPlainObject(raw))
        return null;
    if (typeof raw.instanceId !== 'string' || raw.instanceId.length === 0)
        return null;
    if (typeof raw.id !== 'string' || raw.id.length === 0)
        return null;
    if (!isPlainObject(raw.params))
        return null;
    let symbol: string | undefined;
    if (raw.symbol !== undefined && raw.symbol !== null && raw.symbol !== '') {
        if (typeof raw.symbol !== 'string')
            return null;
        const norm = normalizeIndicatorSymbol(raw.symbol);
        if (!SYMBOL_RE.test(norm))
            return null;
        symbol = norm;
    }
    const params: Record<string, number | boolean | string> = {};
    for (const [k, v] of Object.entries(raw.params)) {
        if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string')
            params[k] = v;
    }
    const out: ActiveIndicator = {
        instanceId: raw.instanceId,
        id: raw.id,
        params,
        visible: typeof raw.visible === 'boolean' ? raw.visible : true,
    };
    if (typeof raw.color === 'string')
        out.color = raw.color;
    if (typeof raw.lineWidth === 'number' && Number.isFinite(raw.lineWidth))
        out.lineWidth = raw.lineWidth;
    if (Array.isArray(raw.hiddenOutputs)) {
        out.hiddenOutputs = raw.hiddenOutputs.filter((h): h is string => typeof h === 'string');
    }
    if (raw.outputOpacity !== undefined) {
        const op = parseSeriesOpacityMap(raw.outputOpacity);
        const merged = op ? mergeSeriesOpacity(undefined, op) : undefined;
        if (merged)
            out.outputOpacity = merged;
    }
    if (typeof raw.pane === 'number' && Number.isInteger(raw.pane) && raw.pane >= 0)
        out.pane = raw.pane;
    if (symbol !== undefined)
        out.symbol = symbol;
    if (raw.deltaCandles === true && (raw.id === 'delta_volume' || raw.id === 'cvd'))
        out.deltaCandles = true;
    const source = parseSourceRef(raw.source);
    if (source)
        out.source = source;
    return out;
}
export const APPEARANCE_DEFAULTS: Readonly<LayoutAppearance> = Object.freeze({
    bullColor: colors.green,
    bearColor: colors.red,
    pricePrecision: -1,
    showGrid: true,
    showCountdown: true,
    showLastPriceLine: true,
    showBidAsk: false,
    showStatusOHLCV: true,
    showIndicatorValues: true,
    logScale: false,
    percentScale: false,
    invertScale: false,
    wheelMode: 'zoom',
});
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
function sanitizeHex(v: unknown, fallback: string): string {
    return typeof v === 'string' && HEX_RE.test(v.trim()) ? v.trim() : fallback;
}
function sanitizeBool(v: unknown, fallback: boolean): boolean {
    return typeof v === 'boolean' ? v : fallback;
}
function sanitizePrecision(v: unknown, fallback: number): number {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < -1 || v > 8)
        return fallback;
    return v;
}
export function sanitizeAppearance(raw: unknown): LayoutAppearance | null {
    if (!isPlainObject(raw))
        return null;
    const d = APPEARANCE_DEFAULTS;
    return {
        bullColor: sanitizeHex(raw.bullColor, d.bullColor),
        bearColor: sanitizeHex(raw.bearColor, d.bearColor),
        pricePrecision: sanitizePrecision(raw.pricePrecision, d.pricePrecision),
        showGrid: sanitizeBool(raw.showGrid, d.showGrid),
        showCountdown: sanitizeBool(raw.showCountdown, d.showCountdown),
        showLastPriceLine: sanitizeBool(raw.showLastPriceLine, d.showLastPriceLine),
        showBidAsk: sanitizeBool(raw.showBidAsk, d.showBidAsk),
        showStatusOHLCV: sanitizeBool(raw.showStatusOHLCV, d.showStatusOHLCV),
        showIndicatorValues: sanitizeBool(raw.showIndicatorValues, d.showIndicatorValues),
        logScale: sanitizeBool(raw.logScale, d.logScale),
        percentScale: sanitizeBool(raw.percentScale, d.percentScale) && !sanitizeBool(raw.logScale, d.logScale),
        invertScale: sanitizeBool(raw.invertScale, d.invertScale),
        wheelMode: raw.wheelMode === 'scroll' ? 'scroll' : 'zoom',
    };
}
export function sanitizeGrid(raw: unknown): LayoutGrid | null {
    if (!isPlainObject(raw))
        return null;
    const g = sanitizePersistedGrid(raw);
    return { layout: g.layout, panes: g.panes, syncCrosshair: g.syncCrosshair, syncCrosshairPrice: g.syncCrosshairPrice };
}
export function captureLayout(s: LayoutCaptureSource, extras: LayoutCaptureExtras = {}): WorkspaceLayoutState {
    const symbol = String(s.symbol).toLowerCase();
    const out: WorkspaceLayoutState = {
        v: LAYOUT_SCHEMA_VERSION,
        symbol,
        timeframe: toCatalogTimeframe(s.timeframe),
        chartType: s.chartType,
        activeIndicators: (Array.isArray(s.activeIndicators) ? s.activeIndicators : [])
            .filter(i => isPlainObject(i) && indicatorVisibleForSymbol(i as ActiveIndicator, symbol))
            .map(i => sanitizeIndicator(JSON.parse(JSON.stringify(i))))
            .filter((i): i is ActiveIndicator => i !== null),
        panels: {
            sidebarOpen: !!s.sidebarOpen,
            orderBookOpen: !!s.orderBookOpen,
            alertsPanelOpen: !!s.alertsPanelOpen,
            objectTreeOpen: !!s.objectTreeOpen,
            dataWindowOpen: !!s.dataWindowOpen,
        },
    };
    if (extras.appearance !== undefined) {
        const a = sanitizeAppearance(extras.appearance);
        if (a)
            out.appearance = a;
    }
    if (extras.grid !== undefined) {
        const g = sanitizeGrid(extras.grid);
        if (g)
            out.grid = g;
    }
    if (Array.isArray(s.compareOverlays))
        out.compareOverlays = sanitizeCompareOverlays(s.compareOverlays);
    if (extras.orderflow2 !== undefined) {
        const o = sanitizeLayoutOrderFlow2(extras.orderflow2);
        if (o)
            out.orderflow2 = o;
    }
    return out;
}
export function sanitizeLayoutState(raw: unknown): WorkspaceLayoutState | null {
    if (!isPlainObject(raw))
        return null;
    if (typeof raw.v !== 'number' || !SUPPORTED_LAYOUT_VERSIONS.has(raw.v))
        return null;
    const legacy = LEGACY_LAYOUT_VERSIONS.has(raw.v);
    const symbol = typeof raw.symbol === 'string' ? raw.symbol.toLowerCase() : '';
    if (!SYMBOL_RE.test(symbol))
        return null;
    if (!LAYOUT_TIMEFRAMES.includes(raw.timeframe as Timeframe))
        return null;
    if (!LAYOUT_CHART_TYPES.includes(raw.chartType as ChartType))
        return null;
    const indicators = Array.isArray(raw.activeIndicators)
        ? raw.activeIndicators
            .map(i => (legacy && isPlainObject(i) ? sanitizeIndicator({ ...i, symbol: undefined }) : sanitizeIndicator(i)))
            .filter((i): i is ActiveIndicator => i !== null)
            .filter(i => i.symbol === undefined || i.symbol === symbol)
        : [];
    const p = isPlainObject(raw.panels) ? raw.panels : {};
    const panels: LayoutPanels = {
        sidebarOpen: typeof p.sidebarOpen === 'boolean' ? p.sidebarOpen : true,
        orderBookOpen: typeof p.orderBookOpen === 'boolean' ? p.orderBookOpen : false,
        alertsPanelOpen: typeof p.alertsPanelOpen === 'boolean' ? p.alertsPanelOpen : false,
        objectTreeOpen: typeof p.objectTreeOpen === 'boolean' ? p.objectTreeOpen : false,
        dataWindowOpen: typeof p.dataWindowOpen === 'boolean' ? p.dataWindowOpen : false,
    };
    const out: WorkspaceLayoutState = {
        v: LAYOUT_SCHEMA_VERSION,
        symbol,
        timeframe: raw.timeframe as Timeframe,
        chartType: raw.chartType as ChartType,
        activeIndicators: indicators,
        panels,
    };
    if (raw.appearance !== undefined) {
        const a = sanitizeAppearance(raw.appearance);
        if (a)
            out.appearance = a;
    }
    if (raw.grid !== undefined) {
        const g = sanitizeGrid(raw.grid);
        if (g)
            out.grid = g;
    }
    if (Array.isArray(raw.compareOverlays))
        out.compareOverlays = sanitizeCompareOverlays(raw.compareOverlays);
    if (raw.orderflow2 !== undefined) {
        const o = layoutOrderFlow2FromBlob(raw.orderflow2);
        if (o)
            out.orderflow2 = o;
    }
    return out;
}
function applyAppearance(a: LayoutAppearance, store: LayoutApplyTarget): void {
    if (store.setBullColor && a.bullColor !== store.bullColor)
        store.setBullColor(a.bullColor);
    if (store.setBearColor && a.bearColor !== store.bearColor)
        store.setBearColor(a.bearColor);
    if (store.setPricePrecision && a.pricePrecision !== store.pricePrecision)
        store.setPricePrecision(a.pricePrecision);
    if (store.setShowGrid && a.showGrid !== store.showGrid)
        store.setShowGrid(a.showGrid);
    if (store.setShowCountdown && a.showCountdown !== store.showCountdown)
        store.setShowCountdown(a.showCountdown);
    if (store.setShowLastPriceLine && a.showLastPriceLine !== store.showLastPriceLine)
        store.setShowLastPriceLine(a.showLastPriceLine);
    if (store.setShowBidAsk && a.showBidAsk !== store.showBidAsk)
        store.setShowBidAsk(a.showBidAsk);
    if (store.setShowStatusOHLCV && a.showStatusOHLCV !== store.showStatusOHLCV)
        store.setShowStatusOHLCV(a.showStatusOHLCV);
    if (store.setShowIndicatorValues && a.showIndicatorValues !== store.showIndicatorValues)
        store.setShowIndicatorValues(a.showIndicatorValues);
    if (store.setLogScale && a.logScale !== store.logScale)
        store.setLogScale(a.logScale);
    if (store.setPercentScale && a.percentScale !== store.percentScale)
        store.setPercentScale(a.percentScale);
    if (store.setInvertScale && a.invertScale !== store.invertScale)
        store.setInvertScale(a.invertScale);
    if (store.setWheelMode && a.wheelMode !== store.wheelMode)
        store.setWheelMode(a.wheelMode);
}
export interface ApplyLayoutOptions {
    indicatorCap?: number;
}
export interface ApplyLayoutResult {
    indicatorsSkippedByCap: number;
}
export interface LayoutIndicatorPlan {
    remove: string[];
    add: ActiveIndicator[];
    skippedByCap: number;
    unchanged: boolean;
}
const INSTANCE_ID_MAX_LEN = 80;
function remapInstanceId(base: string, symbol: string, used: ReadonlySet<string>): string {
    for (let n = 1;; n++) {
        const suffix = n === 1 ? `_${symbol}` : `_${symbol}_${n}`;
        const candidate = `${base.slice(0, Math.max(1, INSTANCE_ID_MAX_LEN - suffix.length))}${suffix}`;
        if (!used.has(candidate))
            return candidate;
    }
}
export function orderSourcesFirst<T extends Pick<ActiveIndicator, 'instanceId' | 'source'>>(list: readonly T[]): T[] {
    if (!list.some((i) => i && i.source))
        return [...list];
    const firstIdx = new Map<string, number>();
    list.forEach((i, k) => { if (!firstIdx.has(i.instanceId))
        firstIdx.set(i.instanceId, k); });
    const out: T[] = [];
    const state = new Uint8Array(list.length);
    const place = (k: number): void => {
        if (state[k] !== 0)
            return;
        state[k] = 1;
        const ref = list[k].source;
        const j = ref ? firstIdx.get(ref.instanceId) : undefined;
        if (j !== undefined && j !== k)
            place(j);
        state[k] = 2;
        out.push(list[k]);
    };
    for (let k = 0; k < list.length; k++)
        place(k);
    return out;
}
export function relinkSources<T extends Pick<ActiveIndicator, 'source'>>(list: readonly T[], idMap: ReadonlyMap<string, string>): T[] {
    return list.map((ind) => {
        const ref = ind.source;
        if (!ref)
            return ind;
        const to = idMap.get(ref.instanceId);
        return to !== undefined && to !== ref.instanceId ? { ...ind, source: { ...ref, instanceId: to } } : ind;
    });
}
export function fillMissingPanes(planned: readonly ActiveIndicator[], base: readonly PaneOccupant[]): ActiveIndicator[] {
    const occupants: PaneOccupant[] = [...base, ...planned.filter(i => i.pane !== undefined)];
    return planned.map(ind => {
        if (ind.pane !== undefined || ind.id.startsWith('custom:'))
            return ind;
        if (!Object.prototype.hasOwnProperty.call(INDICATOR_BY_ID, ind.id))
            return ind;
        const filled: ActiveIndicator = { ...ind, pane: defaultIndicatorPane(ind.id, INDICATOR_BY_ID[ind.id].category, occupants) };
        occupants.push(filled);
        return filled;
    });
}
function isTaggedWith(ind: Pick<ActiveIndicator, 'symbol'>, symbol: string): boolean {
    return typeof ind.symbol === 'string' && ind.symbol !== '' && normalizeIndicatorSymbol(ind.symbol) === symbol;
}
function canonical(ind: ActiveIndicator): string {
    return JSON.stringify(sanitizeIndicator(JSON.parse(JSON.stringify(ind))));
}
export function planLayoutIndicators(layoutIndicators: readonly ActiveIndicator[], current: readonly ActiveIndicator[], targetSymbol: string, opts: {
    cap?: number;
    sourceSymbol?: string;
} = {}): LayoutIndicatorPlan {
    const target = normalizeIndicatorSymbol(String(targetSymbol));
    const source = typeof opts.sourceSymbol === 'string' ? normalizeIndicatorSymbol(opts.sourceSymbol) : target;
    const cap = typeof opts.cap === 'number' && !Number.isNaN(opts.cap) ? opts.cap : Infinity;
    const live = (Array.isArray(current) ? current : [])
        .filter((i): i is ActiveIndicator => isPlainObject(i) && typeof i.instanceId === 'string');
    const owned = live.filter(i => isTaggedWith(i, target));
    const others = live.filter(i => !isTaggedWith(i, target));
    const otherIds = new Set(others.map(i => i.instanceId));
    const removable = owned.filter(i => !otherIds.has(i.instanceId));
    const stuck = owned.filter(i => otherIds.has(i.instanceId));
    const liveGlobalIds = new Set(others.filter(i => !i.symbol).map(i => i.instanceId));
    const used = new Set<string>(otherIds);
    let visibleOnTarget = others.filter(i => indicatorVisibleForSymbol(i, target)).length + stuck.length;
    const clean = orderSourcesFirst((Array.isArray(layoutIndicators) ? layoutIndicators : [])
        .map(raw => (isPlainObject(raw) ? sanitizeIndicator(JSON.parse(JSON.stringify(raw))) : null))
        .filter((i): i is ActiveIndicator => i !== null));
    const idMap = new Map<string, string>();
    const added: ActiveIndicator[] = [];
    let skippedByCap = 0;
    for (const ind of clean) {
        if (ind.symbol !== undefined && ind.symbol !== source)
            continue;
        if (ind.symbol === undefined && liveGlobalIds.has(ind.instanceId))
            continue;
        if (visibleOnTarget >= cap) {
            skippedByCap++;
            continue;
        }
        const instanceId = used.has(ind.instanceId) ? remapInstanceId(ind.instanceId, target, used) : ind.instanceId;
        used.add(instanceId);
        if (!idMap.has(ind.instanceId))
            idMap.set(ind.instanceId, instanceId);
        added.push({ ...ind, instanceId, symbol: target });
        visibleOnTarget++;
    }
    const remaining = [...others.filter(i => indicatorVisibleForSymbol(i, target)), ...stuck];
    const add = relinkSources(fillMissingPanes(added, remaining), idMap);
    const unchanged = removable.length === add.length &&
        removable.every((cur, k) => canonical(cur) === canonical(add[k]));
    return { remove: removable.map(i => i.instanceId), add, skippedByCap, unchanged };
}
export function applyLayout(layout: WorkspaceLayoutState, store: LayoutApplyTarget, scope: ApplyScope = FULL_APPLY_SCOPE, opts: ApplyLayoutOptions = {}): ApplyLayoutResult {
    const result: ApplyLayoutResult = { indicatorsSkippedByCap: 0 };
    if (scope.chart) {
        if (layout.symbol !== store.symbol)
            store.setSymbol(layout.symbol);
        if (layout.timeframe !== store.timeframe)
            store.setTimeframe(layout.timeframe);
        if (layout.chartType !== store.chartType)
            store.setChartType(layout.chartType);
        const plan = planLayoutIndicators(layout.activeIndicators, Array.isArray(store.activeIndicators) ? store.activeIndicators : [], layout.symbol, { cap: opts.indicatorCap });
        result.indicatorsSkippedByCap = plan.skippedByCap;
        if (!plan.unchanged) {
            for (const id of plan.remove)
                store.removeIndicator(id);
            for (const ind of plan.add)
                store.addIndicator({ ...ind });
        }
        if (layout.appearance)
            applyAppearance(layout.appearance, store);
        if (layout.compareOverlays !== undefined)
            applyCompareOverlayList(store, layout.compareOverlays, 'replace');
    }
    if (scope.panels) {
        store.setSidebarOpen(layout.panels.sidebarOpen);
        store.setOrderBookOpen(layout.panels.orderBookOpen);
        store.setAlertsPanelOpen(layout.panels.alertsPanelOpen);
        store.setObjectTreeOpen(layout.panels.objectTreeOpen);
        store.setDataWindowOpen(layout.panels.dataWindowOpen);
    }
    return result;
}
export interface SavedLayout {
    id: string;
    name: string;
    state: unknown;
    is_favorite?: boolean;
    created_at: string;
    updated_at: string;
}
