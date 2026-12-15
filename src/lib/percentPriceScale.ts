export type PriceScaleMode = 'linear' | 'log' | 'percent';
export const PRICE_SCALE_MODES: readonly PriceScaleMode[] = ['linear', 'log', 'percent'] as const;
export function priceScaleModeOf(s: {
    logScale: boolean;
    percentScale?: boolean;
}): PriceScaleMode {
    if (s.logScale)
        return 'log';
    if (s.percentScale)
        return 'percent';
    return 'linear';
}
export function scaleFlagsFor(mode: PriceScaleMode): {
    logScale: boolean;
    percentScale: boolean;
} {
    return { logScale: mode === 'log', percentScale: mode === 'percent' };
}
export function parsePriceScaleMode(v: unknown): PriceScaleMode | null {
    if (typeof v !== 'string')
        return null;
    const s = v.trim().toLowerCase();
    if (s === 'linear' || s === 'lin' || s === 'regular')
        return 'linear';
    if (s === 'log' || s === 'logarithmic')
        return 'log';
    if (s === 'percent' || s === 'percentage' || s === '%')
        return 'percent';
    return null;
}
export function percentBaseClose(closes: ArrayLike<number> | readonly {
    close: number;
}[], subFrac: number): number | null {
    const n = closes.length;
    if (n === 0)
        return null;
    const at = (i: number): number => {
        const c = (closes as ArrayLike<unknown>)[i];
        return typeof c === 'number' ? c : (c as {
            close: number;
        } | undefined)?.close ?? NaN;
    };
    const first = subFrac > 0.5 && n > 1 ? 1 : 0;
    for (let i = first; i < n; i++) {
        const c = at(i);
        if (Number.isFinite(c) && c > 0)
            return c;
    }
    return null;
}
export function priceToPercent(price: number, base: number): number {
    return (price / base - 1) * 100;
}
export function percentToPrice(pct: number, base: number): number {
    return base * (1 + pct / 100);
}
export function nicePercentStep(range: number, n: number): number {
    const raw = range / n;
    const mag = Math.pow(10, Math.floor(Math.log10(Math.abs(raw) || 1)));
    for (const f of [1, 2, 2.5, 5, 10])
        if (raw <= f * mag)
            return f * mag;
    return 10 * mag;
}
export function percentDecimals(step: number): number {
    if (!(step > 0) || !Number.isFinite(step))
        return 2;
    let d = 0;
    while (d < 4 && Math.abs(Math.round(step * Math.pow(10, d)) - step * Math.pow(10, d)) > 1e-9)
        d++;
    return d;
}
export function formatPercent(pct: number, decimals: number): string {
    if (!Number.isFinite(pct))
        return '—';
    const d = Math.max(0, Math.min(4, Math.floor(decimals)));
    const r = Number(pct.toFixed(d));
    if (r === 0)
        return `${(0).toFixed(d)}%`;
    return `${r > 0 ? '+' : ''}${r.toFixed(d)}%`;
}
export interface PercentTick {
    price: number;
    pct: number;
    label: string;
}
export function percentTicks(minP: number, maxP: number, base: number, target = 6): PercentTick[] {
    if (!(base > 0) || !Number.isFinite(base) || !(maxP > minP))
        return [];
    const lo = priceToPercent(minP, base);
    const hi = priceToPercent(maxP, base);
    const step = nicePercentStep(hi - lo, target);
    if (!(step > 0) || !Number.isFinite(step))
        return [];
    const dec = percentDecimals(step);
    const out: PercentTick[] = [];
    const k0 = Math.ceil(lo / step);
    const k1 = Math.floor(hi / step);
    if (k1 - k0 > 200)
        return [];
    for (let k = k0; k <= k1; k++) {
        const pct = Number((k * step).toFixed(dec + 2));
        const price = percentToPrice(pct, base);
        if (!(price > minP && price < maxP))
            continue;
        out.push({ price, pct, label: formatPercent(pct, dec) });
    }
    return out;
}
export function percentLabel(price: number, base: number): string {
    return formatPercent(priceToPercent(price, base), 2);
}
export function axisPriceText(price: number, base: number | null | undefined, fmtPrice: (p: number) => string): string {
    return typeof base === 'number' && base > 0 && Number.isFinite(base) ? percentLabel(price, base) : fmtPrice(price);
}
