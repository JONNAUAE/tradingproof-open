import { TIMEFRAME_IDS, TD_CATALOG_SYMBOL_IDS, parseTimeframe, isBrokerSecondsTimeframe, toCatalogTimeframe, type TimeframeId } from '@tp/types';
type Timeframe = TimeframeId;
import { FALLBACK_SYMBOLS } from '@/hooks/useAvailableSymbols';
export const DEEP_LINK_TIMEFRAMES: readonly Timeframe[] = TIMEFRAME_IDS;
export interface DeepLinkParams {
    symbol: string | null;
    tf: Timeframe | null;
}
export const CHART_SYMBOLS: readonly string[] = Object.freeze([...FALLBACK_SYMBOLS, ...TD_CATALOG_SYMBOL_IDS]);
const CHART_SYMBOL_SET: ReadonlySet<string> = new Set(CHART_SYMBOLS.map(s => s.toUpperCase()));
export function normalizeSymbolParam(raw: string | null | undefined, validSymbols: readonly string[] = CHART_SYMBOLS): string | null {
    if (!raw)
        return null;
    const upper = raw.trim().toUpperCase();
    if (!upper)
        return null;
    const known = validSymbols === CHART_SYMBOLS
        ? CHART_SYMBOL_SET.has(upper)
        : validSymbols.some(s => s.toUpperCase() === upper);
    return known ? upper.toLowerCase() : null;
}
export function normalizeTfParam(raw: string | null | undefined): Timeframe | null {
    return parseTimeframe(raw);
}
export function parseDeepLink(search: string, validSymbols: readonly string[] = CHART_SYMBOLS): DeepLinkParams {
    const params = new URLSearchParams(search);
    return {
        symbol: normalizeSymbolParam(params.get('symbol'), validSymbols),
        tf: normalizeTfParam(params.get('tf')),
    };
}
export function urlTimeframe(tf: string): string {
    const clean = tf.trim();
    return isBrokerSecondsTimeframe(clean) ? toCatalogTimeframe(clean) : clean;
}
export function hasDeepLinkParams(search: string): boolean {
    const params = new URLSearchParams(search);
    return params.has('symbol') || params.has('tf');
}
export function buildDeepLinkSearch(currentSearch: string, symbol: string, tf: string): string {
    const params = new URLSearchParams(currentSearch);
    params.set('symbol', symbol.trim().toUpperCase());
    params.set('tf', urlTimeframe(tf));
    const s = params.toString();
    return s ? `?${s}` : '';
}
export function buildDashboardDeepLinkUrl(symbol: string, tf: string): string {
    return `/dashboard${buildDeepLinkSearch('', symbol, tf)}`;
}
