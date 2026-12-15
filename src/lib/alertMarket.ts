import { isBrokerOnlySymbol } from '@tp/types';
export const ALERTS_INDEX_UNAVAILABLE_KEY = 'chart.alertsIndexUnavailable' as const;
export function alertsUnavailableFor(symbol: unknown): boolean {
    return typeof symbol === 'string' && isBrokerOnlySymbol(symbol);
}
