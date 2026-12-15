import { LOG_PRICE_FLOOR } from './logPriceScale';
export interface FrameYScale {
    pToY: (p: number) => number;
    yToP: (y: number) => number;
    log: boolean;
}
export interface VerticalPanDrag {
    po0: number;
    priceRange?: number;
    scale0?: (Pick<FrameYScale, 'yToP'> & Partial<Pick<FrameYScale, 'log'>>) | null;
    cy0?: number;
}
export const LOG_PAN_FLOOR = 0.02;
export function verticalPanOffset(drag: VerticalPanDrag, dy: number, mainH: number): number {
    const legacy = (): number => drag.po0 + dy * ((drag.priceRange || 1) / mainH);
    const sc = drag.scale0;
    if (!sc)
        return legacy();
    const y0 = Math.max(0, Math.min(mainH, drag.cy0 ?? mainH / 2));
    if (sc.log) {
        const exact = logPanShift(sc.yToP, y0, dy, mainH);
        if (exact !== null)
            return drag.po0 + exact;
    }
    let shift = sc.yToP(y0) - sc.yToP(y0 + dy);
    if (sc.log) {
        const minP0 = Math.min(sc.yToP(0), sc.yToP(mainH));
        if (Number.isFinite(minP0) && minP0 > 0)
            shift = Math.max(shift, -minP0 * (1 - LOG_PAN_FLOOR));
    }
    return Number.isFinite(shift) ? drag.po0 + shift : legacy();
}
export function logPanShift(yToP0: (y: number) => number, y0: number, dy: number, mainH: number): number | null {
    if (dy === 0)
        return 0;
    const top = yToP0(0), bot = yToP0(mainH);
    const m = Math.min(top, bot), M = Math.max(top, bot);
    const P = yToP0(y0);
    if (!(mainH > 0) || !(m > 0) || !(M > m) || !Number.isFinite(M) || !(P > 0) || !Number.isFinite(P))
        return null;
    const invert = top < bot;
    const yT = y0 + dy;
    const yyT = invert ? mainH - yT : yT;
    const L = (x: number): number => Math.log10(Math.max(x, LOG_PRICE_FLOOR));
    const lP = L(P);
    const yyAt = (s: number): number => {
        const lMin = L(m + s), lMax = L(M + s);
        return mainH - ((lP - lMin) / (lMax - lMin)) * mainH;
    };
    const sLo = -m * (1 - LOG_PAN_FLOOR);
    const sTop = logPanTopShift(m, M, P, sLo);
    const yyTop = yyAt(sTop);
    if (!Number.isFinite(yyTop))
        return null;
    if (yyT <= yyTop)
        return sTop;
    let lo = sTop;
    let hi = Math.max(sTop, 0);
    let step = M - m;
    let yyHi = yyAt(hi);
    for (let i = 0; i < 200 && !(yyHi >= yyT); i++) {
        lo = hi;
        hi = hi + step;
        step *= 2;
        yyHi = yyAt(hi);
    }
    if (!(yyHi >= yyT))
        return null;
    for (let i = 0; i < 200; i++) {
        const mid = lo + (hi - lo) / 2;
        if (!(mid > lo && mid < hi))
            break;
        if (yyAt(mid) < yyT)
            lo = mid;
        else
            hi = mid;
    }
    const s = Math.abs(yyAt(lo) - yyT) <= Math.abs(yyAt(hi) - yyT) ? lo : hi;
    return Number.isFinite(s) ? s : null;
}
function logPanTopShift(m: number, M: number, P: number, sLo: number): number {
    const r = M - m;
    const xLo = m + sLo;
    const xHi = P - r;
    if (!(xHi > xLo))
        return sLo;
    const h = (x: number): number => Math.log(P / x) * r / (x + r) - Math.log1p(r / x);
    if (!(h(xLo) > 0))
        return sLo;
    let lo = xLo, hi = xHi;
    for (let i = 0; i < 200; i++) {
        const mid = lo + (hi - lo) / 2;
        if (!(mid > lo && mid < hi))
            break;
        if (h(mid) > 0)
            lo = mid;
        else
            hi = mid;
    }
    return lo - m;
}
export interface ScreenPriceSegment {
    y1: number;
    y2: number;
    aPrice: number;
    bPrice: number;
}
export function screenSegmentPriceAt(seg: ScreenPriceSegment, tFrac: number, scale: Pick<FrameYScale, 'yToP' | 'log'> | null | undefined): number {
    if (scale && scale.log)
        return scale.yToP(seg.y1 + tFrac * (seg.y2 - seg.y1));
    return seg.aPrice + tFrac * (seg.bPrice - seg.aPrice);
}
