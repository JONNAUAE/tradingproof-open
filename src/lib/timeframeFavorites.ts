import { CLASSIC_TIMEFRAMES, TIMEFRAME_IDS, TF_MS, isTimeframeId, availableTimeframesFor, isTimeframeAvailableFor, type TimeframeId, } from '@tp/types';
export const DEFAULT_FAVORITES: readonly TimeframeId[] = CLASSIC_TIMEFRAMES;
export const MOBILE_VISIBLE_COUNT = 4;
export const MOBILE_PRIORITY: readonly TimeframeId[] = Object.freeze(['15m', '1h', '4h', '1D']);
const CATALOG_ORDER: ReadonlyMap<TimeframeId, number> = new Map(TIMEFRAME_IDS.map((id, i) => [id, i]));
export function sortByCatalog(tfs: readonly TimeframeId[]): TimeframeId[] {
    return [...tfs].sort((a, b) => (CATALOG_ORDER.get(a) ?? 0) - (CATALOG_ORDER.get(b) ?? 0));
}
export function sanitizeFavorites(raw: unknown): TimeframeId[] {
    if (!Array.isArray(raw))
        return [...DEFAULT_FAVORITES];
    const seen = new Set<TimeframeId>();
    for (const v of raw) {
        if (typeof v === 'string' && isTimeframeId(v))
            seen.add(v);
    }
    if (seen.size === 0)
        return [...DEFAULT_FAVORITES];
    return sortByCatalog([...seen]);
}
export function isFavorite(favorites: readonly TimeframeId[], tf: TimeframeId): boolean {
    return favorites.includes(tf);
}
export function nearestAvailableTimeframe(tf: TimeframeId, source: string | null | undefined): TimeframeId {
    if (isTimeframeAvailableFor(tf, source))
        return tf;
    const avail = availableTimeframesFor(source);
    if (avail.length === 0)
        return tf;
    const target = TF_MS[tf] ?? 0;
    let best = avail[0];
    let bestDist = Infinity;
    for (const a of avail) {
        const d = Math.abs((TF_MS[a] ?? 0) - target);
        if (d < bestDist) {
            bestDist = d;
            best = a;
        }
    }
    return best;
}
export function toggleFavorite(favorites: readonly TimeframeId[], tf: TimeframeId): TimeframeId[] {
    if (!isTimeframeId(tf))
        return sanitizeFavorites(favorites);
    const set = new Set(sanitizeFavorites(favorites));
    if (set.has(tf)) {
        if (set.size <= 1)
            return sortByCatalog([...set]);
        set.delete(tf);
    }
    else {
        set.add(tf);
    }
    return sortByCatalog([...set]);
}
export function visibleTimeframes(favorites: readonly TimeframeId[], active: string): TimeframeId[] {
    const set = new Set(sanitizeFavorites(favorites));
    if (isTimeframeId(active))
        set.add(active);
    return sortByCatalog([...set]);
}
export function mobileTimeframes(favorites: readonly TimeframeId[], active: string, cap: number = MOBILE_VISIBLE_COUNT): TimeframeId[] {
    const max = Math.max(1, Math.floor(Number.isFinite(cap) ? cap : MOBILE_VISIBLE_COUNT));
    const visible = visibleTimeframes(favorites, active);
    if (visible.length <= max)
        return visible;
    const visibleSet = new Set(visible);
    const picked: TimeframeId[] = [];
    for (const tf of MOBILE_PRIORITY) {
        if (visibleSet.has(tf) && !picked.includes(tf))
            picked.push(tf);
    }
    for (const tf of visible) {
        if (picked.length >= max)
            break;
        if (!picked.includes(tf))
            picked.push(tf);
    }
    const head = picked.slice(0, max);
    if (isTimeframeId(active) && !head.includes(active)) {
        head[max - 1] = active;
    }
    return sortByCatalog(head);
}
