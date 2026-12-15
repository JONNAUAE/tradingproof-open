import { cgPairSymbolMeta, getSymbolMeta, decimalsForPrice, pipForDecimals, runtimeSymbolMeta } from '@tp/types';
const OBSERVED_KEY = 'tpopen_td_precision_v1';
function persistObserved(id: string, decimals: number): void {
    try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(OBSERVED_KEY) : null;
        const map: Record<string, number> = raw ? JSON.parse(raw) : {};
        if (map[id] === decimals)
            return;
        map[id] = decimals;
        localStorage.setItem(OBSERVED_KEY, JSON.stringify(map));
    }
    catch { }
}
function setPrecision(symbol: string, decimals: number): boolean {
    const meta = getSymbolMeta(symbol);
    if (!meta || meta.precisionSource !== 'rule')
        return false;
    const quote = meta.display.split('/')[1] ?? '';
    meta.quotePrecision = decimals;
    meta.pipSize = meta.assetClass === 'forex' && quote === 'JPY' ? 0.01 : pipForDecimals(decimals, meta.assetClass === 'forex' ? 'fx' : 'commodity');
    meta.precisionSource = 'price';
    return true;
}
export function applyObservedPrecision(symbol: string, price: number): boolean {
    const d = decimalsForPrice(price);
    if (d == null)
        return false;
    const meta = getSymbolMeta(symbol);
    if (!setPrecision(symbol, d))
        return false;
    if (meta)
        persistObserved(meta.id, d);
    return true;
}
export function needsObservedPrecision(symbol: string): boolean {
    return getSymbolMeta(symbol)?.precisionSource === 'rule';
}
export function loadObservedPrecisions(): number {
    let n = 0;
    try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(OBSERVED_KEY) : null;
        const map: Record<string, number> = raw ? JSON.parse(raw) : {};
        for (const [id, d] of Object.entries(map)) {
            if (Number.isInteger(d) && d >= 2 && d <= 8 && setPrecision(id, d))
                n++;
        }
    }
    catch { }
    return n;
}
if (typeof window !== 'undefined')
    loadObservedPrecisions();
export function autoQuotePrecisionFor(symbol: string): number | null {
    const open = runtimeSymbolMeta(symbol);
    if (open)
        return open.quotePrecision;
    const meta = getSymbolMeta(symbol);
    if (!meta || meta.assetClass === 'crypto')
        return null;
    return meta.quotePrecision;
}
export function displayFor(symbol: string): string {
    const cg = cgPairSymbolMeta(symbol);
    if (cg)
        return cg.display;
    const meta = getSymbolMeta(symbol);
    return meta && meta.assetClass !== 'crypto' ? meta.display : symbol;
}
export function shortDisplayFor(symbol: string): string {
    const cg = cgPairSymbolMeta(symbol);
    if (cg)
        return cg.providerSymbol;
    const meta = getSymbolMeta(symbol);
    return meta && meta.assetClass !== 'crypto' ? meta.display : symbol.replace('USDT', '');
}
export function symbolDisplayParts(symbol: string): {
    base: string;
    quote: string;
} {
    const cg = cgPairSymbolMeta(symbol);
    if (cg) {
        const [base = cg.id, quote = ''] = cg.providerSymbol.split('/');
        return { base, quote };
    }
    const meta = getSymbolMeta(symbol);
    if (meta && meta.assetClass !== 'crypto') {
        const i = meta.display.indexOf('/');
        if (i > 0)
            return { base: meta.display.slice(0, i), quote: meta.display.slice(i + 1) };
        return { base: meta.display, quote: '' };
    }
    return { base: symbol.replace('USDT', ''), quote: 'USDT' };
}
export function fmtUntilOpen(ms: number): string {
    if (!Number.isFinite(ms) || ms <= 0)
        return '0m';
    const totalMin = Math.ceil(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h <= 0)
        return `${m}m`;
    return `${h}h ${m}m`;
}
export const FX_CHART_I18N_KEYS = [
    'marketClosed.label',
    'marketClosed.opensIn',
    'symbolGroups.crypto',
    'symbolGroups.forex',
    'symbolGroups.metals',
    'symbolGroups.indices',
    'noRealVolume',
] as const;
