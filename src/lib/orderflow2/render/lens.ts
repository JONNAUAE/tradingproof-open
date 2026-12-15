import type { LayerCtx } from '@/lib/chartLayers/types';
import { LOD_NUMBERS_MIN_SLOT, xrayLod } from './lod';
import { alphaIdx, fontOf, xrayStyleFor } from './style';
import { fmtClock, fmtNum, type OfLocale } from './format';
import { createXrayPaintState, paintOpenCandle, type XrayPaintState } from './paint';
export const LENS_ZOOM = 2.2;
export const LENS_R_DESK = 100;
export const LENS_R_PHONE = 80;
export const LENS_PHONE_MAX_W = 600;
export const LENS_MIN_SLOT = LOD_NUMBERS_MIN_SLOT + 18;
export type LensLod = 'numbers' | 'bars';
export interface LensGeom {
    cx: number;
    cy: number;
    r: number;
    slot: number;
    hz: number;
    vz: number;
    rowPx: number;
    lod: LensLod;
    first: number;
    last: number;
    centerAbs: number;
}
export function createLensGeom(): LensGeom {
    return { cx: 0, cy: 0, r: 0, slot: 0, hz: 1, vz: 1, rowPx: 0, lod: 'bars', first: 0, last: -1, centerAbs: -1 };
}
export function lensRadiusFor(chartW: number): number {
    return chartW < LENS_PHONE_MAX_W ? LENS_R_PHONE : LENS_R_DESK;
}
export function computeLensGeom(g: LensGeom, cx: number, cy: number, r: number, spacing: number, sFloat: number, S: number, N: number, len: number, chartRowPx: number): boolean {
    g.first = 0;
    g.last = -1;
    g.centerAbs = -1;
    if (!(spacing > 0) || !(r > 0) || N < 1 || !Number.isFinite(cx) || !Number.isFinite(cy))
        return false;
    const slot = Math.max(spacing * LENS_ZOOM, LENS_MIN_SLOT);
    g.cx = cx;
    g.cy = cy;
    g.r = r;
    g.slot = slot;
    g.hz = slot / spacing;
    g.vz = LENS_ZOOM;
    g.rowPx = chartRowPx > 0 ? chartRowPx * LENS_ZOOM : 0;
    g.lod = xrayLod(slot, g.rowPx) === 'numbers' ? 'numbers' : 'bars';
    const half = (r + slot / 2) / g.hz;
    const lo = (cx - half - spacing / 2) / spacing + sFloat;
    const hi = (cx + half - spacing / 2) / spacing + sFloat;
    g.first = Math.max(S, Math.floor(lo));
    g.last = Math.min(S + N - 1, len - 1, Math.ceil(hi));
    const k = Math.floor(cx / spacing + sFloat);
    g.centerAbs = k >= 0 && k < len ? k : -1;
    return true;
}
export function lensXOfAbs(g: LensGeom, spacing: number, sFloat: number, abs: number): number {
    const x = (abs - sFloat) * spacing + spacing / 2;
    return g.cx + (x - g.cx) * g.hz;
}
export function lensYOf(g: LensGeom, chartY: number): number {
    return g.cy + (chartY - g.cy) * g.vz;
}
export const HOLD_MS = 300;
export const HOLD_MOVE_PX = 10;
export const HOLD_SPREAD_PX = 12;
export type HoldPhase = 'idle' | 'pending' | 'showing' | 'cancelled';
export interface HoldState {
    phase: HoldPhase;
    t0: number;
    ax: number;
    ay: number;
    bx: number;
    by: number;
    d0: number;
    mx: number;
    my: number;
}
export function createHoldState(): HoldState {
    return { phase: 'idle', t0: 0, ax: 0, ay: 0, bx: 0, by: 0, d0: 0, mx: 0, my: 0 };
}
export function holdTouches(s: HoldState, now: number, count: number, ax: number, ay: number, bx: number, by: number): HoldPhase {
    if (count < 2) {
        s.phase = 'idle';
        return s.phase;
    }
    if (count > 2) {
        s.phase = 'cancelled';
        return s.phase;
    }
    if (s.phase === 'idle') {
        s.phase = 'pending';
        s.t0 = now;
        s.ax = ax;
        s.ay = ay;
        s.bx = bx;
        s.by = by;
        s.d0 = Math.hypot(bx - ax, by - ay);
        s.mx = (ax + bx) / 2;
        s.my = (ay + by) / 2;
        return s.phase;
    }
    if (s.phase === 'cancelled')
        return s.phase;
    const movedA = Math.hypot(ax - s.ax, ay - s.ay);
    const movedB = Math.hypot(bx - s.bx, by - s.by);
    const spread = Math.abs(Math.hypot(bx - ax, by - ay) - s.d0);
    if (movedA >= HOLD_MOVE_PX || movedB >= HOLD_MOVE_PX || spread >= HOLD_SPREAD_PX) {
        s.phase = 'cancelled';
        return s.phase;
    }
    s.mx = (ax + bx) / 2;
    s.my = (ay + by) / 2;
    return holdTick(s, now);
}
export function holdTick(s: HoldState, now: number): HoldPhase {
    if (s.phase === 'pending' && now - s.t0 >= HOLD_MS)
        s.phase = 'showing';
    return s.phase;
}
export function holdTimerFired(s: HoldState): HoldPhase {
    if (s.phase === 'pending')
        s.phase = 'showing';
    return s.phase;
}
export interface LensProjector {
    base: (p: number) => number;
    cy: number;
    vz: number;
    readonly pToY: (p: number) => number;
}
export interface LensPill {
    abs: number;
    key: number;
    locale: string;
    tz: string;
    digits: number;
    text: string;
    w: number;
}
export interface LensPaint {
    readonly geom: LensGeom;
    readonly own: XrayPaintState;
    readonly proj: LensProjector;
    readonly pill: LensPill;
    readonly stats: {
        paints: number;
        candles: number;
        lod: LensLod | '';
    };
}
export interface LensInputs {
    locale: OfLocale;
    timeZone: string;
    priceDigits: number;
    bull: string;
    bear: string;
}
const IDENTITY = (p: number): number => p;
export function createLensPaint(): LensPaint {
    const proj = { base: IDENTITY, cy: 0, vz: 1, pToY: IDENTITY } as {
        base: (p: number) => number;
        cy: number;
        vz: number;
        pToY: (p: number) => number;
    };
    proj.pToY = (p: number): number => proj.cy + (proj.base(p) - proj.cy) * proj.vz;
    return {
        geom: createLensGeom(),
        own: createXrayPaintState(),
        proj,
        pill: { abs: -2, key: NaN, locale: '', tz: '', digits: -1, text: '', w: 0 },
        stats: { paints: 0, candles: 0, lod: '' },
    };
}
const DASH: number[] = [3, 4];
const NO_DASH: number[] = [];
const PILL_H = 20;
let lastStats: LensPaint['stats'] | null = null;
export function lastLensStats(): LensPaint['stats'] | null { return lastStats; }
function modelIdx(st: XrayPaintState, abs: number): number {
    const p = st.painted;
    if (!p.ok || !p.openable)
        return -1;
    if (abs < p.S || abs >= p.S + p.N || abs >= p.miOfAbs.length)
        return -1;
    const mi = p.miOfAbs[abs];
    if (mi < 0 || !st.model)
        return -1;
    return st.model.candles[mi]?.levels.length ? mi : -1;
}
export function lensTouches(g: LensGeom, spacing: number, sFloat: number, abs: number): boolean {
    return Math.abs(lensXOfAbs(g, spacing, sFloat, abs) - g.cx) < g.r + g.slot / 2;
}
export function paintLens(ctx: CanvasRenderingContext2D, lc: LayerCtx, st: XrayPaintState, lp: LensPaint, cx: number, cy: number, inp: LensInputs): number {
    const f = lc.frame;
    const p = st.painted;
    const model = st.model;
    if (!model || !p.ok)
        return 0;
    const g = lp.geom;
    if (!computeLensGeom(g, cx, cy, lensRadiusFor(f.layout.chartW), f.spacing, f.sFloat, f.S, f.N, f.candles.length, p.rowPx))
        return 0;
    let n = 0;
    for (let abs = g.first; abs <= g.last; abs++) {
        if (modelIdx(st, abs) >= 0 && f.candles[abs] && lensTouches(g, f.spacing, f.sFloat, abs))
            n++;
    }
    if (n === 0)
        return 0;
    const palette = lc.palette;
    const style = xrayStyleFor(palette, inp.bull || palette.candleBull, inp.bear || palette.candleBear);
    const own = lp.own;
    own.locale = st.locale;
    const proj = lp.proj;
    proj.base = lc.scales.pToY;
    proj.cy = cy;
    proj.vz = g.vz;
    const r = g.r;
    ctx.save();
    ctx.shadowColor = style.bgA[alphaIdx(0.55)];
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = style.labelBg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
    ctx.clip();
    if (g.centerAbs >= 0) {
        const xc = lensXOfAbs(g, f.spacing, f.sFloat, g.centerAbs);
        ctx.fillStyle = style.textA[alphaIdx(0.045)];
        ctx.fillRect(xc - g.slot / 2, cy - r, g.slot, r * 2);
    }
    for (let abs = g.first; abs <= g.last; abs++) {
        const mi = modelIdx(st, abs);
        const d = f.candles[abs];
        if (mi < 0 || !d || !lensTouches(g, f.spacing, f.sFloat, abs))
            continue;
        paintOpenCandle(ctx, own, style, model, model.candles[mi], d, lensXOfAbs(g, f.spacing, f.sFloat, abs), g.slot, proj.pToY, g.lod, 1, g.rowPx);
    }
    ctx.strokeStyle = style.textA[alphaIdx(0.28)];
    ctx.lineWidth = 1;
    ctx.setLineDash(DASH);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();
    ctx.setLineDash(NO_DASH);
    ctx.restore();
    ctx.strokeStyle = style.textA[alphaIdx(0.22)];
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    paintPill(ctx, lc, lp, g, cy, inp, style.labelBg, style.textA[alphaIdx(0.16)], style.text, fontOf(style.mono, 11, 500));
    lp.stats.paints++;
    lp.stats.candles = n;
    lp.stats.lod = g.lod;
    lastStats = lp.stats;
    return n;
}
function paintPill(ctx: CanvasRenderingContext2D, lc: LayerCtx, lp: LensPaint, g: LensGeom, cy: number, inp: LensInputs, bg: string, border: string, ink: string, font: string): void {
    const f = lc.frame;
    const price = lc.scales.yToP(cy);
    if (!Number.isFinite(price))
        return;
    const digits = inp.priceDigits;
    const key = Math.round(price * Math.pow(10, Math.max(0, Math.min(8, digits))));
    const pl = lp.pill;
    const abs = g.centerAbs;
    if (pl.abs !== abs || pl.key !== key || pl.locale !== inp.locale || pl.tz !== inp.timeZone || pl.digits !== digits) {
        const d = abs >= 0 ? f.candles[abs] : undefined;
        const priceTx = fmtNum(price, digits, inp.locale);
        pl.text = d ? `${fmtClock(d.time, inp.locale, inp.timeZone)} · ${priceTx}` : priceTx;
        pl.abs = abs;
        pl.key = key;
        pl.locale = inp.locale;
        pl.tz = inp.timeZone;
        pl.digits = digits;
        ctx.font = font;
        pl.w = ctx.measureText(pl.text).width + 16;
    }
    const w = pl.w;
    const W = f.layout.chartW;
    const H = f.layout.mainH;
    let py = cy + g.r + 8;
    if (py + PILL_H > H - 2)
        py = cy - g.r - 8 - PILL_H;
    const px = Math.max(4, Math.min(W - w - 4, g.cx - w / 2));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(px, py, w, PILL_H, 7);
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px + 0.5, py + 0.5, w - 1, PILL_H - 1, 7);
    ctx.stroke();
    ctx.font = font;
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pl.text, px + w / 2, py + PILL_H / 2 + 0.5);
}
