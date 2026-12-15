import type { MarketRow } from './marketCatalog';
import { marketGroupOf } from './marketGroups';
import type { MarketFilter, SearchItem, SearchRows } from './watchlistGroups';
import { cgPinnedRows } from './cgWatchlist';
export type PinnedSearchItem = SearchItem | {
    kind: 'cgHeader';
    count: number;
};
export type PinnedHeaderItem = Exclude<PinnedSearchItem, {
    kind: 'row';
}>;
export interface PinnedSearchRows {
    items: PinnedSearchItem[];
    picks: MarketRow[];
}
const idOf = (s: unknown): string => String(s ?? '').trim().toUpperCase();
export function pinCgSearchRows(result: SearchRows, rows: readonly MarketRow[], query: string, filter: MarketFilter): PinnedSearchRows {
    if (query.trim())
        return result;
    const pinned = cgPinnedRows(rows);
    if (pinned.length === 0)
        return result;
    const pinnedIds = new Set(pinned.map((r) => idOf(r.id)));
    const items: PinnedSearchItem[] = [{ kind: 'cgHeader', count: pinned.length }];
    const picks: MarketRow[] = [];
    for (const row of pinned) {
        items.push({ kind: 'row', row, group: marketGroupOf(row.id), pick: picks.length });
        picks.push(row);
    }
    const rest: SearchItem[] = [];
    for (const it of result.items) {
        if (it.kind === 'header') {
            rest.push({ kind: 'header', group: it.group, count: 0 });
            continue;
        }
        if (pinnedIds.has(idOf(it.row.id)))
            continue;
        rest.push({ kind: 'row', row: it.row, group: it.group, pick: picks.length });
        picks.push(it.row);
    }
    const tail: SearchItem[] = [];
    for (let i = 0; i < rest.length; i++) {
        const it = rest[i]!;
        if (it.kind !== 'header') {
            tail.push(it);
            continue;
        }
        let n = 0;
        for (let j = i + 1; j < rest.length && rest[j]!.kind === 'row'; j++)
            n++;
        if (n > 0)
            tail.push({ kind: 'header', group: it.group, count: n });
    }
    const first = tail[0];
    if (first && first.kind === 'row') {
        tail.unshift({ kind: 'header', group: filter === 'all' ? first.group : filter, count: tail.length });
    }
    items.push(...tail);
    return { items, picks };
}
export function pinnedStickyAt(items: readonly PinnedSearchItem[], firstIndex: number): PinnedHeaderItem | null {
    for (let i = Math.min(firstIndex, items.length - 1); i >= 0; i--) {
        const it = items[i]!;
        if (it.kind !== 'row')
            return it;
    }
    return null;
}
