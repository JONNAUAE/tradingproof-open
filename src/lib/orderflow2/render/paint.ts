import type { OHLCV } from '@tp/types';
import type { CoreCandleArgs } from '@/lib/chartLayers/coreCandles';
import type { ChartFrame } from '@/lib/chartLayers/types';
import { computeXrayView, createXrayView, type XrayCandle, type XrayModel, type XrayView } from './model';
import { stackedNumbers, xrayLod, type XrayLod } from './lod';
import { alphaIdx, fontOf, xrayStyleFor, type XrayStyle } from './style';
import { fmtSigned, fmtUsd, fmtVol, type OfLocale } from './format';
import { XrayTiles } from './tiles';
import { createSessionsState, paintSessionsBack, paintSessionsLabels, type SessionsState } from './sessions';
import { tapeCandleOpens } from './tapeMatch';
export type XrayReason = 'ok' | 'none' | 'mismatch' | 'empty' | 'unsupported';
export interface XrayLayersOn {
    xray: boolean;
    profile: boolean;
    bigTrades: boolean;
    deltaStrips: boolean;
    sessions: boolean;
}
export interface XrayTexts {
    valueTop: string;
    valueBottom: string;
    mostTraded: string;
    delta: string;
    cumulative: string;
}
export interface XrayPainted {
    ok: boolean;
    openable: boolean;
    pw: number;
    px0: number;
    reason: XrayReason;
    lod: XrayLod;
    bin: number;
    rowPx: number;
    spacing: number;
    sFloat: number;
    S: number;
    N: number;
    mainH: number;
    miOfAbs: Int32Array;
    tilesBlitted: number;
    tilesRendered: number;
    tilesScaled: number;
    livePainted: number;
}
export interface XrayPaintState {
    model: XrayModel | null;
    layers: XrayLayersOn;
    texts: XrayTexts;
    locale: OfLocale;
    introStart: number;
    reducedMotion: boolean;
    onViewChange: (() => void) | null;
    readonly view: XrayView;
    readonly tiles: XrayTiles;
    painted: XrayPainted;
    epoch: number;
    hardEpoch: number;
    geo: GeoKey;
    frameNo: number;
    clock: () => number;
    frameT0: number;
    grad: GradCache;
    widths: Map<string, Map<string, number>>;
    bigLabels: {
        list: ReadonlyArray<unknown> | null;
        locale: string;
        labels: Array<string | undefined>;
    };
    sessions: SessionsState;
    tapeOnly: boolean;
}
interface GeoKey {
    spacing: number;
    kY: number;
    log: boolean;
    minP: number;
    maxP: number;
    mainH: number;
    invert: boolean;
    dpr: number;
    lod: XrayLod;
    bin: number;
    styleSig: number;
    style: XrayStyle | null;
    locale: string;
    layers: number;
}
interface GradCache {
    maxL: number;
    sell: Array<CanvasGradient | undefined>;
    buy: Array<CanvasGradient | undefined>;
    cvdKey: number;
    cvd: CanvasGradient | null;
}
export const INTRO_MS = 700;
export const TILE_REBUILD_BUDGET_MS = 2.5;
const TILE_PAD = 14;
const MAX_TILE_PX = 4096;
const RAD_L: number[] = [4, 0, 0, 4];
const RAD_R: number[] = [0, 4, 4, 0];
const RAD_T: number[] = [4, 4, 0, 0];
const RAD_B: number[] = [0, 0, 4, 4];
export function createXrayPaintState(): XrayPaintState {
    return {
        model: null,
        layers: { xray: true, profile: true, bigTrades: true, deltaStrips: true, sessions: false },
        texts: { valueTop: '', valueBottom: '', mostTraded: '', delta: '', cumulative: '' },
        locale: 'es',
        introStart: -1,
        reducedMotion: false,
        onViewChange: null,
        view: createXrayView(),
        tiles: new XrayTiles(),
        painted: { ok: false, openable: false, pw: 0, px0: 0, reason: 'none', lod: 'candles', bin: 0, rowPx: 0, spacing: 0, sFloat: 0, S: 0, N: 0, mainH: 0, miOfAbs: new Int32Array(64), tilesBlitted: 0, tilesRendered: 0, tilesScaled: 0, livePainted: 0 },
        epoch: 0,
        hardEpoch: 0,
        geo: { spacing: NaN, kY: NaN, log: false, minP: NaN, maxP: NaN, mainH: NaN, invert: false, dpr: NaN, lod: 'candles', bin: NaN, styleSig: NaN, style: null, locale: '', layers: -1 },
        frameNo: 0,
        clock: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
        frameT0: 0,
        grad: { maxL: -1, sell: [], buy: [], cvdKey: NaN, cvd: null },
        widths: new Map(),
        bigLabels: { list: null, locale: '', labels: [] },
        sessions: createSessionsState(),
        tapeOnly: false,
    };
}
export function xOfAbs(f: ChartFrame, abs: number): number {
    return (abs - f.sFloat) * f.spacing + f.spacing / 2;
}
export function absOfTime(candles: ReadonlyArray<OHLCV>, t: number, tfMs: number): number {
    let lo = 0;
    let hi = candles.length - 1;
    if (hi < 0 || t < candles[0].time)
        return -1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (candles[mid].time <= t)
            lo = mid;
        else
            hi = mid - 1;
    }
    return t < candles[lo].time + tfMs ? lo : -1;
}
export function modelIdxOfTime(model: XrayModel, t: number): number {
    const cs = model.candles;
    let lo = 0;
    let hi = cs.length - 1;
    if (hi < 0 || t < cs[0].t)
        return -1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (cs[mid].t <= t)
            lo = mid;
        else
            hi = mid - 1;
    }
    return t < cs[lo].t + Math.max(1, cs[lo].tfMs) ? lo : -1;
}
export function pxPerPriceAt(pToY: (p: number) => number, p: number): number {
    const dp = Math.max(Math.abs(p) * 1e-4, 1e-9);
    return Math.abs(pToY(p + dp) - pToY(p)) / dp;
}
export function profileWidth(chartW: number): number {
    return chartW > 1000 ? 158 : chartW >= 600 ? 96 : 0;
}
function rightEdge(f: ChartFrame): number {
    const rs = f.layout.rightStrip;
    return rs && rs.w > 0 ? rs.x : f.layout.chartW;
}
function introEase(st: XrayPaintState, now: number): number {
    if (st.introStart < 0 || st.reducedMotion)
        return 1;
    const k = Math.min(1, Math.max(0, (now - st.introStart) / INTRO_MS));
    return 1 - Math.pow(1 - k, 3);
}
function textWidth(st: XrayPaintState, ctx: CanvasRenderingContext2D, text: string, font: string): number {
    let byText = st.widths.get(font);
    if (!byText) {
        byText = new Map();
        st.widths.set(font, byText);
    }
    let w = byText.get(text);
    if (w === undefined) {
        ctx.font = font;
        w = ctx.measureText(text).width;
        if (byText.size > 400)
            byText.clear();
        byText.set(text, w);
    }
    return w;
}
function ensureTexts(c: XrayCandle, locale: OfLocale): void {
    if (c.txtLocale === locale && c.sellTxt && c.buyTxt)
        return;
    const n = c.levels.length;
    const s: string[] = new Array(n);
    const b: string[] = new Array(n);
    for (let i = 0; i < n; i++) {
        s[i] = fmtVol(c.levels[i].sell, locale);
        b[i] = fmtVol(c.levels[i].buy, locale);
    }
    c.sellTxt = s;
    c.buyTxt = b;
    c.txtLocale = locale;
}
const deltaTxt = new WeakMap<XrayCandle, {
    locale: string;
    txt: string;
}>();
function deltaLabel(c: XrayCandle, locale: OfLocale): string {
    const hit = deltaTxt.get(c);
    if (hit && hit.locale === locale)
        return hit.txt;
    const txt = fmtSigned(c.delta, locale);
    deltaTxt.set(c, { locale, txt });
    return txt;
}
function barGradient(ctx: CanvasRenderingContext2D, st: XrayPaintState, style: XrayStyle, side: 'sell' | 'buy', ai: number, maxL: number, inner: number): CanvasGradient {
    const g = st.grad;
    const key = maxL + inner * 1e6;
    if (g.maxL !== key) {
        g.maxL = key;
        g.sell.length = 0;
        g.buy.length = 0;
    }
    const arr = side === 'sell' ? g.sell : g.buy;
    let grad = arr[ai];
    if (!grad) {
        const dir = side === 'sell' ? -1 : 1;
        grad = ctx.createLinearGradient(dir * (inner - 1), 0, dir * (inner - 1 + maxL), 0);
        const A = side === 'sell' ? style.bearA : style.bullA;
        grad.addColorStop(0, A[ai]);
        grad.addColorStop(1, A[alphaIdx((ai / 50) * 0.45)]);
        arr[ai] = grad;
    }
    return grad;
}
export function paintOpenCandle(ctx: CanvasRenderingContext2D, st: XrayPaintState, style: XrayStyle, model: XrayModel, c: XrayCandle, ohlc: OHLCV, cx: number, spacing: number, pToY: (p: number) => number, lod: XrayLod, grow: number, rowPx: number): void {
    const bin = c.bin;
    const lv = c.levels;
    const up = ohlc.close >= ohlc.open;
    if (lod === 'blocks') {
        const bw = Math.max(4, Math.floor(spacing * 0.72));
        const left = cx - bw / 2;
        const gap = rowPx > 5 ? 1 : 0;
        for (let j = 0; j < lv.length; j++) {
            const l = lv[j];
            const y1 = pToY(l.p + bin);
            const y2 = pToY(l.p);
            const top = Math.min(y1, y2) + gap / 2;
            const h = Math.max(1, Math.abs(y2 - y1) - gap);
            const tot = l.sell + l.buy;
            if (!(tot > 0))
                continue;
            const inten = Math.min(1, tot / (model.vmax * 1.4));
            const a = (0.22 + 0.6 * inten) * grow;
            const ws = bw * (l.sell / tot);
            ctx.fillStyle = style.bearA[alphaIdx(a)];
            ctx.fillRect(left, top, ws, h);
            ctx.fillStyle = style.bullA[alphaIdx(a)];
            ctx.fillRect(left + ws, top, bw - ws, h);
            const im = c.imb[j];
            if (im !== 0 && grow > 0.9) {
                ctx.fillStyle = im > 0 ? style.bull : style.bear;
                if (im > 0)
                    ctx.fillRect(left + bw - 2, top, 2, h);
                else
                    ctx.fillRect(left, top, 2, h);
            }
        }
        paintSpine(ctx, style, ohlc, cx, pToY, up, Math.max(2, Math.min(4, spacing * 0.12)));
        const py = pToY(c.poc + bin / 2);
        ctx.strokeStyle = style.violetA[alphaIdx(0.75)];
        ctx.lineWidth = 1;
        ctx.strokeRect(left - 0.5, Math.min(pToY(c.poc), pToY(c.poc + bin)), bw + 1, Math.max(1, Math.abs(pToY(c.poc) - pToY(c.poc + bin))));
        ctx.fillStyle = style.violet;
        ctx.beginPath();
        ctx.arc(cx, py, Math.max(1.5, Math.min(3, rowPx * 0.3)), 0, Math.PI * 2);
        ctx.fill();
        return;
    }
    const compact = spacing < COMPACT_BELOW;
    const inner = compact ? 3 : 5;
    const half = compact ? spacing / 2 - 2 : spacing / 2 - 5;
    const maxL = Math.max(2, half - inner);
    const h = Math.max(1, rowPx - 1.5);
    const showTx = lod === 'numbers' && grow > 0.9;
    const stacked = showTx && stackedNumbers(spacing);
    if (showTx)
        ensureTexts(c, st.locale);
    const fs = Math.max(8, Math.min(12, rowPx * 0.62));
    ctx.save();
    ctx.translate(cx, 0);
    for (let j = 0; j < lv.length; j++) {
        const l = lv[j];
        const y1 = pToY(l.p + bin);
        const y2 = pToY(l.p);
        const y = Math.min(y1, y2);
        const tot = l.sell + l.buy || 1;
        const ws = Math.min(1, l.sell / model.vmax) * maxL * grow;
        const wb = Math.min(1, l.buy / model.vmax) * maxL * grow;
        const aiS = alphaIdx(0.26 + 0.56 * (l.sell / tot));
        const aiB = alphaIdx(0.26 + 0.56 * (l.buy / tot));
        if (ws > 0.6) {
            ctx.fillStyle = barGradient(ctx, st, style, 'sell', aiS, maxL, inner);
            ctx.beginPath();
            ctx.roundRect(-inner - ws, y + 0.75, ws, h, RAD_L);
            ctx.fill();
        }
        if (wb > 0.6) {
            ctx.fillStyle = barGradient(ctx, st, style, 'buy', aiB, maxL, inner);
            ctx.beginPath();
            ctx.roundRect(inner, y + 0.75, wb, h, RAD_R);
            ctx.fill();
        }
        const im = c.imb[j];
        if (im !== 0) {
            ctx.save();
            ctx.shadowColor = (im > 0 ? style.bullA : style.bearA)[alphaIdx(0.9)];
            ctx.shadowBlur = 10;
            ctx.fillStyle = im > 0 ? style.bull : style.bear;
            ctx.beginPath();
            if (im > 0)
                ctx.roundRect(inner + Math.max(wb - 2.5, 0), y + 0.75, 2.5, h, 1.5);
            else
                ctx.roundRect(-inner - ws, y + 0.75, 2.5, h, 1.5);
            ctx.fill();
            ctx.restore();
        }
        if (showTx && !stacked) {
            const ty = y + h / 2 + 1;
            ctx.textBaseline = 'middle';
            ctx.font = fontOf(style.mono, fs, im !== 0 ? 700 : 500);
            ctx.textAlign = 'right';
            ctx.fillStyle = im < 0 ? style.text : style.textA[alphaIdx(0.86)];
            ctx.fillText(c.sellTxt![j], -9, ty);
            ctx.textAlign = 'left';
            ctx.fillStyle = im > 0 ? style.text : style.textA[alphaIdx(0.86)];
            ctx.fillText(c.buyTxt![j], 9, ty);
        }
    }
    ctx.restore();
    paintSpine(ctx, style, ohlc, cx, pToY, up, compact ? 3.4 : 5.2);
    if (stacked) {
        const sfs = Math.max(8, Math.min(11, (rowPx - 4) * 0.375, (spacing - 6) / 2.4));
        const d = Math.min(h / 4, sfs * 0.8);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = style.bgA[alphaIdx(0.85)];
        for (let j = 0; j < lv.length; j++) {
            const l = lv[j];
            const yc = Math.min(pToY(l.p + bin), pToY(l.p)) + 0.75 + h / 2;
            const im = c.imb[j];
            ctx.font = fontOf(style.mono, sfs, im < 0 ? 700 : 500);
            ctx.fillStyle = im < 0 ? style.text : style.textA[alphaIdx(0.86)];
            ctx.strokeText(c.sellTxt![j], cx, yc - d);
            ctx.fillText(c.sellTxt![j], cx, yc - d);
            ctx.font = fontOf(style.mono, sfs, im > 0 ? 700 : 500);
            ctx.fillStyle = im > 0 ? style.text : style.textA[alphaIdx(0.86)];
            ctx.strokeText(c.buyTxt![j], cx, yc + d);
            ctx.fillText(c.buyTxt![j], cx, yc + d);
        }
        ctx.restore();
    }
    if (lv.length > 0) {
        const py = pToY(c.poc + bin / 2);
        ctx.save();
        ctx.shadowColor = style.violetA[alphaIdx(0.95)];
        ctx.shadowBlur = 14;
        ctx.fillStyle = style.violet;
        ctx.beginPath();
        ctx.arc(cx, py, compact ? 3.2 : 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = style.violetA[alphaIdx(0.55)];
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(cx - half, py - rowPx / 2 + 0.5, half * 2, Math.max(1, rowPx - 1), 4);
        ctx.stroke();
    }
}
function paintSpine(ctx: CanvasRenderingContext2D, style: XrayStyle, d: OHLCV, cx: number, pToY: (p: number) => number, up: boolean, bodyW: number): void {
    const A = up ? style.bullA : style.bearA;
    ctx.strokeStyle = A[alphaIdx(0.75)];
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, pToY(d.high));
    ctx.lineTo(cx, pToY(d.low));
    ctx.stroke();
    const ya = pToY(Math.max(d.open, d.close));
    const yb = pToY(Math.min(d.open, d.close));
    ctx.fillStyle = up ? style.bull : style.bear;
    ctx.beginPath();
    ctx.roundRect(cx - bodyW / 2, Math.min(ya, yb), bodyW, Math.max(2, Math.abs(yb - ya)), bodyW / 2);
    ctx.fill();
}
function paintPlainCandle(ctx: CanvasRenderingContext2D, a: CoreCandleArgs, d: OHLCV, cx: number): void {
    const spacing = a.frame.spacing;
    const candleW = Math.max(spacing < 5 ? 1 : 3, Math.floor(spacing * 0.72));
    const wickW = spacing < 8 ? 0.5 : 1;
    const col = d.close >= d.open ? a.bull : a.bear;
    ctx.strokeStyle = col;
    ctx.lineWidth = wickW;
    ctx.beginPath();
    ctx.moveTo(cx, a.pToY(d.high));
    ctx.lineTo(cx, a.pToY(d.low));
    ctx.stroke();
    const yT = a.pToY(Math.max(d.open, d.close));
    const yB = a.pToY(Math.min(d.open, d.close));
    ctx.fillStyle = col;
    ctx.fillRect(cx - candleW / 2, Math.min(yT, yB), candleW, Math.max(2, Math.abs(yB - yT)));
}
function layersToken(l: XrayLayersOn): number {
    return (l.xray ? 1 : 0) | (l.profile ? 2 : 0) | (l.bigTrades ? 4 : 0) | (l.deltaStrips ? 8 : 0) | (l.sessions ? 16 : 0);
}
function prepare(a: CoreCandleArgs, st: XrayPaintState): boolean {
    const prev = st.painted.reason;
    const ok = prepareInner(a, st);
    if (st.painted.reason !== prev && st.onViewChange)
        st.onViewChange();
    return ok;
}
function prepareInner(a: CoreCandleArgs, st: XrayPaintState): boolean {
    const p = st.painted;
    p.ok = false;
    const model = st.model;
    const f = a.frame;
    p.openable = false;
    if (f.N < 1)
        return false;
    if (!model || model.candles.length === 0) {
        p.reason = 'none';
        resetEmpty(st);
        return false;
    }
    if (a.chartType === 'renko') {
        p.reason = 'unsupported';
        resetView(model, st);
        return false;
    }
    const end = f.S + f.N;
    if (p.miOfAbs.length < f.candles.length)
        p.miOfAbs = new Int32Array(Math.max(f.candles.length, p.miOfAbs.length * 2));
    const lastInterior = f.replayActive ? Math.min(end - 1, f.candles.length - 2) : end - 1;
    let first = -1;
    let last = -1;
    let mismatched = 0;
    const ha = a.chartType === 'heikin_ashi';
    for (let abs = f.S; abs < end; abs++) {
        const d = f.candles[abs];
        let mi = d && abs <= lastInterior ? model.byTime.get(d.time) : undefined;
        if (mi !== undefined) {
            const c = model.candles[mi];
            const tol = c.src.bin > 0 ? c.src.bin : model.bin;
            const ok = st.tapeOnly
                ? tapeCandleOpens(d, c, tol)
                : ha
                    ? (c.live
                        ? d.close >= (c.o + 3 * c.l) / 4 - tol && d.close <= (c.o + 3 * c.h) / 4 + tol && haPrevStrictOk(f, model, abs)
                        : Math.abs((c.o + c.h + c.l + c.c) / 4 - d.close) <= tol)
                    : c.live
                        ? d.high <= c.h + tol && d.low >= c.l - tol
                        : Math.abs(c.h - d.high) <= tol && Math.abs(c.l - d.low) <= tol;
            if (!ok) {
                mi = undefined;
                mismatched++;
            }
        }
        p.miOfAbs[abs] = mi === undefined ? -1 : mi;
        if (mi !== undefined) {
            if (first < 0 || mi < first)
                first = mi;
            if (mi > last)
                last = mi;
        }
    }
    if (first < 0) {
        p.reason = mismatched > 0 ? 'mismatch' : 'none';
        resetView(model, st);
        return false;
    }
    let sFirst = first;
    let sLast = last;
    if (f.tfMs < DAY_MS) {
        const dayStart = Math.floor(f.candles[end - 1].time / DAY_MS) * DAY_MS;
        while (sFirst > 0 && model.candles[sFirst - 1].t >= dayStart)
            sFirst--;
        while (sFirst <= sLast && model.candles[sFirst].t < dayStart)
            sFirst++;
        if (sFirst > sLast) {
            sFirst = 0;
            sLast = -1;
        }
    }
    p.reason = sFirst > sLast ? 'empty' : 'ok';
    if (computeXrayView(model, sFirst, sLast, st.view) && st.onViewChange)
        st.onViewChange();
    const mid = (f.minP + f.maxP) / 2;
    const k = pxPerPriceAt(a.pToY, mid);
    p.bin = model.bin;
    p.rowPx = model.bin * k;
    p.spacing = f.spacing;
    p.sFloat = f.sFloat;
    p.S = f.S;
    p.N = f.N;
    p.mainH = f.layout.mainH;
    p.openable = OPENABLE.has(a.chartType);
    p.lod = st.layers.xray && p.openable ? xrayLod(f.spacing, p.rowPx, f.layout.mainH > f.layout.chartW) : 'candles';
    const xR = rightEdge(f);
    const pw0 = st.layers.profile ? profileWidth(f.layout.chartW) : 0;
    if (pw0 > 0) {
        const lastAbs = Math.min(f.candles.length - 1, end - 1);
        const free = xR - (xOfAbs(f, lastAbs) + f.spacing / 2) - 8;
        p.pw = Math.max(PROFILE_MIN_W, Math.min(pw0, free));
        p.px0 = xR - p.pw - 4;
    }
    else {
        p.pw = 0;
        p.px0 = xR;
    }
    p.ok = true;
    return true;
}
const PROFILE_MIN_W = 56;
const OPENABLE: ReadonlySet<string> = new Set(['candlestick', 'hollow', 'bars']);
export const DAY_MS = 86400000;
export const COMPACT_BELOW = 60;
function haPrevStrictOk(f: ChartFrame, model: XrayModel, abs: number): boolean {
    const prev = abs > 0 ? f.candles[abs - 1] : undefined;
    if (!prev)
        return false;
    const mi = model.byTime.get(prev.time);
    if (mi === undefined)
        return false;
    const c = model.candles[mi];
    const tol = c.src.bin > 0 ? c.src.bin : model.bin;
    return !c.live && Math.abs((c.o + c.h + c.l + c.c) / 4 - prev.close) <= tol;
}
function resetEmpty(st: XrayPaintState): void {
    const v = st.view;
    if (v.first <= v.last || v.modelRev !== -2) {
        v.first = 0;
        v.last = -1;
        v.modelRev = -2;
        v.hasValue = false;
        v.bins = 0;
        v.totBuy = 0;
        v.totSell = 0;
        v.heaviest = -1;
        if (st.onViewChange)
            st.onViewChange();
    }
}
function resetView(model: XrayModel, st: XrayPaintState): void {
    if (computeXrayView(model, 0, -1, st.view) && st.onViewChange)
        st.onViewChange();
}
function bumpEpoch(a: CoreCandleArgs, st: XrayPaintState, style: XrayStyle): void {
    const f = a.frame;
    const g = st.geo;
    const log = f.logScale && f.minP > 0;
    const kY = log ? NaN : f.layout.mainH / (f.maxP - f.minP);
    const layers = layersToken(st.layers);
    const p = st.painted;
    const model = st.model!;
    const hard = g.log !== log || g.invert !== f.invertScale || g.dpr !== a.dpr || g.bin !== model.bin ||
        g.styleSig !== model.styleSig || g.style !== style || g.locale !== st.locale || g.layers !== layers;
    if (hard || g.spacing !== f.spacing || !(g.kY === kY || (Number.isNaN(g.kY) && Number.isNaN(kY))) ||
        (log && (g.minP !== f.minP || g.maxP !== f.maxP || g.mainH !== f.layout.mainH)) || g.lod !== p.lod) {
        g.spacing = f.spacing;
        g.kY = kY;
        g.log = log;
        g.minP = f.minP;
        g.maxP = f.maxP;
        g.mainH = f.layout.mainH;
        g.invert = f.invertScale;
        g.dpr = a.dpr;
        g.lod = p.lod;
        g.bin = model.bin;
        g.styleSig = model.styleSig;
        g.style = style;
        g.locale = st.locale;
        g.layers = layers;
        st.epoch++;
        if (hard)
            st.hardEpoch++;
    }
}
export function xrayPaintCandles(a: CoreCandleArgs, st: XrayPaintState, now: number): boolean {
    st.frameNo++;
    const p = st.painted;
    p.tilesBlitted = 0;
    p.tilesRendered = 0;
    p.tilesScaled = 0;
    p.livePainted = 0;
    if (!prepare(a, st))
        return false;
    const model = st.model!;
    const f = a.frame;
    const ctx = a.ctx;
    const style = xrayStyleFor(a.palette, a.bull, a.bear);
    const ease = introEase(st, now);
    const v = st.view;
    const mainH = f.layout.mainH;
    const pw = p.pw;
    const px0 = p.px0;
    ctx.beginPath();
    ctx.rect(0, 0, f.layout.chartW, mainH);
    ctx.clip();
    if (st.layers.profile && !st.layers.sessions && v.hasValue) {
        const yT = a.pToY(v.vaTop);
        const yB = a.pToY(v.vaBottom);
        ctx.fillStyle = style.violetA[alphaIdx(0.055 * ease)];
        ctx.fillRect(0, Math.min(yT, yB), px0, Math.abs(yB - yT));
        ctx.strokeStyle = style.violetA[alphaIdx(0.4)];
        ctx.lineWidth = 1;
        ctx.setLineDash(DASH_VA);
        ctx.beginPath();
        ctx.moveTo(0, yT);
        ctx.lineTo(px0, yT);
        ctx.moveTo(0, yB);
        ctx.lineTo(px0, yB);
        ctx.stroke();
        ctx.setLineDash(NO_DASH);
    }
    if (pw > 0 && v.bins > 0 && v.pmax > 0) {
        const bin = model.bin;
        const rowH = Math.max(1, p.rowPx - 1.5);
        for (let i = 0; i < v.bins; i++) {
            const s = v.sell[i];
            const b = v.buy[i];
            const tot = s + b;
            if (!(tot > 0))
                continue;
            const pLo = v.p0 + i * bin;
            const y = Math.min(a.pToY(pLo + bin), a.pToY(pLo));
            if (y > mainH || y + rowH < 0)
                continue;
            const w = (tot / v.pmax) * (pw - 6) * ease;
            const ws = w * (s / tot);
            const inV = v.hasValue && pLo >= v.vaBottom - 1e-9 && pLo < v.vaTop - 1e-9;
            const ai = alphaIdx(inV ? 0.5 : 0.24);
            ctx.fillStyle = style.bearA[ai];
            ctx.fillRect(px0, y + 0.75, Math.max(0, ws - 1), rowH);
            if (w - ws - 1 > 0.5) {
                ctx.fillStyle = style.bullA[ai];
                ctx.beginPath();
                ctx.roundRect(px0 + ws + 1, y + 0.75, Math.max(0, w - ws - 1), rowH, RAD_R);
                ctx.fill();
            }
        }
    }
    if (st.layers.sessions)
        paintSessionsBack(a, st.sessions, model, style, px0, p.rowPx);
    if (st.layers.xray) {
        for (const z of model.zones) {
            const zc = model.candles[z.ci];
            const zAbs = absOfTime(f.candles, zc.t, f.tfMs);
            if (zAbs < 0 || (zAbs < p.miOfAbs.length && zAbs >= f.S && zAbs < f.S + f.N && p.miOfAbs[zAbs] !== z.ci))
                continue;
            const sx = xOfAbs(f, zAbs) + f.spacing / 2 - 6;
            let ex = px0;
            if (z.endCi >= 0) {
                const eAbs = absOfTime(f.candles, model.candles[z.endCi].t, f.tfMs);
                if (eAbs >= 0)
                    ex = Math.min(px0, xOfAbs(f, eAbs));
            }
            if (ex <= sx || sx > px0)
                continue;
            const len = (ex - sx) * ease;
            const y1 = a.pToY(z.hi);
            const y2 = a.pToY(z.lo);
            const A = z.dir > 0 ? style.bullA : style.bearA;
            const top = Math.min(y1, y2);
            const hh = Math.abs(y2 - y1);
            const q = len / 4;
            ctx.fillStyle = A[alphaIdx(0.18)];
            ctx.fillRect(sx, top, q, hh);
            ctx.fillStyle = A[alphaIdx(0.12)];
            ctx.fillRect(sx + q, top, q, hh);
            ctx.fillStyle = A[alphaIdx(0.07)];
            ctx.fillRect(sx + 2 * q, top, q, hh);
            ctx.fillStyle = A[alphaIdx(0.035)];
            ctx.fillRect(sx + 3 * q, top, q, hh);
        }
    }
    if (st.layers.bigTrades)
        forEachBig(a, st, model, f, style, BIG_FILL, ease);
    if (p.lod === 'candles') {
        if (ease < 1)
            requestIntroFrame(st);
        return false;
    }
    bumpEpoch(a, st, style);
    const useTiles = ease >= 1 && typeof document !== 'undefined';
    st.frameT0 = st.clock();
    const end = f.S + f.N;
    for (let abs = f.S; abs < end; abs++) {
        const d = f.candles[abs];
        if (!d)
            continue;
        const cx = xOfAbs(f, abs);
        const mi = p.miOfAbs[abs];
        if (mi < 0) {
            paintPlainCandle(ctx, a, d, cx);
            continue;
        }
        const c = model.candles[mi];
        if (c.levels.length === 0) {
            paintPlainCandle(ctx, a, d, cx);
            continue;
        }
        const n = f.N;
        const grow = Math.max(0, Math.min(1, ease * 1.35 - ((abs - f.S) / n) * 0.35));
        if (!useTiles || c.live) {
            paintOpenCandle(ctx, st, style, model, c, d, cx, f.spacing, a.pToY, p.lod, grow, p.rowPx);
            if (c.live)
                p.livePainted++;
            continue;
        }
        if (!blitTile(a, st, style, model, c, d, cx))
            paintOpenCandle(ctx, st, style, model, c, d, cx, f.spacing, a.pToY, p.lod, 1, p.rowPx);
    }
    if (ease < 1)
        requestIntroFrame(st);
    else if (p.tilesScaled > 0)
        requestContinueFrame();
    return true;
}
const DASH_VA: number[] = [3, 6];
const NO_DASH: number[] = [];
let introCb: (() => void) | null = null;
export function setXrayIntroFrameRequest(cb: (() => void) | null): void {
    introCb = cb;
    if (cb === null && continueTimer !== null) {
        clearTimeout(continueTimer);
        continueTimer = null;
    }
}
function requestIntroFrame(_st: XrayPaintState): void { if (introCb)
    introCb(); }
export const TILE_CONTINUE_MS = 48;
let continueTimer: ReturnType<typeof setTimeout> | null = null;
const continueFire = (): void => { continueTimer = null; if (introCb)
    introCb(); };
function requestContinueFrame(): void {
    if (continueTimer !== null)
        clearTimeout(continueTimer);
    continueTimer = setTimeout(continueFire, TILE_CONTINUE_MS);
}
function blitTile(a: CoreCandleArgs, st: XrayPaintState, style: XrayStyle, model: XrayModel, c: XrayCandle, d: OHLCV, cx: number): boolean {
    const f = a.frame;
    const bin = c.bin;
    const lv = c.levels;
    const top = Math.max(d.high, lv[lv.length - 1].p + bin);
    const bottom = Math.min(d.low, lv[0].p);
    const ya = a.pToY(top);
    const yb = a.pToY(bottom);
    const yTop = Math.min(ya, yb);
    const yBot = Math.max(ya, yb);
    const tw = f.spacing + 2 * TILE_PAD;
    const th = yBot - yTop + 2 * TILE_PAD;
    const dpr = a.dpr;
    const bw = Math.ceil(tw * dpr);
    const bh = Math.ceil(th * dpr);
    if (bw > MAX_TILE_PX || bh > MAX_TILE_PX || bw < 1 || bh < 1)
        return false;
    const sig = c.sig + d.open * 3.1 + d.close * 5.3 + d.high * 7.7 + d.low * 11.3;
    const s1 = (ya - yb) / (top - bottom);
    const p = st.painted;
    const old = st.tiles.get(c.t);
    if (old && old.sig === sig && old.epoch !== st.epoch && old.hard === st.hardEpoch && !st.geo.log &&
        p.tilesRendered > 0 && st.clock() - st.frameT0 > TILE_REBUILD_BUDGET_MS) {
        const r = s1 / old.s0;
        const q = f.spacing / old.spacing0;
        if (r > 0 && q > 0 && Number.isFinite(r) && Number.isFinite(q)) {
            old.used = st.frameNo;
            a.ctx.drawImage(old.canvas, 0, 0, old.bw, old.bh, cx - (old.tw / 2) * q, a.pToY(old.pTop) - old.pad * r, (old.bw / dpr) * q, (old.bh / dpr) * r);
            p.tilesScaled++;
            return true;
        }
    }
    const tile = st.tiles.acquire(c.t, bw, bh, st.frameNo);
    if (!tile)
        return false;
    if (tile.sig !== sig || tile.epoch !== st.epoch) {
        tile.sig = NaN;
        const t = tile.ctx;
        t.setTransform(1, 0, 0, 1, 0, 0);
        t.clearRect(0, 0, bw, bh);
        t.setTransform(dpr, 0, 0, dpr, dpr * (tw / 2 - cx), dpr * (TILE_PAD - yTop));
        paintOpenCandle(t, st, style, model, c, d, cx, f.spacing, a.pToY, p.lod, 1, p.rowPx);
        tile.sig = sig;
        tile.epoch = st.epoch;
        tile.hard = st.hardEpoch;
        tile.spacing0 = f.spacing;
        tile.s0 = s1;
        tile.pTop = ya <= yb ? top : bottom;
        tile.tw = tw;
        tile.th = th;
        tile.pad = TILE_PAD;
        p.tilesRendered++;
    }
    const dx = Math.round((cx - tw / 2) * dpr) / dpr;
    const dy = Math.round((yTop - TILE_PAD) * dpr) / dpr;
    a.ctx.drawImage(tile.canvas, 0, 0, bw, bh, dx, dy, bw / dpr, bh / dpr);
    st.painted.tilesBlitted++;
    return true;
}
const BIG_FILL = 0;
const BIG_RING = 1;
const BIG_LABEL = 2;
function forEachBig(a: CoreCandleArgs, st: XrayPaintState, model: XrayModel, f: ChartFrame, style: XrayStyle, mode: number, ease: number): void {
    const narrow = f.layout.chartW < 600;
    const maxN = narrow ? 5 : 10;
    const p = st.painted;
    const ctx = a.ctx;
    let shown = 0;
    let biggest = 0;
    const tLo = f.candles[f.S]?.time ?? Infinity;
    const lastVis = f.candles[Math.min(f.candles.length - 1, f.S + f.N - 1)];
    const tHi = lastVis ? lastVis.time + f.tfMs * 2 : -Infinity;
    for (let i = 0; i < model.big.length && shown < maxN; i++) {
        const b = model.big[i];
        if (b.t < tLo || b.t >= tHi)
            continue;
        const mi = modelIdxOfTime(model, b.t);
        if (mi < 0)
            continue;
        const mc = model.candles[mi];
        const abs = absOfTime(f.candles, mc.t, f.tfMs);
        if (abs < f.S || abs >= f.S + f.N || p.miOfAbs[abs] !== mi)
            continue;
        if (biggest === 0)
            biggest = b.usd;
        const frac = (b.t - mc.t) / Math.max(1, mc.tfMs);
        const x = xOfAbs(f, abs) - f.spacing / 2 + frac * f.spacing;
        const y = a.pToY(b.price);
        const r = (5 + 20 * Math.sqrt(b.usd / biggest)) * ease;
        const buy = b.side === 'buy';
        const A = buy ? style.bullA : style.bearA;
        if (mode === BIG_FILL) {
            ctx.fillStyle = A[alphaIdx(0.16)];
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = A[alphaIdx(0.22)];
            ctx.beginPath();
            ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = style.textA[alphaIdx(0.2)];
            ctx.beginPath();
            ctx.arc(x - r * 0.33, y - r * 0.38, r * 0.28, 0, Math.PI * 2);
            ctx.fill();
        }
        else if (mode === BIG_RING) {
            ctx.strokeStyle = A[alphaIdx(0.8)];
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.stroke();
        }
        else if (shown <= 4 && taken.length < 9) {
            const L = st.bigLabels.labels;
            let tx = L[i];
            if (tx === undefined) {
                tx = fmtUsd(b.usd, st.locale);
                L[i] = tx;
            }
            paintBigLabel(ctx, st, style, f, x, y, r, buy, tx);
        }
        shown++;
    }
}
function paintBigLabel(ctx: CanvasRenderingContext2D, st: XrayPaintState, style: XrayStyle, f: ChartFrame, x: number, y: number, r: number, buy: boolean, tx: string | undefined): void {
    if (!tx)
        return;
    const font = fontOf(style.mono, 12, 700);
    const px0 = st.painted.px0;
    const w = textWidth(st, ctx, tx, font) + 14;
    const bx = Math.min(px0 - w, Math.max(0, x - w / 2));
    const by = y - r - 24 < 0 ? y + r + 6 : y - r - 24;
    for (let k = 0; k < taken.length; k += 3) {
        if (bx < taken[k] + taken[k + 2] + 6 && bx + w + 6 > taken[k] && Math.abs(by - taken[k + 1]) < 24)
            return;
    }
    taken.push(bx, by, w);
    ctx.fillStyle = style.labelBg;
    ctx.beginPath();
    ctx.roundRect(bx, by, w, 19, 7);
    ctx.fill();
    ctx.strokeStyle = (buy ? style.bullA : style.bearA)[alphaIdx(0.75)];
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = style.text;
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tx, bx + 7, by + 10);
}
const taken: number[] = [];
export function xrayPaintAfter(a: CoreCandleArgs, st: XrayPaintState, now: number): void {
    const p = st.painted;
    if (!p.ok || !st.model)
        return;
    const model = st.model;
    const f = a.frame;
    const ctx = a.ctx;
    const style = xrayStyleFor(a.palette, a.bull, a.bear);
    const ease = introEase(st, now);
    const v = st.view;
    const xR = rightEdge(f);
    const mainH = f.layout.mainH;
    ctx.beginPath();
    ctx.rect(0, 0, f.layout.chartW, mainH);
    ctx.clip();
    let pocLeftY = NaN;
    const fullLines = st.layers.profile && !st.layers.sessions;
    if (fullLines && v.hasValue) {
        const y = a.pToY(v.pocMid);
        if (y >= 0 && y <= mainH) {
            ctx.strokeStyle = style.violet;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(xR, y);
            ctx.stroke();
            const font = fontOf(style.sans, 11, 700);
            const tx = st.texts.mostTraded;
            const w = tx ? textWidth(st, ctx, tx, font) + 14 : 0;
            if (tx && p.pw >= w + 4) {
                ctx.fillStyle = style.violet;
                ctx.beginPath();
                ctx.roundRect(xR - w - 2, y - 9.5, w, 19, 7);
                ctx.fill();
                ctx.fillStyle = style.inkOnAccent;
                ctx.font = font;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(tx, xR - w + 5, y + 0.5);
            }
            else if (tx && f.layout.chartW >= 600) {
                pocLeftY = y;
            }
        }
    }
    if (st.layers.bigTrades) {
        if (st.bigLabels.list !== model.big || st.bigLabels.locale !== st.locale) {
            st.bigLabels = { list: model.big, locale: st.locale, labels: [] };
        }
        forEachBig(a, st, model, f, style, BIG_RING, ease);
        if (ease > 0.95) {
            taken.length = 0;
            forEachBig(a, st, model, f, style, BIG_LABEL, ease);
        }
    }
    if (st.layers.sessions)
        paintSessionsLabels(a, st.sessions, style, p.px0, (tx, font) => textWidth(st, ctx, tx, font));
    if (fullLines && v.hasValue) {
        if (f.layout.chartW >= 600) {
            const fontVa = fontOf(style.sans, 11, 500);
            const colorVa = style.violetA[alphaIdx(0.9)];
            const yT = a.pToY(v.vaTop);
            const yB = a.pToY(v.vaBottom);
            const up = yT <= yB;
            const tyT = valueLabel(ctx, st, style, st.texts.valueTop, fontVa, colorVa, up ? yT - 8 : yT + 9, mainH, yT, 8);
            const tyB = valueLabel(ctx, st, style, st.texts.valueBottom, fontVa, colorVa, up ? yB - 8 : yB + 9, mainH, yB, 8);
            if (!Number.isNaN(pocLeftY)) {
                const tyP = labelY(up ? pocLeftY - 8 : pocLeftY + 9, mainH, pocLeftY);
                let x = 8;
                if (!Number.isNaN(tyT) && Math.abs(tyP - tyT) < 12)
                    x = Math.max(x, 8 + textWidth(st, ctx, st.texts.valueTop, fontVa) + 10);
                if (!Number.isNaN(tyB) && Math.abs(tyP - tyB) < 12)
                    x = Math.max(x, 8 + textWidth(st, ctx, st.texts.valueBottom, fontVa) + 10);
                valueLabel(ctx, st, style, st.texts.mostTraded, fontOf(style.sans, 11, 700), style.violet, up ? pocLeftY - 8 : pocLeftY + 9, mainH, pocLeftY, x);
            }
        }
    }
}
const LEGEND_SAFE_Y = 72;
function valueLabel(ctx: CanvasRenderingContext2D, st: XrayPaintState, style: XrayStyle, text: string, font: string, color: string, y: number, mainH: number, lineY: number, x: number): number {
    if (!text)
        return NaN;
    const ty = labelY(y, mainH, lineY);
    if (Number.isNaN(ty))
        return NaN;
    const w = textWidth(st, ctx, text, font);
    ctx.fillStyle = style.bgA[alphaIdx(0.78)];
    ctx.beginPath();
    ctx.roundRect(x - 4, ty - 8, w + 8, 16, 5);
    ctx.fill();
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, ty);
    return ty;
}
export function labelY(y: number, mainH: number, lineY: number): number {
    if (y > LEGEND_SAFE_Y && y <= mainH - 6)
        return y;
    const other = y < lineY ? lineY + 9 : lineY - 8;
    return other > LEGEND_SAFE_Y && other <= mainH - 6 ? other : NaN;
}
export function xrayPaintVolume(a: CoreCandleArgs, st: XrayPaintState, now: number): boolean {
    const p = st.painted;
    if (!p.ok || !st.model || !st.layers.deltaStrips)
        return false;
    const v = st.view;
    if (v.first > v.last)
        return false;
    const model = st.model;
    const f = a.frame;
    const { volY, volH, chartW } = f.layout;
    if (!(volH >= 30))
        return false;
    const ctx = a.ctx;
    const style = xrayStyleFor(a.palette, a.bull, a.bear);
    const ease = introEase(st, now);
    ctx.beginPath();
    ctx.rect(0, volY, chartW, volH);
    ctx.clip();
    const dH = Math.round(volH * 0.55);
    const mid = volY + 2 + dH / 2;
    const cy0 = volY + dH + 4;
    const cH = volY + volH - 3 - cy0;
    const end = f.S + f.N;
    let dmax = 0;
    for (let abs = f.S; abs < end; abs++) {
        const mi = p.miOfAbs[abs];
        if (mi < 0)
            continue;
        const ad = Math.abs(model.candles[mi].delta);
        if (ad > dmax)
            dmax = ad;
    }
    if (!(dmax > 0))
        dmax = 1;
    ctx.strokeStyle = style.textA[alphaIdx(0.09)];
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(chartW, mid);
    ctx.stroke();
    const w = Math.max(1, Math.min(34, f.spacing * 0.42));
    const showTx = f.spacing > 50 && dH >= 34;
    const font = fontOf(style.mono, 10, 500);
    for (let abs = f.S; abs < end; abs++) {
        const mi = p.miOfAbs[abs];
        if (mi < 0)
            continue;
        const c = model.candles[mi];
        const cx = xOfAbs(f, abs);
        const hh = (Math.abs(c.delta) / dmax) * (dH / 2 - (showTx ? 10 : 3)) * ease;
        const pos = c.delta >= 0;
        ctx.fillStyle = (pos ? style.bullA : style.bearA)[alphaIdx(0.85)];
        ctx.beginPath();
        if (pos)
            ctx.roundRect(cx - w / 2, mid - hh, w, hh, RAD_T);
        else
            ctx.roundRect(cx - w / 2, mid, w, hh, RAD_B);
        ctx.fill();
        if (showTx) {
            ctx.font = font;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = style.textSec;
            ctx.fillText(deltaLabel(c, st.locale), cx, pos ? mid - hh - 6 : mid + hh + 6);
        }
    }
    if (cH >= 10) {
        const cmx = Math.max(0, v.cvdMax);
        const cmn = Math.min(0, v.cvdMin);
        const span = cmx - cmn || 1;
        const scale = (cH - 6) / span;
        const y0 = cy0 + cmx * scale + 3;
        ctx.beginPath();
        let started = false;
        let lastX = 0;
        let lastY = 0;
        let firstX = 0;
        for (let abs = f.S; abs < end; abs++) {
            const mi = p.miOfAbs[abs];
            if (mi < v.first || mi > v.last)
                continue;
            const x = xOfAbs(f, abs);
            const y = y0 - v.cvd[mi - v.first] * scale;
            if (!started) {
                ctx.moveTo(x, y);
                firstX = x;
                started = true;
            }
            else
                ctx.lineTo(x, y);
            lastX = x;
            lastY = y;
        }
        if (started) {
            ctx.strokeStyle = style.violet;
            ctx.lineWidth = 2;
            ctx.lineJoin = 'round';
            ctx.stroke();
            ctx.lineTo(lastX, y0);
            ctx.lineTo(firstX, y0);
            ctx.closePath();
            const g = st.grad;
            const key = cy0 * 1000 + cH;
            if (g.cvdKey !== key || !g.cvd) {
                g.cvdKey = key;
                g.cvd = ctx.createLinearGradient(0, cy0, 0, cy0 + cH);
                g.cvd.addColorStop(0, style.violetA[alphaIdx(0.3)]);
                g.cvd.addColorStop(1, style.violetA[alphaIdx(0.02)]);
            }
            ctx.fillStyle = g.cvd;
            ctx.fill();
            ctx.fillStyle = style.labelBg;
            ctx.beginPath();
            ctx.arc(lastX, lastY, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = style.violet;
            ctx.beginPath();
            ctx.arc(lastX, lastY, 3.4, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.font = fontOf(style.sans, 9, 500);
    ctx.fillStyle = style.textMuted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    const xR = rightEdge(f) - 4;
    if (st.texts.delta)
        ctx.fillText(st.texts.delta, xR, volY + 11);
    if (st.texts.cumulative && cH >= 10)
        ctx.fillText(st.texts.cumulative, xR, cy0 + 10);
    return true;
}
export interface XrayHit {
    mi: number;
    abs: number;
    li: number;
}
export function xrayHitAt(st: XrayPaintState, f: ChartFrame, yToP: (y: number) => number, abs: number, py: number, out: XrayHit): boolean {
    const p = st.painted;
    const model = st.model;
    out.mi = -1;
    out.abs = abs;
    out.li = -1;
    if (!p.ok || !model || abs < f.S || abs >= f.S + f.N || abs >= p.miOfAbs.length)
        return false;
    const mi = p.miOfAbs[abs];
    if (mi < 0)
        return false;
    out.mi = mi;
    if (py < 0 || py > f.layout.mainH)
        return true;
    const price = yToP(py);
    const c = model.candles[mi];
    const lv = c.levels;
    let lo = 0;
    let hi = lv.length - 1;
    while (lo <= hi) {
        const m = (lo + hi) >> 1;
        if (price < lv[m].p)
            hi = m - 1;
        else if (price >= lv[m].p + c.bin)
            lo = m + 1;
        else {
            out.li = m;
            break;
        }
    }
    return true;
}
