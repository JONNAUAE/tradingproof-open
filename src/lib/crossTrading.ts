export type SymbolRoutes = Readonly<Record<string, string>>;
export interface RouteQuote {
    bid: number;
    ask: number;
    time: number;
}
export const MAX_ROUTES = 50;
export const QUOTE_STALE_MS = 5000;
export const DIVERGENCE_WARN = 0.002;
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const canon = (s: string): string => s.trim().toUpperCase();
const isFiniteNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
export function resolveRoute(routes: SymbolRoutes, analysisSymbol: string): string {
    if (!isNonEmptyString(analysisSymbol))
        return analysisSymbol;
    const dest = routes[canon(analysisSymbol)];
    return isNonEmptyString(dest) ? dest : analysisSymbol;
}
export const routedSymbolFor = resolveRoute;
export function hasRoute(routes: SymbolRoutes, analysisSymbol: string): boolean {
    if (!isNonEmptyString(analysisSymbol))
        return false;
    const dest = routes[canon(analysisSymbol)];
    return isNonEmptyString(dest) && canon(dest) !== canon(analysisSymbol);
}
export function validateRoute(dest: string, validDestinations?: ReadonlySet<string>): boolean {
    if (!isNonEmptyString(dest))
        return false;
    if (!validDestinations)
        return true;
    return validDestinations.has(canon(dest));
}
export function parseRoutes(input: unknown): SymbolRoutes {
    if (!input || typeof input !== 'object' || Array.isArray(input))
        return {};
    const out: Record<string, string> = {};
    let count = 0;
    for (const [rawKey, rawVal] of Object.entries(input as Record<string, unknown>)) {
        if (count >= MAX_ROUTES)
            break;
        if (!isNonEmptyString(rawKey) || !isNonEmptyString(rawVal))
            continue;
        const key = canon(rawKey);
        const val = canon(rawVal);
        if (key === val)
            continue;
        if (key in out)
            continue;
        out[key] = val;
        count++;
    }
    return out;
}
export function serializeRoutes(routes: SymbolRoutes): Record<string, string> {
    return { ...parseRoutes(routes) };
}
export function withRoute(routes: SymbolRoutes, analysisSymbol: string, dest: string): SymbolRoutes {
    if (!isNonEmptyString(analysisSymbol) || !isNonEmptyString(dest))
        return routes;
    const key = canon(analysisSymbol);
    const val = canon(dest);
    if (key === val)
        return withoutRoute(routes, analysisSymbol);
    const base = parseRoutes(routes);
    if (!(key in base) && Object.keys(base).length >= MAX_ROUTES)
        return base;
    return { ...base, [key]: val };
}
export function withoutRoute(routes: SymbolRoutes, analysisSymbol: string): SymbolRoutes {
    if (!isNonEmptyString(analysisSymbol))
        return parseRoutes(routes);
    const key = canon(analysisSymbol);
    const base = parseRoutes(routes);
    if (!(key in base))
        return base;
    const { [key]: _drop, ...rest } = base;
    return rest;
}
export function routeDestinations(routes: SymbolRoutes): string[] {
    return [...new Set(Object.values(parseRoutes(routes)))];
}
export function savedRoutesOf(connections: ReadonlyArray<{
    id: string;
    symbolRoutes?: Record<string, string>;
}> | null | undefined, connectionId: string | null | undefined): Record<string, string> | undefined {
    if (!connectionId || !Array.isArray(connections))
        return undefined;
    const routes = connections.find((c) => c && c.id === connectionId)?.symbolRoutes;
    return routes && typeof routes === 'object' ? routes : undefined;
}
export function quoteDivergence(analysisPrice: number, quote: RouteQuote | null): number | null {
    if (!quote || !isFiniteNum(analysisPrice) || !isFiniteNum(quote.bid) || !isFiniteNum(quote.ask)) {
        return null;
    }
    const mid = (quote.bid + quote.ask) / 2;
    if (!(mid > 0))
        return null;
    return Math.abs(analysisPrice - mid) / mid;
}
export function isDivergenceWarn(fraction: number | null, warn: number = DIVERGENCE_WARN): boolean {
    return fraction !== null && fraction > warn;
}
export function isQuoteStale(quote: RouteQuote | null, nowMs: number, staleMs: number = QUOTE_STALE_MS): boolean {
    if (!quote || !isFiniteNum(quote.time))
        return true;
    return nowMs - quote.time > staleMs;
}
export function quoteSpread(quote: RouteQuote | null): number | null {
    if (!quote || !isFiniteNum(quote.bid) || !isFiniteNum(quote.ask))
        return null;
    const spread = quote.ask - quote.bid;
    return spread >= 0 ? spread : null;
}
