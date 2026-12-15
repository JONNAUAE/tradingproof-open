export const PRICE_OFFSET_SNAP_FRAC = 1e-4;
export function priceOffsetPending(current: number, target: number): boolean {
    return Number.isFinite(target) && current !== target;
}
export function stepPriceOffset(current: number, target: number, k: number, rangeP: number): number {
    if (!Number.isFinite(target))
        return Number.isFinite(current) ? current : 0;
    const d = target - current;
    if (d === 0 || !Number.isFinite(d))
        return target;
    if (!(rangeP > 0) || !Number.isFinite(rangeP))
        return target;
    if (Math.abs(d) <= rangeP * PRICE_OFFSET_SNAP_FRAC)
        return target;
    const kk = Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 1;
    return current + d * kk;
}
