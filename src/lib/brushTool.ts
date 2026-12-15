export const BRUSH_TOOL = 'brush' as const;
export const BRUSH_MAX_POINTS = 256;
export const BRUSH_MIN_SAMPLE_PX = 2;
export const BRUSH_SIMPLIFY_PX = 1;
export const BRUSH_SMOOTH_MAX_SHIFT_PX = 1;
export const BRUSH_LIVE_MAX_POINTS = 2048;
export const BRUSH_WIDTH_MIN = 1;
export const BRUSH_WIDTH_MAX = 12;
export const BRUSH_OPACITY_MIN = 0.1;
export const BRUSH_OPACITY_DEFAULT = 1;
export const BRUSH_CORNER_ANGLE = Math.PI / 3;
export interface BrushPx {
    x: number;
    y: number;
}
export interface BrushAnchor {
    price: number;
    time: number;
}
export function isBrushTool(tool: unknown): tool is typeof BRUSH_TOOL {
    return tool === BRUSH_TOOL;
}
export function brushOpacity(d: {
    opacity?: number;
} | null | undefined): number {
    const v = d?.opacity;
    if (typeof v !== 'number' || !Number.isFinite(v))
        return BRUSH_OPACITY_DEFAULT;
    return Math.min(1, Math.max(BRUSH_OPACITY_MIN, v));
}
export function clampBrushOpacity(v: number): number {
    if (!Number.isFinite(v))
        return BRUSH_OPACITY_DEFAULT;
    return Math.min(1, Math.max(BRUSH_OPACITY_MIN, Math.round(v * 100) / 100));
}
export function clampBrushWidth(v: number): number {
    if (!Number.isFinite(v))
        return BRUSH_WIDTH_MIN;
    return Math.min(BRUSH_WIDTH_MAX, Math.max(BRUSH_WIDTH_MIN, Math.round(v)));
}
function distSqToSegment(p: BrushPx, a: BrushPx, b: BrushPx): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-9)
        return (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
    return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2;
}
const finitePx = (p: BrushPx | null | undefined): p is BrushPx => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
export function distToBrushStroke(px: number, py: number, pts: readonly BrushPx[]): number {
    const p = { x: px, y: py };
    let best = Infinity;
    let prev: BrushPx | null = null;
    for (const cur of pts) {
        if (!finitePx(cur))
            continue;
        const d = prev ? distSqToSegment(p, prev, cur) : (px - cur.x) ** 2 + (py - cur.y) ** 2;
        if (d < best)
            best = d;
        prev = cur;
    }
    return Math.sqrt(best);
}
export function hitTestBrushStroke(px: number, py: number, pts: readonly BrushPx[], tolerance: number, lineWidth = 1): boolean {
    if (pts.length === 0)
        return false;
    const reach = Math.max(0, tolerance) + Math.max(0, lineWidth) / 2;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
        if (!finitePx(p))
            continue;
        if (p.x < minX)
            minX = p.x;
        if (p.x > maxX)
            maxX = p.x;
        if (p.y < minY)
            minY = p.y;
        if (p.y > maxY)
            maxY = p.y;
    }
    if (px < minX - reach || px > maxX + reach || py < minY - reach || py > maxY + reach)
        return false;
    return distToBrushStroke(px, py, pts) <= reach;
}
export function shouldSampleBrushPoint(last: BrushPx | null | undefined, next: BrushPx, minDist = BRUSH_MIN_SAMPLE_PX): boolean {
    if (!finitePx(next))
        return false;
    if (!finitePx(last))
        return true;
    return (next.x - last.x) ** 2 + (next.y - last.y) ** 2 >= minDist * minDist;
}
export function clampBrushPx(p: BrushPx, areaW: number, areaH: number): BrushPx {
    return {
        x: Math.min(Math.max(p.x, 0), Math.max(0, areaW)),
        y: Math.min(Math.max(p.y, 0), Math.max(0, areaH)),
    };
}
export function smoothBrushPx(pts: readonly BrushPx[], passes = 1, maxShift = BRUSH_SMOOTH_MAX_SHIFT_PX): BrushPx[] {
    let cur = pts.map(p => ({ x: p.x, y: p.y }));
    if (cur.length < 3)
        return cur;
    const cap = Math.max(0, maxShift);
    for (let k = 0; k < passes; k++) {
        const next = cur.map(p => ({ ...p }));
        for (let i = 1; i < cur.length - 1; i++) {
            const x = (cur[i - 1].x + 2 * cur[i].x + cur[i + 1].x) / 4;
            const y = (cur[i - 1].y + 2 * cur[i].y + cur[i + 1].y) / 4;
            const dx = x - pts[i].x;
            const dy = y - pts[i].y;
            const shift = Math.hypot(dx, dy);
            if (shift > cap) {
                const f = cap / shift;
                next[i].x = pts[i].x + dx * f;
                next[i].y = pts[i].y + dy * f;
            }
            else {
                next[i].x = x;
                next[i].y = y;
            }
        }
        cur = next;
    }
    return cur;
}
export function simplifyBrushIndices(pts: readonly BrushPx[], epsilon: number): number[] {
    const n = pts.length;
    if (n <= 2)
        return Array.from({ length: n }, (_, i) => i);
    const keep = new Uint8Array(n);
    keep[0] = 1;
    keep[n - 1] = 1;
    const epsSq = Math.max(0, epsilon) ** 2;
    const stack: number[] = [0, n - 1];
    while (stack.length > 0) {
        const b = stack.pop() as number;
        const a = stack.pop() as number;
        let maxD = -1;
        let idx = -1;
        for (let i = a + 1; i < b; i++) {
            const d = distSqToSegment(pts[i], pts[a], pts[b]);
            if (d > maxD) {
                maxD = d;
                idx = i;
            }
        }
        if (idx !== -1 && maxD > epsSq) {
            keep[idx] = 1;
            stack.push(a, idx, idx, b);
        }
    }
    const out: number[] = [];
    for (let i = 0; i < n; i++)
        if (keep[i])
            out.push(i);
    return out;
}
export function simplifyBrushToMax(pts: readonly BrushPx[], maxPoints = BRUSH_MAX_POINTS, epsilon = BRUSH_SIMPLIFY_PX): number[] {
    const n = pts.length;
    if (n <= 2)
        return Array.from({ length: n }, (_, i) => i);
    const max = Math.max(2, Math.floor(maxPoints));
    const epsSq = Math.max(0, epsilon) ** 2;
    interface Seg {
        a: number;
        b: number;
        idx: number;
        d: number;
    }
    const farthest = (a: number, b: number): Seg => {
        let d = -1;
        let idx = -1;
        for (let i = a + 1; i < b; i++) {
            const di = distSqToSegment(pts[i], pts[a], pts[b]);
            if (di > d) {
                d = di;
                idx = i;
            }
        }
        return { a, b, idx, d };
    };
    const segs: Seg[] = [farthest(0, n - 1)];
    const keep: number[] = [0, n - 1];
    while (keep.length < max) {
        let best = -1;
        for (let k = 0; k < segs.length; k++) {
            if (segs[k].idx !== -1 && (best === -1 || segs[k].d > segs[best].d))
                best = k;
        }
        if (best === -1 || segs[best].d <= epsSq)
            break;
        const s = segs[best];
        keep.push(s.idx);
        segs[best] = farthest(s.a, s.idx);
        segs.push(farthest(s.idx, s.b));
    }
    return keep.sort((x, y) => x - y);
}
export function roundBrushAnchor(p: BrushAnchor): BrushAnchor {
    return { price: Number(p.price.toPrecision(10)), time: Math.round(p.time) };
}
export function finalizeBrushStroke(rawPx: readonly BrushPx[], fromPx: (x: number, y: number) => BrushAnchor, opts: {
    maxPoints?: number;
    epsilon?: number;
} = {}): BrushAnchor[] {
    const clean = rawPx.filter(finitePx);
    if (clean.length === 0)
        return [];
    const toAnchor = (p: BrushPx): BrushAnchor | null => {
        const a = fromPx(p.x, p.y);
        return a && Number.isFinite(a.price) && Number.isFinite(a.time) ? roundBrushAnchor(a) : null;
    };
    const first = clean[0];
    const isDot = clean.every(p => (p.x - first.x) ** 2 + (p.y - first.y) ** 2 <= 1);
    if (isDot) {
        const a = toAnchor(first);
        return a ? [a] : [];
    }
    const smooth = smoothBrushPx(clean, 1);
    const idx = simplifyBrushToMax(smooth, opts.maxPoints ?? BRUSH_MAX_POINTS, opts.epsilon ?? BRUSH_SIMPLIFY_PX);
    const out: BrushAnchor[] = [];
    for (const i of idx) {
        const a = toAnchor(smooth[i]);
        if (a)
            out.push(a);
    }
    return out;
}
export function compactLiveBrushPoints<T>(points: T[], toPx: (p: T) => BrushPx, limit = BRUSH_LIVE_MAX_POINTS): T[] {
    if (points.length < limit)
        return points;
    const idx = simplifyBrushToMax(points.map(toPx), Math.max(2, Math.floor(limit / 2)), BRUSH_SIMPLIFY_PX);
    return idx.map(i => points[i]);
}
export function translateBrushPoints(origPoints: readonly BrushAnchor[], dpx: number, dpy: number, toPx: (p: BrushAnchor) => BrushPx, fromPx: (x: number, y: number) => BrushAnchor): BrushAnchor[] {
    return origPoints.map(p => {
        const q = toPx(p);
        if (!finitePx(q))
            return { ...p };
        const a = fromPx(q.x + dpx, q.y + dpy);
        return a && Number.isFinite(a.price) && Number.isFinite(a.time) ? roundBrushAnchor(a) : { ...p };
    });
}
export interface BrushPathCtx {
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    bezierCurveTo?(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void;
}
export function traceBrushPath(ctx: BrushPathCtx, pts: readonly BrushPx[]): number {
    const p = pts.filter(finitePx);
    const n = p.length;
    if (n < 2)
        return 0;
    ctx.moveTo(p[0].x, p[0].y);
    const curve = typeof ctx.bezierCurveTo === 'function';
    if (!curve || n === 2) {
        for (let i = 1; i < n; i++)
            ctx.lineTo(p[i].x, p[i].y);
        return n - 1;
    }
    const dirOut: Array<{
        x: number;
        y: number;
    } | null> = new Array(n).fill(null);
    const dirIn: Array<{
        x: number;
        y: number;
    } | null> = new Array(n).fill(null);
    const unit = (dx: number, dy: number) => {
        const len = Math.hypot(dx, dy);
        return len < 1e-6 ? null : { x: dx / len, y: dy / len };
    };
    for (let i = 0; i < n; i++) {
        const prev = i > 0 ? unit(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y) : null;
        const next = i < n - 1 ? unit(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y) : null;
        if (prev && next) {
            const dot = Math.max(-1, Math.min(1, prev.x * next.x + prev.y * next.y));
            if (Math.acos(dot) >= BRUSH_CORNER_ANGLE) {
                dirIn[i] = prev;
                dirOut[i] = next;
            }
            else {
                const t = unit(p[i + 1].x - p[i - 1].x, p[i + 1].y - p[i - 1].y) ?? next;
                dirIn[i] = t;
                dirOut[i] = t;
            }
        }
        else {
            dirIn[i] = prev ?? next;
            dirOut[i] = next ?? prev;
        }
    }
    for (let i = 0; i < n - 1; i++) {
        const a = p[i];
        const b = p[i + 1];
        const h = Math.hypot(b.x - a.x, b.y - a.y) / 3;
        const o = dirOut[i];
        const q = dirIn[i + 1];
        if (!o || !q || h < 1e-6) {
            ctx.lineTo(b.x, b.y);
            continue;
        }
        ctx.bezierCurveTo!(a.x + o.x * h, a.y + o.y * h, b.x - q.x * h, b.y - q.y * h, b.x, b.y);
    }
    return n - 1;
}
export interface BrushPaintCtx extends BrushPathCtx {
    globalAlpha: number;
    lineWidth: number;
    strokeStyle: string | CanvasGradient | CanvasPattern;
    fillStyle: string | CanvasGradient | CanvasPattern;
    lineCap?: CanvasLineCap;
    lineJoin?: CanvasLineJoin;
    shadowBlur?: number;
    save(): void;
    restore(): void;
    beginPath(): void;
    stroke(): void;
    fill(): void;
    setLineDash(segments: number[]): void;
    arc?(x: number, y: number, r: number, a0: number, a1: number): void;
    rect?(x: number, y: number, w: number, h: number): void;
}
export interface BrushPaintOpts {
    lineWidth: number;
    opacity: number;
    haloColor?: string;
    haloAlpha?: number;
    viewW?: number;
    viewH?: number;
}
export function paintBrushStroke(ctx: BrushPaintCtx, pts: readonly BrushPx[], o: BrushPaintOpts): boolean {
    const p = pts.filter(finitePx);
    if (p.length === 0)
        return false;
    const w = Math.max(0.5, o.lineWidth);
    if (o.viewW != null && o.viewH != null) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const q of p) {
            if (q.x < minX)
                minX = q.x;
            if (q.x > maxX)
                maxX = q.x;
            if (q.y < minY)
                minY = q.y;
            if (q.y > maxY)
                maxY = q.y;
        }
        const pad = w + 16;
        if (maxX < -pad || minX > o.viewW + pad || maxY < -pad || minY > o.viewH + pad)
            return false;
    }
    const dot = p.length === 1;
    const dotR = Math.max(1.5, w / 2 + 0.5);
    const shape = (extra: number) => {
        ctx.beginPath();
        if (dot) {
            const r = dotR + extra / 2;
            if (typeof ctx.arc === 'function')
                ctx.arc(p[0].x, p[0].y, r, 0, Math.PI * 2);
            else if (typeof ctx.rect === 'function')
                ctx.rect(p[0].x - r, p[0].y - r, r * 2, r * 2);
            ctx.fill();
        }
        else {
            ctx.lineWidth = w + extra;
            traceBrushPath(ctx, p);
            ctx.stroke();
        }
    };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const baseAlpha = ctx.globalAlpha;
    if (o.haloColor && (o.haloAlpha ?? 0) > 0) {
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);
        ctx.globalAlpha = baseAlpha * (o.haloAlpha as number);
        ctx.strokeStyle = o.haloColor;
        ctx.fillStyle = o.haloColor;
        shape(4);
        ctx.restore();
    }
    ctx.globalAlpha = baseAlpha * Math.min(1, Math.max(0, o.opacity));
    shape(0);
    ctx.restore();
    return true;
}
