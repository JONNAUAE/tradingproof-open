export function visiblePriceRange(data: ReadonlyArray<{
    low: number;
    high: number;
}>, start: number, end: number): number {
    const S = Math.max(0, Math.min(start, data.length - 2));
    const E = Math.max(S + 2, Math.min(end, data.length));
    const vis = data.slice(S, E);
    let mn = Infinity, mx = -Infinity;
    for (const d of vis) {
        if (d.low < mn)
            mn = d.low;
        if (d.high > mx)
            mx = d.high;
    }
    return (mx - mn) * 1.12 || 1;
}
