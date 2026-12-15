import { isBinanceFuturesSymbol } from '@tp/types';
import { isQuoteStale, type RouteQuote } from './crossTrading';
export interface PositionPriceShiftInput {
    enabled: boolean;
    brokerId: string | null;
    chartSymbol: string;
    brokerSymbol: string;
    chartPrice: number | null | undefined;
    quote: RouteQuote | null | undefined;
    nowMs: number;
}
export function parsePositionPriceShift(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        positionPriceShift?: unknown;
    }).positionPriceShift === true;
}
export const PRICE_SHIFT_QUOTE_MAX_AGE_MS = 60000;
const canon = (s: string): string => s.trim().toUpperCase();
export function positionPriceShift(i: PositionPriceShiftInput): number {
    if (!i.enabled || i.brokerId !== 'metaapi')
        return 0;
    const chart = canon(i.chartSymbol);
    if (!isBinanceFuturesSymbol(chart) || `${canon(i.brokerSymbol)}T` !== chart)
        return 0;
    const chartPrice = i.chartPrice;
    if (typeof chartPrice !== 'number' || !Number.isFinite(chartPrice) || chartPrice <= 0)
        return 0;
    const quote = i.quote ?? null;
    if (!quote || isQuoteStale(quote, i.nowMs, PRICE_SHIFT_QUOTE_MAX_AGE_MS))
        return 0;
    const mid = (quote.bid + quote.ask) / 2;
    if (!Number.isFinite(mid) || mid <= 0)
        return 0;
    return chartPrice - mid;
}
export function toBrokerPrice(chartPrice: number, shift: number): number {
    return chartPrice - shift;
}
export function priceShiftNote(shift: number): string {
    return `MT5 ${shift >= 0 ? '+' : '-'}${Math.abs(shift).toFixed(1)}`;
}
