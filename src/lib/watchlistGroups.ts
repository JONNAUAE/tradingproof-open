import type { SymbolCategory } from '@tp/types';
import { GROUP_FEATURED, MARKET_GROUPS, marketGroupOf, marketGroupState, orderGroup, type MarketGroup, type MarketGroupState, } from './marketGroups';
import { filterMarkets, marketRow, type MarketRow } from './marketCatalog';
export type MarketFilter = 'all' | MarketGroup;
export const MARKET_FILTERS: readonly MarketFilter[] = ['all', ...MARKET_GROUPS];
export function isMarketFilter(x: unknown): x is MarketFilter {
    return typeof x === 'string' && (MARKET_FILTERS as readonly string[]).includes(x);
}
export interface WatchlistSection {
    group: MarketGroup;
    symbols: string[];
}
export function watchlistSections(list: readonly string[]): WatchlistSection[] {
    const by: Record<MarketGroup, string[]> = { crypto: [], commodity: [], index: [], stock: [], forex: [] };
    for (const s of list)
        by[marketGroupOf(s)].push(s);
    return MARKET_GROUPS.map((group) => ({ group, symbols: by[group] }));
}
export function countByGroup(list: readonly string[]): Record<MarketGroup, number> {
    const out: Record<MarketGroup, number> = { crypto: 0, commodity: 0, index: 0, stock: 0, forex: 0 };
    for (const s of list)
        out[marketGroupOf(s)] += 1;
    return out;
}
function refill(list: readonly string[], group: MarketGroup, members: readonly string[]): string[] {
    const next = [...list];
    let k = 0;
    let changed = false;
    for (let i = 0; i < next.length; i++) {
        if (marketGroupOf(next[i]!) !== group)
            continue;
        const m = members[k++]!;
        if (next[i] !== m) {
            next[i] = m;
            changed = true;
        }
    }
    return changed ? next : (list as string[]);
}
export function moveWithinGroup(list: readonly string[], symbol: string, dir: 'up' | 'down'): string[] {
    if (!list.includes(symbol))
        return list as string[];
    const group = marketGroupOf(symbol);
    const members = list.filter((s) => marketGroupOf(s) === group);
    const from = members.indexOf(symbol);
    const to = dir === 'up' ? from - 1 : from + 1;
    if (to < 0 || to >= members.length)
        return list as string[];
    const next = [...members];
    next[from] = members[to]!;
    next[to] = symbol;
    return refill(list, group, next);
}
export function dropWithinGroup(list: readonly string[], dragSym: string, targetSym: string): string[] {
    if (dragSym === targetSym)
        return list as string[];
    const group = marketGroupOf(dragSym);
    if (marketGroupOf(targetSym) !== group)
        return list as string[];
    const members = list.filter((s) => marketGroupOf(s) === group);
    const from = members.indexOf(dragSym);
    const to = members.indexOf(targetSym);
    if (from === -1 || to === -1)
        return list as string[];
    const next = [...members];
    next.splice(from, 1);
    next.splice(to, 0, dragSym);
    return refill(list, group, next);
}
export function groupEdges(list: readonly string[], symbol: string): {
    first: boolean;
    last: boolean;
} {
    const group = marketGroupOf(symbol);
    const members = list.filter((s) => marketGroupOf(s) === group);
    const i = members.indexOf(symbol);
    return { first: i <= 0, last: i === -1 || i === members.length - 1 };
}
export function addCandidates(all: readonly string[], watchlist: readonly string[], filter: MarketFilter, query: string): string[] {
    const have = new Set(watchlist.map((s) => s.toUpperCase()));
    const free = all.filter((s) => !have.has(s.toUpperCase()));
    const groups = filter === 'all' ? MARKET_GROUPS : [filter];
    const ordered: string[] = [];
    for (const g of groups)
        ordered.push(...orderGroup(g, free.filter((s) => marketGroupOf(s) === g)));
    if (!query.trim())
        return ordered;
    return filterMarkets(ordered.map(marketRow), 'all', query).map((r) => r.id);
}
export function marketSuggestions(group: MarketGroup, available: readonly string[], watchlist: readonly string[], max = 4): string[] {
    const avail = new Map(available.map((s) => [s.toUpperCase(), s]));
    const have = new Set(watchlist.map((s) => s.toUpperCase()));
    const out: string[] = [];
    for (const id of GROUP_FEATURED[group]) {
        const hit = avail.get(id);
        if (hit !== undefined && !have.has(id))
            out.push(hit);
        if (out.length >= max)
            break;
    }
    return out;
}
export function groupStates(available: readonly string[]): Record<MarketGroup, MarketGroupState> {
    const n = countByGroup(available);
    const out = {} as Record<MarketGroup, MarketGroupState>;
    for (const g of MARKET_GROUPS)
        out[g] = marketGroupState(g, n[g] > 0 ? ['x'] : []);
    return out;
}
export const WATCHLIST_GROUPS_KEY = 'tradingproof_watchlist_groups_v1';
export const WATCHLIST_GROUPS_EVENT = 'tradingproof:watchlist-groups';
export const WATCHLIST_MAX = 100;
export interface WatchlistGroupsPrefs {
    collapsed: MarketGroup[];
    filter: MarketFilter;
}
export const DEFAULT_GROUPS_PREFS: WatchlistGroupsPrefs = Object.freeze({ collapsed: [], filter: 'all' }) as WatchlistGroupsPrefs;
export function parseGroupsPrefs(raw: string | null | undefined): WatchlistGroupsPrefs {
    if (!raw)
        return DEFAULT_GROUPS_PREFS;
    try {
        const j = JSON.parse(raw) as {
            collapsed?: unknown;
            filter?: unknown;
        };
        const collapsed = Array.isArray(j?.collapsed)
            ? MARKET_GROUPS.filter((g) => (j.collapsed as unknown[]).includes(g))
            : [];
        const filter = isMarketFilter(j?.filter) ? j.filter : 'all';
        return { collapsed, filter };
    }
    catch {
        return DEFAULT_GROUPS_PREFS;
    }
}
export function serializeGroupsPrefs(p: WatchlistGroupsPrefs): string {
    return JSON.stringify({ collapsed: MARKET_GROUPS.filter((g) => p.collapsed.includes(g)), filter: p.filter });
}
export type SubFilter = 'all' | SymbolCategory;
export const MARKET_SUBFILTERS: Readonly<Partial<Record<MarketGroup, readonly SymbolCategory[]>>> = {
    forex: ['fx_major', 'fx_minor', 'fx_exotic'],
    commodity: ['metal', 'energy', 'commodity_other'],
};
export function subFilterTabs(rows: readonly MarketRow[], group: MarketFilter): Array<{
    sub: SubFilter;
    count: number;
}> {
    if (group === 'all')
        return [];
    const cats = MARKET_SUBFILTERS[group];
    if (!cats)
        return [];
    const inGroup = rows.filter((r) => marketGroupOf(r.id) === group);
    const present = cats
        .map((c) => ({ sub: c as SubFilter, count: inGroup.filter((r) => r.category === c).length }))
        .filter((x) => x.count > 0);
    if (present.length < 2)
        return [];
    return [{ sub: 'all', count: inGroup.length }, ...present];
}
export type SearchItem = {
    kind: 'header';
    group: MarketGroup;
    count: number;
} | {
    kind: 'row';
    row: MarketRow;
    group: MarketGroup;
    pick: number;
};
export interface SearchRows {
    items: SearchItem[];
    picks: MarketRow[];
}
export function searchRows(rows: readonly MarketRow[], filter: MarketFilter, sub: SubFilter, query: string): SearchRows {
    const q = query.trim();
    const items: SearchItem[] = [];
    const picks: MarketRow[] = [];
    const push = (group: MarketGroup, list: readonly MarketRow[], header: boolean) => {
        if (list.length === 0)
            return;
        if (header)
            items.push({ kind: 'header', group, count: list.length });
        for (const row of list) {
            items.push({ kind: 'row', row, group, pick: picks.length });
            picks.push(row);
        }
    };
    const featuredFirst = (group: MarketGroup, list: readonly MarketRow[]): MarketRow[] => {
        const byId = new Map(list.map((r) => [r.id, r]));
        return orderGroup(group, list.map((r) => r.id)).map((id) => byId.get(id)!);
    };
    if (q) {
        const hits = filterMarkets(rows, 'all', q);
        for (const g of MARKET_GROUPS)
            push(g, hits.filter((r) => marketGroupOf(r.id) === g), true);
        return { items, picks };
    }
    if (filter === 'all') {
        for (const g of MARKET_GROUPS)
            push(g, featuredFirst(g, rows.filter((r) => marketGroupOf(r.id) === g)), true);
        return { items, picks };
    }
    const inGroup = rows.filter((r) => marketGroupOf(r.id) === filter && (sub === 'all' || r.category === sub));
    push(filter, featuredFirst(filter, inGroup), false);
    return { items, picks };
}
export function stickyGroupAt(items: readonly SearchItem[], firstIndex: number): MarketGroup | null {
    for (let i = Math.min(firstIndex, items.length - 1); i >= 0; i--) {
        const it = items[i]!;
        if (it.kind === 'header')
            return it.group;
    }
    return null;
}
export const MARKETS_V2_I18N_KEYS = [
    'markets.nav',
    ...MARKET_FILTERS.map((f) => `markets.groups.${f}`),
    'markets.groupState.soon',
    'markets.groupState.needs_broker',
    'markets.soonBody',
    'markets.needsBrokerBody',
    'markets.sub.all',
    'markets.sub.fx_major',
    'markets.sub.fx_minor',
    'markets.sub.fx_exotic',
    'markets.sub.metal',
    'markets.sub.energy',
    'markets.sub.commodity_other',
    'markets.subNav',
    'markets.resultsIn',
    'markets.noMatch',
    'watchlist.marketsNav',
    'watchlist.collapseGroup',
    'watchlist.expandGroup',
    'watchlist.addToGroup',
    'watchlist.groupEmpty',
    'watchlist.suggestAdd',
    'watchlist.addMarketsNav',
    'watchlist.addMore',
    'watchlist.full',
] as const;
