export type OfLocale = 'es' | 'en';
const INTL_LOCALE: Record<OfLocale, string> = { es: 'es-ES', en: 'en-US' };
const cache = new Map<string, Intl.NumberFormat>();
function nf(locale: OfLocale, digits: number): Intl.NumberFormat {
    const key = `${locale}|${digits}`;
    let f = cache.get(key);
    if (!f) {
        const opts = { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' } as unknown as Intl.NumberFormatOptions;
        f = new Intl.NumberFormat(INTL_LOCALE[locale], opts);
        cache.set(key, f);
    }
    return f;
}
export function ofLocaleOf(raw: string | null | undefined): OfLocale {
    return String(raw ?? '').toLowerCase().startsWith('es') ? 'es' : 'en';
}
export function fmtNum(v: number, digits: number, locale: OfLocale): string {
    return nf(locale, Math.max(0, Math.min(8, Math.floor(digits)))).format(v);
}
export function fmtVol(v: number, locale: OfLocale): string {
    const a = Math.abs(v);
    if (a >= 10000)
        return fmtNum(v / 1000, 0, locale) + 'k';
    if (a >= 1000)
        return fmtNum(v / 1000, 1, locale) + 'k';
    if (a >= 100)
        return fmtNum(v, 0, locale);
    if (a >= 10)
        return fmtNum(v, 1, locale);
    return fmtNum(v, 2, locale);
}
export function fmtSigned(v: number, locale: OfLocale): string {
    return (v >= 0 ? '+' : '−') + fmtVol(Math.abs(v), locale);
}
export function fmtUsd(n: number, locale: OfLocale): string {
    if (Math.abs(n) >= 1e6)
        return 'US$' + fmtNum(n / 1e6, 1, locale) + ' M';
    return 'US$' + fmtNum(n / 1e3, 0, locale) + ' k';
}
export function priceDigits(bin: number, tick: number): number {
    if (bin >= 1)
        return 0;
    const d = Math.ceil(-Math.log10(tick) - 1e-9);
    return Math.max(0, Math.min(8, d));
}
const timeCache = new Map<string, Intl.DateTimeFormat>();
export function fmtClock(t: number, locale: OfLocale, timeZone: string): string {
    const key = `${locale}|${timeZone}`;
    let f = timeCache.get(key);
    if (!f) {
        try {
            f = new Intl.DateTimeFormat(INTL_LOCALE[locale], { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
        }
        catch {
            f = new Intl.DateTimeFormat(INTL_LOCALE[locale], { hour: '2-digit', minute: '2-digit', hour12: false });
        }
        timeCache.set(key, f);
    }
    return f.format(t);
}
