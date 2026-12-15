import { cgPairSymbolMeta, getSymbolMeta, isCoinGeckoPairSymbol } from '@tp/types';
export const SYMBOL_SHEET_PREF_KEY = 'tpopen_symbol_sheet_enabled';
export interface PrefStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
function defaultStorage(): PrefStorage | null {
    try {
        if (typeof window !== 'undefined' && window.localStorage)
            return window.localStorage;
    }
    catch { }
    return null;
}
export function readSymbolSheetPref(storage: PrefStorage | null = defaultStorage()): boolean {
    try {
        const raw = storage?.getItem(SYMBOL_SHEET_PREF_KEY);
        if (raw === '0')
            return false;
        if (raw === '1')
            return true;
        return true;
    }
    catch {
        return true;
    }
}
export function writeSymbolSheetPref(enabled: boolean, storage: PrefStorage | null = defaultStorage()): void {
    try {
        storage?.setItem(SYMBOL_SHEET_PREF_KEY, enabled ? '1' : '0');
    }
    catch { }
}
export type SymbolVenueKey = 'venue' | 'venueForex' | 'venueMetal' | 'venueCommodity' | 'venueIndex' | 'venueFutures' | 'venueCoinGecko';
export function symbolVenueKey(symbol: string): SymbolVenueKey {
    if (isCoinGeckoPairSymbol((symbol || '').trim()))
        return 'venueCoinGecko';
    const meta = getSymbolMeta((symbol || '').trim());
    if (meta?.market === 'um')
        return 'venueFutures';
    if (!meta || meta.source === 'binance')
        return 'venue';
    switch (meta.assetClass) {
        case 'forex': return 'venueForex';
        case 'metal': return 'venueMetal';
        case 'commodity': return 'venueCommodity';
        case 'index': return 'venueIndex';
        default: return 'venue';
    }
}
const KNOWN_QUOTES = ['USDT', 'USDC', 'BUSD', 'BTC', 'ETH'] as const;
function cgPairParts(symbol: string): {
    base: string;
    quote: string;
} | null {
    const meta = cgPairSymbolMeta(symbol);
    if (!meta)
        return null;
    const [base, quote] = String(meta.providerSymbol ?? '').split('/');
    return base && quote ? { base, quote } : null;
}
export function baseAsset(symbol: string): string {
    const cg = cgPairParts(symbol);
    if (cg)
        return cg.base;
    const s = (symbol || '').trim().toUpperCase();
    if (!s)
        return '';
    for (const q of KNOWN_QUOTES) {
        if (s.length > q.length && s.endsWith(q))
            return s.slice(0, s.length - q.length);
    }
    return s;
}
export function quoteAsset(symbol: string): string {
    const cg = cgPairParts(symbol);
    if (cg)
        return cg.quote;
    const s = (symbol || '').trim().toUpperCase();
    for (const q of KNOWN_QUOTES) {
        if (s.length > q.length && s.endsWith(q))
            return q;
    }
    return '';
}
export function monogram(symbol: string): string {
    const base = baseAsset(symbol);
    if (!base)
        return '?';
    return base.length <= 4 ? base : base.slice(0, 2);
}
export interface SheetTicker {
    symbol: string;
    lastPrice: number;
    priceChangePercent: number;
    highPrice: number;
    lowPrice: number;
    volume: number;
    quoteVolume: number;
}
function finite(n: unknown): n is number {
    return typeof n === 'number' && Number.isFinite(n);
}
export function parseSheetTicker(data: unknown, symbol: string): SheetTicker | null {
    if (!Array.isArray(data))
        return null;
    const want = (symbol || '').toUpperCase();
    for (const raw of data) {
        if (!raw || typeof raw !== 'object')
            continue;
        const t = raw as Record<string, unknown>;
        if (t.error)
            continue;
        if (typeof t.symbol !== 'string' || t.symbol.toUpperCase() !== want)
            continue;
        if (finite(t.lastPrice) && finite(t.priceChangePercent) &&
            finite(t.highPrice) && finite(t.lowPrice) &&
            finite(t.volume) && finite(t.quoteVolume)) {
            return {
                symbol: t.symbol.toUpperCase(),
                lastPrice: t.lastPrice,
                priceChangePercent: t.priceChangePercent,
                highPrice: t.highPrice,
                lowPrice: t.lowPrice,
                volume: t.volume,
                quoteVolume: t.quoteVolume,
            };
        }
        return null;
    }
    return null;
}
export const CG_TICKER_TIMEFRAME = '1h';
export const CG_TICKER_CANDLES = 24;
const HOUR_MS = 3600000;
export function cgTickerCandlesUrl(apiUrl: string, symbol: string): string {
    return `${apiUrl}/api/candles?symbol=${encodeURIComponent((symbol || '').trim().toLowerCase())}` +
        `&timeframe=${CG_TICKER_TIMEFRAME}&limit=${CG_TICKER_CANDLES}`;
}
export function cgSheetTickerFromCandles(json: unknown, symbol: string): SheetTicker | null {
    const meta = cgPairSymbolMeta(symbol);
    const list = (json as {
        candles?: unknown;
    } | null)?.candles;
    if (!meta || !Array.isArray(list))
        return null;
    const bars: Array<{
        time: number;
        open: number;
        high: number;
        low: number;
        close: number;
        volume: number;
    }> = [];
    for (const raw of list) {
        if (!raw || typeof raw !== 'object')
            continue;
        const c = raw as Record<string, unknown>;
        if (!finite(c.time) || !finite(c.open) || !finite(c.high) || !finite(c.low) || !finite(c.close) || !finite(c.volume))
            continue;
        if (c.open <= 0 || c.high <= 0 || c.low <= 0 || c.close <= 0 || c.volume < 0)
            continue;
        bars.push({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume });
    }
    if (bars.length === 0)
        return null;
    bars.sort((a, b) => a.time - b.time);
    const last = bars[bars.length - 1]!;
    const from = last.time - (CG_TICKER_CANDLES - 1) * HOUR_MS;
    const win = bars.filter((b) => b.time >= from);
    const ref = win[0]!.open;
    let high = -Infinity;
    let low = Infinity;
    let quoteVolume = 0;
    let volume = 0;
    for (const b of win) {
        high = Math.max(high, b.high, b.open, b.close);
        low = Math.min(low, b.low, b.open, b.close);
        quoteVolume += b.volume;
        volume += b.volume / ((b.high + b.low + b.close) / 3);
    }
    return {
        symbol: meta.id,
        lastPrice: last.close,
        priceChangePercent: ((last.close - ref) / ref) * 100,
        highPrice: high,
        lowPrice: low,
        volume,
        quoteVolume,
    };
}
export function fmtSheetPrice(n: number): string {
    if (!Number.isFinite(n) || n <= 0)
        return '—';
    if (n >= 1000)
        return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (n >= 1)
        return n.toFixed(2);
    return n.toPrecision(4);
}
export function fmtCompact(n: number): string {
    if (!Number.isFinite(n) || n < 0)
        return '—';
    const units: Array<[
        number,
        string
    ]> = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    for (const [div, suffix] of units) {
        if (n >= div) {
            const v = n / div;
            const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
            return `${v.toFixed(digits)}${suffix}`;
        }
    }
    return n % 1 === 0 ? String(n) : n.toFixed(2);
}
export function fmtSheetPct(n: number): string {
    if (!Number.isFinite(n))
        return '—';
    const sign = n < 0 ? '' : '+';
    return `${sign}${n.toFixed(2)}%`;
}
export function changeTone(n: number): 'pos' | 'neg' | 'flat' {
    if (!Number.isFinite(n) || n === 0)
        return 'flat';
    return n > 0 ? 'pos' : 'neg';
}
