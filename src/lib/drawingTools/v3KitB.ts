import type { DrawingPoint, FibLevel } from '@/stores/drawingStore';
import type { V3PaintCtx, V3Px } from './v3Registry';
import { distToSegmentPx, estimateTextWidth } from '../drawingToolsV2';
import { FIB_LEVEL_FALLBACK_COLOR, isFibLevelObject } from '../fibLevelsEdit';
import { fibLevelColor, type FibVisualCfg } from '../fibTools';
import { positionPricePrecision } from '../positionTool';
export const KIT_FONT = '-apple-system, sans-serif';
export function isFiniteNum(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v);
}
export function isFinitePx(p: V3Px | undefined | null): p is V3Px {
    return !!p && isFiniteNum(p.x) && isFiniteNum(p.y);
}
export function fmtPriceAt(v: number, ref: number, symbol?: string | null): string {
    if (!Number.isFinite(v))
        return '—';
    const p = positionPricePrecision(symbol ?? null);
    if (typeof p === 'number' && p >= 0 && p <= 10)
        return v.toFixed(p);
    const a = Math.abs(Number.isFinite(ref) ? ref : v);
    return a >= 1000 ? v.toFixed(2) : a >= 1 ? v.toFixed(3) : v.toFixed(6);
}
export function signOf(v: number): string {
    return v < 0 ? '−' : '+';
}
export function fmtSpan(ms: number): string {
    if (!Number.isFinite(ms))
        return '—';
    const s = Math.round(Math.abs(ms) / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (d > 0)
        return h > 0 ? `${d}d ${h}h` : `${d}d`;
    if (h > 0)
        return m > 0 ? `${h}h ${m}m` : `${h}h`;
    if (m > 0)
        return sec > 0 && m < 10 ? `${m}m ${sec}s` : `${m}m`;
    return `${sec}s`;
}
export interface LabelBox {
    x: number;
    y: number;
    w: number;
    h: number;
}
export function textWidth(ctx: V3PaintCtx, s: string, fontSize: number): number {
    if (typeof ctx.measureText === 'function') {
        const w = ctx.measureText(s)?.width;
        if (isFiniteNum(w))
            return w;
    }
    return estimateTextWidth(s, fontSize);
}
export function roundRectPath(ctx: V3PaintCtx, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    if (typeof ctx.quadraticCurveTo !== 'function') {
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        return;
    }
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
}
export interface LabelStyle {
    bg: string;
    ink: string;
    border: string;
    fontSize: number;
    fontFamily: string;
}
const LABEL_PAD_X = 6;
const LABEL_PAD_Y = 4;
const LABEL_RADIUS = 4;
export function labelBoxSize(ctx: V3PaintCtx, lines: readonly string[], st: LabelStyle): {
    w: number;
    h: number;
    lh: number;
} {
    ctx.font = `${st.fontSize}px ${st.fontFamily}`;
    const lh = Math.round(st.fontSize * 1.35);
    const tw = lines.reduce((m, l) => Math.max(m, textWidth(ctx, l, st.fontSize)), 0);
    return { w: Math.ceil(tw) + LABEL_PAD_X * 2, h: lines.length * lh + LABEL_PAD_Y * 2, lh };
}
export function placeBox(at: V3Px, w: number, h: number, areaW: number, mainH: number, gap = 8): {
    x: number;
    y: number;
} {
    let x = at.x + gap;
    if (x + w > areaW - 4)
        x = at.x - gap - w;
    let y = at.y + gap;
    if (y + h > mainH - 4)
        y = at.y - gap - h;
    x = Math.max(4, Math.min(x, Math.max(4, areaW - w - 4)));
    y = Math.max(4, Math.min(y, Math.max(4, mainH - h - 4)));
    return { x, y };
}
export function paintLabelBox(ctx: V3PaintCtx, lines: readonly string[], pos: {
    x: number;
    y: number;
}, st: LabelStyle): LabelBox {
    const { w, h, lh } = labelBoxSize(ctx, lines, st);
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    roundRectPath(ctx, pos.x, pos.y, w, h, LABEL_RADIUS);
    ctx.fillStyle = st.bg;
    ctx.fill();
    ctx.strokeStyle = st.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = st.ink;
    ctx.font = `${st.fontSize}px ${st.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, pos.x + LABEL_PAD_X, pos.y + LABEL_PAD_Y + lh * i + lh / 2));
    ctx.restore();
    return { x: pos.x, y: pos.y, w, h };
}
export function inBox(box: LabelBox | undefined, p: V3Px, tol: number): boolean {
    return !!box && p.x >= box.x - tol && p.x <= box.x + box.w + tol && p.y >= box.y - tol && p.y <= box.y + box.h + tol;
}
export function slopeAngleDeg(a: V3Px, b: V3Px): number {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9)
        return 0;
    return Math.atan2(-dy, Math.abs(dx)) * (180 / Math.PI);
}
export function fmtAngle(deg: number): string {
    if (!Number.isFinite(deg))
        return '—';
    const r = Math.round(deg * 10) / 10;
    return `${r === 0 ? '0.0' : r.toFixed(1)}°`;
}
export function clipSegmentToRect(a: V3Px, b: V3Px, r: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}): [
    V3Px,
    V3Px
] | null {
    const dx = b.x - a.x, dy = b.y - a.y;
    let t0 = 0, t1 = 1;
    const edges: [
        number,
        number
    ][] = [[-dx, a.x - r.x0], [dx, r.x1 - a.x], [-dy, a.y - r.y0], [dy, r.y1 - a.y]];
    for (const [p, q] of edges) {
        if (p === 0) {
            if (q < 0)
                return null;
            continue;
        }
        const t = q / p;
        if (p < 0) {
            if (t > t1)
                return null;
            if (t > t0)
                t0 = t;
        }
        else {
            if (t < t0)
                return null;
            if (t < t1)
                t1 = t;
        }
    }
    return [{ x: a.x + t0 * dx, y: a.y + t0 * dy }, { x: a.x + t1 * dx, y: a.y + t1 * dy }];
}
export function segDist(p: V3Px, a: V3Px, b: V3Px): number {
    return distToSegmentPx(p, a, b);
}
export function polyDist(poly: readonly V3Px[], p: V3Px): number {
    if (poly.length === 0)
        return Infinity;
    if (poly.length === 1)
        return Math.hypot(p.x - poly[0].x, p.y - poly[0].y);
    let best = Infinity;
    for (let i = 1; i < poly.length; i++)
        best = Math.min(best, distToSegmentPx(p, poly[i - 1], poly[i]));
    return best;
}
export function circlePath(ctx: V3PaintCtx, cx: number, cy: number, r: number): void {
    const rr = Math.max(0, r);
    if (typeof ctx.arc === 'function') {
        ctx.moveTo(cx + rr, cy);
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        return;
    }
    const n = 64;
    for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
        if (i === 0)
            ctx.moveTo(x, y);
        else
            ctx.lineTo(x, y);
    }
    ctx.closePath();
}
export function shortArcPath(ctx: V3PaintCtx, c: V3Px, r: number, start: number, end: number): {
    from: number;
    to: number;
} {
    let delta = end - start;
    while (delta > Math.PI)
        delta -= Math.PI * 2;
    while (delta <= -Math.PI)
        delta += Math.PI * 2;
    const from = delta >= 0 ? start : start + delta;
    const to = delta >= 0 ? start + delta : start;
    if (typeof ctx.arc === 'function') {
        ctx.moveTo(c.x + r * Math.cos(from), c.y + r * Math.sin(from));
        ctx.arc(c.x, c.y, r, from, to, false);
    }
    else {
        const n = Math.max(2, Math.ceil(Math.abs(to - from) / (Math.PI / 24)));
        for (let i = 0; i <= n; i++) {
            const a = from + ((to - from) * i) / n;
            const x = c.x + r * Math.cos(a), y = c.y + r * Math.sin(a);
            if (i === 0)
                ctx.moveTo(x, y);
            else
                ctx.lineTo(x, y);
        }
    }
    return { from, to };
}
export function paintGuide(ctx: V3PaintCtx, a: V3Px, b: V3Px, color: string): void {
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = ctx.globalAlpha * 0.45;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
}
export function levelsOf(d: {
    fibLevels?: unknown;
}, defaults: readonly FibLevel[]): readonly FibLevel[] {
    const raw = Array.isArray(d.fibLevels) ? (d.fibLevels as unknown[]).filter(isFibLevelObject) : [];
    return raw.length > 0 ? raw : defaults;
}
export function visibleLevelsSorted(d: {
    fibLevels?: unknown;
}, defaults: readonly FibLevel[]): FibLevel[] {
    return levelsOf(d, defaults)
        .filter((l) => !!l.visible)
        .map((l, i) => ({ l, i }))
        .sort((x, y) => (x.l.value - y.l.value) || (x.i - y.i))
        .map((x) => x.l);
}
export function fibCfgOf(d: {
    fibBandAlpha?: number;
    fibSingleColor?: string | null;
    fibGradient?: boolean;
}): FibVisualCfg {
    return { bandAlpha: d.fibBandAlpha, singleColor: d.fibSingleColor, gradient: d.fibGradient };
}
export function levelColorOf(l: FibLevel, cfg: FibVisualCfg): string {
    const c = fibLevelColor({ value: l.value, color: typeof l.color === 'string' && l.color.trim() ? l.color : FIB_LEVEL_FALLBACK_COLOR }, cfg);
    return typeof c === 'string' && c ? c : FIB_LEVEL_FALLBACK_COLOR;
}
export function levelWidthOf(l: FibLevel): number {
    const w = l.lineWidth;
    return isFiniteNum(w) && w > 0 ? Math.max(1, Math.min(4, w)) : 1;
}
export function copyLevels(levels: readonly FibLevel[]): FibLevel[] {
    return levels.map((l) => ({ ...l }));
}
export function synthThirdPoint(a: DrawingPoint, b: DrawingPoint): DrawingPoint {
    const dP = a.price - b.price;
    const off = Math.abs(dP) > 0 ? dP : (Math.abs(b.price) * 0.02 || 1);
    return { price: b.price - off, time: b.time };
}
export function createPoints(base: unknown): DrawingPoint[] | null {
    const pts = (base as {
        points?: unknown;
    } | null | undefined)?.points;
    if (!Array.isArray(pts) || pts.length === 0)
        return null;
    const out: DrawingPoint[] = [];
    for (const p of pts) {
        const q = p as {
            price?: unknown;
            time?: unknown;
        } | null;
        if (!q || !isFiniteNum(q.price) || !isFiniteNum(q.time))
            return null;
        out.push({ price: q.price, time: q.time });
    }
    return out;
}
