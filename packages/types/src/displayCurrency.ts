export const DISPLAY_CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD', 'AED'] as const;
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];
export const DEFAULT_DISPLAY_CURRENCY: DisplayCurrency = 'USD';
export function isDisplayCurrency(x: unknown): x is DisplayCurrency {
    return typeof x === 'string' && (DISPLAY_CURRENCIES as readonly string[]).includes(x);
}
export const DISPLAY_RATE_SOURCES: Readonly<Record<Exclude<DisplayCurrency, 'USD'>, {
    symbol: string;
    invert: boolean;
}>> = {
    EUR: { symbol: 'EURUSD', invert: true },
    GBP: { symbol: 'GBPUSD', invert: true },
    JPY: { symbol: 'USDJPY', invert: false },
    CHF: { symbol: 'USDCHF', invert: false },
    AUD: { symbol: 'AUDUSD', invert: true },
    CAD: { symbol: 'USDCAD', invert: false },
    NZD: { symbol: 'NZDUSD', invert: true },
    AED: { symbol: 'USDAED', invert: false },
};
export const AED_USD_PEG = 3.6725;
export type DisplayRateSource = 'identity' | 'twelvedata' | 'peg';
export interface DisplayRate {
    currency: DisplayCurrency;
    perUsd: number;
    source: DisplayRateSource;
    pair: string | null;
    asOf: number | null;
}
export interface DisplayRatesPayload {
    base: 'USD';
    rates: DisplayRate[];
    unavailable: DisplayCurrency[];
    generatedAt: string;
}
export function usdRateFromClose(close: unknown, invert: boolean): number | null {
    const n = typeof close === 'number' ? close : Number(close);
    if (!Number.isFinite(n) || n <= 0)
        return null;
    const r = invert ? 1 / n : n;
    return Number.isFinite(r) && r > 0 ? r : null;
}
export function displayRateMap(rates: ReadonlyArray<Pick<DisplayRate, 'currency' | 'perUsd'>>): Record<string, number> {
    const out: Record<string, number> = { USD: 1 };
    for (const r of rates) {
        if (isDisplayCurrency(r.currency) && Number.isFinite(r.perUsd) && r.perUsd > 0)
            out[r.currency] = r.perUsd;
    }
    return out;
}
export function quoteCurrencyOf(meta: {
    id: string;
    assetClass: string;
}): {
    currency: string;
    approx: boolean;
} | null {
    const id = String(meta.id || '').toUpperCase();
    if (meta.assetClass === 'crypto') {
        if (id.endsWith('USDT'))
            return { currency: 'USD', approx: true };
        if (id.endsWith('USD'))
            return { currency: 'USD', approx: false };
        return null;
    }
    if (/^[A-Z]{6}$/.test(id))
        return { currency: id.slice(3), approx: false };
    return null;
}
export function convertAmount(amount: number, from: string, to: string, rates: Readonly<Record<string, number>>): number | null {
    if (typeof amount !== 'number' || !Number.isFinite(amount))
        return null;
    const f = String(from).toUpperCase();
    const t = String(to).toUpperCase();
    if (f === t)
        return amount;
    const rf = f === 'USD' ? 1 : rates[f];
    const rt = t === 'USD' ? 1 : rates[t];
    if (!(typeof rf === 'number' && rf > 0 && Number.isFinite(rf)))
        return null;
    if (!(typeof rt === 'number' && rt > 0 && Number.isFinite(rt)))
        return null;
    const out = (amount / rf) * rt;
    return Number.isFinite(out) ? out : null;
}
