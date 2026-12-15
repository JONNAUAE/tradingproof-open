import { categoryFor, cgPairSymbolMeta, getSymbolMeta } from '@tp/types';
import { symbolDisplayParts } from '@/lib/symbolFormat';
export const COMMODITY_NAME_BASES = ['XAU', 'XAG', 'XPT', 'XPD', 'HG1', 'WTI', 'XBR', 'URALS', 'GAU', 'XAGG'] as const;
export type CommodityNameBase = (typeof COMMODITY_NAME_BASES)[number];
const BASES = new Set<string>(COMMODITY_NAME_BASES);
const COMMODITY_CATEGORIES = new Set<string>(['metal', 'energy', 'commodity_other']);
export function commodityBase(id: string): CommodityNameBase | null {
    if (!id || !COMMODITY_CATEGORIES.has(String(categoryFor(id))))
        return null;
    const meta = getSymbolMeta(id);
    if (!meta)
        return null;
    const base = (meta.providerSymbol.split('/')[0] ?? '').toUpperCase();
    return BASES.has(base) ? (base as CommodityNameBase) : null;
}
const FUTURES_EXAMPLE_BASES: Readonly<Record<string, CommodityNameBase>> = {
    XAUUSDT: 'XAU', XAGUSDT: 'XAG', CLUSDT: 'WTI', BZUSDT: 'XBR',
};
export function futuresExampleBase(id: string): CommodityNameBase | null {
    return FUTURES_EXAMPLE_BASES[String(id ?? '').toUpperCase()] ?? null;
}
export function pairLabel(id: string): string {
    const cg = cgPairSymbolMeta(id);
    if (cg)
        return cg.display;
    const meta = getSymbolMeta(id);
    if (meta && meta.assetClass !== 'crypto')
        return meta.display;
    const up = String(id ?? '').toUpperCase();
    const { base, quote } = symbolDisplayParts(up);
    return base && quote && up === `${base}${quote}` ? `${base}/${quote}` : up;
}
export function joinExamples(labels: readonly string[]): string {
    const s = labels.join(', ');
    return s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s;
}
