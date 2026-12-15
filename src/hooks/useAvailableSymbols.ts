'use client';
import { useSyncExternalStore } from 'react';
import { CG_PAIR_SYMBOL_IDS } from '@tp/types';
import { emptyOpenAssetIds, openAssetIds, subscribeOpenAssets } from '@/open/registry';
export const FALLBACK_SYMBOLS = [
    'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'XRPUSDT', 'LTCUSDT',
    'LINKUSDT', 'ADAUSDT', 'DOTUSDT', 'DOGEUSDT', 'UNIUSDT',
    'ATOMUSDT', 'FTMUSDT', 'SOLUSDT', 'AVAXUSDT', 'NEARUSDT',
    'MATICUSDT', 'SANDUSDT', 'MANAUSDT', 'AXSUSDT', 'INJUSDT',
    'ARBUSDT', 'OPUSDT', 'SUIUSDT', 'PEPEUSDT', 'SHIBUSDT', 'WIFUSDT',
] as const;
type AvailablePayload = {
    symbols: string[];
    all: string[];
};
export function loadAvailableSymbols(_fetchImpl?: typeof fetch): Promise<AvailablePayload> {
    const ids = [...openAssetIds()];
    return Promise.resolve({ symbols: ids, all: ids });
}
export function _resetAvailableSymbolsForTests(): void { }
export function withBrokerIndices(list: string[], indices: readonly string[]): string[] {
    if (indices.length === 0)
        return list;
    const have = new Set(list.map((s) => s.toUpperCase()));
    const extra = indices.filter((id) => !have.has(id.toUpperCase()));
    return extra.length === 0 ? list : [...list, ...extra];
}
export function withCgPairs(list: string[], on: boolean): string[] {
    if (!on)
        return list;
    const have = new Set(list.map((s) => s.toUpperCase()));
    const extra = CG_PAIR_SYMBOL_IDS.filter((id) => !have.has(id));
    return extra.length === 0 ? list : [...list, ...extra];
}
export function _setAccountIndicesHookForTests(_hook: (() => readonly string[]) | null): void { }
interface UseAvailableSymbolsResult {
    symbols: string[];
    allSymbols: string[];
    loading: boolean;
    error: string | null;
}
export function useAvailableSymbols(_opts: {
    brokerIndices?: boolean;
    cgPairs?: boolean;
} = {}): UseAvailableSymbolsResult {
    const ids = useSyncExternalStore(subscribeOpenAssets, openAssetIds, emptyOpenAssetIds) as string[];
    return { symbols: ids, allSymbols: ids, loading: false, error: null };
}
