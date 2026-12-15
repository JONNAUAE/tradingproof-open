import type { PersistStorage, StorageValue } from 'zustand/middleware';
export function parseChartTabsSync(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        chartTabsSync?: unknown;
    }).chartTabsSync === true;
}
export const TABS_SYNC_MARK = 'tabsSync';
export function isTabsSyncWrite(value: unknown): boolean {
    return !!value && typeof value === 'object' && (value as Record<string, unknown>)[TABS_SYNC_MARK] === 1;
}
export function samePrefs(a: unknown, b: unknown): boolean {
    const prefs = (s: unknown): string => {
        if (!s || typeof s !== 'object')
            return JSON.stringify(s ?? null);
        const { symbol: _s, timeframe: _t, ...rest } = s as Record<string, unknown>;
        void _s;
        void _t;
        return JSON.stringify(rest);
    };
    return prefs(a) === prefs(b);
}
export interface DedupedPersistStorage<S> {
    storage: PersistStorage<S>;
    markPersisted: (value: StorageValue<S>) => void;
    writeNow: (name: string, value: StorageValue<S>) => void;
}
export function createDedupedPersistStorage<S>(inner: PersistStorage<S> | undefined, isOn: () => boolean, onWrite?: () => void): DedupedPersistStorage<S> | undefined {
    if (!inner)
        return undefined;
    let last: string | null = null;
    const write = (name: string, value: StorageValue<S>) => {
        const next = JSON.stringify(value);
        const out = inner.setItem(name, { ...value, [TABS_SYNC_MARK]: 1 } as StorageValue<S>);
        last = next;
        onWrite?.();
        return out;
    };
    return {
        storage: {
            getItem: (name) => inner.getItem(name),
            setItem: (name, value) => {
                if (!isOn()) {
                    last = null;
                    return inner.setItem(name, value);
                }
                if (JSON.stringify(value) === last)
                    return;
                return write(name, value);
            },
            removeItem: (name) => { last = null; return inner.removeItem(name); },
        },
        markPersisted: (value) => { last = JSON.stringify(value); },
        writeNow: (name, value) => { void write(name, value); },
    };
}
