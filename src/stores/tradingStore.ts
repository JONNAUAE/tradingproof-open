import { create } from 'zustand';
import type { PendingRef } from '@/lib/pendingOrderSide';
export interface TradingTicketDraft {
    side?: 'buy' | 'sell';
    type?: string;
    price?: number | null;
    [key: string]: unknown;
}
export interface TradingState {
    openTicket: (partial?: TradingTicketDraft) => void;
}
export const useTradingStore = create<TradingState>()(() => ({
    openTicket: () => { },
}));
export function pendingRefForChartSymbol(_analysisSymbol: string): PendingRef | null {
    return null;
}
