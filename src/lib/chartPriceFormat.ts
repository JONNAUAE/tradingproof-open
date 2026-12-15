export function fmtChartPrice(n: number, pricePrecision: number, autoPrecision: number | null): string {
    if (pricePrecision >= 0)
        return n.toFixed(pricePrecision);
    if (autoPrecision != null)
        return n.toFixed(autoPrecision);
    if (n === 0)
        return '0';
    if (Math.abs(n) >= 100000)
        return n.toFixed(0);
    if (Math.abs(n) >= 1000)
        return n.toFixed(1);
    if (Math.abs(n) >= 10)
        return n.toFixed(2);
    if (Math.abs(n) >= 1)
        return n.toFixed(4);
    return n.toFixed(6);
}
