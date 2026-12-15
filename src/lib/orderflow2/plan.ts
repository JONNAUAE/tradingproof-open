import { OF_CORE_SPECS } from '@tp/types';
export type Of2Tier = 'free' | 'pro' | 'quant';
export const OF2_MIN_TIER = 'free' as const;
const DAY_MS = 86400000;
export const OF2_LIVE_GRACE_MS = 2 * 60000;
export const OF2_ALL_SYMBOLS: readonly string[] = Object.freeze(OF_CORE_SPECS.map((s) => s.symbol));
export const OF2_FREE_SYMBOLS: readonly string[] = Object.freeze(['BTCUSDT', 'XAUUSDT']);
export interface Of2PlanLimits {
    enabled: boolean;
    symbols: readonly string[];
    historyMs: number;
}
export const OF2_PLAN: Readonly<Record<Of2Tier, Of2PlanLimits>> = Object.freeze({
    free: Object.freeze({ enabled: true, symbols: OF2_FREE_SYMBOLS, historyMs: 0 }),
    pro: Object.freeze({ enabled: true, symbols: OF2_ALL_SYMBOLS, historyMs: 7 * DAY_MS }),
    quant: Object.freeze({ enabled: true, symbols: OF2_ALL_SYMBOLS, historyMs: 30 * DAY_MS }),
});
const TIERS: readonly Of2Tier[] = ['free', 'pro', 'quant'];
export function of2TierOf(tier: unknown): Of2Tier {
    return tier === 'pro' || tier === 'quant' ? tier : 'free';
}
export function of2PlanFor(tier: unknown): Of2PlanLimits {
    return OF2_PLAN[of2TierOf(tier)];
}
export function of2PlanAllows(tier: unknown): boolean {
    return of2PlanFor(tier).enabled;
}
export function of2PlanHasHistory(tier: unknown): boolean {
    const p = of2PlanFor(tier);
    return p.enabled && p.historyMs > 0;
}
export function of2PlanAllowsSymbol(tier: unknown, symbol: unknown): boolean {
    if (typeof symbol !== 'string')
        return false;
    const p = of2PlanFor(tier);
    return p.enabled && p.symbols.includes(symbol.toUpperCase());
}
export function of2TierForSymbol(symbol: unknown): Of2Tier | null {
    if (typeof symbol !== 'string')
        return null;
    for (const t of TIERS)
        if (of2PlanAllowsSymbol(t, symbol))
            return t;
    return null;
}
export function of2TierForHistory(ageMs: number): Of2Tier | null {
    for (const t of TIERS)
        if (ageMs <= OF2_PLAN[t].historyMs + OF2_LIVE_GRACE_MS)
            return t;
    return null;
}
export function of2EarliestMs(tier: unknown, now: number): number {
    return now - of2PlanFor(tier).historyMs - OF2_LIVE_GRACE_MS;
}
export function of2NextHistoryTier(tier: unknown): Of2Tier | null {
    const t = of2TierOf(tier);
    return t === 'free' ? 'pro' : t === 'pro' ? 'quant' : null;
}
