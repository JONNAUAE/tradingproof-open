export const LOG_PRICE_FLOOR = Number.MIN_VALUE;
export const LOG_FLAT_RANGE = Math.log10(1.01);
const PAD = 0.08;
export interface FramePriceRange {
    minP: number;
    maxP: number;
}
export function framePriceRange(lo: number, hi: number, priceScale: number, priceOffset: number, log: boolean): FramePriceRange {
    if (log && lo > 0 && hi >= lo && Number.isFinite(hi)) {
        const lLo = Math.log10(lo);
        const lHi = Math.log10(hi);
        const lRaw = lHi - lLo || LOG_FLAT_RANGE;
        const lMid = (lLo + lHi) / 2;
        const lHalf = (lRaw / 2 + lRaw * PAD) * priceScale;
        const minL = Math.pow(10, lMid - lHalf) + priceOffset;
        const maxL = Math.pow(10, lMid + lHalf) + priceOffset;
        if (Number.isFinite(minL) && Number.isFinite(maxL) && maxL > minL)
            return { minP: minL, maxP: maxL };
    }
    let minP = lo, maxP = hi;
    const rawRange = maxP - minP || maxP * 0.01 || 1;
    const midP = (minP + maxP) / 2;
    const basePad = rawRange * 0.08;
    const halfRange = (rawRange / 2 + basePad) * priceScale;
    minP = midP - halfRange + priceOffset;
    maxP = midP + halfRange + priceOffset;
    return { minP, maxP };
}
