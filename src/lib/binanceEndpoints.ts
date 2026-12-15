import { binanceMarketFor, type BinanceMarket } from '@tp/types';
export const BINANCE_SPOT_KLINES_REST = 'https://data-api.binance.vision/api/v3/klines';
export const BINANCE_SPOT_WS = 'wss://data-stream.binance.vision/ws';
export const BINANCE_SPOT_REST_ORIGIN = 'https://data-api.binance.vision';
export const BINANCE_SPOT_WS_ORIGIN = 'https://data-stream.binance.vision';
export const BINANCE_UM_KLINES_REST = 'https://fapi.binance.com/fapi/v1/klines';
export const BINANCE_UM_WS = 'wss://fstream.binance.com/market/ws';
export const BINANCE_UM_MAX_KLINES_LIMIT = 1500;
let _publishedFutures: ReadonlySet<string> = new Set();
let _publishedVersion = 0;
const _publishedListeners = new Set<() => void>();
export function setPublishedFuturesSymbols(ids: Iterable<string>): void {
    const next = new Set<string>();
    for (const raw of ids) {
        const id = String(raw ?? '').toUpperCase();
        if (binanceMarketFor(id) === 'um')
            next.add(id);
    }
    const same = next.size === _publishedFutures.size && [...next].every((id) => _publishedFutures.has(id));
    _publishedFutures = next;
    if (same)
        return;
    _publishedVersion++;
    for (const cb of [..._publishedListeners])
        cb();
}
export function publishedFuturesVersion(): number {
    return _publishedVersion;
}
export function subscribePublishedFutures(cb: () => void): () => void {
    _publishedListeners.add(cb);
    return () => { _publishedListeners.delete(cb); };
}
export function binanceFallbackMarket(symbol: string): BinanceMarket {
    return binanceMarketFor(symbol) === 'um' && _publishedFutures.has(String(symbol ?? '').toUpperCase()) ? 'um' : 'spot';
}
export function binanceKlinesRestBase(symbol: string, market: BinanceMarket = binanceFallbackMarket(symbol)): string {
    return market === 'um' ? BINANCE_UM_KLINES_REST : BINANCE_SPOT_KLINES_REST;
}
export function binanceWsBase(symbol: string, market: BinanceMarket = binanceFallbackMarket(symbol)): string {
    return market === 'um' ? BINANCE_UM_WS : BINANCE_SPOT_WS;
}
export function binanceKlinesLimitFor(symbol: string, limit: number, market: BinanceMarket = binanceFallbackMarket(symbol)): number {
    return market === 'um' ? Math.min(limit, BINANCE_UM_MAX_KLINES_LIMIT) : limit;
}
export function binanceKlinesUrl(symbol: string, interval: string, limit: number, endTime?: number, market: BinanceMarket = binanceFallbackMarket(symbol)): string {
    const end = endTime === undefined ? '' : `&endTime=${endTime}`;
    return `${binanceKlinesRestBase(symbol, market)}?symbol=${symbol.toUpperCase()}&interval=${interval}${end}&limit=${binanceKlinesLimitFor(symbol, limit, market)}`;
}
export function binanceStreamUrl(symbol: string, stream: string, market: BinanceMarket = binanceFallbackMarket(symbol)): string {
    return `${binanceWsBase(symbol, market)}/${stream}`;
}
