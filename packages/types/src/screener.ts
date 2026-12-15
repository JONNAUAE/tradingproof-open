import { convertAmount, type DisplayCurrency } from './displayCurrency';
export const SCREENER_TIMEFRAMES = ['1h', '4h', '1D'] as const;
export type ScreenerTimeframe = (typeof SCREENER_TIMEFRAMES)[number];
export const DEFAULT_SCREENER_TIMEFRAME: ScreenerTimeframe = '1D';
export function isScreenerTimeframe(x: unknown): x is ScreenerTimeframe {
    return typeof x === 'string' && (SCREENER_TIMEFRAMES as readonly string[]).includes(x);
}
export const SCREENER_RSI_PERIOD = 14;
export const SCREENER_EMA_FAST = 50;
export const SCREENER_EMA_SLOW = 200;
export const SCREENER_ATR_PERIOD = 14;
export const SCREENER_TECH_BARS = 1000;
export const SCREENER_PRICE_STALE_MS = 15 * 60000;
export function isScreenerPriceStale(priceAsOf: number | null, now: number, closedMs: number): boolean {
    if (priceAsOf === null || !Number.isFinite(priceAsOf) || !Number.isFinite(now))
        return false;
    const closed = Number.isFinite(closedMs) && closedMs > 0 ? closedMs : 0;
    return now - priceAsOf - closed > SCREENER_PRICE_STALE_MS;
}
export const SCREENER_NUMERIC_FIELDS = [
    'price', 'change24hPct', 'volume24h', 'marketCap',
    'rsi14', 'emaDist50Pct', 'emaDist200Pct', 'atrPct',
] as const;
export type ScreenerNumericField = (typeof SCREENER_NUMERIC_FIELDS)[number];
export type ScreenerSortField = ScreenerNumericField | 'symbol';
export const SCREENER_SORT_FIELDS: readonly ScreenerSortField[] = ['symbol', ...SCREENER_NUMERIC_FIELDS];
export function isScreenerNumericField(x: unknown): x is ScreenerNumericField {
    return typeof x === 'string' && (SCREENER_NUMERIC_FIELDS as readonly string[]).includes(x);
}
export function isScreenerSortField(x: unknown): x is ScreenerSortField {
    return x === 'symbol' || isScreenerNumericField(x);
}
export type ScreenerAssetFilter = 'all' | 'crypto' | 'forex' | 'metal';
export const SCREENER_ASSET_FILTERS: readonly ScreenerAssetFilter[] = ['all', 'crypto', 'forex', 'metal'];
export type ScreenerOp = 'gt' | 'gte' | 'lt' | 'lte' | 'between';
export const SCREENER_OPS: readonly ScreenerOp[] = ['gt', 'gte', 'lt', 'lte', 'between'];
export interface ScreenerFilter {
    field: ScreenerNumericField;
    op: ScreenerOp;
    value: number;
    value2?: number;
}
export interface ScreenerRow {
    symbol: string;
    display: string;
    assetClass: 'crypto' | 'forex' | 'metal' | 'commodity' | 'index' | 'stock';
    source: 'binance' | 'twelvedata' | 'broker' | 'coingecko';
    quotePrecision: number;
    priceCurrency: string;
    priceCurrencyApprox: boolean;
    price: number | null;
    priceAsOf: number | null;
    priceStale: boolean;
    change24hPct: number | null;
    volume24h: number | null;
    marketCap: number | null;
    marketCapCurrency: string;
    marketCapRank: number | null;
    rsi14: number | null;
    emaDist50Pct: number | null;
    emaDist200Pct: number | null;
    atrPct: number | null;
    techAsOf: number | null;
    techBars: number;
    quoteSoon?: true;
}
export type ScreenerMarketCapStatus = 'ok' | 'stale' | 'unavailable';
export interface ScreenerSnapshot {
    timeframe: ScreenerTimeframe;
    rows: ScreenerRow[];
    generatedAt: string;
    marketCap: {
        status: ScreenerMarketCapStatus;
        asOf: string | null;
    };
    displayCurrency: DisplayCurrency;
}
export interface ScreenerQuery {
    assetClass?: ScreenerAssetFilter;
    q?: string;
    filters?: ScreenerFilter[];
    sort?: {
        field: ScreenerSortField;
        dir: 'asc' | 'desc';
    };
    limit?: number;
}
export const SCREENER_MAX_FILTERS = 12;
const norm = (s: unknown) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function passes(v: number | null, f: ScreenerFilter): boolean {
    if (v === null || !Number.isFinite(v))
        return false;
    switch (f.op) {
        case 'gt': return v > f.value;
        case 'gte': return v >= f.value;
        case 'lt': return v < f.value;
        case 'lte': return v <= f.value;
        case 'between': {
            const hi = typeof f.value2 === 'number' ? f.value2 : f.value;
            const lo = Math.min(f.value, hi);
            const top = Math.max(f.value, hi);
            return v >= lo && v <= top;
        }
        default: return false;
    }
}
export function sanitizeScreenerFilter(f: unknown): ScreenerFilter | null {
    if (!f || typeof f !== 'object')
        return null;
    const o = f as Record<string, unknown>;
    if (!isScreenerNumericField(o.field))
        return null;
    if (typeof o.op !== 'string' || !(SCREENER_OPS as readonly string[]).includes(o.op))
        return null;
    const value = Number(o.value);
    if (!Number.isFinite(value))
        return null;
    const out: ScreenerFilter = { field: o.field, op: o.op as ScreenerOp, value };
    if (o.op === 'between') {
        const value2 = Number(o.value2);
        if (!Number.isFinite(value2))
            return null;
        out.value2 = value2;
    }
    return out;
}
export function applyScreenerQuery(rows: readonly ScreenerRow[], query: ScreenerQuery = {}): {
    rows: ScreenerRow[];
    matched: number;
    total: number;
} {
    const asset = query.assetClass ?? 'all';
    const q = norm(query.q);
    const filters = (query.filters ?? []).slice(0, SCREENER_MAX_FILTERS);
    let out = rows.filter((r) => (asset === 'all' || r.assetClass === asset)
        && (!q || norm(r.symbol).includes(q) || norm(r.display).includes(q))
        && filters.every((f) => passes(r[f.field], f)));
    const matched = out.length;
    const sort = query.sort;
    if (sort && isScreenerSortField(sort.field)) {
        const dir = sort.dir === 'asc' ? 1 : -1;
        const field = sort.field;
        out = [...out].sort((a, b) => {
            if (field === 'symbol')
                return dir * a.symbol.localeCompare(b.symbol);
            const va = a[field];
            const vb = b[field];
            const na = va === null || !Number.isFinite(va);
            const nb = vb === null || !Number.isFinite(vb);
            if (na && nb)
                return a.symbol.localeCompare(b.symbol);
            if (na)
                return 1;
            if (nb)
                return -1;
            if (va !== vb)
                return dir * ((va as number) - (vb as number));
            return a.symbol.localeCompare(b.symbol);
        });
    }
    if (typeof query.limit === 'number' && Number.isFinite(query.limit) && query.limit >= 0) {
        out = out.slice(0, Math.floor(query.limit));
    }
    return { rows: out, matched, total: rows.length };
}
export function convertScreenerRow(row: ScreenerRow, to: DisplayCurrency, rates: Readonly<Record<string, number>>): ScreenerRow {
    let next = row;
    if (row.assetClass !== 'forex' && row.priceCurrency !== to) {
        const price = row.price === null ? null : convertAmount(row.price, row.priceCurrency, to, rates);
        const volume = row.volume24h === null ? null : convertAmount(row.volume24h, row.priceCurrency, to, rates);
        const okPrice = row.price === null || price !== null;
        const okVolume = row.volume24h === null || volume !== null;
        if (okPrice && okVolume)
            next = { ...next, price, volume24h: volume, priceCurrency: to };
    }
    if (row.marketCap !== null && row.marketCapCurrency !== to) {
        const mc = convertAmount(row.marketCap, row.marketCapCurrency, to, rates);
        if (mc !== null)
            next = { ...next, marketCap: mc, marketCapCurrency: to };
    }
    return next;
}
