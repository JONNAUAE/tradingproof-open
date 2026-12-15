import type { DrawingPoint, DrawingStyle, FibLevel } from '@/stores/drawingStore';
import { colors } from './designTokens';
import { fibBandAlphaEff, fibLevelColor } from './fibTools';
import { pitchfanFarPoint } from './pitchfanTool';
import { clampTextFontSize } from './trendlineTools';
import { isV3TextNoteTool, v3MultiClickSpec, type V3DrawingTool } from './drawingTools/v3Types';
export const V2_DRAWING_TOOLS = [
    'text',
    'triangle',
    'ellipse',
    'polygon',
    'fib_fan',
    'elliott_impulse',
    'elliott_correction',
] as const;
export type V2DrawingTool = (typeof V2_DRAWING_TOOLS)[number];
export function isV2DrawingTool(tool: unknown): tool is V2DrawingTool {
    return typeof tool === 'string' && (V2_DRAWING_TOOLS as readonly string[]).includes(tool);
}
export function isV2ShapeTool(tool: unknown): boolean {
    return tool === 'triangle' || tool === 'ellipse' || tool === 'polygon';
}
export function isV2StrokeTool(tool: unknown): boolean {
    return isV2ShapeTool(tool) || tool === 'elliott_impulse' || tool === 'elliott_correction';
}
export const POLYGON_MAX_POINTS = 24;
type V2MultiClickTool = 'triangle' | 'polygon' | 'elliott_impulse' | 'elliott_correction';
export type MultiClickTool = V2MultiClickTool | V3DrawingTool;
const MULTI_CLICK: Readonly<Record<V2MultiClickTool, {
    min: number;
    max: number;
}>> = {
    triangle: { min: 3, max: 3 },
    polygon: { min: 3, max: POLYGON_MAX_POINTS },
    elliott_impulse: { min: 6, max: 6 },
    elliott_correction: { min: 4, max: 4 },
};
export function isMultiClickTool(tool: unknown): tool is MultiClickTool {
    return typeof tool === 'string' && (Object.prototype.hasOwnProperty.call(MULTI_CLICK, tool) || v3MultiClickSpec(tool) !== null);
}
export function multiClickSpec(tool: unknown): {
    min: number;
    max: number;
} | null {
    if (typeof tool === 'string' && Object.prototype.hasOwnProperty.call(MULTI_CLICK, tool))
        return MULTI_CLICK[tool as V2MultiClickTool];
    return v3MultiClickSpec(tool);
}
export const MULTI_CLICK_DUP_PX = 4;
export const MULTI_CLICK_CLOSE_PX = 10;
export const MULTI_CLICK_DRAG_PX = 5;
export interface MultiClickTolerance {
    dupPx: number;
    closePx: number;
    dragPx: number;
}
export const MULTI_CLICK_MOUSE_TOLERANCE: Readonly<MultiClickTolerance> = {
    dupPx: MULTI_CLICK_DUP_PX,
    closePx: MULTI_CLICK_CLOSE_PX,
    dragPx: MULTI_CLICK_DRAG_PX,
};
export const MULTI_CLICK_TOUCH_TOLERANCE: Readonly<MultiClickTolerance> = {
    dupPx: 12,
    closePx: 22,
    dragPx: 12,
};
export function multiClickTolerance(touch: boolean): Readonly<MultiClickTolerance> {
    return touch ? MULTI_CLICK_TOUCH_TOLERANCE : MULTI_CLICK_MOUSE_TOLERANCE;
}
export function isTouchPress(e: {
    nativeEvent?: unknown;
    pointerType?: unknown;
} | null | undefined): boolean {
    if (!e)
        return false;
    if (e.pointerType === 'touch')
        return true;
    const type = (e.nativeEvent as {
        type?: unknown;
    } | null | undefined)?.type;
    return typeof type === 'string' && type.startsWith('touch');
}
export function multiClickReleaseFixes(creatingPress: boolean, dragPx: number, touch: boolean): boolean {
    return creatingPress && Number.isFinite(dragPx) && dragPx >= multiClickTolerance(touch).dragPx;
}
export function multiClickBlocksDoubleClick(mode: string, draftTool: unknown, justFinished: boolean): boolean {
    return justFinished || (mode === 'drawing' && isMultiClickTool(draftTool));
}
export const MULTI_FINISH_GRACE_MS = 450;
export interface MultiFinishMark {
    at: number;
    x: number;
    y: number;
}
export function isMultiFinishDoubleClick(mark: MultiFinishMark | null | undefined, now: number, x: number, y: number): boolean {
    if (!mark)
        return false;
    const dt = now - mark.at;
    return dt >= 0 && dt < MULTI_FINISH_GRACE_MS && Math.hypot(x - mark.x, y - mark.y) <= MULTI_CLICK_DUP_PX * 2;
}
export interface Px {
    x: number;
    y: number;
}
export type MultiClickDecision = 'add' | 'add-finish' | 'finish' | 'ignore';
export function decideMultiClick(tool: unknown, fixedPx: readonly Px[], click: Px, tol: Readonly<MultiClickTolerance> = MULTI_CLICK_MOUSE_TOLERANCE): MultiClickDecision {
    const spec = multiClickSpec(tool);
    if (!spec)
        return 'ignore';
    const n = fixedPx.length;
    const last = fixedPx[n - 1];
    const dup = !!last && Math.hypot(click.x - last.x, click.y - last.y) <= tol.dupPx;
    if (tool === 'polygon' && n >= spec.min) {
        if (dup)
            return 'finish';
        const first = fixedPx[0];
        if (Math.hypot(click.x - first.x, click.y - first.y) <= tol.closePx)
            return 'finish';
    }
    if (dup)
        return 'ignore';
    return n + 1 >= spec.max ? 'add-finish' : 'add';
}
export function applyMultiClick(decision: MultiClickDecision, fixed: readonly DrawingPoint[], pt: DrawingPoint): {
    draft: DrawingPoint[] | null;
    final: DrawingPoint[] | null;
} {
    switch (decision) {
        case 'add': return { draft: [...fixed, pt, { ...pt }], final: null };
        case 'add-finish': return { draft: null, final: [...fixed, pt] };
        case 'finish': return { draft: null, final: [...fixed] };
        default: return { draft: null, final: null };
    }
}
export function canFinishMultiClick(tool: unknown, fixedCount: number): boolean {
    const spec = multiClickSpec(tool);
    return !!spec && tool === 'polygon' && fixedCount >= spec.min;
}
export function distToSegmentPx(p: Px, a: Px, b: Px): number {
    const dx = b.x - a.x, dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6)
        return Math.hypot(p.x - a.x, p.y - a.y);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
export function distToPolyline(pts: readonly Px[], p: Px, closed = false): number {
    if (pts.length === 0)
        return Infinity;
    if (pts.length === 1)
        return Math.hypot(p.x - pts[0].x, p.y - pts[0].y);
    let best = Infinity;
    for (let i = 1; i < pts.length; i++)
        best = Math.min(best, distToSegmentPx(p, pts[i - 1], pts[i]));
    if (closed && pts.length > 2)
        best = Math.min(best, distToSegmentPx(p, pts[pts.length - 1], pts[0]));
    return best;
}
export function pointInPolygon(pts: readonly Px[], p: Px): boolean {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i], b = pts[j];
        if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
            inside = !inside;
    }
    return inside;
}
export function hitPolygonShape(pts: readonly Px[], p: Px, tol: number): boolean {
    if (pts.length < 2)
        return pts.length === 1 && Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= tol;
    if (pts.length >= 3 && pointInPolygon(pts, p))
        return true;
    return distToPolyline(pts, p, true) <= tol;
}
export interface EllipseGeom {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
}
export function ellipseFromCorners(a: Px, b: Px): EllipseGeom {
    return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, rx: Math.abs(b.x - a.x) / 2, ry: Math.abs(b.y - a.y) / 2 };
}
export function hitEllipse(e: EllipseGeom, p: Px, tol: number): boolean {
    if (e.rx < 1 || e.ry < 1) {
        const a = { x: e.cx - e.rx, y: e.cy - e.ry }, b = { x: e.cx + e.rx, y: e.cy + e.ry };
        return distToSegmentPx(p, a, b) <= tol;
    }
    const nx = (p.x - e.cx) / e.rx, ny = (p.y - e.cy) / e.ry;
    const d = Math.hypot(nx, ny);
    if (d <= 1)
        return true;
    const ox = e.cx + (p.x - e.cx) / d, oy = e.cy + (p.y - e.cy) / d;
    return Math.hypot(p.x - ox, p.y - oy) <= tol;
}
export const SHAPE_FILL_ALPHA_DEFAULT = 0.1;
export function shapeFillAlpha(d: {
    zoneFillAlpha?: number;
}): number {
    const a = d.zoneFillAlpha;
    return typeof a === 'number' && Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : SHAPE_FILL_ALPHA_DEFAULT;
}
export const DEFAULT_FIB_FAN_LEVELS: FibLevel[] = [
    { value: 0, visible: true, color: '#8B949E', lineWidth: 1 },
    { value: 0.236, visible: false, color: colors.red, lineWidth: 1 },
    { value: 0.382, visible: true, color: '#F0B90B', lineWidth: 1 },
    { value: 0.5, visible: true, color: colors.green, lineWidth: 1 },
    { value: 0.618, visible: true, color: colors.green, lineWidth: 2 },
    { value: 0.786, visible: false, color: colors.indLime, lineWidth: 1 },
    { value: 1, visible: true, color: colors.blue, lineWidth: 1 },
];
export function fibFanLevelPrice(aPrice: number, bPrice: number, r: number): number {
    return bPrice - (bPrice - aPrice) * r;
}
export interface FibFanRay {
    level: FibLevel;
    anchor: Px;
    far: Px;
}
export function fibFanRays(a: Px, b: Px, aPrice: number, bPrice: number, levels: readonly FibLevel[] | undefined, yOfPrice: (price: number) => number, reach: number): FibFanRay[] {
    const src = levels && levels.length > 0 ? levels : DEFAULT_FIB_FAN_LEVELS;
    const out: FibFanRay[] = [];
    for (const level of src) {
        if (!level.visible)
            continue;
        const y = yOfPrice(fibFanLevelPrice(aPrice, bPrice, level.value));
        if (!Number.isFinite(y))
            continue;
        const anchor = { x: b.x, y };
        out.push({ level, anchor, far: pitchfanFarPoint(a, anchor, reach) });
    }
    return out;
}
export function fibFanLabel(r: number): string {
    return Number.isInteger(r) ? String(r) : r.toFixed(3);
}
export const ELLIOTT_IMPULSE_LABELS: readonly string[] = ['1', '2', '3', '4', '5'];
export const ELLIOTT_CORRECTION_LABELS: readonly string[] = ['A', 'B', 'C'];
export function elliottLabel(tool: unknown, i: number): string | null {
    const labels = tool === 'elliott_impulse' ? ELLIOTT_IMPULSE_LABELS
        : tool === 'elliott_correction' ? ELLIOTT_CORRECTION_LABELS
            : null;
    if (!labels || i < 1 || i > labels.length)
        return null;
    return labels[i - 1];
}
export function elliottLabelAbove(pts: readonly Px[], i: number): boolean {
    const cur = pts[i];
    const ref = i > 0 ? pts[i - 1] : pts[i + 1];
    if (!cur || !ref)
        return true;
    return cur.y <= ref.y;
}
export const TEXT_NOTE_FONT_DEFAULT = 14;
export const TEXT_NOTE_MAX_CHARS = 2000;
export const TEXT_NOTE_MAX_LINES = 40;
export const TEXT_NOTE_PAD = 6;
export function textNoteFontSize(d: {
    textFontSize?: number;
}): number {
    return clampTextFontSize(d.textFontSize ?? TEXT_NOTE_FONT_DEFAULT);
}
export function textNoteLineHeight(fontSize: number): number {
    return Math.round(fontSize * 1.3);
}
export function textNoteLines(text: string | undefined): string[] {
    if (typeof text !== 'string' || text.trim() === '')
        return [];
    return text.slice(0, TEXT_NOTE_MAX_CHARS).replace(/\r\n?/g, '\n').split('\n').slice(0, TEXT_NOTE_MAX_LINES);
}
export function isEmptyTextNote(d: {
    tool?: unknown;
    text?: unknown;
    locked?: unknown;
} | null | undefined): boolean {
    return !!d && (d.tool === 'text' || isV3TextNoteTool(d.tool)) && d.locked !== true
        && textNoteLines(typeof d.text === 'string' ? d.text : undefined).length === 0;
}
export function emptyTextNoteIds(drawings: readonly {
    id: string;
    tool?: unknown;
    text?: unknown;
    locked?: unknown;
}[], keep: ReadonlyArray<string | null | undefined> = []): string[] {
    const kept = new Set(keep.filter((k): k is string => typeof k === 'string' && k !== ''));
    return drawings.filter((d) => !kept.has(d.id) && isEmptyTextNote(d)).map((d) => d.id);
}
export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}
export function textNoteBox(anchor: Px, lineWidths: readonly number[], fontSize: number): Box {
    const lh = textNoteLineHeight(fontSize);
    const lines = Math.max(1, lineWidths.length);
    const textW = lineWidths.length > 0 ? Math.max(...lineWidths) : fontSize * 4;
    return { x: anchor.x, y: anchor.y, w: Math.ceil(textW) + TEXT_NOTE_PAD * 2, h: lines * lh + TEXT_NOTE_PAD * 2 };
}
export function estimateTextWidth(line: string, fontSize: number): number {
    return line.length * fontSize * 0.6;
}
export function hitBox(box: Box, p: Px, tol: number): boolean {
    return p.x >= box.x - tol && p.x <= box.x + box.w + tol && p.y >= box.y - tol && p.y <= box.y + box.h + tol;
}
export function v2HandlePoints(tool: unknown, pts: readonly Px[]): Px[] {
    switch (tool) {
        case 'text': return pts.slice(0, 1);
        case 'ellipse':
        case 'fib_fan': return pts.slice(0, 2);
        case 'triangle': return pts.slice(0, 3);
        case 'polygon': return pts.slice(0, POLYGON_MAX_POINTS);
        case 'elliott_impulse': return pts.slice(0, 6);
        case 'elliott_correction': return pts.slice(0, 4);
        default: return [];
    }
}
export interface V2Drawing {
    id?: string;
    tool: string;
    points: DrawingPoint[];
    color: string;
    lineWidth: number;
    style: DrawingStyle;
    text?: string;
    textFontSize?: number;
    textColor?: string;
    fibLevels?: FibLevel[];
    fibBandAlpha?: number;
    fibSingleColor?: string | null;
    fibGradient?: boolean;
    zoneFillAlpha?: number;
}
export interface V2HitCtx {
    yOfPrice: (price: number) => number;
    reach: number;
    textBox?: Box;
}
export function hitTestDrawingV2Body(d: V2Drawing, pts: readonly Px[], p: Px, tol: number, ctx: V2HitCtx): boolean {
    if (pts.length === 0)
        return false;
    switch (d.tool) {
        case 'text': {
            const box = ctx.textBox ?? (() => {
                const fs = textNoteFontSize(d);
                return textNoteBox(pts[0], textNoteLines(d.text).map((l) => estimateTextWidth(l, fs)), fs);
            })();
            return hitBox(box, p, 2);
        }
        case 'triangle':
        case 'polygon':
            return hitPolygonShape(pts, p, tol);
        case 'ellipse':
            if (pts.length < 2)
                return false;
            return hitEllipse(ellipseFromCorners(pts[0], pts[1]), p, tol);
        case 'fib_fan': {
            if (pts.length < 2)
                return false;
            if (distToSegmentPx(p, pts[0], pts[1]) <= tol)
                return true;
            const a = d.points[0], b = d.points[1];
            for (const r of fibFanRays(pts[0], pts[1], a.price, b.price, d.fibLevels, ctx.yOfPrice, ctx.reach)) {
                if (distToSegmentPx(p, pts[0], r.far) <= tol)
                    return true;
            }
            return false;
        }
        case 'elliott_impulse':
        case 'elliott_correction':
            return distToPolyline(pts, p, false) <= tol;
        default:
            return false;
    }
}
export type V2PaintCtx = Pick<CanvasRenderingContext2D, 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'stroke' | 'fill' | 'fillText' | 'setLineDash' | 'save' | 'restore'> & Partial<Pick<CanvasRenderingContext2D, 'arc' | 'ellipse' | 'quadraticCurveTo' | 'measureText'>> & {
    strokeStyle: CanvasRenderingContext2D['strokeStyle'];
    fillStyle: CanvasRenderingContext2D['fillStyle'];
    lineWidth: number;
    lineCap: CanvasLineCap;
    lineJoin: CanvasLineJoin;
    font: string;
    textAlign: CanvasTextAlign;
    textBaseline: CanvasTextBaseline;
    shadowBlur: number;
    globalAlpha: number;
};
export interface V2PaintOpts {
    isDraft: boolean;
    yOfPrice: (price: number) => number;
    reach: number;
    noteBg: string;
    noteInk: string;
    fontFamily?: string;
}
export interface V2PaintResult {
    textBox?: Box;
}
const FONT_FAMILY = '-apple-system, sans-serif';
export function applyV2LineStyle(ctx: V2PaintCtx, style: DrawingStyle, width: number): void {
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (style === 'dashed')
        ctx.setLineDash([8, 5]);
    else if (style === 'dotted')
        ctx.setLineDash([2, 4]);
    else
        ctx.setLineDash([]);
}
export function colorWithAlpha(color: string, alpha: number): string {
    const a = Math.max(0, Math.min(1, alpha));
    const c = typeof color === 'string' ? color.trim() : '';
    let m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) {
        const n = parseInt(m[1], 16);
        return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    }
    m = /^#([0-9a-f]{3})$/i.exec(c);
    if (m) {
        const [r, g, b] = m[1].split('').map((h) => parseInt(h + h, 16));
        return `rgba(${r},${g},${b},${a})`;
    }
    const rgb = /^rgb\(\s*([^)]+)\)$/i.exec(c);
    if (rgb)
        return `rgba(${rgb[1]},${a})`;
    return c;
}
function roundRectPath(ctx: V2PaintCtx, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    if (typeof ctx.quadraticCurveTo !== 'function') {
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        return;
    }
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
function ellipsePath(ctx: V2PaintCtx, cx: number, cy: number, rx: number, ry: number): void {
    if (typeof ctx.ellipse === 'function') {
        ctx.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
        return;
    }
    const n = 48;
    for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const x = cx + Math.max(0, rx) * Math.cos(a), y = cy + Math.max(0, ry) * Math.sin(a);
        if (i === 0)
            ctx.moveTo(x, y);
        else
            ctx.lineTo(x, y);
    }
    ctx.closePath();
}
function lineWidthPx(ctx: V2PaintCtx, line: string, fontSize: number): number {
    if (typeof ctx.measureText === 'function') {
        const w = ctx.measureText(line)?.width;
        if (typeof w === 'number' && Number.isFinite(w))
            return w;
    }
    return estimateTextWidth(line, fontSize);
}
function pathThrough(ctx: V2PaintCtx, pts: readonly Px[], closed: boolean): void {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++)
        ctx.lineTo(pts[i].x, pts[i].y);
    if (closed)
        ctx.closePath();
}
export function paintDrawingV2(ctx: V2PaintCtx, d: V2Drawing, pts: readonly Px[], opts: V2PaintOpts): V2PaintResult {
    if (!isV2DrawingTool(d.tool) || pts.length === 0)
        return {};
    const family = opts.fontFamily ?? FONT_FAMILY;
    ctx.strokeStyle = d.color;
    ctx.fillStyle = d.color;
    applyV2LineStyle(ctx, d.style, d.lineWidth);
    switch (d.tool) {
        case 'triangle':
        case 'polygon': {
            if (pts.length < 2)
                return {};
            const closed = pts.length >= 3;
            pathThrough(ctx, pts, closed);
            if (closed) {
                ctx.save();
                ctx.fillStyle = colorWithAlpha(d.color, shapeFillAlpha(d));
                ctx.fill();
                ctx.restore();
            }
            ctx.stroke();
            return {};
        }
        case 'ellipse': {
            if (pts.length < 2)
                return {};
            const e = ellipseFromCorners(pts[0], pts[1]);
            ctx.beginPath();
            ellipsePath(ctx, e.cx, e.cy, e.rx, e.ry);
            ctx.save();
            ctx.fillStyle = colorWithAlpha(d.color, shapeFillAlpha(d));
            ctx.fill();
            ctx.restore();
            ctx.stroke();
            return {};
        }
        case 'fib_fan': {
            if (pts.length < 2)
                return {};
            const a = pts[0], b = pts[1];
            const cfg = { bandAlpha: d.fibBandAlpha, singleColor: d.fibSingleColor, gradient: d.fibGradient };
            const rays = fibFanRays(a, b, d.points[0].price, d.points[1].price, d.fibLevels, opts.yOfPrice, opts.reach);
            const bandA = fibBandAlphaEff(cfg);
            ctx.save();
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            if (bandA > 0) {
                for (let i = 0; i < rays.length - 1; i++) {
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(rays[i].far.x, rays[i].far.y);
                    ctx.lineTo(rays[i + 1].far.x, rays[i + 1].far.y);
                    ctx.closePath();
                    ctx.fillStyle = colorWithAlpha(fibLevelColor(rays[i].level, cfg), bandA);
                    ctx.fill();
                }
            }
            const y0 = opts.yOfPrice(d.points[1].price);
            const y1 = opts.yOfPrice(d.points[0].price);
            ctx.globalAlpha = ctx.globalAlpha * 0.45;
            ctx.strokeStyle = d.color;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(b.x, y0);
            ctx.lineTo(b.x, y1);
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.restore();
            for (const r of rays) {
                ctx.strokeStyle = fibLevelColor(r.level, cfg);
                applyV2LineStyle(ctx, d.style, r.level.lineWidth);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(r.far.x, r.far.y);
                ctx.stroke();
            }
            ctx.save();
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            ctx.font = `10px monospace`;
            ctx.textAlign = b.x >= a.x ? 'left' : 'right';
            ctx.textBaseline = 'alphabetic';
            for (const r of rays) {
                ctx.fillStyle = fibLevelColor(r.level, cfg);
                ctx.fillText(fibFanLabel(r.level.value), r.anchor.x + (b.x >= a.x ? 4 : -4), r.anchor.y - 3);
            }
            ctx.restore();
            return {};
        }
        case 'elliott_impulse':
        case 'elliott_correction': {
            if (pts.length >= 2) {
                pathThrough(ctx, pts, false);
                ctx.stroke();
            }
            ctx.save();
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            const r = Math.max(2, d.lineWidth + 1);
            for (const p of pts) {
                ctx.beginPath();
                if (typeof ctx.arc === 'function')
                    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
                else
                    ellipsePath(ctx, p.x, p.y, r, r);
                ctx.fillStyle = d.color;
                ctx.fill();
            }
            const fs = textNoteFontSize({ textFontSize: d.textFontSize ?? 12 });
            ctx.font = `bold ${fs}px ${family}`;
            ctx.textAlign = 'center';
            ctx.fillStyle = d.textColor ?? d.color;
            for (let i = 1; i < pts.length; i++) {
                const label = elliottLabel(d.tool, i);
                if (!label)
                    continue;
                const above = elliottLabelAbove(pts, i);
                ctx.textBaseline = above ? 'bottom' : 'top';
                ctx.fillText(label, pts[i].x, pts[i].y + (above ? -(r + 4) : r + 4));
            }
            ctx.restore();
            return {};
        }
        case 'text': {
            const fs = textNoteFontSize(d);
            const lines = textNoteLines(d.text);
            ctx.save();
            ctx.font = `${fs}px ${family}`;
            const widths = lines.map((l) => lineWidthPx(ctx, l, fs));
            const box = textNoteBox(pts[0], widths, fs);
            roundRectPath(ctx, box.x, box.y, box.w, box.h, 4);
            ctx.fillStyle = opts.noteBg;
            ctx.fill();
            ctx.fillStyle = colorWithAlpha(d.color, 0.12);
            ctx.fill();
            ctx.strokeStyle = d.color;
            ctx.lineWidth = 1;
            ctx.setLineDash(lines.length === 0 ? [3, 3] : []);
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.fillStyle = d.textColor ?? opts.noteInk;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            const lh = textNoteLineHeight(fs);
            lines.forEach((l, i) => ctx.fillText(l, box.x + TEXT_NOTE_PAD, box.y + TEXT_NOTE_PAD + i * lh + Math.round((lh - fs) / 2)));
            ctx.restore();
            return { textBox: box };
        }
    }
    return {};
}
