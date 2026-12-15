import { colors } from '../designTokens';
import { applyV2LineStyle, distToPolyline, distToSegmentPx, elliottLabelAbove, pointInPolygon } from '../drawingToolsV2';
import type { V3Drawing, V3PaintCtx, V3Palette, V3Px } from './v3Registry';
const FONT_FAMILY = '-apple-system, sans-serif';
export const PATTERN_FILL_ALPHA_DEFAULT = 0.15;
export const PATTERN_COLOR_FALLBACK = colors.indGold;
const COLOR_HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const COLOR_FN = /^(?:rgb|rgba|hsl|hsla)\(\s*[-+0-9.%\s,/a-z]+\)$/i;
const COLOR_NAME = /^[a-z]{3,20}$/i;
export function isPaintableColor(v: unknown): v is string {
    if (typeof v !== 'string' || v.length > 64)
        return false;
    const c = v.trim();
    return COLOR_HEX.test(c) || COLOR_FN.test(c) || COLOR_NAME.test(c);
}
export function drawColorOf(d: {
    color?: unknown;
}): string {
    return isPaintableColor(d.color) ? d.color : PATTERN_COLOR_FALLBACK;
}
export function patternFillAlpha(d: {
    zoneFillAlpha?: number;
}): number {
    const a = d.zoneFillAlpha;
    return typeof a === 'number' && Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : PATTERN_FILL_ALPHA_DEFAULT;
}
export function legRatio(a: number, b: number, c: number): number | null {
    if (![a, b, c].every(Number.isFinite))
        return null;
    const ref = Math.abs(b - a);
    if (ref === 0)
        return null;
    return Math.abs(c - b) / ref;
}
export function formatLegRatio(r: number | null): string {
    return r === null || !Number.isFinite(r) ? '' : r.toFixed(3);
}
export const vertexLabelAbove = elliottLabelAbove;
export function withSaved(ctx: V3PaintCtx, fn: () => void): void {
    ctx.save();
    try {
        fn();
    }
    finally {
        ctx.restore();
    }
}
export function strokePath(ctx: V3PaintCtx, pts: readonly V3Px[]): void {
    if (pts.length < 2)
        return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++)
        ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
}
export function fillPolygon(ctx: V3PaintCtx, pts: readonly V3Px[], color: string, alpha: number): void {
    if (pts.length < 3 || alpha <= 0)
        return;
    withSaved(ctx, () => {
        ctx.shadowBlur = 0;
        ctx.globalAlpha = ctx.globalAlpha * alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++)
            ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fill();
    });
}
export function dashedLink(ctx: V3PaintCtx, a: V3Px, b: V3Px, color: string): void {
    withSaved(ctx, () => {
        ctx.shadowBlur = 0;
        ctx.globalAlpha = ctx.globalAlpha * 0.75;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
    });
}
export function paintLonePoint(ctx: V3PaintCtx, at: V3Px, color: string): void {
    withSaved(ctx, () => {
        ctx.fillStyle = color;
        ctx.beginPath();
        if (typeof ctx.arc === 'function')
            ctx.arc(at.x, at.y, 4, 0, Math.PI * 2);
        else {
            ctx.moveTo(at.x - 4, at.y - 4);
            ctx.lineTo(at.x + 4, at.y - 4);
            ctx.lineTo(at.x + 4, at.y + 4);
            ctx.lineTo(at.x - 4, at.y + 4);
            ctx.closePath();
        }
        ctx.fill();
    });
}
function textWidth(ctx: V3PaintCtx, text: string, fontSize: number): number {
    if (typeof ctx.measureText === 'function') {
        const w = ctx.measureText(text)?.width;
        if (typeof w === 'number' && Number.isFinite(w))
            return w;
    }
    return text.length * fontSize * 0.6;
}
function boxPath(ctx: V3PaintCtx, x: number, y: number, w: number, h: number): void {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
}
export interface LabelBox {
    x: number;
    y: number;
    w: number;
    h: number;
}
export interface PatternLabelOpts {
    palette: V3Palette;
    fontFamily?: string;
    fontSize?: number;
    placed?: LabelBox[];
}
export function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
export function avoidOverlap(box: LabelBox, placed: readonly LabelBox[] | undefined, dx: number, dy: number, tries = 3): LabelBox {
    if (!placed || placed.length === 0)
        return box;
    let b = box;
    for (let i = 0; i < tries && placed.some((p) => boxesOverlap(b, p)); i++)
        b = { ...b, x: b.x + dx, y: b.y + dy };
    return b;
}
export function measuredTextWidth(ctx: V3PaintCtx, text: string, fontSize: number): number {
    return textWidth(ctx, text, fontSize);
}
export function paintVertexLabel(ctx: V3PaintCtx, text: string, at: V3Px, above: boolean, color: string, opts: PatternLabelOpts): LabelBox {
    const fs = opts.fontSize ?? 11;
    let out: LabelBox = { x: at.x, y: at.y, w: 0, h: 0 };
    withSaved(ctx, () => {
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);
        ctx.font = `bold ${fs}px ${opts.fontFamily ?? FONT_FAMILY}`;
        const w = Math.ceil(textWidth(ctx, text, fs)) + 10;
        const h = fs + 8;
        const first: LabelBox = { x: at.x - w / 2, y: above ? at.y - 8 - h : at.y + 8, w, h };
        out = avoidOverlap(first, opts.placed, 0, above ? -(h + 2) : h + 2);
        opts.placed?.push(out);
        boxPath(ctx, out.x, out.y, w, h);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.fillStyle = opts.palette.inkOnBright;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, at.x, out.y + h / 2);
    });
    return out;
}
export function paintRatioLabel(ctx: V3PaintCtx, text: string, a: V3Px, b: V3Px, opts: PatternLabelOpts): void {
    if (!text)
        return;
    const fs = opts.fontSize ?? 10;
    withSaved(ctx, () => {
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);
        ctx.font = `${fs}px monospace`;
        const w = Math.ceil(textWidth(ctx, text, fs)) + 8;
        const h = fs + 6;
        const first: LabelBox = { x: (a.x + b.x) / 2 - w / 2, y: (a.y + b.y) / 2 - h / 2, w, h };
        const box = avoidOverlap(first, opts.placed, 0, h + 2);
        opts.placed?.push(box);
        boxPath(ctx, box.x, box.y, w, h);
        ctx.fillStyle = opts.palette.overlayBg85;
        ctx.fill();
        ctx.fillStyle = opts.palette.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, box.x + w / 2, box.y + h / 2);
    });
}
export function applyPatternStroke(ctx: V3PaintCtx, d: V3Drawing): void {
    const color = drawColorOf(d);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    const w = typeof d.lineWidth === 'number' && Number.isFinite(d.lineWidth) ? Math.max(1, Math.min(12, d.lineWidth)) : 2;
    applyV2LineStyle(ctx, d.style, w);
}
export function hitPattern(path: readonly V3Px[], fills: readonly (readonly V3Px[])[], p: V3Px, tol: number, extra: readonly [
    V3Px,
    V3Px
][] = []): boolean {
    if (path.length === 0)
        return false;
    if (path.length === 1)
        return Math.hypot(p.x - path[0].x, p.y - path[0].y) <= tol;
    if (distToPolyline(path, p, false) <= tol)
        return true;
    for (const [a, b] of extra)
        if (distToSegmentPx(p, a, b) <= tol)
            return true;
    for (const poly of fills)
        if (poly.length >= 3 && pointInPolygon(poly, p))
            return true;
    return false;
}
