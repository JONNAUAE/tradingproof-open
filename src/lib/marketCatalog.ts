import { categoryFor, cgPairSymbolMeta, FUTURES_SYMBOL_IDS, getSymbolMeta, INDEX_SYMBOL_IDS, symbolNameFor, SYMBOL_CATEGORIES, type SymbolCategory } from '@tp/types';
const CG_SEARCH_ALIASES: readonly string[] = ['COINGECKO', 'SOLANA', 'ONCHAIN', 'USDC'];
export type MarketTab = 'all' | SymbolCategory;
export interface MarketRow {
    id: string;
    display: string;
    name: string | null;
    category: SymbolCategory;
    aliases: string[];
    nameKey?: string;
}
export const FUTURES_SEARCH_ALIASES: Readonly<Record<string, readonly string[]>> = {
    XAUUSDT: ['ORO', 'GOLD', 'XAU'],
    XAGUSDT: ['PLATA', 'SILVER', 'XAG'],
    CLUSDT: ['PETROLEO', 'CRUDO', 'WTI', 'OIL', 'CRUDEOIL'],
    BZUSDT: ['PETROLEO', 'CRUDO', 'BRENT', 'OIL', 'CRUDEOIL'],
    QQQUSDT: ['NASDAQ', 'NASDAQ100', 'NDX', 'US100', 'USTEC', 'TECNOLOGIA', 'TECH100'],
    SPYUSDT: ['SP500', 'SPX', 'SPX500', 'US500', 'SANDP', 'STANDARDANDPOORS'],
    NVDAUSDT: ['NVIDIA'],
    TSLAUSDT: ['TESLA'],
    AAPLUSDT: ['APPLE'],
    GOOGLUSDT: ['GOOGLE', 'ALPHABET', 'GOOG'],
    AMZNUSDT: ['AMAZON'],
    METAUSDT: ['FACEBOOK', 'META'],
    MSFTUSDT: ['MICROSOFT'],
    AMDUSDT: ['ADVANCEDMICRODEVICES'],
    MUUSDT: ['MICRON'],
    INTCUSDT: ['INTEL'],
    MSTRUSDT: ['MICROSTRATEGY', 'STRATEGY'],
    COINUSDT: ['COINBASE'],
    CRCLUSDT: ['CIRCLE'],
    PLTRUSDT: ['PALANTIR'],
    AVGOUSDT: ['BROADCOM'],
    CRWVUSDT: ['COREWEAVE'],
    TSMUSDT: ['TSMC', 'TAIWAN', 'TAIWANSEMICONDUCTOR'],
    HOODUSDT: ['ROBINHOOD'],
    BABAUSDT: ['ALIBABA'],
    NFLXUSDT: ['NETFLIX'],
};
export const ES_SEARCH_ALIASES: Readonly<Record<string, readonly string[]>> = {
    XAU: ['ORO'], GAU: ['ORO', 'GRAMO'],
    XAG: ['PLATA'], XAGG: ['PLATA', 'GRAMO'],
    XPT: ['PLATINO'], XPD: ['PALADIO'], HG1: ['COBRE'],
    WTI: ['PETROLEO', 'CRUDO'], XBR: ['PETROLEO', 'CRUDO'], URALS: ['PETROLEO', 'CRUDO'],
    NAS100: ['NASDAQ', 'US100', 'USTEC', 'NDX', 'TECNOLOGIA'],
    US30: ['DOWJONES', 'DJ30', 'DJI', 'WALLSTREET', 'WS30'],
    US500: ['SP500', 'SPX', 'SPX500', 'SANDP'],
    GER40: ['DAX', 'DE40', 'GER30', 'ALEMANIA'],
    UK100: ['FTSE', 'FTSE100', 'REINOUNIDO', 'LONDRES'],
    JP225: ['NIKKEI', 'JPN225', 'JAPON'],
};
export function marketRow(id: string): MarketRow {
    const cg = cgPairSymbolMeta(id);
    if (cg) {
        return { id, display: cg.display, name: cg.name ?? null, category: 'crypto', aliases: [...CG_SEARCH_ALIASES] };
    }
    const meta = getSymbolMeta(id);
    const category = categoryFor(id);
    if (meta?.market === 'um') {
        return {
            id,
            display: meta.display,
            name: symbolNameFor(id),
            category,
            aliases: [...(FUTURES_SEARCH_ALIASES[meta.id] ?? [])],
            nameKey: `markets.futuresNames.${meta.id}`,
        };
    }
    const base = meta && meta.assetClass !== 'crypto' ? norm(meta.providerSymbol.split('/')[0] ?? '') : '';
    return {
        id,
        display: meta && meta.assetClass !== 'crypto' ? meta.display : id.toUpperCase(),
        name: symbolNameFor(id),
        category,
        aliases: [...(ES_SEARCH_ALIASES[base] ?? [])],
        ...(meta?.assetClass === 'index' ? { nameKey: `markets.indexNames.${meta.id}` } : {}),
    };
}
export function marketTabs(rows: readonly MarketRow[]): Array<{
    tab: MarketTab;
    count: number;
}> {
    const counts = new Map<SymbolCategory, number>();
    for (const r of rows)
        counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
    const out: Array<{
        tab: MarketTab;
        count: number;
    }> = [{ tab: 'all', count: rows.length }];
    for (const c of SYMBOL_CATEGORIES) {
        const n = counts.get(c) ?? 0;
        if (n > 0)
            out.push({ tab: c, count: n });
    }
    return out;
}
function norm(s: string): string {
    return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
export function filterMarkets(rows: readonly MarketRow[], tab: MarketTab, query: string): MarketRow[] {
    const q = norm(query);
    const inTab = tab === 'all' ? rows : rows.filter(r => r.category === tab);
    if (!q)
        return [...inTab];
    const starts: MarketRow[] = [];
    const contains: MarketRow[] = [];
    for (const r of inTab) {
        const id = norm(r.id);
        const name = r.name ? norm(r.name) : '';
        if (id.startsWith(q))
            starts.push(r);
        else if (id.includes(q) || name.includes(q) || (r.aliases ?? []).some(a => a.startsWith(q)))
            contains.push(r);
    }
    return [...starts, ...contains];
}
export function virtualWindow(total: number, rowHeight: number, viewportHeight: number, scrollTop: number, overscan = 6): {
    start: number;
    end: number;
} {
    if (total <= 0 || rowHeight <= 0)
        return { start: 0, end: 0 };
    const first = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
    const visible = Math.ceil(viewportHeight / rowHeight) + overscan * 2;
    return { start: first, end: Math.min(total, first + visible) };
}
export function scrollToKeepVisible(index: number, rowHeight: number, viewportHeight: number, scrollTop: number): number {
    const top = index * rowHeight;
    if (top < scrollTop)
        return top;
    if (top + rowHeight > scrollTop + viewportHeight)
        return top + rowHeight - viewportHeight;
    return scrollTop;
}
export const MARKETS_I18N_KEYS = [
    'markets.title',
    'markets.searchPlaceholder',
    'markets.empty',
    'markets.count',
    'markets.loadingHistory',
    'markets.historyUnavailable',
    'markets.attribution',
    'markets.attributionCoinGecko',
    'markets.accountSource',
    'markets.accountDegraded',
    'markets.useAccountData',
    'markets.accountSourceMt5',
    'markets.accountDegradedMt5',
    'markets.useAccountDataAny',
    'markets.accountWakingMt5',
    'markets.accountDegradedIndex',
    'markets.accountWakingIndex',
    'markets.tabs.all',
    ...SYMBOL_CATEGORIES.map(c => `markets.tabs.${c}`),
    ...INDEX_SYMBOL_IDS.map(id => `markets.indexNames.${id}`),
    ...FUTURES_SYMBOL_IDS.map(id => `markets.futuresNames.${id}`),
] as const;
