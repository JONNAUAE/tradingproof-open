import { framePriceRange } from './logPriceScale';
import { PRICE_SCALE_MIN, PRICE_SCALE_MAX } from './chartTouch';
export const PAN_INTENT_PX = 10;
export const PAN_HORIZONTAL_RATIO = 2.5;
export const PAN_RELEASE_Y_PX = 24;
export type PanIntent = 'pending' | 'horizontal' | 'free';
export function touchPanIntent(dx: number, dy: number): PanIntent {
    if (!Number.isFinite(dx) || !Number.isFinite(dy))
        return 'pending';
    if (Math.hypot(dx, dy) < PAN_INTENT_PX)
        return 'pending';
    return Math.abs(dx) > PAN_HORIZONTAL_RATIO * Math.abs(dy) ? 'horizontal' : 'free';
}
export function shouldReleaseY(yDecision: number, y: number): boolean {
    const d = y - yDecision;
    return Number.isFinite(d) && Math.abs(d) > PAN_RELEASE_Y_PX;
}
export interface PriceRangeAbs {
    minP: number;
    maxP: number;
}
export interface PriceLock extends PriceRangeAbs {
    blend?: {
        t0: number;
        dur: number;
    };
    release?: {
        s: number;
        o: number;
        at: number;
    };
}
export const LOCK_BLEND_MS = 180;
export const RELEASE_MAX_MS = 120;
const finite = (...xs: number[]): boolean => xs.every(Number.isFinite);
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
export function priceLockFrame(lock: PriceLock, auto: PriceRangeAbs, s: number, o: number, now: number): {
    range: PriceRangeAbs;
    done: boolean;
} {
    if (!finite(lock.minP, lock.maxP) || !(lock.maxP > lock.minP))
        return { range: auto, done: true };
    if (lock.release) {
        const r = lock.release;
        if ((s === r.s && o === r.o) || !(now - r.at < RELEASE_MAX_MS))
            return { range: auto, done: true };
        return { range: { minP: lock.minP, maxP: lock.maxP }, done: false };
    }
    if (lock.blend) {
        const t = (now - lock.blend.t0) / Math.max(1, lock.blend.dur);
        if (!(t < 1))
            return { range: auto, done: true };
        const e = easeOutCubic(t);
        return { range: { minP: lock.minP + (auto.minP - lock.minP) * e, maxP: lock.maxP + (auto.maxP - lock.maxP) * e }, done: false };
    }
    return { range: { minP: lock.minP, maxP: lock.maxP }, done: false };
}
export function lockIsLog(logScale: boolean, minP: number): boolean {
    return !!logScale && minP > 0;
}
const toAxis = (p: number, log: boolean): number => (log ? Math.log10(p) : p);
const fromAxis = (u: number, log: boolean): number => (log ? Math.pow(10, u) : u);
export function lockAxisHeight(r: PriceRangeAbs, log: boolean): number {
    return toAxis(r.maxP, log) - toAxis(r.minP, log);
}
export function priceLockHeightBounds(i: {
    lo: number;
    hi: number;
    logScale: boolean;
}): {
    minH: number;
    maxH: number;
} | null {
    if (!finite(i.lo, i.hi))
        return null;
    const a = framePriceRange(i.lo, i.hi, PRICE_SCALE_MIN, 0, i.logScale);
    const b = framePriceRange(i.lo, i.hi, PRICE_SCALE_MAX, 0, i.logScale);
    const la = lockIsLog(i.logScale, a.minP);
    const lb = lockIsLog(i.logScale, b.minP);
    if (la !== lb)
        return null;
    const minH = lockAxisHeight(a, la);
    const maxH = lockAxisHeight(b, lb);
    if (!finite(minH, maxH) || !(minH > 0) || !(maxH >= minH))
        return null;
    return { minH, maxH };
}
export function lockPanZoom(i: {
    lock: PriceRangeAbs;
    log: boolean;
    invert: boolean;
    mainH: number;
    y0: number;
    y1: number;
    k?: number;
    bounds?: {
        minH: number;
        maxH: number;
    } | null;
}): PriceRangeAbs {
    const { lock, log, mainH } = i;
    const uMin = toAxis(lock.minP, log);
    const uMax = toAxis(lock.maxP, log);
    const H = uMax - uMin;
    if (!finite(uMin, uMax, H, mainH, i.y0, i.y1) || !(H > 0) || !(mainH > 0))
        return { minP: lock.minP, maxP: lock.maxP };
    const frac = (y: number): number => (i.invert ? mainH - y : y) / mainH;
    const ua = uMax - frac(i.y0) * H;
    const k = typeof i.k === 'number' && Number.isFinite(i.k) && i.k > 0 ? i.k : 1;
    let H1 = H / k;
    const b = i.bounds;
    if (b && finite(b.minH, b.maxH))
        H1 = Math.min(Math.max(b.maxH, H), Math.max(Math.min(b.minH, H), H1));
    const uMax1 = ua + frac(i.y1) * H1;
    const uMin1 = uMax1 - H1;
    const out = { minP: fromAxis(uMin1, log), maxP: fromAxis(uMax1, log) };
    return finite(out.minP, out.maxP) && out.maxP > out.minP ? out : { minP: lock.minP, maxP: lock.maxP };
}
const LOG_PAD_FACTOR = 0.5 + 0.08;
const LIN_PAD_FACTOR = 0.5 + 0.08;
export function priceLockToRelative(i: {
    minP: number;
    maxP: number;
    lo: number;
    hi: number;
    logScale: boolean;
}): {
    priceScale: number;
    priceOffset: number;
} | null {
    const { minP, maxP, lo, hi } = i;
    if (!finite(minP, maxP, lo, hi) || !(maxP > minP))
        return null;
    if (i.logScale && lo > 0 && hi >= lo) {
        const lLo = Math.log10(lo);
        const lHi = Math.log10(hi);
        const lRaw = lHi - lLo || Math.log10(1.01);
        const lMid = (lLo + lHi) / 2;
        const c = Math.pow(10, lMid);
        const D = (maxP - minP) / c;
        const h = Math.log10((D + Math.sqrt(D * D + 4)) / 2);
        const s = h / (lRaw * LOG_PAD_FACTOR);
        const o = minP - c * Math.pow(10, -h);
        if (finite(s, o) && s > 0) {
            const back = framePriceRange(lo, hi, s, o, true);
            if (Math.abs(back.minP - minP) <= 1e-6 * (maxP - minP) && Math.abs(back.maxP - maxP) <= 1e-6 * (maxP - minP))
                return { priceScale: s, priceOffset: o };
        }
        return null;
    }
    const rawRange = hi - lo || hi * 0.01 || 1;
    const midP = (lo + hi) / 2;
    const s = ((maxP - minP) / 2) / (rawRange * LIN_PAD_FACTOR);
    const o = (minP + maxP) / 2 - midP;
    return finite(s, o) && s > 0 ? { priceScale: s, priceOffset: o } : null;
}
export function clampReleaseScale(i: {
    priceScale: number;
    priceOffset: number;
    lo: number;
    hi: number;
    logScale: boolean;
    minP: number;
    maxP: number;
}): {
    priceScale: number;
    priceOffset: number;
    clamped: boolean;
} {
    const s = i.priceScale;
    if (s >= PRICE_SCALE_MIN && s <= PRICE_SCALE_MAX)
        return { priceScale: s, priceOffset: i.priceOffset, clamped: false };
    const sc = Math.max(PRICE_SCALE_MIN, Math.min(PRICE_SCALE_MAX, Number.isFinite(s) ? s : 1));
    const base = framePriceRange(i.lo, i.hi, sc, 0, i.logScale);
    const o = (i.minP + i.maxP) / 2 - (base.minP + base.maxP) / 2;
    return { priceScale: sc, priceOffset: Number.isFinite(o) ? o : i.priceOffset, clamped: true };
}
export const BACK_TO_AUTO_HEIGHT_TOL = 0.05;
export const BACK_TO_AUTO_SHIFT_TOL = 0.06;
export function lockBackToAuto(i: {
    start: PriceRangeAbs;
    end: PriceRangeAbs;
    log: boolean;
}): boolean {
    const log = i.log && i.start.minP > 0 && i.end.minP > 0;
    const h0 = lockAxisHeight(i.start, log);
    const h1 = lockAxisHeight(i.end, log);
    if (!finite(h0, h1) || !(h0 > 0) || !(h1 > 0))
        return false;
    if (Math.abs(Math.log(h1 / h0)) > Math.log(1 + BACK_TO_AUTO_HEIGHT_TOL))
        return false;
    const mid = (r: PriceRangeAbs): number => (toAxis(r.minP, log) + toAxis(r.maxP, log)) / 2;
    const shift = Math.abs(mid(i.end) - mid(i.start));
    return Number.isFinite(shift) && shift <= BACK_TO_AUTO_SHIFT_TOL * h0;
}
export const PINCH_PRICE_FROM_DEG = 60;
export const PINCH_PRICE_GAIN = 0.5;
export function pinchAxisScales(prev: {
    dx: number;
    dy: number;
}, cur: {
    dx: number;
    dy: number;
}): {
    kx: number;
    ky: number;
} {
    const d0 = Math.hypot(prev.dx, prev.dy);
    const d1 = Math.hypot(cur.dx, cur.dy);
    if (!finite(d0, d1) || !(d0 > 0) || !(d1 > 0))
        return { kx: 1, ky: 1 };
    const k = d1 / d0;
    const ax = Math.abs(prev.dx) / d0 + Math.abs(cur.dx) / d1;
    const ay = Math.abs(prev.dy) / d0 + Math.abs(cur.dy) / d1;
    const n = Math.hypot(ax, ay);
    const s2 = n > 0 ? (ay / n) * (ay / n) : 0;
    const from = Math.sin((PINCH_PRICE_FROM_DEG * Math.PI) / 180) ** 2;
    const w = Math.min(1, Math.max(0, (s2 - from) / (1 - from)));
    const kx = Math.pow(k, 1 - w);
    const ky = Math.pow(k, PINCH_PRICE_GAIN * w);
    return finite(kx, ky) && kx > 0 && ky > 0 ? { kx, ky } : { kx: 1, ky: 1 };
}
export const INERTIA_MAX_MS = 900;
export const INERTIA_TAU_MS = 260;
export const INERTIA_MIN_SPEED = 0.25;
export const INERTIA_MAX_SPEED = 5;
export const INERTIA_STOP_SPEED = 0.02;
export const INERTIA_SAMPLE_MS = 100;
export const INERTIA_IDLE_MS = 60;
export interface TouchSample {
    x: number;
    y: number;
    at: number;
}
export function pushTouchSample(samples: TouchSample[], s: TouchSample): TouchSample[] {
    samples.push(s);
    const cut = s.at - INERTIA_SAMPLE_MS * 2;
    let i = 0;
    while (i < samples.length - 2 && samples[i].at < cut)
        i++;
    if (i > 0)
        samples.splice(0, i);
    return samples;
}
export function releaseVelocity(samples: readonly TouchSample[], upAt: number): {
    vx: number;
    vy: number;
} | null {
    if (samples.length < 2)
        return null;
    const last = samples[samples.length - 1];
    if (!(upAt - last.at <= INERTIA_IDLE_MS))
        return null;
    let first = last;
    for (let i = samples.length - 2; i >= 0; i--) {
        if (last.at - samples[i].at > INERTIA_SAMPLE_MS)
            break;
        first = samples[i];
    }
    const dt = last.at - first.at;
    if (!(dt >= 8))
        return null;
    let vx = (last.x - first.x) / dt;
    let vy = (last.y - first.y) / dt;
    if (!finite(vx, vy))
        return null;
    const sp = Math.hypot(vx, vy);
    if (sp < INERTIA_MIN_SPEED)
        return null;
    if (sp > INERTIA_MAX_SPEED) {
        vx *= INERTIA_MAX_SPEED / sp;
        vy *= INERTIA_MAX_SPEED / sp;
    }
    return { vx, vy };
}
export function inertiaOffset(v: number, t: number): number {
    if (!Number.isFinite(v) || !Number.isFinite(t) || t <= 0)
        return 0;
    const tt = Math.min(t, INERTIA_MAX_MS);
    return v * INERTIA_TAU_MS * (1 - Math.exp(-tt / INERTIA_TAU_MS));
}
export function inertiaDone(vx: number, vy: number, t: number): boolean {
    if (!finite(vx, vy, t))
        return true;
    return t >= INERTIA_MAX_MS || Math.hypot(vx, vy) * Math.exp(-t / INERTIA_TAU_MS) < INERTIA_STOP_SPEED;
}
export function viewFarFromLive(viewEnd: number, total: number): boolean {
    return Number.isFinite(viewEnd) && total > 0 && viewEnd < total - 1;
}
