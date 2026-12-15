export function fracToPxX(frac: number, sFloat: number, eAdj: number, areaW: number): number {
    const nView = eAdj - sFloat;
    if (nView <= 0)
        return 0;
    return ((frac - sFloat + 0.5) / nView) * areaW;
}
export function pxToFracX(px: number, sFloat: number, eAdj: number, areaW: number): number {
    const nView = eAdj - sFloat;
    if (nView <= 0 || areaW <= 0)
        return sFloat;
    return sFloat + (px / areaW) * nView - 0.5;
}
type TimedCandle = {
    time: number | string | bigint;
};
const t = (c: TimedCandle) => Number(c.time);
export function timeToFracX(time: number, data: TimedCandle[]): number {
    const n = data.length;
    if (n === 0)
        return 0;
    if (n === 1)
        return 0;
    let lo = 0, hi = n - 1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (t(data[mid]) <= time)
            lo = mid;
        else
            hi = mid - 1;
    }
    if (time < t(data[0])) {
        const iv = t(data[1]) - t(data[0]);
        return iv > 0 ? (time - t(data[0])) / iv : 0;
    }
    if (lo === n - 1) {
        const iv = t(data[n - 1]) - t(data[n - 2]);
        return iv > 0 ? (n - 1) + (time - t(data[n - 1])) / iv : n - 1;
    }
    const t0 = t(data[lo]), t1 = t(data[lo + 1]);
    return t1 !== t0 ? lo + (time - t0) / (t1 - t0) : lo;
}
export function fracToTimeX(frac: number, data: TimedCandle[]): number {
    const n = data.length;
    if (n === 0)
        return 0;
    if (n === 1)
        return t(data[0]);
    const last = n - 1;
    if (frac <= 0) {
        const iv = t(data[1]) - t(data[0]);
        return t(data[0]) + frac * iv;
    }
    if (frac >= last) {
        const iv = t(data[last]) - t(data[last - 1]);
        return t(data[last]) + (frac - last) * iv;
    }
    const lo = Math.floor(frac);
    const t0 = t(data[lo]), t1 = t(data[lo + 1]);
    return t0 + (frac - lo) * (t1 - t0);
}
