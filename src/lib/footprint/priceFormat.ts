export function binDecimals(binSize: number): number {
    if (Number.isInteger(binSize))
        return 0;
    const s = Number(binSize.toPrecision(12)).toString();
    const dot = s.indexOf('.');
    return dot === -1 ? 0 : s.length - dot - 1;
}
export function fmtPriceForBin(p: number, binSize: number): string {
    const dec = binDecimals(binSize);
    return p >= 1000
        ? p.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
        : p.toFixed(dec);
}
