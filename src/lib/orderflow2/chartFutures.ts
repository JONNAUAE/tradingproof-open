import { useEffect, useSyncExternalStore } from 'react';
import { binanceMarketFor, ofSpecFor } from '@tp/types';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
export const OF2_FUTURES_SOURCE = 'binance-um';
const blocked = new Set<string>();
const subs = new Set<() => void>();
let version = 0;
const bump = (): void => { version++; for (const cb of [...subs])
    cb(); };
const subscribe = (cb: () => void): (() => void) => { subs.add(cb); return () => { subs.delete(cb); }; };
const snapshot = (): number => version;
export function futuresPairEligible(symbol: string): boolean {
    return ofSpecFor(symbol) !== null && binanceMarketFor(symbol) === 'spot';
}
export function noteFuturesChartFailed(symbol: string): void {
    const key = symbol.toUpperCase();
    if (blocked.has(key))
        return;
    blocked.add(key);
    console.info('[TradingProof] orderflow2: Binance Futuros no respondió; el gráfico sigue en contado');
    bump();
}
export function futuresChartBlocked(symbol: string): boolean { return blocked.has(symbol.toUpperCase()); }
export function useFuturesChart(symbol: string): boolean {
    const key = String(symbol ?? '').toUpperCase();
    const wanted = useOrderFlow2Store((s) => s.on && s.active[key] === true);
    useSyncExternalStore(subscribe, snapshot, snapshot);
    useEffect(() => { if (!wanted && blocked.delete(key))
        bump(); }, [wanted, key]);
    return wanted && futuresPairEligible(key) && !blocked.has(key);
}
export function _resetFuturesChartForTests(): void { blocked.clear(); bump(); }
