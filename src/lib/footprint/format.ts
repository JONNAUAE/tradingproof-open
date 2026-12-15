import { fmtPriceForBin } from './priceFormat';
export function fmtVol(v: number): string {
    const a = Math.abs(v);
    if (a >= 1000)
        return `${(v / 1000).toFixed(1)}k`;
    if (a >= 100)
        return v.toFixed(0);
    if (a >= 10)
        return v.toFixed(1);
    return v.toFixed(2);
}
export function fmtPrice(p: number, binSize?: number): string {
    if (binSize !== undefined)
        return fmtPriceForBin(p, binSize);
    return p >= 1000 ? p.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(p);
}
export function signed(v: number): string {
    return `${v >= 0 ? '+' : ''}${fmtVol(v)}`;
}
