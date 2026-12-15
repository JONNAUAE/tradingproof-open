import { CG_PAIR_SYMBOL_IDS, cgPairSymbolMeta, isCoinGeckoPairSymbol } from '@tp/types';
import type { MarketRow } from './marketCatalog';
export function cgSourceSuffix(symbol: string): string {
    const m = cgPairSymbolMeta(symbol);
    if (!m || !m.display.startsWith(m.providerSymbol))
        return '';
    return m.display.slice(m.providerSymbol.length);
}
export function hasCgPair(list: readonly string[]): boolean {
    return list.some((s) => isCoinGeckoPairSymbol(s));
}
export function cgPairsFirst(list: string[]): string[] {
    if (!hasCgPair(list))
        return list;
    const cg = list.filter((s) => isCoinGeckoPairSymbol(s));
    return [...cg, ...list.filter((s) => !isCoinGeckoPairSymbol(s))];
}
export const CG_GROUP_TITLE = 'Solana · CoinGecko';
const NO_GROUP: readonly string[] = Object.freeze([]);
export function splitCgGroup(list: string[], on: boolean): {
    group: readonly string[];
    rest: string[];
} {
    if (!on || !hasCgPair(list))
        return { group: NO_GROUP, rest: list };
    return {
        group: CG_PAIR_SYMBOL_IDS.filter((id) => list.includes(id)),
        rest: list.filter((s) => !isCoinGeckoPairSymbol(s)),
    };
}
export function joinCgGroup(group: readonly string[], rest: string[]): string[] {
    return group.length === 0 ? rest : [...group, ...rest];
}
const idOf = (s: unknown): string => String(s ?? '').trim().toUpperCase();
export function cgPinnedIds(list: readonly string[]): string[] {
    const out: string[] = [];
    for (const id of CG_PAIR_SYMBOL_IDS) {
        const hit = list.find((s) => idOf(s) === id);
        if (hit !== undefined)
            out.push(hit);
    }
    return out;
}
export function cgPinnedRows(rows: readonly MarketRow[]): MarketRow[] {
    const out: MarketRow[] = [];
    for (const id of CG_PAIR_SYMBOL_IDS) {
        const hit = rows.find((r) => idOf(r.id) === id);
        if (hit)
            out.push(hit);
    }
    return out;
}
export function cgSearchPinnedRows(rows: readonly MarketRow[], query: string, tab: string): MarketRow[] {
    return !query.trim() && tab === 'all' ? cgPinnedRows(rows) : [];
}
