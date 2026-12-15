export function alertSymbolKey(symbol: unknown): string {
    return typeof symbol === 'string' ? symbol.trim().toLowerCase() : '';
}
export function alertIsForSymbol(alertSymbol: unknown, chartSymbol: unknown): boolean {
    const k = alertSymbolKey(chartSymbol);
    return k !== '' && alertSymbolKey(alertSymbol) === k;
}
