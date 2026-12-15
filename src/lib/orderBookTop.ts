export interface TopOfBook {
    bid: number;
    ask: number;
    receivedAt: number;
}
const topOfBookBySymbol = new Map<string, TopOfBook>();
export function getTopOfBook(symbol: string): TopOfBook | null {
    return topOfBookBySymbol.get(symbol.toUpperCase()) ?? null;
}
export function recordTopOfBook(symbol: string, bid: number | undefined, ask: number | undefined): void {
    if (!symbol)
        return;
    if (Number.isFinite(bid) && Number.isFinite(ask)) {
        topOfBookBySymbol.set(symbol, { bid: bid as number, ask: ask as number, receivedAt: Date.now() });
    }
}
