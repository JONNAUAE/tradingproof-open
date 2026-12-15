const CANDLE_TIME_MAX_MS = 4102444800000;
const INTERVAL_MEDIAN_WINDOW = 20;
export interface ChartCandleLike {
    time: number;
}
export interface ChartViewLike {
    start: number;
    end: number;
}
export interface VisibleRangeMs {
    fromMs: number;
    toMs: number;
}
export function resolveCandleIntervalMs(candles: ReadonlyArray<ChartCandleLike>, tfMs: number): number {
    const deltas: number[] = [];
    const from = Math.max(1, candles.length - INTERVAL_MEDIAN_WINDOW);
    for (let i = from; i < candles.length; i++) {
        const d = candles[i].time - candles[i - 1].time;
        if (Number.isFinite(d) && d > 0)
            deltas.push(d);
    }
    if (deltas.length > 0) {
        deltas.sort((a, b) => a - b);
        const mid = Math.floor(deltas.length / 2);
        return deltas.length % 2 === 1
            ? deltas[mid]
            : (deltas[mid - 1] + deltas[mid]) / 2;
    }
    return Number.isFinite(tfMs) && tfMs > 0 ? tfMs : 0;
}
function indexToMs(candles: ReadonlyArray<ChartCandleLike>, i: number, intervalMs: number): number {
    const last = candles.length - 1;
    if (i <= 0)
        return candles[0].time;
    if (i >= last)
        return candles[last].time + (i - last) * intervalMs;
    const j = Math.floor(i);
    const frac = i - j;
    return candles[j].time + frac * (candles[j + 1].time - candles[j].time);
}
function clampToContract(ms: number): number {
    return Math.min(Math.max(0, Math.round(ms)), CANDLE_TIME_MAX_MS - 1);
}
export function computeVisibleRangeMs(candles: ReadonlyArray<ChartCandleLike>, view: ChartViewLike, tfMs: number): VisibleRangeMs | null {
    try {
        if (!Array.isArray(candles) || candles.length === 0)
            return null;
        if (view == null ||
            !Number.isFinite(view.start) ||
            !Number.isFinite(view.end)) {
            return null;
        }
        const intervalMs = resolveCandleIntervalMs(candles, tfMs);
        let a = indexToMs(candles, view.start, intervalMs);
        let b = indexToMs(candles, view.end, intervalMs);
        if (!Number.isFinite(a) || !Number.isFinite(b))
            return null;
        if (a > b) {
            const tmp = a;
            a = b;
            b = tmp;
        }
        return { fromMs: clampToContract(a), toMs: clampToContract(b) };
    }
    catch {
        return null;
    }
}
let chartVisibleRangeGetter: (() => VisibleRangeMs | null) | null = null;
function isValidVisibleRange(r: VisibleRangeMs): boolean {
    return (Number.isInteger(r.fromMs) &&
        Number.isInteger(r.toMs) &&
        r.fromMs >= 0 &&
        r.toMs < CANDLE_TIME_MAX_MS &&
        r.fromMs <= r.toMs);
}
export function registerChartVisibleRange(getter: () => VisibleRangeMs | null): void {
    chartVisibleRangeGetter = getter;
}
export function clearChartVisibleRange(): void {
    chartVisibleRangeGetter = null;
}
export function getChartVisibleRange(): VisibleRangeMs | null {
    if (!chartVisibleRangeGetter)
        return null;
    try {
        const r = chartVisibleRangeGetter();
        if (r == null)
            return null;
        return isValidVisibleRange(r) ? { fromMs: r.fromMs, toMs: r.toMs } : null;
    }
    catch {
        return null;
    }
}
const chartViewChangeListeners = new Set<() => void>();
export function onChartViewChange(cb: () => void): () => void {
    chartViewChangeListeners.add(cb);
    return () => {
        chartViewChangeListeners.delete(cb);
    };
}
export function notifyChartViewChange(): void {
    for (const cb of Array.from(chartViewChangeListeners)) {
        try {
            cb();
        }
        catch {
        }
    }
}
