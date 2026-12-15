import type { V3Candle, V3Drawing, V3HitCtx, V3PaintCtx, V3PaintOpts, V3PaintResult, V3Px, V3ToolDef } from './v3Registry';
import { colorWithAlpha, pointInPolygon, shapeFillAlpha } from '../drawingToolsV2';
import { KIT_FONT, isFiniteNum, isFinitePx, polyDist, segDist } from './v3KitB';
export const REGRESSION_DEVIATIONS = 2;
export interface RegressionFit {
    slope: number;
    intercept: number;
    sigma: number;
    r2: number | null;
    n: number;
}
type CandleWithClose = V3Candle & {
    close?: unknown;
};
export function regressionFit(candles: readonly V3Candle[], fFrom: number, fTo: number): RegressionFit | null {
    if (!isFiniteNum(fFrom) || !isFiniteNum(fTo) || candles.length < 2)
        return null;
    const lo = Math.max(0, Math.round(Math.min(fFrom, fTo)));
    const hi = Math.min(candles.length - 1, Math.round(Math.max(fFrom, fTo)));
    if (hi - lo < 1)
        return null;
    let n = 0, sx = 0, sy = 0;
    for (let i = lo; i <= hi; i++) {
        const c = (candles[i] as CandleWithClose | undefined)?.close;
        if (!isFiniteNum(c))
            continue;
        n++;
        sx += i;
        sy += c;
    }
    if (n < 2)
        return null;
    const mx = sx / n, my = sy / n;
    let sxx = 0, sxy = 0, syy = 0;
    for (let i = lo; i <= hi; i++) {
        const c = (candles[i] as CandleWithClose | undefined)?.close;
        if (!isFiniteNum(c))
            continue;
        const dx = i - mx, dy = c - my;
        sxx += dx * dx;
        sxy += dx * dy;
        syy += dy * dy;
    }
    if (!(sxx > 0))
        return null;
    const slope = sxy / sxx;
    const intercept = my - slope * mx;
    let ssRes = 0;
    for (let i = lo; i <= hi; i++) {
        const c = (candles[i] as CandleWithClose | undefined)?.close;
        if (!isFiniteNum(c))
            continue;
        const r = c - (slope * i + intercept);
        ssRes += r * r;
    }
    const sigma = Math.sqrt(ssRes / n);
    const r2 = syy > 0 ? Math.max(0, Math.min(1, 1 - ssRes / syy)) : null;
    if (![slope, intercept, sigma].every(Number.isFinite))
        return null;
    return { slope, intercept, sigma, r2, n };
}
export interface RegressionPx {
    base: V3Px[];
    up: V3Px[];
    down: V3Px[];
    handles: V3Px[];
    r2: number | null;
}
export function regressionPx(fit: RegressionFit, a: V3Px, b: V3Px, fA: number, fB: number, yOfPrice: (p: number) => number, deviations = REGRESSION_DEVIATIONS): RegressionPx | null {
    if (!isFiniteNum(fA) || !isFiniteNum(fB) || Math.abs(fB - fA) < 1e-9)
        return null;
    const xOf = (f: number) => a.x + ((f - fA) * (b.x - a.x)) / (fB - fA);
    const price = (f: number) => fit.slope * f + fit.intercept;
    const f0 = Math.min(fA, fB), f1 = Math.max(fA, fB);
    const steps = Math.max(1, Math.min(32, Math.ceil(f1 - f0)));
    const base: V3Px[] = [], up: V3Px[] = [], down: V3Px[] = [];
    const off = deviations * fit.sigma;
    for (let k = 0; k <= steps; k++) {
        const f = f0 + ((f1 - f0) * k) / steps;
        const x = xOf(f);
        const p = price(f);
        base.push({ x, y: yOfPrice(p) });
        up.push({ x, y: yOfPrice(p + off) });
        down.push({ x, y: yOfPrice(p - off) });
    }
    if (![...base, ...up, ...down].every(isFinitePx))
        return null;
    const handles = [{ x: a.x, y: yOfPrice(price(fA)) }, { x: b.x, y: yOfPrice(price(fB)) }];
    if (!handles.every(isFinitePx))
        return null;
    return { base, up, down, handles, r2: fit.r2 };
}
export function regressionR2Label(r2: number): string {
    return `R² ${r2.toFixed(4)}`;
}
const GEOM = new Map<string, RegressionPx>();
const GEOM_MAX = 512;
function geomKey(d: V3Drawing, pts: readonly V3Px[]): string | null {
    if (!d.id || pts.length < 2 || !isFinitePx(pts[0]) || !isFinitePx(pts[1]))
        return null;
    const r = (v: number) => Math.round(v * 2);
    return `${d.id}|${r(pts[0].x)},${r(pts[0].y)}|${r(pts[1].x)},${r(pts[1].y)}`;
}
export function regressionGeomFor(d: V3Drawing, pts: readonly V3Px[]): RegressionPx | undefined {
    const k = geomKey(d, pts);
    return k ? GEOM.get(k) : undefined;
}
export function _clearRegressionGeomForTests(): void {
    GEOM.clear();
}
function remember(d: V3Drawing, pts: readonly V3Px[], g: RegressionPx | null): void {
    const k = geomKey(d, pts);
    if (!k)
        return;
    if (!g) {
        GEOM.delete(k);
        return;
    }
    if (GEOM.size >= GEOM_MAX && !GEOM.has(k))
        GEOM.clear();
    GEOM.set(k, g);
}
function strokePoly(ctx: V3PaintCtx, poly: readonly V3Px[]): void {
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++)
        ctx.lineTo(poly[i].x, poly[i].y);
    ctx.stroke();
}
function paintFallback(ctx: V3PaintCtx, a: V3Px, b: V3Px): void {
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
}
function paint(ctx: V3PaintCtx, d: V3Drawing, pts: readonly V3Px[], o: V3PaintOpts): V3PaintResult | void {
    const a = pts[0], b = pts[1];
    if (!isFinitePx(a))
        return;
    if (!isFinitePx(b) || d.points.length < 2) {
        ctx.beginPath();
        ctx.moveTo(a.x - 4, a.y);
        ctx.lineTo(a.x + 4, a.y);
        ctx.stroke();
        return;
    }
    const fA = o.fracOfTime(d.points[0].time);
    const fB = o.fracOfTime(d.points[1].time);
    const fit = regressionFit(o.candles, fA, fB);
    const g = fit ? regressionPx(fit, a, b, fA, fB, o.yOfPrice) : null;
    if (!o.isDraft)
        remember(d, pts, g);
    if (!g) {
        paintFallback(ctx, a, b);
        return;
    }
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(g.up[0].x, g.up[0].y);
    for (let i = 1; i < g.up.length; i++)
        ctx.lineTo(g.up[i].x, g.up[i].y);
    for (let i = g.down.length - 1; i >= 0; i--)
        ctx.lineTo(g.down[i].x, g.down[i].y);
    ctx.closePath();
    ctx.fillStyle = colorWithAlpha(d.color, shapeFillAlpha(d) * 0.8);
    ctx.fill();
    ctx.restore();
    strokePoly(ctx, g.up);
    strokePoly(ctx, g.down);
    ctx.save();
    ctx.setLineDash([6, 4]);
    strokePoly(ctx, g.base);
    ctx.restore();
    if (g.r2 !== null) {
        const start = g.down[0].x <= g.down[g.down.length - 1].x ? g.down[0] : g.down[g.down.length - 1];
        const below = start.y + 16 <= o.mainH;
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);
        ctx.font = `10px ${o.fontFamily ?? KIT_FONT}`;
        ctx.fillStyle = d.color;
        ctx.textAlign = 'left';
        ctx.textBaseline = below ? 'top' : 'bottom';
        ctx.fillText(regressionR2Label(g.r2), start.x + 2, below ? start.y + 4 : start.y - 4);
        ctx.restore();
    }
}
function hitBody(d: V3Drawing, pts: readonly V3Px[], p: V3Px, ctx: V3HitCtx): boolean {
    const a = pts[0], b = pts[1];
    if (!isFinitePx(a))
        return false;
    if (!isFinitePx(b))
        return Math.hypot(p.x - a.x, p.y - a.y) <= ctx.tol;
    const g = regressionGeomFor(d, pts);
    if (!g)
        return segDist(p, a, b) <= ctx.tol;
    if (polyDist(g.base, p) <= ctx.tol || polyDist(g.up, p) <= ctx.tol || polyDist(g.down, p) <= ctx.tol)
        return true;
    return pointInPolygon([...g.up, ...[...g.down].reverse()], p);
}
function handles(d: V3Drawing, pts: readonly V3Px[]): V3Px[] {
    const g = regressionGeomFor(d, pts);
    return g ? g.handles.slice(0, 2) : pts.slice(0, 2);
}
export const REGRESSION_CHANNEL_TOOL: V3ToolDef = {
    id: 'regression_channel',
    icon: { paths: [{ d: 'M3 10L21 4' }, { d: 'M3 15L21 9', dash: '2.5 2.5', width: 1.4 }, { d: 'M3 20L21 14' }] },
    barStyle: 'line',
    handles,
    hitBody,
    paint,
};
