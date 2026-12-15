import { useEffect, useSyncExternalStore } from 'react';
import { BACKEND_URL } from '@/lib/api';
export type StreamedSymbolsFetcher = () => Promise<string[] | null>;
let cache: ReadonlySet<string> | null = null;
let inflight: Promise<ReadonlySet<string> | null> | null = null;
const listeners = new Set<() => void>();
async function clerkToken(): Promise<string | null> {
    try {
        const w = typeof window !== 'undefined' ? (window as any).Clerk : null;
        if (w?.session?.getToken)
            return await w.session.getToken();
    }
    catch { }
    return null;
}
const defaultFetcher: StreamedSymbolsFetcher = async () => {
    const token = await clerkToken();
    if (!token)
        return null;
    const res = await fetch(`${BACKEND_URL}/api/footprint/symbols`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok)
        return null;
    const body = await res.json().catch(() => null);
    const list = (body?.symbols as Array<{
        symbol?: unknown;
    }> | undefined)
        ?.map((s) => s?.symbol)
        .filter((s): s is string => typeof s === 'string');
    return list && list.length ? list : null;
};
export function getStreamedFootprintSymbols(): ReadonlySet<string> | null {
    return cache;
}
export function loadStreamedFootprintSymbols(fetcher: StreamedSymbolsFetcher = defaultFetcher): Promise<ReadonlySet<string> | null> {
    if (cache)
        return Promise.resolve(cache);
    if (inflight)
        return inflight;
    inflight = fetcher()
        .then((list) => {
        cache = list ? new Set(list.map((s) => s.toLowerCase())) : null;
        return cache;
    })
        .catch(() => null)
        .finally(() => {
        inflight = null;
        for (const l of Array.from(listeners)) {
            try {
                l();
            }
            catch { }
        }
    });
    return inflight;
}
function subscribe(cb: () => void): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
}
export function useStreamedFootprintSymbols(enabled: boolean): ReadonlySet<string> | null {
    const value = useSyncExternalStore(subscribe, getStreamedFootprintSymbols, () => null);
    useEffect(() => {
        if (enabled && !cache)
            void loadStreamedFootprintSymbols();
    }, [enabled]);
    return enabled ? value : null;
}
export function _resetStreamedFootprintSymbols(): void {
    cache = null;
    inflight = null;
    listeners.clear();
}
