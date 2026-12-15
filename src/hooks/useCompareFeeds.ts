'use client';
import { useEffect, useMemo, useRef } from 'react';
import { create } from 'zustand';
import { isBrokerSecondsTimeframe } from '@tp/types';
import { createPaneFeed, type PaneFeed, type PaneSnapshot } from '@/lib/multichart/paneData';
import type { CompareOverlay } from '@/lib/compareOverlay';
export type CompareFeedFactory = (symbol: string, timeframe: string) => PaneFeed;
export type CompareFeedStatus = 'loading' | 'ready' | 'empty' | 'error';
export function compareStatusOf(snap: PaneSnapshot): CompareFeedStatus {
    if (snap.status === 'error')
        return 'error';
    if (snap.status === 'loading')
        return 'loading';
    return snap.candles.length === 0 && !snap.liveCandle ? 'empty' : 'ready';
}
export const useCompareStatusStore = create<{
    statuses: Record<string, CompareFeedStatus>;
    setStatus: (symbol: string, status: CompareFeedStatus | null) => void;
}>((set) => ({
    statuses: {},
    setStatus: (symbol, status) => set((st) => {
        if (status === null) {
            if (!(symbol in st.statuses))
                return {};
            const next = { ...st.statuses };
            delete next[symbol];
            return { statuses: next };
        }
        return st.statuses[symbol] === status ? {} : { statuses: { ...st.statuses, [symbol]: status } };
    }),
}));
export interface CompareFeedManager {
    readonly snapshots: Map<string, PaneSnapshot>;
    sync(symbols: readonly string[], timeframe: string): void;
    dispose(): void;
}
export function createCompareFeedManager(createFeed: CompareFeedFactory, onUpdate: () => void, onStatus: (symbol: string, status: CompareFeedStatus | null) => void = () => { }): CompareFeedManager {
    const snapshots = new Map<string, PaneSnapshot>();
    const live = new Map<string, {
        tf: string;
        feed: PaneFeed;
        unsub: () => void;
    }>();
    const close = (sym: string) => {
        const f = live.get(sym);
        if (!f)
            return;
        try {
            f.unsub();
        }
        catch { }
        try {
            f.feed.dispose();
        }
        catch { }
        live.delete(sym);
        snapshots.delete(sym);
        onStatus(sym, null);
    };
    return {
        snapshots,
        sync(symbols, timeframe) {
            const want = new Set(symbols);
            let changed = false;
            for (const [sym, f] of [...live]) {
                if (!want.has(sym) || f.tf !== timeframe) {
                    close(sym);
                    changed = true;
                }
            }
            for (const sym of want) {
                if (live.has(sym))
                    continue;
                const feed = createFeed(sym, timeframe);
                const read = () => {
                    const snap = feed.getSnapshot();
                    snapshots.set(sym, snap);
                    onStatus(sym, compareStatusOf(snap));
                    onUpdate();
                };
                const unsub = feed.subscribe(read);
                live.set(sym, { tf: timeframe, feed, unsub });
                const first = feed.getSnapshot();
                snapshots.set(sym, first);
                onStatus(sym, compareStatusOf(first));
                changed = true;
            }
            if (changed)
                onUpdate();
        },
        dispose() {
            for (const sym of [...live.keys()])
                close(sym);
        },
    };
}
export function useCompareFeeds(overlays: readonly CompareOverlay[], mainSymbol: string, timeframe: string, onUpdate: () => void): {
    readonly current: CompareFeedManager | null;
} {
    const onUpdateRef = useRef(onUpdate);
    onUpdateRef.current = onUpdate;
    const managerRef = useRef<CompareFeedManager | null>(null);
    const main = (mainSymbol ?? '').trim().toLowerCase();
    const seconds = isBrokerSecondsTimeframe(timeframe);
    const key = useMemo(() => {
        if (seconds)
            return '';
        const syms = overlays.map(o => o.symbol).filter(s => s !== main);
        return syms.length === 0 ? '' : `${timeframe}|${syms.join(',')}`;
    }, [overlays, main, timeframe, seconds]);
    useEffect(() => {
        if (!managerRef.current) {
            managerRef.current = createCompareFeedManager((s, tf) => createPaneFeed(s, tf), () => onUpdateRef.current(), (s, st) => useCompareStatusStore.getState().setStatus(s, st));
        }
        const [tf, list] = key === '' ? ['', ''] : key.split('|');
        managerRef.current.sync(list ? list.split(',') : [], tf);
    }, [key]);
    useEffect(() => () => {
        managerRef.current?.dispose();
        managerRef.current = null;
    }, []);
    return managerRef;
}
