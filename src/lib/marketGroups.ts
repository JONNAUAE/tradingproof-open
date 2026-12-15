import { categoryFor } from '@tp/types';
export type MarketGroup = 'crypto' | 'commodity' | 'index' | 'stock' | 'forex';
export const MARKET_GROUPS: readonly MarketGroup[] = ['crypto', 'commodity', 'index', 'stock', 'forex'];
export function marketGroupOf(symbol: string): MarketGroup {
    const c = categoryFor(symbol) as string;
    if (c.startsWith('fx_'))
        return 'forex';
    if (c === 'metal' || c === 'energy' || c === 'commodity_other')
        return 'commodity';
    if (c === 'index')
        return 'index';
    if (c === 'stock' || c === 'etf')
        return 'stock';
    return 'crypto';
}
export function groupSymbols(available: readonly string[]): Record<MarketGroup, string[]> {
    const out: Record<MarketGroup, string[]> = { crypto: [], commodity: [], index: [], stock: [], forex: [] };
    const seen = new Set<string>();
    for (const raw of available) {
        const id = String(raw ?? '');
        const key = id.toUpperCase();
        if (!key || seen.has(key))
            continue;
        seen.add(key);
        out[marketGroupOf(id)].push(id);
    }
    return out;
}
export const GROUP_FEATURED: Readonly<Record<MarketGroup, readonly string[]>> = {
    crypto: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'BNBUSDT', 'DOGEUSDT'],
    commodity: ['XAUUSD', 'XAGUSD', 'WTIUSD', 'XAUUSDT', 'XAGUSDT', 'CLUSDT', 'XBRUSD', 'HG1', 'XPTUSD'],
    index: ['NAS100', 'QQQUSDT', 'US500', 'SPYUSDT', 'US30', 'GER40', 'UK100', 'JP225'],
    stock: ['NVDAUSDT', 'TSLAUSDT', 'AAPLUSDT', 'AMZNUSDT', 'GOOGLUSDT', 'METAUSDT'],
    forex: ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD'],
};
export function orderGroup(group: MarketGroup, symbols: readonly string[]): string[] {
    const byUpper = new Map(symbols.map((s) => [s.toUpperCase(), s]));
    const first: string[] = [];
    for (const id of GROUP_FEATURED[group]) {
        const hit = byUpper.get(id);
        if (hit !== undefined) {
            first.push(hit);
            byUpper.delete(id);
        }
    }
    return [...first, ...symbols.filter((s) => byUpper.has(s.toUpperCase()))];
}
export type MarketGroupState = 'ready' | 'needs_broker' | 'soon';
export function marketGroupState(group: MarketGroup, symbols: readonly string[]): MarketGroupState {
    if (symbols.length > 0)
        return 'ready';
    return group === 'index' ? 'needs_broker' : 'soon';
}
export interface MarketGroupList {
    group: MarketGroup;
    symbols: string[];
    state: MarketGroupState;
}
export function marketGroupLists(available: readonly string[]): MarketGroupList[] {
    const grouped = groupSymbols(available);
    return MARKET_GROUPS.map((group) => ({
        group,
        symbols: orderGroup(group, grouped[group]),
        state: marketGroupState(group, grouped[group]),
    }));
}
