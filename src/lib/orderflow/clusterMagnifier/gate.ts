import { TF_MS } from '@tp/types';
export const CLUSTER_TF_MAX_MIN = 1440;
export const MAGNIFIER_SYMBOLS: readonly string[] = ['btcusdt', 'ethusdt', 'solusdt'];
export function isMagnifierTf(timeframe: string): boolean {
    const ms = (TF_MS as Record<string, number>)[timeframe];
    if (!ms || ms <= 0)
        return false;
    const minutes = ms / 60000;
    return Number.isInteger(minutes) && minutes >= 1 && minutes <= CLUSTER_TF_MAX_MIN;
}
export function isMagnifierSymbol(symbol: string): boolean {
    return MAGNIFIER_SYMBOLS.includes((symbol || '').toLowerCase());
}
export interface MagnifierGateInput {
    flagOn: boolean;
    enabled: boolean;
    denied: boolean;
    isFree: boolean;
    hasCross: boolean;
    timeframe: string;
    chartType: string;
    symbol: string;
}
export function magnifierActive(i: MagnifierGateInput): boolean {
    if (!i.flagOn || !i.enabled)
        return false;
    if (i.denied || i.isFree)
        return false;
    if (!i.hasCross)
        return false;
    if (i.chartType === 'renko' || i.chartType === 'footprint')
        return false;
    if (!isMagnifierTf(i.timeframe))
        return false;
    if (!isMagnifierSymbol(i.symbol))
        return false;
    return true;
}
