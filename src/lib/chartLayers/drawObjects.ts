import { SANDBOX_DRAW_COLOR_RE, SANDBOX_MAX_DRAW_OBJECTS, type DrawObjectWire, type DrawSize, type DrawLineStyle, } from '@tp/types';
import type { ChartPalette } from '@/lib/chartTheme';
import { timeToFracX } from '@/lib/chartXGeometry';
import { colors, cssVars } from '@/lib/designTokens';
import type { ChartFrameLayout, ChartSubScale, LayerCtx } from './types';
export const DRAW_CULL_MARGIN_PX = 256;
export const DRAW_LOD_TEXT_SPACING = 3;
export const DRAW_LOD_DOT_SPACING = 1.5;
export const DRAW_HIT_TOL_SHAPE = 6;
export const DRAW_HIT_TOL_STROKE = 4;
export const DRAW_GRID_CELL = 6;
export const DRAW_TEXT_RIGHT_GAP = 2;
const GAP_PX = 3;
const LABEL_PAD_X = 3;
const LABEL_PAD_Y = 2;
const MONO = 'monospace';
const FONT_PX: Record<DrawSize, number> = { xs: 9, sm: 10, md: 11, lg: 12 };
const FONT: Record<DrawSize, string> = {
    xs: `600 9px ${MONO}`, sm: `600 10px ${MONO}`, md: `600 11px ${MONO}`, lg: `600 12px ${MONO}`,
};
const MARK_PX: Record<DrawSize, number> = { xs: 6, sm: 9, md: 12, lg: 16 };
function drawTextSize(o: DrawObjectWire): DrawSize {
    return o.k === 'label' || o.k === 'arrow' || o.k === 'shape' ? o.size : 'sm';
}
export function drawCullMarginFor(maxTextW: number): number {
    const w = Number.isFinite(maxTextW) && maxTextW > 0 ? maxTextW : 0;
    const m = Math.ceil(w + 2 * LABEL_PAD_X + MARK_PX.lg / 2 + GAP_PX);
    return m > DRAW_CULL_MARGIN_PX ? m : DRAW_CULL_MARGIN_PX;
}
const NO_DASH: number[] = [];
const DASHES: Record<DrawLineStyle, ReadonlyArray<number[]>> = {
    solid: [NO_DASH, NO_DASH, NO_DASH, NO_DASH],
    dashed: [[6, 4], [10, 6], [14, 8], [18, 10]],
    dotted: [[1, 3], [2, 4], [3, 5], [4, 6]],
};
export const DRAW_KIND_BIT = { arrow: 1, label: 2, line: 4, box: 8, zone: 16, shape: 32, hline: 64 } as const;
export function drawKindBit(o: DrawObjectWire): number {
    if (o.k === 'box' && (o.zone === 'bull' || o.zone === 'bear'))
        return DRAW_KIND_BIT.zone;
    return DRAW_KIND_BIT[o.k] ?? 0;
}
export function drawHiddenMask(kinds: ReadonlyArray<string> | null | undefined): number {
    if (!kinds || kinds.length === 0)
        return 0;
    let m = 0;
    for (let i = 0; i < kinds.length; i++) {
        const b = (DRAW_KIND_BIT as Record<string, number>)[kinds[i]];
        if (b)
            m |= b;
    }
    return m;
}
export interface DrawObjectIndex {
    readonly objects: ReadonlyArray<DrawObjectWire>;
    readonly minT: Float64Array;
    readonly maxT: Float64Array;
    readonly count: number;
    readonly kindBit: Uint8Array;
    readonly hasText: boolean;
}
export function buildDrawObjectIndex(objects: ReadonlyArray<DrawObjectWire>): DrawObjectIndex {
    const count = Math.min(objects.length, SANDBOX_MAX_DRAW_OBJECTS);
    const list = objects.length > count ? objects.slice(objects.length - count) : objects;
    const minT = new Float64Array(count);
    const maxT = new Float64Array(count);
    const kindBit = new Uint8Array(count);
    let hasText = false;
    for (let i = 0; i < count; i++) {
        const o = list[i];
        kindBit[i] = drawKindBit(o);
        if (o.text)
            hasText = true;
        let lo = o.t;
        let hi = o.t;
        if ((o.k === 'line' || o.k === 'box') && o.t2 !== undefined) {
            if (o.t2 < lo)
                lo = o.t2;
            if (o.t2 > hi)
                hi = o.t2;
        }
        if (o.k === 'hline' && o.ext === 'both')
            lo = -Infinity;
        if ((o.k === 'line' || o.k === 'box' || o.k === 'hline') && o.ext !== undefined)
            hi = Infinity;
        minT[i] = lo;
        maxT[i] = hi;
    }
    return { objects: list, minT, maxT, count, kindBit, hasText };
}
export function resolveDrawColor(c: string | undefined, palette: ChartPalette, fallback: string): string {
    if (!c)
        return fallback;
    switch (c) {
        case 'bull': return palette.candleBull;
        case 'bear': return palette.candleBear;
        case 'accent': return palette.accentBlue;
        case 'violet': return colors.violet;
        case 'warn': return palette.accentYellow;
        case 'neutral': return palette.textSec;
        case 'muted': return palette.textMuted;
    }
    return SANDBOX_DRAW_COLOR_RE.test(c) ? c : fallback;
}
export function inkOnDrawBg(bg: string, palette: ChartPalette): string {
    return SANDBOX_DRAW_COLOR_RE.test(bg) ? palette.inkOnBright : palette.onAccentInk;
}
function defaultColor(o: DrawObjectWire, palette: ChartPalette, fallback: string): string {
    if (o.k === 'arrow')
        return o.dir === 'up' ? palette.candleBull : palette.candleBear;
    if (o.k === 'box' && o.zone)
        return o.zone === 'bull' ? palette.candleBull : palette.candleBear;
    return fallback;
}
export function drawObjectColor(o: DrawObjectWire, palette: ChartPalette, fallback: string): string {
    return resolveDrawColor(o.color, palette, defaultColor(o, palette, fallback));
}
export function snapStroke(v: number, width: number): number {
    return (width & 1) === 1 ? Math.round(v) + 0.5 : Math.round(v);
}
export function candleIndexAt(candles: ReadonlyArray<{
    time: number;
}>, t: number): number {
    let lo = 0;
    let hi = candles.length - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const mt = candles[mid].time;
        if (mt === t)
            return mid;
        if (mt < t)
            lo = mid + 1;
        else
            hi = mid - 1;
    }
    return -1;
}
const CLAMP_Y = 1e6;
const clampY = (y: number): number => (y > CLAMP_Y ? CLAMP_Y : y < -CLAMP_Y ? -CLAMP_Y : y);
export const DRAW_TARGET_OVERLAY = 0;
export const DRAW_TARGET_COLUMN = 1;
export const DRAW_TARGET_PANE = 2;
export const DRAW_RIGHT_LOOKBACK = 50;
export const DRAW_COLUMN_PAD = 4;
export interface DrawTarget {
    mode: number;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    xEdgeL: number;
    xEdgeR: number;
    pMin: number;
    pMax: number;
    xBase: number;
    xOff: number;
    xK: number;
    lodSpacing: number;
}
export function createDrawTarget(): DrawTarget {
    return {
        mode: DRAW_TARGET_OVERLAY, x0: 0, x1: 0, y0: 0, y1: 0, xEdgeL: 0, xEdgeR: 0,
        pMin: 0, pMax: 1, xBase: 0, xOff: 0, xK: 0, lodSpacing: 0,
    };
}
export function rightStripWidthOf(layout: ChartFrameLayout): number {
    const w = layout.rightStrip?.w;
    return typeof w === 'number' && w > 0 && Number.isFinite(w) ? w : 0;
}
export function setOverlayDrawTarget(tg: DrawTarget, layout: ChartFrameLayout): DrawTarget {
    const xr = layout.chartW - rightStripWidthOf(layout);
    tg.mode = DRAW_TARGET_OVERLAY;
    tg.x0 = 0;
    tg.x1 = xr;
    tg.y0 = 0;
    tg.y1 = layout.mainH;
    tg.xEdgeL = 0;
    tg.xEdgeR = xr;
    tg.pMin = 0;
    tg.pMax = 1;
    return tg;
}
export function setColumnDrawTarget(tg: DrawTarget, layout: ChartFrameLayout, colX0: number, colX1: number): DrawTarget {
    tg.mode = DRAW_TARGET_COLUMN;
    tg.x0 = colX0;
    tg.x1 = colX1;
    tg.y0 = 0;
    tg.y1 = layout.mainH;
    tg.xEdgeL = colX0 + DRAW_COLUMN_PAD;
    tg.xEdgeR = colX1 - DRAW_COLUMN_PAD;
    tg.pMin = 0;
    tg.pMax = 1;
    return tg;
}
export function setPaneDrawTarget(tg: DrawTarget, layout: ChartFrameLayout, sub: ChartSubScale): DrawTarget {
    tg.mode = DRAW_TARGET_PANE;
    tg.x0 = 0;
    tg.x1 = layout.chartW;
    tg.y0 = sub.y;
    tg.y1 = sub.y + sub.h;
    tg.xEdgeL = 0;
    tg.xEdgeR = layout.chartW;
    tg.pMin = sub.min;
    tg.pMax = sub.max;
    return tg;
}
export function copyDrawTarget(dst: DrawTarget, src: DrawTarget): DrawTarget {
    dst.mode = src.mode;
    dst.x0 = src.x0;
    dst.x1 = src.x1;
    dst.y0 = src.y0;
    dst.y1 = src.y1;
    dst.xEdgeL = src.xEdgeL;
    dst.xEdgeR = src.xEdgeR;
    dst.pMin = src.pMin;
    dst.pMax = src.pMax;
    dst.xBase = src.xBase;
    dst.xOff = src.xOff;
    dst.xK = src.xK;
    dst.lodSpacing = src.lodSpacing;
    return dst;
}
function targetY(tg: DrawTarget, pToY: (p: number) => number, p: number): number {
    if (tg.mode !== DRAW_TARGET_PANE)
        return pToY(p);
    const range = tg.pMax - tg.pMin;
    const h = tg.y1 - tg.y0;
    if (!(range > 0) || !Number.isFinite(range))
        return tg.y0 + h / 2;
    return tg.y1 - ((p - tg.pMin) / range) * h;
}
function resolveTimeAxisX(tg: DrawTarget, lc: LayerCtx): void {
    const f = lc.frame;
    const nView = f.eAdj - f.sFloat;
    tg.xBase = 0;
    tg.xK = nView > 0 ? f.layout.candleAreaW / nView : 0;
    tg.xOff = 0.5 - f.sFloat;
    tg.lodSpacing = f.spacing;
}
const DEFAULT_TG = createDrawTarget();
function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let u = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
    if (u < 0)
        u = 0;
    else if (u > 1)
        u = 1;
    const qx = x1 + u * dx - px;
    const qy = y1 + u * dy - py;
    return Math.sqrt(qx * qx + qy * qy);
}
export interface DrawGeo {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    xs: number;
    ys: number;
    x3: number;
    y3: number;
    hasExt: boolean;
    r: number;
    tx: number;
    ty: number;
    align: number;
    base: number;
    hd: number;
    hl: number;
    hex: number;
    hey: number;
    heux: number;
    heuy: number;
    hsx: number;
    hsy: number;
    hsux: number;
    hsuy: number;
}
export function createDrawGeo(): DrawGeo {
    return {
        x1: 0, y1: 0, x2: 0, y2: 0, xs: 0, ys: 0, x3: 0, y3: 0, hasExt: false, r: 0, tx: 0, ty: 0, align: 0, base: 0,
        hd: 0, hl: 0, hex: 0, hey: 0, heux: 0, heuy: 0, hsx: 0, hsy: 0, hsux: 0, hsuy: 0,
    };
}
export const DRAW_HEAD_END = 1;
export const DRAW_HEAD_START = 2;
export function drawLineHeadMode(o: DrawObjectWire): number {
    if (o.k !== 'line')
        return 0;
    const h = (o as {
        head?: unknown;
    }).head;
    return h === 'end' ? DRAW_HEAD_END : h === 'both' ? DRAW_HEAD_END | DRAW_HEAD_START : 0;
}
export function drawHeadLength(width: number): number {
    return 6 + 2 * width;
}
function headMin(t: number, ua: number, up: number, L: number): number {
    const c = t - ua * L - Math.abs(up) * (L / 2);
    return c < t ? c : t;
}
function headMax(t: number, ua: number, up: number, L: number): number {
    const c = t - ua * L + Math.abs(up) * (L / 2);
    return c > t ? c : t;
}
const HEAD_EDGE_PAD = 1;
function headFits(tx: number, ty: number, ux: number, uy: number, L: number, tg: DrawTarget): boolean {
    return headMin(tx, ux, uy, L) >= tg.x0 + HEAD_EDGE_PAD
        && headMax(tx, ux, uy, L) <= tg.x1 - HEAD_EDGE_PAD + 1e-9
        && headMin(ty, uy, ux, L) >= tg.y0 + HEAD_EDGE_PAD
        && headMax(ty, uy, ux, L) <= tg.y1 - HEAD_EDGE_PAD + 1e-9;
}
function computeLineHeads(o: DrawObjectWire, mode: number, g: DrawGeo, tg: DrawTarget): void {
    g.hd = 0;
    if (mode === 0 || o.k !== 'line')
        return;
    const L = drawHeadLength(o.width);
    g.hl = L;
    const hasExtSpec = o.ext !== undefined;
    let ax = g.x1, ay = g.y1, bx = g.x2, by = g.y2;
    if (hasExtSpec && g.x2 < g.x1) {
        ax = g.x2;
        ay = g.y2;
        bx = g.x1;
        by = g.y1;
    }
    let endOnSegment = false;
    if ((mode & DRAW_HEAD_END) !== 0) {
        let fx = ax, fy = ay, tx = bx, ty = by;
        let ok = true;
        if (hasExtSpec) {
            if (g.hasExt) {
                fx = g.xs;
                fy = g.ys;
                tx = g.x3;
                ty = g.y3;
            }
            else
                ok = false;
        }
        if (ok) {
            const dx = tx - fx;
            const dy = ty - fy;
            let d = Math.sqrt(dx * dx + dy * dy);
            if (d > 0) {
                const ux = dx / d;
                const uy = dy / d;
                if (o.ext === 'right' && ux > 0) {
                    let back = 0;
                    const needR = headMax(tx, ux, uy, L) - (tg.x1 - HEAD_EDGE_PAD);
                    if (needR > 0)
                        back = needR / ux;
                    if (uy < 0) {
                        const needT = (tg.y0 + HEAD_EDGE_PAD) - headMin(ty, uy, ux, L);
                        if (needT > 0 && needT / -uy > back)
                            back = needT / -uy;
                    }
                    else if (uy > 0) {
                        const needB = headMax(ty, uy, ux, L) - (tg.y1 - HEAD_EDGE_PAD);
                        if (needB > 0 && needB / uy > back)
                            back = needB / uy;
                    }
                    if (back > 0) {
                        if (back >= d)
                            d = 0;
                        else {
                            tx -= back * ux;
                            ty -= back * uy;
                            d -= back;
                        }
                    }
                }
                if (d > 0 && d >= L && headFits(tx, ty, ux, uy, L, tg)) {
                    g.hd |= DRAW_HEAD_END;
                    g.hex = tx;
                    g.hey = ty;
                    g.heux = ux;
                    g.heuy = uy;
                    endOnSegment = !hasExtSpec;
                }
            }
        }
    }
    if ((mode & DRAW_HEAD_START) !== 0) {
        const dx = ax - bx;
        const dy = ay - by;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 0 && d >= (endOnSegment ? 2 * L : L) && headFits(ax, ay, dx / d, dy / d, L, tg)) {
            g.hd |= DRAW_HEAD_START;
            g.hsx = ax;
            g.hsy = ay;
            g.hsux = dx / d;
            g.hsuy = dy / d;
        }
    }
}
function extEndTime(o: DrawObjectWire, tfMs: number): number {
    if ((o.k === 'line' || o.k === 'box') && typeof o.ext === 'number') {
        const t2 = o.t2 ?? o.t;
        return (t2 > o.t ? t2 : o.t) + o.ext * tfMs;
    }
    if (o.k === 'hline' && typeof o.ext === 'number')
        return o.t + o.ext * tfMs;
    return NaN;
}
function projectCore(o: DrawObjectWire, x: number, xB: number, xE: number, ci: number, lc: LayerCtx, g: DrawGeo, lod: number, tg: DrawTarget): boolean {
    const pToY = lc.scales.pToY;
    const frame = lc.frame;
    const edgeR = tg.xEdgeR;
    const down = tg.mode !== DRAW_TARGET_PANE && frame.invertScale ? -1 : 1;
    g.hasExt = false;
    g.hd = 0;
    if (!Number.isFinite(x))
        return false;
    switch (o.k) {
        case 'arrow': {
            let price = o.p;
            let gap = 0;
            if (price === undefined) {
                if (ci < 0)
                    return false;
                const c = frame.candles[ci];
                price = o.dir === 'up' ? c.low : c.high;
                gap = GAP_PX;
            }
            const y = targetY(tg, pToY, price);
            if (!Number.isFinite(y))
                return false;
            const h = lod >= 2 ? 3 : MARK_PX[o.size];
            const dir = o.dir === 'up' ? down : -down;
            const tip = y + dir * gap;
            g.x1 = x;
            g.y1 = tip;
            g.x2 = x;
            g.y2 = tip + dir * h;
            g.r = h;
            g.tx = x;
            g.ty = g.y2 + dir * 2;
            g.align = 1;
            g.base = dir > 0 ? 0 : 2;
            return true;
        }
        case 'label': {
            const y = targetY(tg, pToY, o.p);
            if (!Number.isFinite(y))
                return false;
            g.x1 = x;
            g.y1 = y;
            g.x2 = x;
            g.y2 = y;
            g.r = 0;
            switch (o.pos) {
                case 'above':
                    g.tx = x;
                    g.ty = y - 4;
                    g.align = 1;
                    g.base = 2;
                    break;
                case 'below':
                    g.tx = x;
                    g.ty = y + 4;
                    g.align = 1;
                    g.base = 0;
                    break;
                case 'left':
                    g.tx = x - 4;
                    g.ty = y;
                    g.align = 2;
                    g.base = 1;
                    break;
                case 'right':
                    g.tx = x + 4;
                    g.ty = y;
                    g.align = 0;
                    g.base = 1;
                    break;
                default:
                    g.tx = x;
                    g.ty = y;
                    g.align = 1;
                    g.base = 1;
            }
            return true;
        }
        case 'line': {
            const y1 = targetY(tg, pToY, o.p);
            const y2 = targetY(tg, pToY, o.p2);
            const x2 = Number.isFinite(xB) ? xB : x;
            if (!Number.isFinite(y1) || !Number.isFinite(y2))
                return false;
            g.x1 = x;
            g.y1 = clampY(y1);
            g.x2 = x2;
            g.y2 = clampY(y2);
            g.r = 0;
            if (o.ext !== undefined) {
                const rightIsB = x2 >= x;
                const xr = rightIsB ? x2 : x;
                const yr = rightIsB ? g.y2 : g.y1;
                const xl = rightIsB ? x : x2;
                const yl = rightIsB ? g.y1 : g.y2;
                const xe = o.ext === 'right' ? edgeR : xE;
                if (Number.isFinite(xe) && xe > xr) {
                    g.hasExt = true;
                    g.xs = xr;
                    g.ys = yr;
                    g.x3 = xe;
                    g.y3 = xr === xl ? g.y2 : clampY(yr + ((xe - xr) * (yr - yl)) / (xr - xl));
                }
            }
            g.tx = x2 + 4;
            g.ty = g.y2 - 3;
            g.align = 0;
            g.base = 2;
            computeLineHeads(o, drawLineHeadMode(o), g, tg);
            if ((g.hd & DRAW_HEAD_END) !== 0 && o.ext === undefined)
                g.tx += g.hl;
            return true;
        }
        case 'box': {
            let xr = Number.isFinite(xB) ? xB : x;
            if (o.ext !== undefined) {
                const xe = o.ext === 'right' ? edgeR : xE;
                if (Number.isFinite(xe) && xe > xr)
                    xr = xe;
            }
            const yt = targetY(tg, pToY, o.top);
            const yb = targetY(tg, pToY, o.bottom);
            if (!Number.isFinite(yt) || !Number.isFinite(yb))
                return false;
            let xl = x < xr ? x : xr;
            const xR = x < xr ? xr : x;
            if (tg.mode === DRAW_TARGET_COLUMN && xl < tg.xEdgeL)
                xl = tg.xEdgeL < xR ? tg.xEdgeL : xR;
            const top = clampY(yt < yb ? yt : yb);
            const bot = clampY(yt < yb ? yb : yt);
            g.x1 = Math.floor(xl);
            g.y1 = Math.floor(top);
            g.x2 = g.x1 + Math.max(1, Math.ceil(xR - g.x1));
            g.y2 = g.y1 + Math.max(1, Math.ceil(bot - g.y1));
            g.r = 0;
            g.tx = g.x1 + 3;
            g.ty = g.y1 + 2;
            g.align = 0;
            g.base = 0;
            return true;
        }
        case 'shape': {
            let price = o.p;
            let gap = 0;
            let side = 0;
            if (price === undefined) {
                if (ci < 0)
                    return false;
                const c = frame.candles[ci];
                if (o.type === 'triangleUp') {
                    price = c.low;
                    side = down;
                }
                else if (o.type === 'triangleDown') {
                    price = c.high;
                    side = -down;
                }
                else
                    price = c.close;
                gap = GAP_PX;
            }
            const y0 = targetY(tg, pToY, price);
            if (!Number.isFinite(y0))
                return false;
            const r = lod >= 2 ? 1 : MARK_PX[o.size] / 2;
            const y = y0 + side * (gap + r);
            g.x1 = x;
            g.y1 = y;
            g.x2 = x;
            g.y2 = y;
            g.r = r;
            g.tx = x + r + 3;
            g.ty = y;
            g.align = 0;
            g.base = 1;
            return true;
        }
        case 'hline': {
            const y = targetY(tg, pToY, o.p);
            if (!Number.isFinite(y))
                return false;
            const xa = o.ext === 'both' || (tg.mode === DRAW_TARGET_COLUMN && x < tg.xEdgeL) ? tg.xEdgeL : x;
            const xb = o.ext === 'both' || o.ext === 'right' ? edgeR : xE;
            if (!Number.isFinite(xb))
                return false;
            g.x1 = xa;
            g.y1 = clampY(y);
            g.x2 = xa > xb ? xa : xb;
            g.y2 = g.y1;
            g.r = 0;
            g.tx = (g.x2 < edgeR ? g.x2 : edgeR) - 4;
            g.ty = g.y1 - 3;
            g.align = 2;
            g.base = 2;
            return true;
        }
    }
    return false;
}
export function projectDrawObject(o: DrawObjectWire, lc: LayerCtx, g: DrawGeo, lod: number, target?: DrawTarget): boolean {
    const timeToX = lc.scales.timeToX;
    const tfMs = lc.frame.tfMs > 0 ? lc.frame.tfMs : 60000;
    const t2 = (o.k === 'line' || o.k === 'box') && o.t2 !== undefined ? o.t2 : NaN;
    const te = extEndTime(o, tfMs);
    const tg = target && target.mode !== DRAW_TARGET_COLUMN ? target : setOverlayDrawTarget(DEFAULT_TG, lc.frame.layout);
    return projectCore(o, timeToX(o.t), Number.isFinite(t2) ? timeToX(t2) : NaN, Number.isFinite(te) ? timeToX(te) : NaN, candleIndexAt(lc.frame.candles, o.t), lc, g, lod, tg);
}
export interface DrawTextWrap {
    readonly l1: string;
    readonly l2: string;
    readonly l3: string;
    readonly n: 2 | 3;
    readonly w: number;
}
const NO_WRAP: DrawTextWrap = Object.freeze({ l1: '', l2: '', l3: '', n: 2 as const, w: 0 });
const WRAP_LEAD_SEP = /^[·|/:%\-–—]/;
export class DrawTextMeasurer {
    private readonly byFont = new Map<string, Map<string, number>>();
    private readonly wraps = new Map<string, Map<number, Map<string, DrawTextWrap>>>();
    static readonly MAX_PER_FONT = 4096;
    width(ctx: CanvasRenderingContext2D, font: string, text: string): number {
        let m = this.byFont.get(font);
        if (!m) {
            m = new Map();
            this.byFont.set(font, m);
        }
        const hit = m.get(text);
        if (hit !== undefined)
            return hit;
        if (m.size >= DrawTextMeasurer.MAX_PER_FONT)
            m.clear();
        ctx.font = font;
        const w = ctx.measureText(text).width;
        const v = Number.isFinite(w) ? w : text.length * 6;
        m.set(text, v);
        return v;
    }
    size(): number {
        let n = 0;
        for (const m of this.byFont.values())
            n += m.size;
        return n;
    }
    wrap2(ctx: CanvasRenderingContext2D, font: string, text: string, maxW: number): DrawTextWrap | null {
        const mw = Math.floor(maxW);
        let byW = this.wraps.get(font);
        if (!byW) {
            byW = new Map();
            this.wraps.set(font, byW);
        }
        let m = byW.get(mw);
        if (!m) {
            m = new Map();
            byW.set(mw, m);
        }
        const hit = m.get(text);
        if (hit !== undefined)
            return hit === NO_WRAP ? null : hit;
        if (m.size >= DrawTextMeasurer.MAX_PER_FONT)
            m.clear();
        let best: DrawTextWrap = NO_WRAP;
        if (this.width(ctx, font, text) > mw) {
            let bestW = Infinity;
            for (let i = text.indexOf(' '); i > 0; i = text.indexOf(' ', i + 1)) {
                const l1 = text.slice(0, i).trimEnd();
                const l2 = text.slice(i + 1).trimStart();
                if (l1 === '' || l2 === '' || WRAP_LEAD_SEP.test(l2))
                    continue;
                const w1 = this.width(ctx, font, l1);
                if (w1 > mw)
                    break;
                const w2 = this.width(ctx, font, l2);
                const w = w1 > w2 ? w1 : w2;
                if (w < bestW) {
                    bestW = w;
                    best = { l1, l2, l3: '', n: 2, w };
                }
            }
            if (bestW > mw) {
                for (let i = text.indexOf(' '); i > 0; i = text.indexOf(' ', i + 1)) {
                    const l1 = text.slice(0, i).trimEnd();
                    if (l1 === '')
                        continue;
                    const w1 = this.width(ctx, font, l1);
                    if (w1 > mw)
                        break;
                    const rest = text.slice(i + 1);
                    for (let k = rest.indexOf(' '); k > 0; k = rest.indexOf(' ', k + 1)) {
                        const l2 = rest.slice(0, k).trim();
                        const l3 = rest.slice(k + 1).trimStart();
                        if (l2 === '' || l3 === '' || WRAP_LEAD_SEP.test(l2) || WRAP_LEAD_SEP.test(l3))
                            continue;
                        const w2 = this.width(ctx, font, l2);
                        if (w2 > mw)
                            break;
                        const w3 = this.width(ctx, font, l3);
                        const w = Math.max(w1, w2, w3);
                        if (w < bestW) {
                            bestW = w;
                            best = { l1, l2, l3, n: 3, w };
                        }
                    }
                }
            }
        }
        m.set(text, best);
        return best === NO_WRAP ? null : best;
    }
}
export interface DrawFrameState {
    grid: Uint8Array;
    cols: number;
    rows: number;
    allRows: number;
    measurer: DrawTextMeasurer;
}
export function createDrawFrameState(): DrawFrameState {
    return { grid: new Uint8Array(0), cols: 0, rows: 0, allRows: 0, measurer: new DrawTextMeasurer() };
}
export function beginDrawFrame(fs: DrawFrameState, lc: LayerCtx): void {
    const { chartW, mainH, H } = lc.frame.layout;
    fs.cols = Math.max(1, Math.ceil(chartW / DRAW_GRID_CELL));
    fs.rows = Math.max(1, Math.ceil(mainH / DRAW_GRID_CELL));
    const hAll = Number.isFinite(H) && H > mainH ? H : mainH;
    fs.allRows = Math.max(fs.rows, Math.ceil(hAll / DRAW_GRID_CELL));
    const need = fs.cols * fs.allRows;
    if (fs.grid.length < need)
        fs.grid = new Uint8Array(need);
    else
        fs.grid.fill(0, 0, need);
}
export function reserveTextRect(fs: DrawFrameState, x: number, y: number, w: number, h: number, rLo = 0, rHi: number = fs.rows): boolean {
    const hiRow = rHi < fs.allRows ? rHi : fs.allRows;
    const c0 = Math.floor(x / DRAW_GRID_CELL);
    const r0 = Math.floor(y / DRAW_GRID_CELL);
    const c1 = Math.floor((x + w - 0.01) / DRAW_GRID_CELL);
    const r1 = Math.floor((y + h - 0.01) / DRAW_GRID_CELL);
    if (c1 < 0 || r1 < rLo || c0 >= fs.cols || r0 >= hiRow)
        return false;
    const ca = c0 < 0 ? 0 : c0;
    const ra = r0 < rLo ? rLo : r0;
    const cb = c1 >= fs.cols ? fs.cols - 1 : c1;
    const rb = r1 >= hiRow ? hiRow - 1 : r1;
    for (let r = ra; r <= rb; r++) {
        const row = r * fs.cols;
        for (let c = ca; c <= cb; c++)
            if (fs.grid[row + c] !== 0)
                return false;
    }
    for (let r = ra; r <= rb; r++) {
        const row = r * fs.cols;
        for (let c = ca; c <= cb; c++)
            fs.grid[row + c] = 1;
    }
    return true;
}
export interface DrawInstanceState {
    vis: Int32Array;
    visCount: number;
    geoOk: Uint8Array;
    anchor: Float32Array;
    anchorMode: Uint8Array;
    textRect: Float32Array;
    textDrawn: Uint8Array;
    lod: number;
    maxTextW: number;
    textW: {
        index: DrawObjectIndex | null;
        palette: ChartPalette | null;
    };
    fracA: Float64Array;
    fracB: Float64Array;
    fracE: Float64Array;
    candleIdx: Int32Array;
    color: string[];
    prep: {
        index: DrawObjectIndex | null;
        candles: ReadonlyArray<unknown> | null;
        len: number;
        lastT: number;
        tfMs: number;
        palette: ChartPalette | null;
        fallback: string;
        stamp: number;
    };
    tg: DrawTarget;
    colIn: Uint8Array;
    col: {
        stamp: number;
        mask: number;
        index: DrawObjectIndex | null;
        fracRef: number;
        uMin: number;
        uMax: number;
        any: boolean;
    };
}
export function createDrawInstanceState(capacity: number = SANDBOX_MAX_DRAW_OBJECTS): DrawInstanceState {
    return {
        vis: new Int32Array(capacity),
        visCount: 0,
        geoOk: new Uint8Array(capacity),
        anchor: new Float32Array(capacity * 2),
        anchorMode: new Uint8Array(capacity),
        textRect: new Float32Array(capacity * 4),
        textDrawn: new Uint8Array(capacity),
        lod: 0,
        maxTextW: 0,
        textW: { index: null, palette: null },
        fracA: new Float64Array(capacity),
        fracB: new Float64Array(capacity),
        fracE: new Float64Array(capacity),
        candleIdx: new Int32Array(capacity),
        color: new Array<string>(capacity).fill(''),
        prep: { index: null, candles: null, len: -1, lastT: NaN, tfMs: 0, palette: null, fallback: '', stamp: 0 },
        tg: createDrawTarget(),
        colIn: new Uint8Array(capacity),
        col: { stamp: -1, mask: -1, index: null, fracRef: NaN, uMin: 0, uMax: 1, any: false },
    };
}
export function prepareDrawInstance(index: DrawObjectIndex, lc: LayerCtx, st: DrawInstanceState, fallbackColor: string): void {
    const pr = st.prep;
    const candles = lc.frame.candles;
    const len = candles.length;
    const lastT = len > 0 ? candles[len - 1].time : NaN;
    const tfMs = lc.frame.tfMs > 0 ? lc.frame.tfMs : 60000;
    const count = index.count < st.fracA.length ? index.count : st.fracA.length;
    const geoStale = pr.index !== index || pr.candles !== candles || pr.len !== len
        || !(pr.lastT === lastT || (Number.isNaN(pr.lastT) && Number.isNaN(lastT))) || pr.tfMs !== tfMs;
    if (geoStale) {
        const data = candles as unknown as Array<{
            time: number;
        }>;
        for (let i = 0; i < count; i++) {
            const o = index.objects[i];
            st.fracA[i] = timeToFracX(o.t, data);
            const t2 = (o.k === 'line' || o.k === 'box') && o.t2 !== undefined ? o.t2 : NaN;
            st.fracB[i] = Number.isFinite(t2) ? timeToFracX(t2, data) : NaN;
            const te = extEndTime(o, tfMs);
            st.fracE[i] = Number.isFinite(te) ? timeToFracX(te, data) : NaN;
            st.candleIdx[i] = (o.k === 'arrow' || o.k === 'shape') && o.p === undefined ? candleIndexAt(candles, o.t) : -1;
        }
        pr.candles = candles;
        pr.len = len;
        pr.lastT = lastT;
        pr.tfMs = tfMs;
    }
    if (geoStale || pr.index !== index)
        pr.stamp++;
    if (geoStale || pr.index !== index || pr.palette !== lc.palette || pr.fallback !== fallbackColor) {
        for (let i = 0; i < count; i++)
            st.color[i] = drawObjectColor(index.objects[i], lc.palette, fallbackColor);
        pr.palette = lc.palette;
        pr.fallback = fallbackColor;
    }
    pr.index = index;
}
function projectCached(index: DrawObjectIndex, i: number, lc: LayerCtx, st: DrawInstanceState, g: DrawGeo, lod: number): boolean {
    const tg = st.tg;
    const k = tg.xK;
    const off = tg.xOff;
    const b = tg.xBase;
    const fb = st.fracB[i];
    const fe = st.fracE[i];
    return projectCore(index.objects[i], b + (st.fracA[i] + off) * k, Number.isNaN(fb) ? NaN : b + (fb + off) * k, Number.isNaN(fe) ? NaN : b + (fe + off) * k, st.candleIdx[i], lc, g, lod, tg);
}
export function prepareDrawColumn(index: DrawObjectIndex, st: DrawInstanceState, hiddenMask = 0): void {
    const c = st.col;
    if (c.stamp === st.prep.stamp && c.index === index && c.mask === hiddenMask)
        return;
    c.stamp = st.prep.stamp;
    c.index = index;
    c.mask = hiddenMask;
    const cap = st.fracA.length;
    const count = index.count < cap ? index.count : cap;
    const kb = index.kindBit;
    let ref = -Infinity;
    for (let i = 0; i < count; i++) {
        if ((kb[i] & hiddenMask) !== 0)
            continue;
        const fa = st.fracA[i];
        if (Number.isFinite(fa) && fa > ref)
            ref = fa;
        const fb = st.fracB[i];
        if (Number.isFinite(fb) && fb > ref)
            ref = fb;
    }
    c.fracRef = ref;
    c.any = false;
    if (!Number.isFinite(ref)) {
        st.colIn.fill(0, 0, count);
        c.uMin = -1;
        c.uMax = 0;
        return;
    }
    let uLo = Infinity;
    let uHi = -Infinity;
    for (let i = 0; i < count; i++) {
        st.colIn[i] = 0;
        if ((kb[i] & hiddenMask) !== 0)
            continue;
        const fa = st.fracA[i];
        if (!Number.isFinite(fa))
            continue;
        const o = index.objects[i];
        const uA = fa - ref;
        const fb = st.fracB[i];
        const uB = Number.isFinite(fb) ? fb - ref : uA;
        const fe = st.fracE[i];
        let uFin = uA > uB ? uA : uB;
        if (Number.isFinite(fe) && fe - ref > uFin)
            uFin = fe - ref;
        const ext = (o as {
            ext?: unknown;
        }).ext;
        const extRight = (o.k === 'line' || o.k === 'box' || o.k === 'hline') && (ext === 'right' || ext === 'both');
        if (!extRight && uFin < -DRAW_RIGHT_LOOKBACK)
            continue;
        st.colIn[i] = 1;
        c.any = true;
        if (!(o.k === 'hline' && ext === 'both')) {
            const uS = uA < uB ? uA : uB;
            if (uS < uLo)
                uLo = uS;
        }
        if (uFin > uHi)
            uHi = uFin;
    }
    const uMin = Number.isFinite(uLo) ? (uLo > -DRAW_RIGHT_LOOKBACK ? uLo : -DRAW_RIGHT_LOOKBACK) : -1;
    let uMax = Number.isFinite(uHi) ? uHi : 0;
    if (uMax < uMin + 1)
        uMax = uMin + 1;
    c.uMin = uMin;
    c.uMax = uMax;
}
function resolveColumnX(tg: DrawTarget, st: DrawInstanceState): void {
    const c = st.col;
    const inner = (tg.x1 - tg.x0) - 2 * DRAW_COLUMN_PAD;
    const span = c.uMax - c.uMin;
    const k = inner > 0 && span > 0 ? inner / span : 0;
    tg.xBase = tg.x0 + DRAW_COLUMN_PAD;
    tg.xK = k;
    tg.xOff = -(c.fracRef + c.uMin);
    tg.lodSpacing = k;
}
export function drawLodFor(spacing: number): number {
    if (!(spacing >= DRAW_LOD_DOT_SPACING))
        return 2;
    if (spacing < DRAW_LOD_TEXT_SPACING)
        return 1;
    return 0;
}
export function updateDrawMaxTextW(ctx: CanvasRenderingContext2D, index: DrawObjectIndex, lc: LayerCtx, st: DrawInstanceState, measurer: DrawTextMeasurer): number {
    const k = st.textW;
    if (k.index === index && k.palette === lc.palette)
        return st.maxTextW;
    let max = 0;
    if (index.hasText) {
        const objs = index.objects;
        for (let i = 0; i < index.count; i++) {
            const o = objs[i];
            if (!o.text)
                continue;
            const w = measurer.width(ctx, FONT[drawTextSize(o)], o.text);
            if (w > max)
                max = w;
        }
    }
    st.maxTextW = max;
    k.index = index;
    k.palette = lc.palette;
    return max;
}
export function cullDrawObjects(index: DrawObjectIndex, lc: LayerCtx, st: DrawInstanceState, hiddenMask = 0, margin: number = DRAW_CULL_MARGIN_PX): number {
    const chartW = lc.frame.layout.chartW;
    const a = lc.scales.xToTime(-margin);
    const b = lc.scales.xToTime(chartW + margin);
    const tL = Math.min(a, b);
    const tR = Math.max(a, b);
    const cap = st.vis.length;
    let n = 0;
    const { minT, maxT, kindBit } = index;
    const count = index.count < cap ? index.count : cap;
    const all = !Number.isFinite(tL) || !Number.isFinite(tR);
    for (let i = 0; i < count; i++) {
        if ((kindBit[i] & hiddenMask) !== 0)
            continue;
        if (all || (minT[i] <= tR && maxT[i] >= tL))
            st.vis[n++] = i;
    }
    st.visCount = n;
    return n;
}
export function cullDrawColumn(index: DrawObjectIndex, st: DrawInstanceState, hiddenMask = 0): number {
    const cap = st.vis.length;
    const count = index.count < cap ? index.count : cap;
    let n = 0;
    if (st.col.index === index && st.col.any) {
        const kb = index.kindBit;
        for (let i = 0; i < count; i++) {
            if (st.colIn[i] === 1 && (kb[i] & hiddenMask) === 0)
                st.vis[n++] = i;
        }
    }
    st.visCount = n;
    return n;
}
const GEO = createDrawGeo();
const FALLBACK_MEASURER = new DrawTextMeasurer();
function fillTriangle(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();
}
function paintArrow(ctx: CanvasRenderingContext2D, g: DrawGeo, lod: number): void {
    if (lod >= 2) {
        ctx.fillRect(Math.round(g.x1) - 1, Math.round(g.y1) - 1, 3, 3);
        return;
    }
    const h = g.r;
    const dir = g.y2 >= g.y1 ? 1 : -1;
    const headH = Math.max(3, h * 0.55);
    const halfW = Math.max(2, h * 0.45);
    const x = Math.round(g.x1) + 0.5;
    fillTriangle(ctx, x, g.y1, x - halfW, g.y1 + dir * headH, x + halfW, g.y1 + dir * headH);
    const stemW = Math.max(1, Math.round(h * 0.22));
    const stemTop = g.y1 + dir * headH;
    const stemLen = h - headH;
    if (stemLen > 0) {
        const sx = Math.round(g.x1 - stemW / 2 + 0.5);
        const sy = dir > 0 ? Math.floor(stemTop) : Math.floor(stemTop - stemLen);
        ctx.fillRect(sx, sy, stemW, Math.ceil(stemLen));
    }
}
function paintShape(ctx: CanvasRenderingContext2D, type: string, g: DrawGeo, lod: number): void {
    const x = g.x1;
    const y = g.y1;
    if (lod >= 2) {
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
        return;
    }
    const r = g.r;
    switch (type) {
        case 'circle':
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
            return;
        case 'square':
            ctx.fillRect(Math.floor(x - r), Math.floor(y - r), Math.ceil(r * 2), Math.ceil(r * 2));
            return;
        case 'diamond':
            ctx.beginPath();
            ctx.moveTo(x, y - r);
            ctx.lineTo(x + r, y);
            ctx.lineTo(x, y + r);
            ctx.lineTo(x - r, y);
            ctx.closePath();
            ctx.fill();
            return;
        case 'triangleUp':
            fillTriangle(ctx, x, y - r, x + r, y + r, x - r, y + r);
            return;
        case 'triangleDown':
            fillTriangle(ctx, x, y + r, x + r, y - r, x - r, y - r);
            return;
        case 'cross': {
            const w = Math.max(1, Math.round(r / 2.5));
            ctx.fillRect(Math.round(x - w / 2), Math.floor(y - r), w, Math.ceil(r * 2));
            ctx.fillRect(Math.floor(x - r), Math.round(y - w / 2), Math.ceil(r * 2), w);
            return;
        }
        case 'flag': {
            const px = Math.round(x) + 0.5;
            ctx.fillRect(Math.round(x), Math.floor(y - r * 2), 1, Math.ceil(r * 2));
            fillTriangle(ctx, px, y - r * 2, px + r * 1.4, y - r * 1.5, px, y - r);
            return;
        }
    }
}
function fillHead(ctx: CanvasRenderingContext2D, tx: number, ty: number, ux: number, uy: number, L: number): void {
    const bx = tx - ux * L;
    const by = ty - uy * L;
    const hx = -uy * (L / 2);
    const hy = ux * (L / 2);
    fillTriangle(ctx, tx, ty, bx + hx, by + hy, bx - hx, by - hy);
}
function paintLineWithHeads(ctx: CanvasRenderingContext2D, g: DrawGeo, w: number, color: string): void {
    const L = g.hl;
    const hasEnd = (g.hd & DRAW_HEAD_END) !== 0;
    const hasStart = (g.hd & DRAW_HEAD_START) !== 0;
    const horiz = g.y1 === g.y2;
    const vert = g.x1 === g.x2;
    let x1 = vert ? snapStroke(g.x1, w) : g.x1;
    let x2 = vert ? snapStroke(g.x2, w) : g.x2;
    let y1 = horiz ? snapStroke(g.y1, w) : g.y1;
    let y2 = horiz ? snapStroke(g.y2, w) : g.y2;
    let sx = g.hsx;
    let sy = g.hsy;
    if (hasStart) {
        if (g.hsx === g.x1 && g.hsy === g.y1) {
            sx = x1;
            sy = y1;
            x1 -= g.hsux * L;
            y1 -= g.hsuy * L;
        }
        else {
            sx = x2;
            sy = y2;
            x2 -= g.hsux * L;
            y2 -= g.hsuy * L;
        }
    }
    const endOnSeg = hasEnd && !g.hasExt;
    let ex = g.hex;
    let ey = g.hey;
    if (endOnSeg) {
        ex = x2;
        ey = y2;
        x2 -= g.heux * L;
        y2 -= g.heuy * L;
    }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    if (g.hasExt) {
        const extHoriz = g.y3 === g.ys;
        const fromB = g.xs === g.x2 && g.ys === g.y2;
        const xs = fromB ? (vert ? snapStroke(g.x2, w) : g.x2) : (vert ? snapStroke(g.x1, w) : g.x1);
        const ys = extHoriz ? snapStroke(g.ys, w) : g.ys;
        let x3 = g.x3;
        let y3 = extHoriz ? ys : g.y3;
        if (hasEnd) {
            ex = g.hex;
            ey = extHoriz ? ys : g.hey;
            x3 = ex - g.heux * L;
            y3 = ey - g.heuy * L;
        }
        ctx.moveTo(xs, ys);
        ctx.lineTo(x3, y3);
    }
    ctx.stroke();
    ctx.fillStyle = color;
    if (hasEnd)
        fillHead(ctx, ex, ey, g.heux, g.heuy, L);
    if (hasStart)
        fillHead(ctx, sx, sy, g.hsux, g.hsuy, L);
}
function hitHead(px: number, py: number, tx: number, ty: number, ux: number, uy: number, L: number, tol: number): boolean {
    const dx = px - tx;
    const dy = py - ty;
    const along = -(dx * ux + dy * uy);
    if (along < -tol || along > L + tol)
        return false;
    const across = Math.abs(dx * -uy + dy * ux);
    const half = along <= 0 ? 0 : along >= L ? L / 2 : along / 2;
    return across <= half + tol;
}
function strokePath2(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}
function paintGeometry(ctx: CanvasRenderingContext2D, o: DrawObjectWire, g: DrawGeo, color: string, lc: LayerCtx, lod: number): void {
    const palette = lc.palette;
    switch (o.k) {
        case 'arrow':
            ctx.fillStyle = color;
            paintArrow(ctx, g, lod);
            return;
        case 'shape':
            ctx.fillStyle = color;
            paintShape(ctx, o.type, g, lod);
            return;
        case 'label':
            return;
        case 'line': {
            const w = o.width;
            ctx.strokeStyle = color;
            ctx.lineWidth = w;
            ctx.setLineDash(DASHES[o.style][w - 1]);
            if (g.hd !== 0) {
                paintLineWithHeads(ctx, g, w, color);
                ctx.setLineDash(NO_DASH);
                return;
            }
            const horiz = g.y1 === g.y2;
            const vert = g.x1 === g.x2;
            const x1 = vert ? snapStroke(g.x1, w) : g.x1;
            const x2 = vert ? snapStroke(g.x2, w) : g.x2;
            const y1 = horiz ? snapStroke(g.y1, w) : g.y1;
            const y2 = horiz ? snapStroke(g.y2, w) : g.y2;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            if (g.hasExt) {
                if (g.xs === g.x2 && g.ys === g.y2)
                    ctx.lineTo(g.x3, g.y3 === g.y2 ? y2 : g.y3);
                else {
                    const ys = horiz ? y1 : g.ys;
                    ctx.moveTo(g.xs, ys);
                    ctx.lineTo(g.x3, g.y3 === g.ys ? ys : g.y3);
                }
            }
            ctx.stroke();
            ctx.setLineDash(NO_DASH);
            return;
        }
        case 'box': {
            const fill = resolveDrawColor(o.fill, palette, color);
            const w = g.x2 - g.x1;
            const h = g.y2 - g.y1;
            ctx.globalAlpha = o.opacity;
            ctx.fillStyle = fill;
            ctx.fillRect(g.x1, g.y1, w, h);
            ctx.globalAlpha = 0.85;
            ctx.strokeStyle = color;
            ctx.lineWidth = 1;
            ctx.strokeRect(g.x1 + 0.5, g.y1 + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
            ctx.globalAlpha = 1;
            return;
        }
        case 'hline': {
            const w = o.width;
            ctx.strokeStyle = color;
            ctx.lineWidth = w;
            ctx.setLineDash(DASHES[o.style][w - 1]);
            const y = snapStroke(g.y1, w);
            strokePath2(ctx, g.x1, y, g.x2, y);
            ctx.setLineDash(NO_DASH);
            return;
        }
    }
}
const ALIGN: ReadonlyArray<CanvasTextAlign> = ['left', 'center', 'right'];
const BASE: ReadonlyArray<CanvasTextBaseline> = ['top', 'middle', 'bottom'];
function textBox(tx: number, ty: number, align: number, base: number, w: number, h: number, out: Float32Array, o4: number): void {
    const x = align === 0 ? tx : align === 1 ? tx - w / 2 : tx - w;
    const y = base === 0 ? ty : base === 1 ? ty - h / 2 : ty - h;
    out[o4] = x;
    out[o4 + 1] = y;
    out[o4 + 2] = w;
    out[o4 + 3] = h;
}
export function paintDrawObjects(ctx: CanvasRenderingContext2D, lc: LayerCtx, index: DrawObjectIndex, st: DrawInstanceState, fs: DrawFrameState, fallbackColor: string, hiddenMask = 0): number {
    const painted = paintDrawObjectGeometry(ctx, lc, index, st, fallbackColor, hiddenMask, fs.measurer);
    paintDrawObjectTexts(ctx, lc, index, st, fs);
    return painted;
}
export function paintDrawObjectGeometry(ctx: CanvasRenderingContext2D, lc: LayerCtx, index: DrawObjectIndex, st: DrawInstanceState, fallbackColor: string, hiddenMask = 0, measurer: DrawTextMeasurer = FALLBACK_MEASURER, target?: DrawTarget): number {
    const tg = st.tg;
    if (target)
        copyDrawTarget(tg, target);
    else
        setOverlayDrawTarget(tg, lc.frame.layout);
    const maxTextW = updateDrawMaxTextW(ctx, index, lc, st, measurer);
    let n: number;
    if (tg.mode === DRAW_TARGET_COLUMN) {
        prepareDrawInstance(index, lc, st, fallbackColor);
        prepareDrawColumn(index, st, hiddenMask);
        resolveColumnX(tg, st);
        n = cullDrawColumn(index, st, hiddenMask);
    }
    else {
        resolveTimeAxisX(tg, lc);
        n = cullDrawObjects(index, lc, st, hiddenMask, drawCullMarginFor(maxTextW));
    }
    const lod = drawLodFor(tg.lodSpacing);
    st.lod = lod;
    if (n === 0)
        return 0;
    if (tg.mode !== DRAW_TARGET_COLUMN)
        prepareDrawInstance(index, lc, st, fallbackColor);
    const objs = index.objects;
    const g = GEO;
    let painted = 0;
    for (let j = 0; j < n; j++) {
        const oi = st.vis[j];
        const o = objs[oi];
        st.textDrawn[j] = 0;
        if (!projectCached(index, oi, lc, st, g, lod)) {
            st.geoOk[j] = 0;
            continue;
        }
        st.geoOk[j] = 1;
        st.anchor[j * 2] = g.tx;
        st.anchor[j * 2 + 1] = g.ty;
        st.anchorMode[j] = g.align | (g.base << 2);
        paintGeometry(ctx, o, g, st.color[oi], lc, lod);
        painted++;
    }
    return painted;
}
export function paintDrawObjectTexts(ctx: CanvasRenderingContext2D, lc: LayerCtx, index: DrawObjectIndex, st: DrawInstanceState, fs: DrawFrameState): void {
    const n = Math.min(st.visCount, index.count);
    if (n === 0 || st.prep.index !== index)
        return;
    const lod = st.lod;
    const palette = lc.palette;
    const objs = index.objects;
    const tg = st.tg;
    const edgeR = tg.x1;
    const isCol = tg.mode === DRAW_TARGET_COLUMN;
    const rLo = tg.y0 > 0 ? Math.floor(tg.y0 / DRAW_GRID_CELL) : 0;
    const rHi = tg.mode === DRAW_TARGET_PANE ? Math.ceil(tg.y1 / DRAW_GRID_CELL) : fs.rows;
    ctx.lineJoin = 'round';
    for (let j = n - 1; j >= 0; j--) {
        if (st.geoOk[j] === 0)
            continue;
        const oi = st.vis[j];
        const o = objs[oi];
        const text = o.text;
        if (!text)
            continue;
        const isMark = o.k === 'arrow' || o.k === 'shape';
        if (isMark && lod >= 1)
            continue;
        const size = drawTextSize(o);
        const font = FONT[size];
        const fh = FONT_PX[size] + 2;
        let tw = fs.measurer.width(ctx, font, text);
        const mode = st.anchorMode[j];
        const align = mode & 3;
        const base = (mode >> 2) & 3;
        const tx = st.anchor[j * 2];
        const ty = st.anchor[j * 2 + 1];
        const hasBg = o.k === 'label' && o.bg !== undefined;
        const padX = hasBg ? LABEL_PAD_X : 1;
        const padY = hasBg ? LABEL_PAD_Y : 0;
        const o4 = j * 4;
        let wrap: DrawTextWrap | null = null;
        if (isCol) {
            const inner = tg.x1 - tg.x0 - DRAW_TEXT_RIGHT_GAP * 2 - padX * 2;
            if (tw > inner) {
                wrap = fs.measurer.wrap2(ctx, font, text, inner);
                if (wrap)
                    tw = wrap.w;
            }
        }
        textBox(tx, ty, align, base, tw + padX * 2, (wrap ? fh * wrap.n : fh) + padY * 2, st.textRect, o4);
        const limR = edgeR - DRAW_TEXT_RIGHT_GAP;
        if ((isCol || tx < edgeR) && st.textRect[o4] + st.textRect[o4 + 2] > limR) {
            const nx = limR - st.textRect[o4 + 2];
            st.textRect[o4] = nx > tg.x0 ? nx : tg.x0;
        }
        if (isCol) {
            const limL = tg.x0 + DRAW_TEXT_RIGHT_GAP;
            if (st.textRect[o4] < limL)
                st.textRect[o4] = limL;
        }
        if (tg.mode === DRAW_TARGET_PANE && ty >= tg.y0 - 6 && ty <= tg.y1 + 6) {
            const limB = tg.y1 - DRAW_TEXT_RIGHT_GAP - st.textRect[o4 + 3];
            if (st.textRect[o4 + 1] > limB)
                st.textRect[o4 + 1] = limB;
            const limT = tg.y0 + DRAW_TEXT_RIGHT_GAP;
            if (st.textRect[o4 + 1] < limT)
                st.textRect[o4 + 1] = limT;
        }
        const bx = st.textRect[o4];
        const by = st.textRect[o4 + 1];
        const bw = st.textRect[o4 + 2];
        const bh = st.textRect[o4 + 3];
        const color = st.color[oi];
        if (!reserveTextRect(fs, bx, by, bw, bh, rLo, rHi)) {
            if (o.k === 'label') {
                ctx.fillStyle = color;
                ctx.fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 3, 3);
            }
            continue;
        }
        st.textDrawn[j] = 1;
        ctx.font = font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const cx = bx + padX;
        const cy = by + bh / 2;
        if (hasBg) {
            const bg = resolveDrawColor((o as {
                bg?: string;
            }).bg, palette, color);
            ctx.globalAlpha = 0.92;
            ctx.fillStyle = bg;
            ctx.fillRect(Math.floor(bx), Math.floor(by), Math.ceil(bw), Math.ceil(bh));
            ctx.globalAlpha = 1;
            ctx.fillStyle = inkOnDrawBg((o as {
                bg?: string;
            }).bg as string, palette);
            if (wrap) {
                const y0 = cy - ((wrap.n - 1) * fh) / 2;
                ctx.fillText(wrap.l1, cx, y0);
                ctx.fillText(wrap.l2, cx, y0 + fh);
                if (wrap.n === 3)
                    ctx.fillText(wrap.l3, cx, y0 + fh * 2);
            }
            else
                ctx.fillText(text, cx, cy);
        }
        else {
            ctx.strokeStyle = palette.bg;
            ctx.lineWidth = 3;
            if (wrap) {
                const y0 = cy - ((wrap.n - 1) * fh) / 2;
                ctx.strokeText(wrap.l1, cx, y0);
                ctx.strokeText(wrap.l2, cx, y0 + fh);
                if (wrap.n === 3)
                    ctx.strokeText(wrap.l3, cx, y0 + fh * 2);
                ctx.fillStyle = color;
                ctx.fillText(wrap.l1, cx, y0);
                ctx.fillText(wrap.l2, cx, y0 + fh);
                if (wrap.n === 3)
                    ctx.fillText(wrap.l3, cx, y0 + fh * 2);
            }
            else {
                ctx.strokeText(text, cx, cy);
                ctx.fillStyle = color;
                ctx.fillText(text, cx, cy);
            }
        }
    }
}
export function hitTestDrawObjects(lc: LayerCtx, index: DrawObjectIndex, st: DrawInstanceState, px: number, py: number): number {
    const g = GEO;
    if (st.prep.index !== index)
        return -1;
    const n = Math.min(st.visCount, index.count);
    for (let j = n - 1; j >= 0; j--) {
        if (st.geoOk[j] === 0)
            continue;
        const oi = st.vis[j];
        const o = index.objects[oi];
        if (!o)
            continue;
        if (st.textDrawn[j] === 1) {
            const o4 = j * 4;
            const x = st.textRect[o4];
            const y = st.textRect[o4 + 1];
            if (px >= x - 2 && px <= x + st.textRect[o4 + 2] + 2 && py >= y - 2 && py <= y + st.textRect[o4 + 3] + 2)
                return oi;
        }
        if (!projectCached(index, oi, lc, st, g, st.lod))
            continue;
        const T = DRAW_HIT_TOL_SHAPE;
        const S = DRAW_HIT_TOL_STROKE;
        switch (o.k) {
            case 'arrow': {
                const ya = Math.min(g.y1, g.y2);
                const yb = Math.max(g.y1, g.y2);
                const half = Math.max(2, g.r * 0.45);
                if (px >= g.x1 - half - T && px <= g.x1 + half + T && py >= ya - T && py <= yb + T)
                    return oi;
                break;
            }
            case 'shape': {
                const dx = px - g.x1;
                const dy = py - g.y1;
                if (dx * dx + dy * dy <= (g.r + T) * (g.r + T))
                    return oi;
                break;
            }
            case 'label': {
                const dx = px - g.tx;
                const dy = py - g.ty;
                if (dx * dx + dy * dy <= T * T)
                    return oi;
                break;
            }
            case 'line': {
                const tol = S + o.width / 2;
                if (segDist(px, py, g.x1, g.y1, g.x2, g.y2) <= tol)
                    return oi;
                if (g.hasExt && segDist(px, py, g.xs, g.ys, g.x3, g.y3) <= tol)
                    return oi;
                if ((g.hd & DRAW_HEAD_END) !== 0 && hitHead(px, py, g.hex, g.hey, g.heux, g.heuy, g.hl, S))
                    return oi;
                if ((g.hd & DRAW_HEAD_START) !== 0 && hitHead(px, py, g.hsx, g.hsy, g.hsux, g.hsuy, g.hl, S))
                    return oi;
                break;
            }
            case 'box': {
                const inOuter = px >= g.x1 - S && px <= g.x2 + S && py >= g.y1 - S && py <= g.y2 + S;
                const inInner = px > g.x1 + S && px < g.x2 - S && py > g.y1 + S && py < g.y2 - S;
                if (inOuter && !inInner)
                    return oi;
                break;
            }
            case 'hline': {
                if (Math.abs(py - g.y1) <= S + o.width / 2 && px >= g.x1 - S && px <= g.x2 + S)
                    return oi;
                break;
            }
        }
    }
    return -1;
}
const EXT_ACC = { lo: Infinity, hi: -Infinity };
function extTake(v: number | undefined): void {
    if (typeof v === 'number' && Number.isFinite(v)) {
        if (v < EXT_ACC.lo)
            EXT_ACC.lo = v;
        if (v > EXT_ACC.hi)
            EXT_ACC.hi = v;
    }
}
export function drawObjectsExtent(index: DrawObjectIndex, tL: number, tR: number, hiddenMask: number, candles: ReadonlyArray<{
    time: number;
    high: number;
    low: number;
}>, out: {
    min: number;
    max: number;
}): boolean {
    const { minT, maxT, kindBit, objects } = index;
    const all = !Number.isFinite(tL) || !Number.isFinite(tR);
    EXT_ACC.lo = Infinity;
    EXT_ACC.hi = -Infinity;
    for (let i = 0; i < index.count; i++) {
        if ((kindBit[i] & hiddenMask) !== 0)
            continue;
        if (!all && !(minT[i] <= tR && maxT[i] >= tL))
            continue;
        const o = objects[i];
        switch (o.k) {
            case 'arrow':
            case 'shape': {
                if (o.p !== undefined) {
                    extTake(o.p);
                    break;
                }
                const ci = candleIndexAt(candles, o.t);
                if (ci >= 0) {
                    extTake(candles[ci].low);
                    extTake(candles[ci].high);
                }
                break;
            }
            case 'label':
            case 'hline':
                extTake(o.p);
                break;
            case 'line':
                extTake(o.p);
                extTake(o.p2);
                break;
            case 'box':
                extTake(o.top);
                extTake(o.bottom);
                break;
        }
    }
    const lo = EXT_ACC.lo;
    const hi = EXT_ACC.hi;
    if (!(hi >= lo))
        return false;
    if (lo < out.min)
        out.min = lo;
    if (hi > out.max)
        out.max = hi;
    return true;
}
export function drawObjectsBornAt(index: DrawObjectIndex, time: number, max = 3, hiddenMask = 0): DrawObjectWire[] {
    const out: DrawObjectWire[] = [];
    if (!index.hasText)
        return out;
    for (let i = index.count - 1; i >= 0 && out.length < max; i--) {
        const o = index.objects[i];
        if ((index.kindBit[i] & hiddenMask) !== 0)
            continue;
        if (o.born === time && o.text)
            out.push(o);
    }
    return out;
}
export function drawColorCss(c: string | undefined, fallbackCss: string): string {
    if (!c)
        return fallbackCss;
    switch (c) {
        case 'bull': return cssVars.green;
        case 'bear': return cssVars.red;
        case 'accent': return cssVars.blue;
        case 'violet': return colors.violet;
        case 'warn': return cssVars.amber;
        case 'neutral': return cssVars.textSec;
        case 'muted': return cssVars.textMuted;
    }
    return SANDBOX_DRAW_COLOR_RE.test(c) ? c : fallbackCss;
}
export function drawObjectColorCss(o: DrawObjectWire, fallbackCss: string): string {
    if (o.color)
        return drawColorCss(o.color, fallbackCss);
    if (o.k === 'arrow')
        return o.dir === 'up' ? cssVars.green : cssVars.red;
    if (o.k === 'box' && o.zone)
        return o.zone === 'bull' ? cssVars.green : cssVars.red;
    return fallbackCss;
}
export function drawObjectPrices(o: DrawObjectWire): number[] {
    switch (o.k) {
        case 'arrow':
        case 'shape': return o.p !== undefined ? [o.p] : [];
        case 'label':
        case 'hline': return [o.p];
        case 'line': return [o.p, o.p2];
        case 'box': return [o.top, o.bottom];
    }
    return [];
}
