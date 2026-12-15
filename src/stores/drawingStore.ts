import { create } from 'zustand';
import { devtools, subscribeWithSelector, persist, createJSONStorage } from 'zustand/middleware';
import { useChartStore } from './chartStore';
import { drawingTimeframe } from '@/lib/trendlineTools';
import { colors } from '@/lib/designTokens';
import type { VolumeProfileToolParams } from '@/lib/volumeProfileTool';
export type { VolumeProfileToolParams } from '@/lib/volumeProfileTool';
import type { AnchoredVwapToolParams } from '@/lib/anchoredVwapTool';
export type { AnchoredVwapToolParams } from '@/lib/anchoredVwapTool';
import type { PitchforkVariant } from '@/lib/pitchforkTool';
import type { PositionStatsMode, PositionDistanceUnit, PositionSizeUnit } from '@/lib/positionTool';
export type { PitchforkVariant } from '@/lib/pitchforkTool';
import type { V2DrawingTool } from '@/lib/drawingToolsV2';
export type { V2DrawingTool } from '@/lib/drawingToolsV2';
import type { V3DrawingTool } from '@/lib/drawingTools/v3Types';
export type { V3DrawingTool } from '@/lib/drawingTools/v3Types';
import { isV3DrawingTool } from '@/lib/drawingTools/v3Types';
import { drawingToolsV3OnNow } from '@/lib/drawingToolsV3Now';
import { applyStep, diffSnapshots, emptyStacks, pushStep, sealTop, GEOMETRY_KEYS, type HistoryKind, type HistoryStacks, } from '@/lib/drawingHistory';
import { isEmptyTextNote } from '@/lib/drawingToolsV2';
import { DRAWING_TV_RAIL_BUILD, tvDrawingFlagOn } from '@/lib/tvDrawingFlags';
import { useDrawingPreviewStore } from './drawingPreviewStore';
import { useDrawingViewStore } from './drawingViewStore';
import { normalizeDrawing, normalizeDrawingList } from '../../packages/types/src/drawingNormalize';
import { createDedupedPersistStorage, isTabsSyncWrite, samePrefs } from '@/lib/chartTabsSync';
export type DrawingTool = 'none' | 'hline' | 'vline' | 'crossline' | 'trendline' | 'ray' | 'extended' | 'rectangle' | 'fibonacci' | 'arrow' | 'measure' | 'zone' | 'long_position' | 'short_position' | 'vp_fixed_range' | 'parallel_channel' | 'pitchfork' | 'pitchfan' | 'anchored_vwap';
export type FreehandDrawingTool = 'brush';
export type TrendFibDrawingTool = 'fib_extension';
export type AnyDrawingTool = DrawingTool | FreehandDrawingTool | TrendFibDrawingTool | V2DrawingTool | V3DrawingTool;
export function isFibLevelsTool(tool: AnyDrawingTool): boolean {
    return tool === 'fibonacci' || tool === 'fib_extension';
}
export type VpCreationTool = 'vp_anchored' | 'vp_auto_anchored';
export type ActiveDrawingTool = AnyDrawingTool | VpCreationTool;
export type DrawingStyle = 'solid' | 'dashed' | 'dotted';
export type ZoneType = 'support' | 'resistance' | 'entry' | 'target' | 'stop' | 'supply' | 'demand' | 'custom';
export interface DrawingPoint {
    price: number;
    time: number;
}
export interface FibLevel {
    value: number;
    visible: boolean;
    color: string;
    lineWidth: number;
}
export interface PositionParams {
    isShort: boolean;
    entry: number;
    stop: number;
    target: number;
    accountSize?: number;
    riskPct?: number;
    riskMode?: 'pct' | 'fixed';
    riskFixed?: number;
    profitColor?: string;
    lossColor?: string;
    endTime?: number;
    statsMode?: PositionStatsMode;
    compactLabels?: boolean;
    distanceUnit?: PositionDistanceUnit;
    sizeUnit?: PositionSizeUnit;
}
export interface Drawing {
    id: string;
    tool: AnyDrawingTool;
    points: DrawingPoint[];
    color: string;
    lineWidth: number;
    style: DrawingStyle;
    visible: boolean;
    locked?: boolean;
    createdAt: number;
    updatedAt?: number;
    tf?: string;
    symbol?: string;
    zoneType?: ZoneType;
    zoneLabel?: string;
    zoneFillAlpha?: number;
    fibLevels?: FibLevel[];
    fibLogScale?: boolean;
    fibBandAlpha?: number;
    fibSingleColor?: string | null;
    fibGradient?: boolean;
    fibExtendLeft?: boolean;
    fibExtendRight?: boolean;
    fibLabelAlign?: 'left' | 'center' | 'right';
    position?: PositionParams;
    vp?: VolumeProfileToolParams;
    avwap?: AnchoredVwapToolParams;
    pitchforkVariant?: PitchforkVariant;
    extendLeft?: boolean;
    extendRight?: boolean;
    showStats?: boolean;
    text?: string;
    textFontSize?: number;
    textColor?: string;
    textHAlign?: 'left' | 'center' | 'right';
    textVAlign?: 'top' | 'center' | 'bottom';
    visibleTFs?: string[];
    name?: string;
    folderId?: string;
    opacity?: number;
    icon?: {
        glyph: string;
        size?: number;
    };
}
export interface DrawingFolder {
    id: string;
    name: string;
    collapsed?: boolean;
}
export interface DraftDrawing {
    tool: AnyDrawingTool;
    points: DrawingPoint[];
    color: string;
    lineWidth: number;
    style: DrawingStyle;
    zoneType?: ZoneType;
    zoneLabel?: string;
}
export const DEFAULT_FIB_LEVELS: FibLevel[] = [
    { value: 0.000, visible: true, color: colors.red, lineWidth: 1 },
    { value: 0.236, visible: true, color: '#F0B90B', lineWidth: 1 },
    { value: 0.382, visible: true, color: colors.green, lineWidth: 1 },
    { value: 0.500, visible: true, color: colors.green, lineWidth: 1 },
    { value: 0.618, visible: true, color: colors.green, lineWidth: 2 },
    { value: 0.700, visible: false, color: colors.indLime, lineWidth: 1 },
    { value: 0.786, visible: true, color: '#F0B90B', lineWidth: 1 },
    { value: 0.880, visible: false, color: '#F0B90B', lineWidth: 1 },
    { value: 1.000, visible: true, color: colors.red, lineWidth: 1 },
    { value: 1.618, visible: false, color: colors.blue, lineWidth: 1 },
    { value: 2.618, visible: false, color: colors.purple, lineWidth: 1 },
    { value: 3.618, visible: false, color: '#DB61A2', lineWidth: 1 },
    { value: 4.236, visible: false, color: '#8B949E', lineWidth: 1 },
];
export interface FibTemplate {
    name: string;
    levels: FibLevel[];
    bandAlpha?: number;
    singleColor?: string | null;
    gradient?: boolean;
}
export const ZONE_COLORS: Record<ZoneType, string> = {
    support: colors.green,
    resistance: colors.red,
    entry: colors.blue,
    target: colors.indLime,
    stop: colors.indSalmon,
    supply: colors.red,
    demand: colors.green,
    custom: '#F0B90B',
};
export interface DrawingEditOrigin {
    symbol?: string;
}
export interface DrawingState {
    activeTool: ActiveDrawingTool;
    activeZoneType: ZoneType;
    selectedDrawingId: string | null;
    multiSelectIds: string[];
    isDrawing: boolean;
    draftDrawing: DraftDrawing | null;
    activeColor: string;
    activeLineWidth: number;
    activeStyle: DrawingStyle;
    showAllTimeframes: boolean;
    stickyMode: boolean;
    magnetMode: 'off' | 'weak' | 'strong';
    drawings: Drawing[];
    _redoStack: Drawing[];
    _clipboard: Drawing[];
    setActiveTool: (tool: ActiveDrawingTool) => void;
    setActiveZoneType: (t: ZoneType) => void;
    selectDrawing: (id: string | null) => void;
    toggleMultiSelectDrawing: (id: string) => void;
    selectAllDrawings: () => void;
    selectDrawingIds: (ids: readonly string[], primary?: string | null) => void;
    clearSelection: () => void;
    deleteSelectedDrawings: () => void;
    setIsDrawing: (v: boolean) => void;
    setDraftDrawing: (draft: DraftDrawing | null) => void;
    setActiveColor: (color: string) => void;
    setActiveLineWidth: (w: number) => void;
    setActiveStyle: (style: DrawingStyle) => void;
    setShowAllTimeframes: (showAll: boolean) => void;
    setStickyMode: (v: boolean) => void;
    setMagnetMode: (v: 'off' | 'weak' | 'strong') => void;
    folders: DrawingFolder[];
    highlightedDrawingId: string | null;
    setHighlightedDrawing: (id: string | null) => void;
    createFolder: (name: string, drawingIds?: string[]) => string;
    renameFolder: (id: string, name: string) => void;
    renameDrawing: (id: string, name: string) => void;
    moveDrawingToFolder: (drawingId: string, folderId: string | null) => void;
    deleteFolder: (id: string) => void;
    toggleFolderCollapsed: (id: string) => void;
    setFolderVisibility: (id: string, visible: boolean) => void;
    setFolderLocked: (id: string, locked: boolean) => void;
    deleteFolderWithChildren: (id: string) => void;
    fibTemplates: FibTemplate[];
    saveFibTemplate: (name: string, fromDrawingId: string) => void;
    applyFibTemplate: (name: string, toDrawingId: string) => void;
    deleteFibTemplate: (name: string) => void;
    finishDrawingReset: () => void;
    addDrawing: (drawing: Omit<Drawing, 'id' | 'createdAt'>) => string;
    setDrawings: (drawings: Drawing[]) => void;
    updateDrawing: (id: string, updates: Partial<Drawing>, origin?: DrawingEditOrigin) => void;
    deleteDrawing: (id: string) => void;
    cloneDrawing: (id: string, origin?: DrawingEditOrigin) => string | null;
    toggleDrawingVisibility: (id: string) => void;
    toggleDrawingLock: (id: string) => void;
    bringToFront: (id: string) => void;
    sendToBack: (id: string) => void;
    clearDrawings: () => void;
    clearDrawingsForSymbol: (symbol: string | null | undefined, opts?: {
        includeLegacy?: boolean;
    }) => ClearForSymbolResult;
    undoLastDrawing: () => void;
    redoLastDrawing: () => void;
    setLockAll: (lockAll: boolean) => void;
    copySelectedToClipboard: () => number;
    pasteClipboard: (target?: PasteTarget | null) => string[];
}
export interface PasteTarget {
    symbol: string;
    tf?: string;
}
function mkId(tool: AnyDrawingTool): string {
    return `${tool}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}
let _drawingIdSeq = 0;
export function uniqueDrawingId(tool: AnyDrawingTool, taken: Set<string>): string {
    let id = mkId(tool);
    for (let i = 0; i < 4 && taken.has(id); i++)
        id = mkId(tool);
    while (taken.has(id))
        id = `${mkId(tool)}${(++_drawingIdSeq).toString(36)}`;
    taken.add(id);
    return id;
}
function liveDrawingIds(drawings: readonly Pick<Drawing, 'id'>[]): Set<string> {
    return new Set(drawings.map((d) => d.id));
}
type DrawingsRemovedListener = (ids: string[]) => void;
let _removedListener: DrawingsRemovedListener | null = null;
export function setDrawingsRemovedListener(fn: DrawingsRemovedListener | null): void { _removedListener = fn; }
function emitRemoved(before: readonly Drawing[], after: readonly Drawing[]): void {
    if (!_removedListener || before === after)
        return;
    const keep = new Set(after.map((d) => d.id));
    const ids = before.filter((d) => !keep.has(d.id)).map((d) => d.id);
    if (ids.length === 0)
        return;
    try {
        _removedListener(ids);
    }
    catch { }
}
function withRemovedNotice(run: () => void): void {
    const before = useDrawingStore.getState().drawings;
    run();
    emitRemoved(before, useDrawingStore.getState().drawings);
}
export function normalizeDrawingSymbol(s: string): string {
    return s.trim().toLowerCase();
}
export function drawingVisibleForSymbol(d: Pick<Drawing, 'symbol'>, symbol: string | null | undefined): boolean {
    if (!d.symbol)
        return true;
    if (!symbol)
        return true;
    return d.symbol === normalizeDrawingSymbol(symbol);
}
export const DRAWING_STORE_PERSIST_VERSION = 6;
export function safeDrawing(d: unknown): Drawing | null {
    return normalizeDrawing<Drawing>(d).drawing;
}
export function mergePersistedDrawingState<S extends {
    drawings: Drawing[];
}>(persisted: unknown, current: S): S {
    if (!persisted || typeof persisted !== 'object')
        return current;
    const merged = { ...current, ...(persisted as Partial<S>) };
    if ('drawings' in (persisted as object))
        merged.drawings = normalizeDrawingList<Drawing>((persisted as {
            drawings?: unknown;
        }).drawings);
    return merged;
}
export function migrateDrawingStore(persisted: unknown, version: number): unknown {
    if (version < 2) {
        const old = persisted as {
            drawings?: any[];
        };
        return {
            drawings: (old.drawings ?? []).map((d: any) => ({
                ...d,
                style: d.style ?? 'solid',
                points: (d.points ?? []).map((p: any) => ({
                    price: p.price ?? 0,
                    time: p.time ?? 0,
                })),
            })),
        };
    }
    if (version < 3) {
        return persisted;
    }
    if (version < 4) {
        const old = persisted as {
            drawings?: any[];
        };
        return {
            drawings: (old.drawings ?? []).map((d: any) => d.tool === 'fibonacci' && !d.fibLevels
                ? { ...d, fibLevels: DEFAULT_FIB_LEVELS }
                : d),
        };
    }
    return persisted;
}
function currentChartSymbol(): string {
    try {
        const s = useChartStore.getState().symbol;
        return typeof s === 'string' && s ? normalizeDrawingSymbol(s) : '';
    }
    catch {
        return '';
    }
}
export function drawingTvRailOn(): boolean {
    try {
        return tvDrawingFlagOn(DRAWING_TV_RAIL_BUILD, useDrawingPreviewStore.getState().previewDrawing === true);
    }
    catch {
        return false;
    }
}
export function effectiveLockAll(): boolean {
    if (!drawingTvRailOn())
        return false;
    try {
        return useDrawingViewStore.getState().lockAll === true;
    }
    catch {
        return false;
    }
}
export function isDrawingLocked(d: Pick<Drawing, 'locked'> | null | undefined, lockAll: boolean = effectiveLockAll()): boolean {
    return !!d && (d.locked === true || lockAll);
}
const POSITION_GEOMETRY_KEYS = ['entry', 'stop', 'target', 'endTime'] as const;
export function lockedSafeUpdates(cur: Drawing, updates: Partial<Drawing>): Partial<Drawing> | null {
    const rest: Record<string, unknown> = { ...updates };
    delete rest.points;
    if (updates.position && typeof updates.position === 'object') {
        const pos: Record<string, unknown> = { ...updates.position };
        const now = (cur.position ?? {}) as unknown as Record<string, unknown>;
        for (const k of POSITION_GEOMETRY_KEYS) {
            if (k in now)
                pos[k] = now[k];
            else
                delete pos[k];
        }
        if (JSON.stringify(pos) === JSON.stringify(now))
            delete rest.position;
        else
            rest.position = pos;
    }
    else {
        delete rest.position;
    }
    return Object.keys(rest).length > 0 ? (rest as Partial<Drawing>) : null;
}
export interface ClearForSymbolResult {
    removeIds: string[];
    skippedLocked: number;
    keptLegacy: number;
    symbol: string;
}
export function planClearForSymbol(drawings: readonly Drawing[], symbol: string | null | undefined, opts: {
    lockAll?: boolean;
    includeLegacy?: boolean;
} = {}): ClearForSymbolResult {
    const sym = typeof symbol === 'string' ? normalizeDrawingSymbol(symbol) : '';
    const out: ClearForSymbolResult = { removeIds: [], skippedLocked: 0, keptLegacy: 0, symbol: sym };
    if (!sym)
        return out;
    for (const d of drawings) {
        const legacy = !d.symbol;
        if (!legacy && d.symbol !== sym)
            continue;
        if (legacy && !opts.includeLegacy) {
            out.keptLegacy++;
            continue;
        }
        if (d.locked === true || opts.lockAll === true) {
            out.skippedLocked++;
            continue;
        }
        out.removeIds.push(d.id);
    }
    return out;
}
let historyStacks: HistoryStacks = emptyStacks();
let historyTick = 0;
let historyTickScheduled = false;
let gestureSeq = 0;
let pointerIsDown = false;
let pointerTracking = false;
let explicitGesture: number | null = null;
let explicitKinds: ReadonlySet<HistoryKind> | null = null;
const ephemeralMeasureIds = new Set<string>();
let legacyUndoExcluded: ReadonlySet<string> = new Set();
export const useDrawingHistoryStatus = create<{
    canUndo: boolean;
    canRedo: boolean;
}>()(() => ({ canUndo: false, canRedo: false }));
function setHistoryStacks(next: HistoryStacks): void {
    historyStacks = next;
    const canUndo = next.undo.length > 0;
    const canRedo = next.redo.length > 0;
    const cur = useDrawingHistoryStatus.getState();
    if (cur.canUndo !== canUndo || cur.canRedo !== canRedo)
        useDrawingHistoryStatus.setState({ canUndo, canRedo });
}
function currentHistoryTick(): number {
    if (!historyTickScheduled) {
        historyTickScheduled = true;
        queueMicrotask(() => { historyTick++; historyTickScheduled = false; });
    }
    return historyTick;
}
function onPointerDown(): void {
    if (explicitGesture !== null)
        endDrawingHistoryGesture();
    pointerIsDown = true;
    gestureSeq++;
}
function onPointerUp(): void {
    if (!pointerIsDown)
        return;
    pointerIsDown = false;
    setHistoryStacks(sealTop(historyStacks, gestureSeq));
}
function ensurePointerTracking(): void {
    if (pointerTracking || typeof window === 'undefined' || typeof window.addEventListener !== 'function')
        return;
    pointerTracking = true;
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerUp, true);
    window.addEventListener('blur', onPointerUp);
}
export function sealDrawingHistory(): void {
    setHistoryStacks(sealTop(historyStacks));
}
function kindsKey(kinds: ReadonlySet<HistoryKind> | null): string {
    return kinds ? [...kinds].sort().join(',') : '*';
}
export function beginDrawingHistoryGesture(kinds?: readonly HistoryKind[]): number {
    const want: ReadonlySet<HistoryKind> | null = kinds && kinds.length > 0 ? new Set(kinds) : null;
    if (explicitGesture !== null) {
        if (kindsKey(explicitKinds) === kindsKey(want))
            return explicitGesture;
        endDrawingHistoryGesture();
    }
    gestureSeq++;
    explicitGesture = gestureSeq;
    explicitKinds = want;
    return explicitGesture;
}
export function endDrawingHistoryGesture(id?: number): void {
    if (explicitGesture === null || (id !== undefined && id !== explicitGesture))
        return;
    const g = explicitGesture;
    explicitGesture = null;
    explicitKinds = null;
    setHistoryStacks(sealTop(historyStacks, g));
}
export function _drawingHistoryGestureOpenForTests(): number | null {
    return explicitGesture;
}
function historySnapshot() {
    const s = useDrawingStore.getState();
    return { drawings: s.drawings, folders: s.folders, lockAll: effectiveLockAll() };
}
function recorded<T>(kind: HistoryKind, run: () => T): T {
    if (!drawingTvRailOn())
        return run();
    ensurePointerTracking();
    if (explicitGesture !== null && explicitKinds !== null && !explicitKinds.has(kind))
        endDrawingHistoryGesture();
    const prev = historySnapshot();
    try {
        return run();
    }
    finally {
        const next = historySnapshot();
        const step = diffSnapshots(prev, next, {
            kind,
            tick: currentHistoryTick(),
            gesture: pointerIsDown ? gestureSeq : explicitGesture,
            at: Date.now(),
            ignore: ephemeralMeasureIds,
        });
        if (step)
            setHistoryStacks(pushStep(historyStacks, step));
    }
}
function editKind(updates: Partial<Drawing>): HistoryKind {
    const keys = Object.keys(updates);
    if (keys.some((k) => GEOMETRY_KEYS.has(k)))
        return 'move';
    if (keys.includes('locked'))
        return 'lock';
    if (keys.includes('visible'))
        return 'hide';
    return 'style';
}
function applyHistory(direction: 'undo' | 'redo'): boolean {
    if (explicitGesture !== null)
        endDrawingHistoryGesture();
    const from = direction === 'undo' ? historyStacks.undo : historyStacks.redo;
    const step = from[from.length - 1];
    if (!step)
        return false;
    const lockAllNow = effectiveLockAll();
    const s = useDrawingStore.getState();
    const r = applyStep({ drawings: s.drawings, folders: s.folders, lockAll: lockAllNow }, step, direction, { lockAllNow });
    const rest = from.slice(0, -1);
    const moved = { ...step, sealed: true };
    setHistoryStacks(direction === 'undo'
        ? sealTop({ undo: rest, redo: [...historyStacks.redo, moved] })
        : sealTop({ undo: [...historyStacks.undo, moved], redo: rest }));
    if (r.drawings !== s.drawings || r.folders !== s.folders) {
        withRemovedNotice(() => useDrawingStore.setState((st) => {
            const wasAlive = new Set(st.drawings.map((d) => d.id));
            const alive = new Set(r.drawings.map((d) => d.id));
            const keep = (id: string) => wasAlive.has(id) && alive.has(id);
            return {
                drawings: r.drawings,
                folders: r.folders,
                selectedDrawingId: st.selectedDrawingId && keep(st.selectedDrawingId) ? st.selectedDrawingId : null,
                multiSelectIds: st.multiSelectIds.filter(keep),
            };
        }));
    }
    if (r.lockAll !== lockAllNow) {
        try {
            const view = useDrawingViewStore.getState();
            view.setLockAll(r.lockAll);
            view.setLockAllPending(true);
        }
        catch { }
    }
    return true;
}
export function _resetDrawingHistoryForTests(): void {
    historyStacks = emptyStacks();
    historyTick++;
    historyTickScheduled = false;
    gestureSeq = 0;
    pointerIsDown = false;
    explicitGesture = null;
    explicitKinds = null;
    legacyUndoExcluded = new Set();
    ephemeralMeasureIds.clear();
    useDrawingHistoryStatus.setState({ canUndo: false, canRedo: false });
}
export function _drawingHistoryForTests(): HistoryStacks { return historyStacks; }
export function _simulatePointerForTests(phase: 'down' | 'up'): void {
    if (phase === 'down')
        onPointerDown();
    else
        onPointerUp();
}
export function _nextHistoryTickForTests(): void { historyTick++; historyTickScheduled = false; }
let drawingTabsSyncOn = false;
let nonUserDrawingWrite = 0;
function withoutDeleteIntent<T>(run: () => T): T {
    nonUserDrawingWrite++;
    try {
        return run();
    }
    finally {
        nonUserDrawingWrite--;
    }
}
const drawingPersistStorage = createDedupedPersistStorage(createJSONStorage(() => localStorage), () => drawingTabsSyncOn);
export const useDrawingStore = create<DrawingState>()(devtools(persist(subscribeWithSelector<DrawingState>((set): DrawingState => ({
    activeTool: 'none',
    activeZoneType: 'support',
    selectedDrawingId: null,
    multiSelectIds: [],
    isDrawing: false,
    draftDrawing: null,
    activeColor: '#F0B90B',
    activeLineWidth: 2,
    activeStyle: 'solid',
    showAllTimeframes: true,
    stickyMode: false,
    magnetMode: 'weak' as const,
    drawings: [],
    _redoStack: [],
    _clipboard: [],
    setActiveTool: (activeTool) => set({ activeTool, selectedDrawingId: null, multiSelectIds: [], draftDrawing: null, isDrawing: false }),
    setActiveZoneType: (activeZoneType) => set({ activeZoneType }),
    selectDrawing: (selectedDrawingId) => set({
        selectedDrawingId,
        multiSelectIds: selectedDrawingId ? [selectedDrawingId] : [],
    }),
    toggleMultiSelectDrawing: (id) => set((state) => {
        const has = state.multiSelectIds.includes(id);
        const nextIds = has
            ? state.multiSelectIds.filter(x => x !== id)
            : [...(state.multiSelectIds.length === 0 && state.selectedDrawingId
                    ? [state.selectedDrawingId]
                    : state.multiSelectIds), id];
        return {
            multiSelectIds: nextIds,
            selectedDrawingId: has
                ? (nextIds[nextIds.length - 1] ?? null)
                : id,
        };
    }),
    selectAllDrawings: () => set((state) => {
        const sym = currentChartSymbol();
        const ids = state.drawings
            .filter(d => d.visible && drawingVisibleForSymbol(d, sym))
            .map(d => d.id);
        return {
            multiSelectIds: ids,
            selectedDrawingId: ids[ids.length - 1] ?? null,
        };
    }),
    selectDrawingIds: (ids, primary) => set((state) => {
        const live = new Set(state.drawings.map((d) => d.id));
        const seen = new Set<string>();
        const next: string[] = [];
        for (const id of ids) {
            if (typeof id !== 'string' || !live.has(id) || seen.has(id))
                continue;
            seen.add(id);
            next.push(id);
        }
        const sel = primary && seen.has(primary) ? primary : (next[next.length - 1] ?? null);
        if (sel === state.selectedDrawingId && next.length === state.multiSelectIds.length && next.every((id, i) => state.multiSelectIds[i] === id))
            return state;
        return { multiSelectIds: next, selectedDrawingId: sel };
    }),
    clearSelection: () => set({ selectedDrawingId: null, multiSelectIds: [] }),
    deleteSelectedDrawings: () => recorded('delete', () => withRemovedNotice(() => set((state) => {
        const ids = state.multiSelectIds.length > 0
            ? state.multiSelectIds
            : (state.selectedDrawingId ? [state.selectedDrawingId] : []);
        if (ids.length === 0)
            return {};
        const idSet = new Set(ids);
        const lockAll = effectiveLockAll();
        const survivors = state.drawings.filter(d => !idSet.has(d.id) || d.locked || lockAll);
        return {
            drawings: survivors,
            selectedDrawingId: null,
            multiSelectIds: [],
        };
    }))),
    setIsDrawing: (isDrawing) => set({ isDrawing }),
    setDraftDrawing: (draftDrawing) => set({ draftDrawing }),
    setActiveColor: (activeColor) => set({ activeColor }),
    setShowAllTimeframes: (showAllTimeframes) => set({ showAllTimeframes }),
    setStickyMode: (stickyMode) => set({ stickyMode }),
    setMagnetMode: (magnetMode) => set({ magnetMode }),
    folders: [],
    highlightedDrawingId: null,
    setHighlightedDrawing: (highlightedDrawingId) => set({ highlightedDrawingId }),
    createFolder: (name, drawingIds = []) => recorded('folder', () => {
        const id = `folder_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        set((s) => ({
            folders: [...s.folders, { id, name: name.trim() || 'Folder' }],
            drawings: drawingIds.length
                ? s.drawings.map(d => drawingIds.includes(d.id) ? { ...d, folderId: id } : d)
                : s.drawings,
        }));
        return id;
    }),
    renameFolder: (id, name) => recorded('folder', () => set((s) => ({
        folders: s.folders.map(f => f.id === id && name.trim() ? { ...f, name: name.trim() } : f),
    }))),
    renameDrawing: (id, name) => recorded('folder', () => set((s) => ({
        drawings: s.drawings.map(d => d.id === id ? { ...d, name: name.trim() || undefined } : d),
    }))),
    moveDrawingToFolder: (drawingId, folderId) => recorded('folder', () => set((s) => ({
        drawings: s.drawings.map(d => d.id === drawingId ? { ...d, folderId: folderId ?? undefined } : d),
    }))),
    deleteFolder: (id) => recorded('folder', () => set((s) => ({
        folders: s.folders.filter(f => f.id !== id),
        drawings: s.drawings.map(d => d.folderId === id ? { ...d, folderId: undefined } : d),
    }))),
    toggleFolderCollapsed: (id) => set((s) => ({
        folders: s.folders.map(f => f.id === id ? { ...f, collapsed: !f.collapsed } : f),
    })),
    setFolderVisibility: (id, visible) => recorded('hide', () => set((s) => ({
        drawings: s.drawings.map(d => d.folderId === id ? { ...d, visible } : d),
    }))),
    setFolderLocked: (id, locked) => recorded('lock', () => set((s) => ({
        drawings: s.drawings.map(d => d.folderId === id ? { ...d, locked } : d),
    }))),
    deleteFolderWithChildren: (id) => recorded('delete', () => withRemovedNotice(() => set((s) => {
        if (drawingTvRailOn()) {
            const lockAll = effectiveLockAll();
            const children = s.drawings.filter(d => d.folderId === id);
            if (children.some(d => isDrawingLocked(d, lockAll))) {
                const gone = new Set(children.filter(d => !isDrawingLocked(d, lockAll)).map(d => d.id));
                return {
                    drawings: s.drawings.filter(d => !gone.has(d.id)),
                    selectedDrawingId: s.selectedDrawingId && gone.has(s.selectedDrawingId) ? null : s.selectedDrawingId,
                    multiSelectIds: s.multiSelectIds.filter(x => !gone.has(x)),
                };
            }
        }
        const childIds = new Set(s.drawings.filter(d => d.folderId === id).map(d => d.id));
        return {
            folders: s.folders.filter(f => f.id !== id),
            drawings: s.drawings.filter(d => d.folderId !== id),
            selectedDrawingId: s.drawings.find(d => d.id === s.selectedDrawingId)?.folderId === id ? null : s.selectedDrawingId,
            multiSelectIds: s.multiSelectIds.some(x => childIds.has(x))
                ? s.multiSelectIds.filter(x => !childIds.has(x))
                : s.multiSelectIds,
        };
    }))),
    fibTemplates: [],
    saveFibTemplate: (name, fromDrawingId) => set((s) => {
        const d = s.drawings.find(x => x.id === fromDrawingId);
        if (!d || !isFibLevelsTool(d.tool) || !name.trim())
            return s;
        const tpl: FibTemplate = {
            name: name.trim(),
            levels: (d.fibLevels ?? DEFAULT_FIB_LEVELS).map(l => ({ ...l })),
            bandAlpha: d.fibBandAlpha,
            singleColor: d.fibSingleColor ?? null,
            gradient: d.fibGradient ?? false,
        };
        return { fibTemplates: [...s.fibTemplates.filter(t => t.name !== tpl.name), tpl] };
    }),
    applyFibTemplate: (name, toDrawingId) => recorded('style', () => set((s) => {
        const tpl = s.fibTemplates.find(t => t.name === name);
        if (!tpl)
            return s;
        return {
            drawings: s.drawings.map(d => d.id === toDrawingId && isFibLevelsTool(d.tool)
                ? (safeDrawing({
                    ...d,
                    fibLevels: Array.isArray(tpl.levels) ? tpl.levels.map(l => (l && typeof l === 'object' ? { ...l } : l)) : tpl.levels,
                    fibBandAlpha: tpl.bandAlpha,
                    fibSingleColor: tpl.singleColor,
                    fibGradient: tpl.gradient,
                }) ?? d)
                : d),
        };
    })),
    deleteFibTemplate: (name) => set((s) => ({
        fibTemplates: s.fibTemplates.filter(t => t.name !== name),
    })),
    finishDrawingReset: () => set((s) => (s.stickyMode ? s : { activeTool: 'none' })),
    setActiveLineWidth: (activeLineWidth) => set({ activeLineWidth }),
    setActiveStyle: (activeStyle) => set({ activeStyle }),
    addDrawing: (drawing) => {
        const st0 = useDrawingStore.getState();
        const id = uniqueDrawingId(drawing.tool, liveDrawingIds(st0.drawings));
        if (drawing.tool === 'measure' && st0.activeTool === 'none' && st0.draftDrawing?.tool === 'measure') {
            ephemeralMeasureIds.add(id);
        }
        const symbol = typeof drawing.symbol === 'string' && drawing.symbol
            ? normalizeDrawingSymbol(drawing.symbol)
            : currentChartSymbol();
        const tf = typeof drawing.tf === 'string' ? drawingTimeframe(drawing.tf) : drawing.tf;
        const created = safeDrawing({ ...drawing, ...(tf !== drawing.tf ? { tf } : {}), ...(symbol ? { symbol } : {}), id, createdAt: Date.now() });
        if (!created)
            return id;
        recorded('create', () => set((state) => ({
            drawings: [...state.drawings, created],
            _redoStack: [],
        })));
        return id;
    },
    setDrawings: (incoming) => withoutDeleteIntent(() => set((state) => {
        const drawings = normalizeDrawingList<Drawing>(incoming);
        return {
            drawings,
            selectedDrawingId: state.selectedDrawingId && drawings.some((d) => d.id === state.selectedDrawingId)
                ? state.selectedDrawingId
                : null,
            multiSelectIds: state.multiSelectIds.filter((id) => drawings.some((d) => d.id === id)),
        };
    })),
    updateDrawing: (id, updates, origin) => {
        let u = updates;
        if (drawingTvRailOn() && Object.keys(updates).some((k) => GEOMETRY_KEYS.has(k))) {
            const cur = useDrawingStore.getState().drawings.find((d) => d.id === id);
            if (cur && isDrawingLocked(cur)) {
                const rest = lockedSafeUpdates(cur, updates);
                if (!rest)
                    return;
                u = rest;
            }
        }
        const originSymbol = typeof origin?.symbol === 'string' ? normalizeDrawingSymbol(origin.symbol) : '';
        recorded(editKind(u), () => set((state) => ({
            drawings: state.drawings.map((d) => {
                if (d.id !== id)
                    return d;
                const adopt = (!d.symbol && !('symbol' in u)) ? (originSymbol || currentChartSymbol()) : '';
                return safeDrawing({ ...d, ...u, ...(adopt ? { symbol: adopt } : {}) }) ?? d;
            }),
        })));
    },
    deleteDrawing: (id) => {
        const cur = useDrawingStore.getState().drawings.find((d) => d.id === id);
        if (drawingTvRailOn() && isDrawingLocked(cur) && !ephemeralMeasureIds.has(id) && !isEmptyTextNote(cur))
            return;
        recorded('delete', () => withRemovedNotice(() => set((state) => ({
            drawings: state.drawings.filter((d) => d.id !== id),
            selectedDrawingId: state.selectedDrawingId === id ? null : state.selectedDrawingId,
            multiSelectIds: state.multiSelectIds.includes(id)
                ? state.multiSelectIds.filter((x) => x !== id)
                : state.multiSelectIds,
        }))));
        ephemeralMeasureIds.delete(id);
    },
    cloneDrawing: (id, origin) => {
        const state = useDrawingStore.getState();
        const orig = state.drawings.find((d) => d.id === id);
        if (!orig)
            return null;
        if (isV3DrawingTool(orig.tool) && !drawingToolsV3OnNow())
            return null;
        const yOffset = orig.points.length > 0
            ? Math.abs(orig.points[0].price) * 0.005
            : 0;
        const newId = uniqueDrawingId(orig.tool, liveDrawingIds(state.drawings));
        const originSymbol = typeof origin?.symbol === 'string' ? normalizeDrawingSymbol(origin.symbol) : '';
        const clone: Drawing = {
            ...orig,
            id: newId,
            createdAt: Date.now(),
            points: orig.points.map(p => ({ ...p, price: p.price + yOffset })),
            ...(!orig.symbol && originSymbol ? { symbol: originSymbol } : {}),
        };
        recorded('clone', () => set({
            drawings: [...state.drawings, clone],
            selectedDrawingId: newId,
            multiSelectIds: [newId],
            _redoStack: [],
        }));
        return newId;
    },
    toggleDrawingVisibility: (id) => recorded('hide', () => set((state) => ({
        drawings: state.drawings.map((d) => d.id === id ? { ...d, visible: !d.visible } : d),
    }))),
    toggleDrawingLock: (id) => recorded('lock', () => set((state) => ({
        drawings: state.drawings.map((d) => d.id === id ? { ...d, locked: !d.locked } : d),
    }))),
    bringToFront: (id) => recorded('order', () => set((state) => {
        const d = state.drawings.find((x) => x.id === id);
        if (!d)
            return state;
        return { drawings: [...state.drawings.filter((x) => x.id !== id), d] };
    })),
    sendToBack: (id) => recorded('order', () => set((state) => {
        const d = state.drawings.find((x) => x.id === id);
        if (!d)
            return state;
        return { drawings: [d, ...state.drawings.filter((x) => x.id !== id)] };
    })),
    clearDrawings: () => { useDrawingStore.getState().clearDrawingsForSymbol(null); },
    clearDrawingsForSymbol: (symbol, opts = {}) => {
        const target = typeof symbol === 'string' && symbol.trim() ? symbol : currentChartSymbol();
        const plan = planClearForSymbol(useDrawingStore.getState().drawings, target, {
            lockAll: effectiveLockAll(),
            includeLegacy: opts.includeLegacy === true,
        });
        if (plan.removeIds.length === 0)
            return plan;
        const gone = new Set(plan.removeIds);
        legacyUndoExcluded = new Set(useDrawingStore.getState().drawings.filter((d) => !gone.has(d.id)).map((d) => d.id));
        recorded('clear', () => withRemovedNotice(() => set((state) => ({
            drawings: state.drawings.filter((d) => !gone.has(d.id)),
            selectedDrawingId: state.selectedDrawingId && gone.has(state.selectedDrawingId) ? null : state.selectedDrawingId,
            multiSelectIds: state.multiSelectIds.filter((x) => !gone.has(x)),
        }))));
        return plan;
    },
    undoLastDrawing: () => {
        if (drawingTvRailOn()) {
            applyHistory('undo');
            return;
        }
        withRemovedNotice(() => set((state) => {
            let latest: Drawing | null = null;
            for (const d of state.drawings) {
                if (legacyUndoExcluded.has(d.id))
                    continue;
                if (!latest || d.createdAt > latest.createdAt)
                    latest = d;
            }
            if (!latest || latest.locked === true)
                return {};
            return {
                drawings: state.drawings.filter((d) => d.id !== latest.id),
                selectedDrawingId: state.selectedDrawingId === latest.id ? null : state.selectedDrawingId,
                multiSelectIds: state.multiSelectIds.includes(latest.id)
                    ? state.multiSelectIds.filter((x) => x !== latest.id)
                    : state.multiSelectIds,
                _redoStack: [...state._redoStack, latest],
            };
        }));
    },
    redoLastDrawing: () => {
        if (drawingTvRailOn()) {
            applyHistory('redo');
            return;
        }
        set((state) => {
            if (state._redoStack.length === 0)
                return {};
            const next = state._redoStack[state._redoStack.length - 1];
            return {
                drawings: [...state.drawings, next],
                _redoStack: state._redoStack.slice(0, -1),
            };
        });
    },
    setLockAll: (lockAll) => {
        if (!drawingTvRailOn())
            return;
        recorded('lockAll', () => {
            try {
                const view = useDrawingViewStore.getState();
                if (view.lockAll === (lockAll === true))
                    return;
                view.setLockAll(lockAll === true);
                view.setLockAllPending(true);
            }
            catch { }
        });
    },
    copySelectedToClipboard: () => {
        const state = useDrawingStore.getState();
        const ids = state.multiSelectIds.length > 0
            ? state.multiSelectIds
            : (state.selectedDrawingId ? [state.selectedDrawingId] : []);
        if (ids.length === 0)
            return 0;
        const idSet = new Set(ids);
        const snapshot = state.drawings
            .filter(d => idSet.has(d.id))
            .map(d => ({ ...d, points: d.points.map(p => ({ ...p })) }));
        set({ _clipboard: snapshot });
        return snapshot.length;
    },
    pasteClipboard: (target) => {
        const state = useDrawingStore.getState();
        const v3On = drawingToolsV3OnNow();
        const clip = state._clipboard.filter((d) => v3On || !isV3DrawingTool(d.tool));
        if (clip.length === 0)
            return [];
        const destSymbol = typeof target?.symbol === 'string' && target.symbol.trim() !== '' ? normalizeDrawingSymbol(target.symbol) : '';
        const destTf = typeof target?.tf === 'string' && target.tf !== '' ? drawingTimeframe(target.tf) : '';
        const base = Date.now();
        const newIds: string[] = [];
        const taken = liveDrawingIds(state.drawings);
        const newDrawings: Drawing[] = clip.map((src, i) => {
            const id = uniqueDrawingId(src.tool, taken);
            newIds.push(id);
            const yOffset = src.points.length > 0
                ? Math.abs(src.points[0].price) * 0.01
                : 0;
            return {
                ...src,
                id,
                createdAt: base + (i + 1) / (clip.length + 1),
                ...(destSymbol ? { symbol: destSymbol } : {}),
                ...(destTf ? { tf: destTf } : {}),
                points: src.points.map(p => ({ ...p, price: p.price + yOffset })),
            };
        });
        recorded('paste', () => set((s) => ({
            drawings: [...s.drawings, ...newDrawings],
            multiSelectIds: newIds,
            selectedDrawingId: newIds[newIds.length - 1] ?? null,
            _redoStack: [],
        })));
        return newIds;
    },
})), {
    name: 'tpopen_drawing_store',
    version: DRAWING_STORE_PERSIST_VERSION,
    storage: drawingPersistStorage?.storage,
    partialize: (state) => ({ drawings: state.drawings, stickyMode: state.stickyMode, magnetMode: state.magnetMode, fibTemplates: state.fibTemplates, folders: state.folders }),
    onRehydrateStorage: () => (_state, error) => {
        if (error)
            console.warn('[TradingProof] Drawing store rehydration failed:', error);
    },
    migrate: migrateDrawingStore,
    merge: (persisted, current) => mergePersistedDrawingState(persisted, current),
}), { name: 'TpDrawingStore' }));
if (typeof window !== 'undefined') {
    if (drawingTvRailOn()) {
        ensurePointerTracking();
    }
    else {
        const off = useDrawingPreviewStore.subscribe((s) => {
            if (s.previewDrawing !== true)
                return;
            ensurePointerTracking();
            off();
        });
    }
}
export function clearableDrawingsCount(): number {
    return planClearForSymbol(useDrawingStore.getState().drawings, currentChartSymbol(), { lockAll: effectiveLockAll() }).removeIds.length;
}
function canonicalJson(v: unknown): string {
    if (v === null || typeof v !== 'object')
        return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v))
        return `[${v.map(canonicalJson).join(',')}]`;
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}
function drawingContentKey(d: Drawing, withSymbol: boolean, withVisible = true): string {
    const { id: _i, createdAt: _c, updatedAt: _u, locked: _l, name: _n, folderId: _f, visible, symbol, ...rest } = d as Drawing & {
        updatedAt?: number;
    };
    void _i;
    void _c;
    void _u;
    void _l;
    void _n;
    void _f;
    const shown = withVisible ? { ...rest, visible: visible !== false } : rest;
    return canonicalJson(withSymbol ? { ...shown, symbol: symbol ?? null } : shown);
}
function visibleCountsIn(sym: unknown, active: string): boolean {
    return typeof sym !== 'string' || sym.trim() === '' || sym === active;
}
function drawingAsStored(d: Drawing): Drawing {
    return {
        ...d,
        ...(typeof d.tf === 'string' ? { tf: drawingTimeframe(d.tf) } : {}),
        ...(snapshotHasSymbol(d) ? { symbol: normalizeDrawingSymbol(d.symbol as string) } : {}),
    };
}
function snapshotAsRepaired(d: Drawing): Drawing {
    const probe = typeof d.id === 'string' && d.id ? d : ({ ...d, id: '__foto__' } as Drawing);
    return safeDrawing(probe) ?? d;
}
function snapshotEntryOk(d: unknown): d is Drawing {
    return !!d && typeof d === 'object' && !Array.isArray(d) && typeof (d as {
        tool?: unknown;
    }).tool === 'string';
}
function snapshotHasSymbol(d: Pick<Drawing, 'symbol'>): boolean {
    return typeof d.symbol === 'string' && d.symbol.trim() !== '';
}
function snapshotDestSymbol(d: Pick<Drawing, 'symbol'>): string {
    return snapshotHasSymbol(d) ? normalizeDrawingSymbol(d.symbol as string) : currentChartSymbol();
}
function snapshotReachesActiveSymbol(flat: readonly Drawing[]): boolean {
    const active = currentChartSymbol();
    return !!active && flat.some((d) => snapshotEntryOk(d) && snapshotHasSymbol(d) && snapshotDestSymbol(d) === active);
}
export function clearableDrawingsCountForSnapshot(flat: readonly Drawing[]): number {
    return snapshotReachesActiveSymbol(flat) ? clearableDrawingsCount() : 0;
}
export function restoreDrawingsSnapshot(flat: readonly Drawing[], replace: boolean): string[] {
    if (replace && snapshotReachesActiveSymbol(flat))
        useDrawingStore.getState().clearDrawingsForSymbol(null);
    const active = currentChartSymbol();
    const exact = new Map<string, number>();
    const loose = new Map<string, number>();
    const bump = (m: Map<string, number>, k: string): void => { m.set(k, (m.get(k) ?? 0) + 1); };
    for (const d of useDrawingStore.getState().drawings) {
        const stored = drawingAsStored(d);
        bump(exact, drawingContentKey(stored, true, true));
        if (!visibleCountsIn(stored.symbol, active))
            bump(loose, drawingContentKey(stored, true, false));
    }
    const consume = (m: Map<string, number>, k: string): boolean => {
        const n = m.get(k) ?? 0;
        if (n <= 0)
            return false;
        m.set(k, n - 1);
        return true;
    };
    const entries: Array<{
        d: Drawing;
        legacy: boolean;
        looseKey: string | null;
        found: boolean;
    }> = [];
    for (const d of flat) {
        if (!snapshotEntryOk(d))
            continue;
        const legacy = !snapshotHasSymbol(d);
        const dest = snapshotDestSymbol(d);
        const base = drawingAsStored(snapshotAsRepaired(d));
        const destSymbol = dest || undefined;
        const looseKey = visibleCountsIn(destSymbol, active) ? null : drawingContentKey({ ...base, symbol: destSymbol }, true, false);
        const found = (legacy && consume(exact, drawingContentKey({ ...base, symbol: undefined }, true, true)))
            || consume(exact, drawingContentKey({ ...base, symbol: destSymbol }, true, true));
        if (found && looseKey)
            consume(loose, looseKey);
        entries.push({ d, legacy, looseKey, found });
    }
    for (const e of entries) {
        if (!e.found && e.looseKey && consume(loose, e.looseKey))
            e.found = true;
    }
    const added: string[] = [];
    for (const { d, legacy, found } of entries) {
        if (found)
            continue;
        const { id: _id, createdAt: _createdAt, ...rest } = d;
        void _id;
        void _createdAt;
        const clean = legacy && rest.symbol !== undefined ? (({ symbol: _s, ...r }) => { void _s; return r; })(rest) : rest;
        const before = useDrawingStore.getState().drawings;
        try {
            added.push(useDrawingStore.getState().addDrawing(clean));
        }
        catch {
            const after = useDrawingStore.getState().drawings;
            if (after !== before && after.length === before.length + 1)
                added.push(after[after.length - 1].id);
        }
    }
    return added;
}
const deleteIntent = new Set<string>();
export function drawingDeleteIntent(): ReadonlySet<string> {
    return deleteIntent;
}
export function forgetDrawingDeleteIntent(ids: Iterable<string>): void {
    for (const id of ids) {
        deleteIntent.delete(id);
        adoptedIds.delete(id);
    }
}
export function drawingTabsSyncActive(): boolean {
    return drawingTabsSyncOn;
}
export function _resetDrawingDeleteIntentForTests(): void {
    deleteIntent.clear();
    adoptedIds.clear();
}
let adoptingDrawings = false;
const adoptedIds = new Set<string>();
export function drawingAdoptedFromOtherTab(id: string): boolean {
    return adoptedIds.has(id);
}
useDrawingStore.subscribe((s, prev) => {
    if (s.drawings === prev.drawings)
        return;
    const before = adoptingDrawings ? new Set(prev.drawings.map((d) => d.id)) : null;
    const next = new Set<string>();
    for (const d of s.drawings) {
        next.add(d.id);
        if (before && !before.has(d.id))
            adoptedIds.add(d.id);
        if (deleteIntent.size > 0 && !adoptingDrawings)
            deleteIntent.delete(d.id);
    }
    if (nonUserDrawingWrite > 0)
        return;
    for (const d of prev.drawings)
        if (!next.has(d.id))
            deleteIntent.add(d.id);
});
function currentDrawingPersist() {
    const o = useDrawingStore.persist.getOptions();
    return { name: o.name!, value: { state: o.partialize!(useDrawingStore.getState()) as unknown, version: o.version ?? 0 } };
}
export function syncDrawingsWithStorage(fromEvent: boolean): 'adopted' | 'rewrote' | 'none' {
    if (!drawingTabsSyncOn || !drawingPersistStorage)
        return 'none';
    const mine = currentDrawingPersist();
    let stored: unknown;
    try {
        stored = drawingPersistStorage.storage.getItem(mine.name);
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
        withoutDeleteIntent(() => {
            adoptingDrawings = true;
            try {
                void useDrawingStore.persist.rehydrate();
            }
            finally {
                adoptingDrawings = false;
            }
            drawingPersistStorage.markPersisted(currentDrawingPersist().value as never);
            useDrawingStore.setState((st) => {
                const keep = st.drawings.filter((d) => !deleteIntent.has(d.id));
                const resurrected = keep.length !== st.drawings.length;
                const drawings = resurrected ? keep : st.drawings;
                const alive = new Set(drawings.map((d) => d.id));
                const sel = st.selectedDrawingId && !alive.has(st.selectedDrawingId) ? null : st.selectedDrawingId;
                const multi = st.multiSelectIds.every((id) => alive.has(id)) ? st.multiSelectIds : st.multiSelectIds.filter((id) => alive.has(id));
                if (!resurrected && sel === st.selectedDrawingId && multi === st.multiSelectIds)
                    return st;
                return { drawings, selectedDrawingId: sel, multiSelectIds: multi };
            });
        });
        return 'adopted';
    }
    if (!fromEvent)
        return 'none';
    drawingPersistStorage.writeNow(mine.name, mine.value as never);
    return 'rewrote';
}
type DrawingStorageEventTarget = {
    addEventListener: (type: 'storage', cb: (e: StorageEvent) => void) => void;
    removeEventListener: (type: 'storage', cb: (e: StorageEvent) => void) => void;
};
export function startDrawingTabsSync(target: DrawingStorageEventTarget | null = typeof window !== 'undefined' ? window : null): () => void {
    if (!target || !drawingPersistStorage)
        return () => { };
    drawingTabsSyncOn = true;
    const mine = currentDrawingPersist();
    if (!samePrefs(mine.value.state, drawingsWhileOff)) {
        drawingPersistStorage.writeNow(mine.name, mine.value as never);
    }
    else {
        drawingPersistStorage.markPersisted(mine.value as never);
        syncDrawingsWithStorage(false);
    }
    const name = mine.name;
    const onStorage = (e: StorageEvent) => {
        if (e.key !== name || e.newValue === null)
            return;
        if (e.storageArea && typeof localStorage !== 'undefined' && e.storageArea !== localStorage)
            return;
        syncDrawingsWithStorage(true);
    };
    target.addEventListener('storage', onStorage);
    return () => {
        target.removeEventListener('storage', onStorage);
        drawingTabsSyncOn = false;
        drawingsWhileOff = currentDrawingPersist().value.state;
    };
}
let drawingsWhileOff: unknown = drawingPersistStorage ? currentDrawingPersist().value.state : null;
