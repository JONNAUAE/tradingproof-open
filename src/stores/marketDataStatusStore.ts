import { create } from 'zustand';
import type { HistoryGapState } from '@/lib/historyGap';
export type HistoryStatus = 'loading' | 'unavailable';
interface MarketDataStatusState {
    history: Record<string, HistoryStatus>;
    reasons: Record<string, string>;
    setHistory: (symbol: string, timeframe: string, status: HistoryStatus | null, reason?: string | null) => void;
    gaps: Record<string, HistoryGapState>;
    setGap: (symbol: string, timeframe: string, gap: HistoryGapState | null) => void;
}
export const historyKey = (symbol: string, timeframe: string) => `${String(symbol).toLowerCase()}:${timeframe}`;
export const useMarketDataStatusStore = create<MarketDataStatusState>((set) => ({
    history: {},
    reasons: {},
    setHistory: (symbol, timeframe, status, reason = null) => set((s) => {
        const k = historyKey(symbol, timeframe);
        const why = status ? (reason ?? null) : null;
        if ((s.history[k] ?? null) === status && (s.reasons[k] ?? null) === why)
            return s;
        const next = { ...s.history };
        if (status)
            next[k] = status;
        else
            delete next[k];
        const reasons = { ...s.reasons };
        if (why)
            reasons[k] = why;
        else
            delete reasons[k];
        return { history: next, reasons };
    }),
    gaps: {},
    setGap: (symbol, timeframe, gap) => set((s) => {
        const k = historyKey(symbol, timeframe);
        if ((s.gaps[k] ?? null) === gap)
            return s;
        const next = { ...s.gaps };
        if (gap)
            next[k] = gap;
        else
            delete next[k];
        return { gaps: next };
    }),
}));
