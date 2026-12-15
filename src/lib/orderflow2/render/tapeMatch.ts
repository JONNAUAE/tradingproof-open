export function tapeCandleOpens(chart: {
    high: number;
    low: number;
}, tape: {
    h: number;
    l: number;
}, tol: number): boolean {
    if (![chart.high, chart.low, tape.h, tape.l].every(Number.isFinite))
        return false;
    const t = Number.isFinite(tol) && tol > 0 ? tol : 0;
    return tape.l <= chart.high + t && tape.h >= chart.low - t;
}
