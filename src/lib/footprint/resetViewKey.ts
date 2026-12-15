export function chartResetViewKey(symbol: string, timeframe: string, chartType: string): string {
    const t = chartType === 'footprint' ? 'candlestick' : chartType;
    return `${symbol}-${timeframe}-${t}`;
}
