export interface TickerRow {
    symbol: string;
    lastPrice: number;
    priceChangePercent: number;
    highPrice: number;
    lowPrice: number;
    volume: number;
    quoteVolume: number;
    priceChange: number;
    count: number;
}
const ROWS_MAX = 64;
const rows = new Map<string, {
    at: number;
    row: TickerRow;
}>();
const NUM_FIELDS = [
    'lastPrice', 'priceChangePercent', 'highPrice', 'lowPrice', 'volume', 'quoteVolume', 'priceChange', 'count',
] as const;
function finite(n: unknown): n is number {
    return typeof n === 'number' && Number.isFinite(n);
}
export function parseTickerRow(raw: unknown): TickerRow | null {
    if (!raw || typeof raw !== 'object')
        return null;
    const t = raw as Record<string, unknown>;
    if (t.error || typeof t.symbol !== 'string' || !t.symbol)
        return null;
    for (const k of NUM_FIELDS)
        if (!finite(t[k]))
            return null;
    return {
        symbol: t.symbol.toUpperCase(),
        lastPrice: t.lastPrice as number,
        priceChangePercent: t.priceChangePercent as number,
        highPrice: t.highPrice as number,
        lowPrice: t.lowPrice as number,
        volume: t.volume as number,
        quoteVolume: t.quoteVolume as number,
        priceChange: t.priceChange as number,
        count: t.count as number,
    };
}
export function recordTickerRows(data: unknown, at: number = Date.now()): number {
    if (!Array.isArray(data))
        return 0;
    let saved = 0;
    for (const raw of data) {
        const row = parseTickerRow(raw);
        if (!row)
            continue;
        rows.delete(row.symbol);
        rows.set(row.symbol, { at, row });
        saved++;
    }
    while (rows.size > ROWS_MAX)
        rows.delete(rows.keys().next().value as string);
    return saved;
}
export function peekTickerRow(symbol: string, maxAgeMs: number, now: number = Date.now()): TickerRow | null {
    const hit = rows.get(String(symbol || '').toUpperCase());
    if (!hit)
        return null;
    if (now < hit.at || now - hit.at >= maxAgeMs)
        return null;
    return hit.row;
}
export function _resetTickerRowsForTests(): void {
    rows.clear();
}
