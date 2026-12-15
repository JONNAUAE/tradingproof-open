import { getSymbolMeta, isBrokerOnlySymbol, isCoinGeckoPairSymbol, sourceFor, type SymbolSource } from '@tp/types';
import { sessionStatus, weeklyWindowsStatus, type MarketSession } from './marketHours';
import { brokerSessionsFor } from './brokerSessions';
export function usesBinanceFallback(symbol: string): boolean {
    if (isCoinGeckoPairSymbol(symbol))
        return false;
    return sourceFor(symbol) === 'binance';
}
export const STALE_THRESHOLD_MS: Record<SymbolSource, number> = {
    binance: 15000,
    twelvedata: 25 * 60000,
    broker: 25 * 60000,
    coingecko: 2 * 60000,
};
export function staleThresholdMsFor(symbol: string): number {
    if (isCoinGeckoPairSymbol(symbol))
        return STALE_THRESHOLD_MS.coingecko;
    return STALE_THRESHOLD_MS[sourceFor(symbol)];
}
export function marketSessionFor(symbol: string, nowMs: number): MarketSession {
    const account = isBrokerOnlySymbol(symbol) ? brokerSessionsFor(symbol, nowMs) : null;
    if (account)
        return weeklyWindowsStatus(account, nowMs);
    return sessionStatus(getSymbolMeta(symbol)?.session ?? '24/7', nowMs);
}
