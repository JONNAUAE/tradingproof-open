import type { OHLCV } from '@tp/types';
import { isTimeframeId } from '@tp/types';
import { usesBinanceFallback } from '@/lib/marketDataRouting';
import { mergeTailIntoPage } from '@/lib/candleMerge';
import { CHART_TAIL_RECONCILE_ENABLED, CHART_TAIL_FULL_EVERY } from '@/lib/chartSpeedFlags';
export interface TailPage {
    candles: OHLCV[];
    source: string;
    historyGap?: unknown;
    historyStatus?: unknown;
    broker?: unknown;
}
export interface TailQueryClient {
    getQueryData: (key: readonly unknown[]) => unknown;
    setQueryData: (key: readonly unknown[], data: unknown) => unknown;
}
export type TailOutcome = 'merged' | 'full' | 'failed' | 'skipped';
export function tailReconcileEligible(symbol: string, timeframe: string, sourceKey: string): boolean {
    return CHART_TAIL_RECONCILE_ENABLED && sourceKey === '' && isTimeframeId(timeframe) && usesBinanceFallback(symbol);
}
const usablePage = (x: unknown): x is TailPage => {
    const p = x as TailPage | null | undefined;
    return !!p && typeof p === 'object' && Array.isArray(p.candles) && p.candles.length > 0 &&
        p.source !== 'loading' && p.source !== 'mock' && !p.historyGap && !p.historyStatus && !p.broker;
};
export function tailPageUsable(x: unknown): x is TailPage {
    return usablePage(x);
}
const _streak = new Map<string, number>();
const _inFlight = new Set<string>();
const STREAK_KEYS_MAX = 64;
export interface ReconcileTailOptions {
    queryClient: TailQueryClient;
    queryKey: readonly unknown[];
    pageLimit: number;
    fetchTail: () => Promise<TailPage>;
    fullEvery?: number;
}
export async function reconcileTail(o: ReconcileTailOptions): Promise<TailOutcome> {
    const id = JSON.stringify(o.queryKey);
    if (_inFlight.has(id))
        return 'skipped';
    const fullEvery = o.fullEvery ?? CHART_TAIL_FULL_EVERY;
    if (!usablePage(o.queryClient.getQueryData(o.queryKey))) {
        _streak.delete(id);
        return 'full';
    }
    if ((_streak.get(id) ?? 0) >= fullEvery) {
        _streak.delete(id);
        return 'full';
    }
    _inFlight.add(id);
    try {
        let tail: TailPage;
        try {
            tail = await o.fetchTail();
        }
        catch {
            return 'failed';
        }
        if (!usablePage(tail))
            return 'failed';
        const page = o.queryClient.getQueryData(o.queryKey);
        if (!usablePage(page)) {
            _streak.delete(id);
            return 'full';
        }
        const merged = mergeTailIntoPage(page.candles, tail.candles, o.pageLimit);
        if (!merged) {
            _streak.delete(id);
            return 'full';
        }
        o.queryClient.setQueryData(o.queryKey, { ...page, candles: merged });
        if (!_streak.has(id) && _streak.size >= STREAK_KEYS_MAX)
            _streak.clear();
        _streak.set(id, (_streak.get(id) ?? 0) + 1);
        return 'merged';
    }
    finally {
        _inFlight.delete(id);
    }
}
export function _resetTailForTests(): void {
    _streak.clear();
    _inFlight.clear();
}
