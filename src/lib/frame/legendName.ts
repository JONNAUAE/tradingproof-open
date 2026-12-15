import { getSymbolMeta, ofSpecFor } from '@tp/types';
export function stripVenueMark(name: string): string {
    return name.replace(/\s*\(Binance\)\s*$/u, '').trim();
}
export function isFuturesMarketSymbol(symbol: string): boolean {
    return getSymbolMeta(symbol)?.market === 'um';
}
export function futuresLegendName(symbol: string, locale: string, i18nName: string | null): string | null {
    if (!isFuturesMarketSymbol(symbol))
        return null;
    const lang = locale === 'es' ? 'es' : 'en';
    const spec = ofSpecFor(symbol);
    if (spec)
        return spec.name[lang];
    if (i18nName) {
        const n = stripVenueMark(i18nName);
        if (n)
            return n;
    }
    const reg = getSymbolMeta(symbol)?.name;
    if (reg) {
        const n = stripVenueMark(reg);
        if (n)
            return n;
    }
    return null;
}
