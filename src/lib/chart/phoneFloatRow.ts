export const PHONE_ROW_H = 40;
export const PHONE_ROW_LIFT = 4;
export const PHONE_ROW_RESERVE_PX = PHONE_ROW_LIFT + PHONE_ROW_H + 4;
export interface PriceRangePx {
    minP: number;
    maxP: number;
}
export function bottomPanePadPx(rowOn: boolean, volH: number, numSubs: number): number {
    return rowOn && (volH > 0 || numSubs > 0) ? PHONE_ROW_RESERVE_PX : 0;
}
export function reserveBottomPx(r: PriceRangePx, mainH: number, px: number, log: boolean, invert = false): PriceRangePx {
    if (!(px > 0) || !(mainH > px * 2) || !Number.isFinite(r.minP) || !Number.isFinite(r.maxP) || !(r.maxP > r.minP))
        return r;
    const k = px / (mainH - px);
    if (log && r.minP > 0) {
        const lMin = Math.log10(r.minP);
        const lMax = Math.log10(r.maxP);
        const span = (lMax - lMin) * k;
        const out = invert ? { minP: r.minP, maxP: Math.pow(10, lMax + span) } : { minP: Math.pow(10, lMin - span), maxP: r.maxP };
        if (Number.isFinite(out.minP) && Number.isFinite(out.maxP) && out.minP > 0 && out.maxP > out.minP)
            return out;
        return r;
    }
    const span = (r.maxP - r.minP) * k;
    return invert ? { minP: r.minP, maxP: r.maxP + span } : { minP: r.minP - span, maxP: r.maxP };
}
export function unreserveBottomPx(r: PriceRangePx, mainH: number, px: number, log: boolean, invert = false): PriceRangePx {
    if (!(px > 0) || !(mainH > px * 2) || !Number.isFinite(r.minP) || !Number.isFinite(r.maxP) || !(r.maxP > r.minP))
        return r;
    const f = px / mainH;
    if (log && r.minP > 0) {
        const lMin = Math.log10(r.minP);
        const lMax = Math.log10(r.maxP);
        const span = (lMax - lMin) * f;
        const out = invert ? { minP: r.minP, maxP: Math.pow(10, lMax - span) } : { minP: Math.pow(10, lMin + span), maxP: r.maxP };
        if (Number.isFinite(out.minP) && Number.isFinite(out.maxP) && out.minP > 0 && out.maxP > out.minP)
            return out;
        return r;
    }
    const span = (r.maxP - r.minP) * f;
    return invert ? { minP: r.minP, maxP: r.maxP - span } : { minP: r.minP + span, maxP: r.maxP };
}
