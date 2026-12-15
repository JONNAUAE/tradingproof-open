import type { Drawing, DrawingStyle, FibLevel } from '@/stores/drawingStore';
import type { V2PaintCtx } from '@/lib/drawingToolsV2';
import { V3_TOOL_META, isV3DrawingTool, type V3DrawingTool, type V3RailGroup, type V3ToolMeta, } from './v3Types';
import { V3_TOOLS_A } from './v3ToolsA';
import { V3_TOOLS_B } from './v3ToolsB';
import { V3_TOOLS_C } from './v3ToolsC';
export type { V3DrawingTool, V3RailGroup, V3ToolMeta } from './v3Types';
export interface V3Px {
    x: number;
    y: number;
}
export interface V3Geometry {
    surface: string;
    yOfPrice: (price: number) => number;
    canvasW: number;
    areaW: number;
    mainH: number;
}
export interface V3HitCtx extends V3Geometry {
    tol: number;
    box?: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
}
export type V3PaintCtx = V2PaintCtx & Partial<Pick<CanvasRenderingContext2D, 'fillRect' | 'strokeRect' | 'rect'>>;
export interface V3Palette {
    bg: string;
    text: string;
    overlayBg85: string;
    inkOnBright: string;
    accentBlue?: string;
}
export interface V3Candle {
    time: number;
    volume?: number;
}
export interface V3AxisLabelHint {
    y: number;
    h: number;
    text: string;
    anchor?: number;
}
export interface V3PaintOpts extends V3Geometry {
    isDraft: boolean;
    isActive: boolean;
    isSelected?: boolean;
    palette: V3Palette;
    axisLabel: (paint: () => void, at?: V3AxisLabelHint) => void;
    candles: readonly V3Candle[];
    fracOfTime: (time: number) => number;
    tr?: (key: string, values?: Record<string, string | number>) => string;
    fontFamily?: string;
}
export interface V3PaintResult {
    box?: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
}
export interface V3IconSpec {
    paths: readonly {
        d: string;
        fill?: boolean;
        width?: number;
        opacity?: number;
        dash?: string;
    }[];
}
export interface V3CreateBase {
    color: string;
    lineWidth: number;
    style: DrawingStyle;
}
export type V3Drawing = Pick<Drawing, 'tool' | 'points' | 'color' | 'lineWidth' | 'style'> & Partial<Drawing>;
export interface V3ToolDef {
    id: V3DrawingTool;
    icon: V3IconSpec;
    barStyle: 'line' | 'swatches' | null;
    hintKey?: string;
    create?: (base: V3CreateBase) => Partial<Drawing>;
    handles: (d: V3Drawing, pts: readonly V3Px[]) => V3Px[];
    hitBody: (d: V3Drawing, pts: readonly V3Px[], p: V3Px, ctx: V3HitCtx) => boolean;
    paint: (ctx: V3PaintCtx, d: V3Drawing, pts: readonly V3Px[], opts: V3PaintOpts) => V3PaintResult | void;
    alertPrice?: (d: V3Drawing) => number | null;
    settings?: 'fib';
    fibDefaults?: () => FibLevel[];
    settingsTitleKey?: string;
    fibBandAlphaDefault?: number;
}
let testDefs: V3ToolDef[] = [];
let testHidden: ReadonlySet<string> = new Set();
function buildIndex(): Map<string, V3ToolDef> {
    const m = new Map<string, V3ToolDef>();
    for (const def of [...testDefs, ...V3_TOOLS_A, ...V3_TOOLS_B, ...V3_TOOLS_C]) {
        if (!isV3DrawingTool(def.id) || m.has(def.id) || testHidden.has(def.id))
            continue;
        m.set(def.id, def);
    }
    return m;
}
let INDEX = buildIndex();
export function v3RegisteredTools(): V3DrawingTool[] {
    return (Object.keys(V3_TOOL_META) as V3DrawingTool[]).filter((id) => INDEX.has(id));
}
export function v3ToolDef(tool: unknown): V3ToolDef | null {
    return typeof tool === 'string' ? INDEX.get(tool) ?? null : null;
}
export function hasV3ToolDef(tool: unknown): boolean {
    return v3ToolDef(tool) !== null;
}
export function _setV3TestToolsForTests(defs: V3ToolDef[] | null, opts: {
    hide?: readonly string[];
} = {}): void {
    testDefs = defs ?? [];
    testHidden = new Set(defs === null ? [] : (opts.hide ?? []));
    INDEX = buildIndex();
}
const reported = new Set<string>();
function reportV3Error(tool: unknown, where: string, err: unknown): void {
    const k = `${String(tool)}:${where}`;
    if (reported.has(k))
        return;
    reported.add(k);
    try {
        console.error(`[drawingTools/v3] ${String(tool)} · ${where} falló`, err);
    }
    catch { }
}
export function v3HandlePoints(d: V3Drawing, pts: readonly V3Px[]): V3Px[] | null {
    const def = v3ToolDef(d.tool);
    if (!def)
        return isV3DrawingTool(d.tool) ? [] : null;
    try {
        return def.handles(d, pts);
    }
    catch (err) {
        reportV3Error(d.tool, 'handles', err);
        return [];
    }
}
export function v3HitBody(d: V3Drawing, pts: readonly V3Px[], p: V3Px, ctx: V3HitCtx): boolean {
    const def = v3ToolDef(d.tool);
    if (!def || pts.length === 0)
        return false;
    try {
        return def.hitBody(d, pts, p, { ...ctx, ...withBox(ctx.surface, d) });
    }
    catch (err) {
        reportV3Error(d.tool, 'hitBody', err);
        return false;
    }
}
type V3Box = NonNullable<V3PaintResult['box']>;
const BOX_CACHE = new Map<string, V3Box>();
const BOX_CACHE_MAX = 2000;
export const V3_PANE_SURFACE_PREFIX = 'pane:';
const PANE_BOX_CACHE = new Map<string, V3Box>();
let PANE_CURRENT = new WeakMap<object, Map<string, string>>();
const PANE_REFS = new Map<string, number>();
const PANE_KEYS_MAX = 16384;
function cacheOf(surface: string): Map<string, V3Box> {
    return surface.startsWith(V3_PANE_SURFACE_PREFIX) ? PANE_BOX_CACHE : BOX_CACHE;
}
function paneRelease(k: string): void {
    const n = (PANE_REFS.get(k) ?? 0) - 1;
    if (n > 0) {
        PANE_REFS.set(k, n);
        return;
    }
    PANE_REFS.delete(k);
    PANE_BOX_CACHE.delete(k);
}
function paneAdopt(canvas: object, id: string, k: string): void {
    let current = PANE_CURRENT.get(canvas);
    if (!current) {
        current = new Map();
        PANE_CURRENT.set(canvas, current);
    }
    const prev = current.get(id);
    if (prev === k)
        return;
    if (prev !== undefined)
        paneRelease(prev);
    if (!PANE_REFS.has(k) && PANE_REFS.size >= PANE_KEYS_MAX) {
        PANE_REFS.clear();
        PANE_BOX_CACHE.clear();
        PANE_CURRENT = new WeakMap();
        current = new Map();
        PANE_CURRENT.set(canvas, current);
    }
    current.set(id, k);
    PANE_REFS.set(k, (PANE_REFS.get(k) ?? 0) + 1);
}
function paneDrop(canvas: object, id: string): void {
    const current = PANE_CURRENT.get(canvas);
    const prev = current?.get(id);
    if (current === undefined || prev === undefined)
        return;
    current.delete(id);
    paneRelease(prev);
}
export function _v3PaneCacheSizeForTests(): {
    keys: number;
    boxes: number;
} {
    return { keys: PANE_REFS.size, boxes: PANE_BOX_CACHE.size };
}
function boxKey(surface: string, id: string | undefined): string | null {
    return id && surface ? `${surface}\u{0}${id}` : null;
}
function withBox(surface: string, d: V3Drawing): {
    box?: V3PaintResult['box'];
} {
    const k = boxKey(surface, d.id);
    const box = k ? cacheOf(surface).get(k) : undefined;
    return box ? { box } : {};
}
export function v3MeasuredBox(surface: string, id: string | undefined): V3PaintResult['box'] | undefined {
    const k = boxKey(surface, id);
    return k ? cacheOf(surface).get(k) : undefined;
}
export function v3Paint(ctx: V3PaintCtx, d: V3Drawing, pts: readonly V3Px[], opts: V3PaintOpts): void {
    const def = v3ToolDef(d.tool);
    if (!def || pts.length === 0)
        return;
    let res: V3PaintResult | void = undefined;
    ctx.save();
    try {
        res = def.paint(ctx, d, pts, opts);
    }
    catch (err) {
        reportV3Error(d.tool, 'paint', err);
        res = undefined;
    }
    finally {
        ctx.restore();
    }
    const k = opts.isDraft ? null : boxKey(opts.surface, d.id);
    if (!k)
        return;
    const cache = cacheOf(opts.surface);
    if (cache === PANE_BOX_CACHE) {
        if (res && res.box)
            paneAdopt(ctx, d.id as string, k);
        else
            paneDrop(ctx, d.id as string);
    }
    else if (res && res.box && cache.size >= BOX_CACHE_MAX && !cache.has(k)) {
        cache.clear();
    }
    if (res && res.box)
        cache.set(k, res.box);
    else
        cache.delete(k);
}
export function v3CreateFields(tool: unknown, base: V3CreateBase): Partial<Drawing> {
    const def = v3ToolDef(tool);
    if (!def?.create)
        return {};
    try {
        return def.create(base) ?? {};
    }
    catch (err) {
        reportV3Error(tool, 'create', err);
        return {};
    }
}
export function v3DraftFields(tool: unknown, base: V3CreateBase): Partial<V3CreateBase> {
    const f = v3CreateFields(tool, base);
    const out: Partial<V3CreateBase> = {};
    if (typeof f.color === 'string')
        out.color = f.color;
    if (typeof f.lineWidth === 'number' && Number.isFinite(f.lineWidth))
        out.lineWidth = f.lineWidth;
    if (f.style === 'solid' || f.style === 'dashed' || f.style === 'dotted')
        out.style = f.style;
    return out;
}
export function v3BarStyleKind(tool: unknown): 'line' | 'swatches' | null {
    return v3ToolDef(tool)?.barStyle ?? null;
}
export function v3ToolHintKey(tool: unknown): string | null {
    return v3ToolDef(tool)?.hintKey ?? null;
}
export function v3AlertPrice(d: V3Drawing): number | null {
    const def = v3ToolDef(d.tool);
    if (!def?.alertPrice)
        return null;
    try {
        const p = def.alertPrice(d);
        return typeof p === 'number' && Number.isFinite(p) ? p : null;
    }
    catch (err) {
        reportV3Error(d.tool, 'alertPrice', err);
        return null;
    }
}
export function v3HasAlert(tool: unknown): boolean {
    return typeof v3ToolDef(tool)?.alertPrice === 'function';
}
export function v3AlertableTools(): V3DrawingTool[] {
    return v3RegisteredTools().filter((t) => v3HasAlert(t));
}
export function v3UsesFibSettings(tool: unknown): boolean {
    return v3ToolDef(tool)?.settings === 'fib';
}
export function v3FibDefaults(tool: unknown): FibLevel[] | null {
    const def = v3ToolDef(tool);
    if (def?.settings !== 'fib' || !def.fibDefaults)
        return null;
    try {
        return def.fibDefaults().map((l) => ({ ...l }));
    }
    catch (err) {
        reportV3Error(tool, 'fibDefaults', err);
        return null;
    }
}
export function v3SettingsTitleKey(tool: unknown): string | null {
    const k = v3ToolDef(tool)?.settingsTitleKey;
    return typeof k === 'string' && k.length > 0 ? k : null;
}
export function v3FibBandAlphaDefault(tool: unknown): number | null {
    const a = v3ToolDef(tool)?.fibBandAlphaDefault;
    return typeof a === 'number' && Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : null;
}
export interface V3RailGroupLike {
    id: string;
    tools: readonly string[];
}
export type V3RailGroupReplace = Readonly<Partial<Record<V3RailGroup, string>>>;
function railAnchors(meta: Pick<V3ToolMeta, 'railAfter' | 'railBefore'>): string[] {
    return [meta.railAfter, meta.railBefore].filter((a): a is string => typeof a === 'string' && a.length > 0);
}
export function v3RailHostGroup(meta: Pick<V3ToolMeta, 'group' | 'railAfter' | 'railBefore'>, groups: readonly V3RailGroupLike[], replace: V3RailGroupReplace = {}): string {
    for (const anchor of railAnchors(meta)) {
        const host = groups.find((g) => g.tools.includes(anchor));
        if (host)
            return host.id;
    }
    const ids = new Set(groups.map((g) => g.id));
    if (ids.has(meta.group))
        return meta.group;
    const alt = replace[meta.group];
    if (alt && ids.has(alt))
        return alt;
    return ids.has('shapes') ? 'shapes' : (groups[0]?.id ?? meta.group);
}
export function v3RailGroupFor(tool: V3DrawingTool, groups: readonly V3RailGroupLike[], replace: V3RailGroupReplace = {}): string {
    return v3RailHostGroup(V3_TOOL_META[tool], groups, replace);
}
export function withV3RailTools<G extends V3RailGroupLike>(groups: readonly G[], replace: V3RailGroupReplace = {}): G[] {
    const tools = v3RegisteredTools();
    if (tools.length === 0)
        return groups.slice();
    const lists = new Map<string, string[]>(groups.map((g) => [g.id, [...g.tools]]));
    const live = (): V3RailGroupLike[] => [...lists].map(([id, t]) => ({ id, tools: t }));
    const has = (t: string): boolean => [...lists.values()].some((l) => l.includes(t));
    const changed = new Set<string>();
    const place = (t: V3DrawingTool): void => {
        if (has(t))
            return;
        const meta = V3_TOOL_META[t];
        const g = v3RailGroupFor(t, live(), replace);
        const list = lists.get(g);
        if (!list)
            return;
        const after = meta.railAfter ? list.indexOf(meta.railAfter) : -1;
        const before = meta.railBefore ? list.indexOf(meta.railBefore) : -1;
        if (after >= 0)
            list.splice(after + 1, 0, t);
        else if (before >= 0)
            list.splice(before, 0, t);
        else
            list.push(t);
        changed.add(g);
    };
    const waits = (t: V3DrawingTool): boolean => {
        for (const a of railAnchors(V3_TOOL_META[t])) {
            if (a === t)
                continue;
            if (has(a))
                return false;
            if (isV3DrawingTool(a) && INDEX.has(a))
                return true;
        }
        return false;
    };
    let pending = tools.slice();
    for (let pass = 0; pending.length > 0 && pass < tools.length; pass++) {
        const wait = pending.filter(waits);
        const ready = pending.filter((t) => !wait.includes(t));
        if (ready.length === 0)
            break;
        for (const t of ready)
            place(t);
        pending = wait;
    }
    for (const t of pending)
        place(t);
    return groups.map((g) => (changed.has(g.id) ? ({ ...g, tools: lists.get(g.id)! } as G) : g));
}
export interface V3ToolbarEntry {
    tool: V3DrawingTool;
    icon: V3IconSpec;
}
const NO_ENTRIES: readonly V3ToolbarEntry[] = Object.freeze([]);
let entriesCache: readonly V3ToolbarEntry[] | null = null;
let entriesIndex: Map<string, V3ToolDef> | null = null;
export function v3ToolbarEntries(on: boolean): readonly V3ToolbarEntry[] {
    if (!on)
        return NO_ENTRIES;
    if (!entriesCache || entriesIndex !== INDEX) {
        entriesIndex = INDEX;
        entriesCache = Object.freeze(v3RegisteredTools().map((tool) => ({ tool, icon: INDEX.get(tool)!.icon })));
    }
    return entriesCache;
}
export function v3IsLineSection(tool: V3DrawingTool): boolean {
    return V3_TOOL_META[tool].group === 'lines';
}
export function v3IsPositionSection(tool: V3DrawingTool): boolean {
    const g = V3_TOOL_META[tool].group;
    return g === 'positions' || g === 'volume';
}
