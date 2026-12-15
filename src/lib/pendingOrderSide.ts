import type { BrokerId, BrokerOrderType, BrokerSide } from '@tp/types';
import { DIVERGENCE_WARN, QUOTE_STALE_MS, isQuoteStale, type RouteQuote } from '@/lib/crossTrading';
export type PendingKind = 'buy_limit' | 'buy_stop' | 'sell_limit' | 'sell_stop';
export interface PendingRef {
    bid: number;
    ask: number;
    margin?: number;
}
const isPos = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
export const CHART_SIDE_MARGIN = DIVERGENCE_WARN / 2;
export interface ChartPriceReading {
    price: number;
    atMs: number;
}
export interface ChartPriceWatch {
    symbol: string | null;
    close: number | null;
    base: boolean;
    reading: ChartPriceReading | null;
}
export function watchChartPrice(prev: ChartPriceWatch | null, symbol: string | null, liveClose: number | null | undefined, nowMs: number): ChartPriceWatch {
    const close = isPos(liveClose) ? liveClose : null;
    if (!prev || prev.symbol !== symbol || close === null)
        return { symbol, close, base: false, reading: null };
    if (close === prev.close)
        return prev;
    if (!prev.base || prev.close === null)
        return { symbol, close, base: true, reading: null };
    return { symbol, close, base: true, reading: { price: close, atMs: nowMs } };
}
export function chartReadingFresh(r: ChartPriceReading | null | undefined, nowMs: number): r is ChartPriceReading {
    return !!r && isPos(r.price) && Number.isFinite(r.atMs) && nowMs - r.atMs <= QUOTE_STALE_MS;
}
export function pendingSideEnforced(brokerId: BrokerId | null | undefined): boolean {
    return brokerId === 'metaapi';
}
export function pendingKindOf(side: BrokerSide, type: BrokerOrderType): PendingKind | null {
    if (type === 'limit')
        return side === 'buy' ? 'buy_limit' : 'sell_limit';
    if (type === 'stop' || type === 'stop_limit')
        return side === 'buy' ? 'buy_stop' : 'sell_stop';
    return null;
}
export function pendingLevelOf(type: BrokerOrderType, o: {
    price?: number | null;
    trigger?: number | null;
}): number | null {
    const level = type === 'limit' ? o.price : type === 'stop' || type === 'stop_limit' ? o.trigger : null;
    return isPos(level) ? level : null;
}
export function pendingSideProblem(i: {
    side: BrokerSide;
    type: BrokerOrderType;
    level: number | null;
    ref: PendingRef | null;
}): PendingKind | null {
    const kind = pendingKindOf(i.side, i.type);
    if (kind === null || !isPos(i.level) || !i.ref || !isPos(i.ref.bid) || !isPos(i.ref.ask))
        return null;
    const { bid, ask } = i.ref;
    const margin = isPos(i.ref.margin) ? i.ref.margin : 0;
    const past = kind === 'buy_limit' ? i.level - ask
        : kind === 'buy_stop' ? ask - i.level
            : kind === 'sell_limit' ? bid - i.level
                : i.level - bid;
    const wrong = margin > 0 ? past > margin : past >= 0;
    return wrong ? kind : null;
}
export function pendingSideRef(i: {
    quote: RouteQuote | null;
    nowMs: number;
    chart: ChartPriceReading | null;
    chartIsSymbol: boolean;
}): PendingRef | null {
    const q = i.quote;
    if (q && isPos(q.bid) && isPos(q.ask) && q.ask >= q.bid && !isQuoteStale(q, i.nowMs))
        return { bid: q.bid, ask: q.ask };
    if (i.chartIsSymbol && chartReadingFresh(i.chart, i.nowMs)) {
        const p = i.chart.price;
        return { bid: p, ask: p, margin: p * CHART_SIDE_MARGIN };
    }
    return null;
}
export function ticketTypeForChartClick(side: BrokerSide, clickPrice: number, ref: {
    bid: number;
    ask: number;
} | null | undefined): 'limit' | 'stop' {
    if (!isPos(clickPrice) || !ref)
        return 'limit';
    if (side === 'buy')
        return isPos(ref.ask) && clickPrice > ref.ask ? 'stop' : 'limit';
    return isPos(ref.bid) && clickPrice < ref.bid ? 'stop' : 'limit';
}
export const INVALID_PRICE_DETAILS: ReadonlySet<string> = new Set([
    'TRADE_RETCODE_INVALID_PRICE',
    'ERR_INVALID_PRICE',
    'trade_retcode_10015',
    'trade_retcode_129',
]);
export function isInvalidPriceReject(code: string, detail: string | null | undefined): boolean {
    return code === 'broker_rejected' && typeof detail === 'string' && INVALID_PRICE_DETAILS.has(detail);
}
export const PENDING_WRONG_SIDE_CODES = {
    buy_limit: 'buy_limit_wrong_side',
    buy_stop: 'buy_stop_wrong_side',
    sell_limit: 'sell_limit_wrong_side',
    sell_stop: 'sell_stop_wrong_side',
} as const satisfies Record<PendingKind, string>;
export const PENDING_INVALID_PRICE_CODES = {
    buy_limit: 'buy_limit_invalid_price',
    buy_stop: 'buy_stop_invalid_price',
    sell_limit: 'sell_limit_invalid_price',
    sell_stop: 'sell_stop_invalid_price',
    unknown: 'order_invalid_price',
} as const satisfies Record<PendingKind | 'unknown', string>;
export type PendingWrongSideCode = (typeof PENDING_WRONG_SIDE_CODES)[PendingKind];
export type PendingInvalidPriceCode = (typeof PENDING_INVALID_PRICE_CODES)[PendingKind | 'unknown'];
