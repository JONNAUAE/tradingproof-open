import { cgPairSymbolMeta } from '@tp/types';
import { isOpenSymbol } from '@/open/symbols';
export interface CoinMeta {
    color: string;
    glyph?: string;
}
const META: Record<string, CoinMeta> = {
    BTC: { color: '#F7931A', glyph: '₿' },
    ETH: { color: '#627EEA', glyph: 'Ξ' },
    BNB: { color: '#F3BA2F' },
    XRP: { color: '#4A5568' },
    LTC: { color: '#345D9D', glyph: 'Ł' },
    LINK: { color: '#2A5ADA' },
    ADA: { color: '#0033AD', glyph: '₳' },
    DOT: { color: '#E6007A' },
    DOGE: { color: '#C2A633', glyph: 'Ð' },
    UNI: { color: '#FF007A' },
    ATOM: { color: '#5064FB' },
    FTM: { color: '#1969FF' },
    SOL: { color: 'grad' },
    CBBTC: { color: '#0052FF', glyph: '₿' },
    AVAX: { color: '#E84142' },
    NEAR: { color: '#4B5563' },
    MATIC: { color: '#8247E5' },
    POL: { color: '#8247E5' },
    SAND: { color: '#00ADEF' },
    MANA: { color: '#FF2D55' },
    AXS: { color: '#0055D5' },
    INJ: { color: '#00A3FF' },
    ARB: { color: '#28A0F0' },
    OP: { color: '#FF0420' },
    SUI: { color: '#4DA2FF' },
    PEPE: { color: '#4C9641' },
    SHIB: { color: '#FFA409' },
    WIF: { color: '#C99C6A' },
};
const COIN_LOGOS = new Set<string>([
    'BTC', 'ETH', 'BNB', 'XRP', 'LTC', 'LINK', 'ADA', 'DOT', 'DOGE', 'UNI', 'ATOM', 'FTM',
    'SOL', 'AVAX', 'NEAR', 'MATIC', 'POL', 'SAND', 'MANA', 'AXS', 'ARB', 'OP', 'SUI', 'PEPE', 'SHIB',
]);
const QUOTE_RE = /(USDT|USDC|BUSD|FDUSD|USD)$/;
export function baseAssetOf(symbol: string): string {
    if (!symbol)
        return '';
    const s = symbol.toUpperCase();
    const cg = cgPairSymbolMeta(s);
    if (cg)
        return (cg.providerSymbol.split('/')[0] ?? s).toUpperCase();
    return s.replace(QUOTE_RE, '') || s;
}
function colorFromTicker(t: string): string {
    let h = 0;
    for (let i = 0; i < t.length; i++)
        h = (h * 31 + t.charCodeAt(i)) % 360;
    return `hsl(${h} 55% 45%)`;
}
export function coinMetaFor(symbol: string): CoinMeta {
    const base = baseAssetOf(symbol);
    return META[base] ?? { color: colorFromTicker(base) };
}
export function hasCoinLogo(symbol: string): boolean {
    if (isOpenSymbol(symbol))
        return false;
    return COIN_LOGOS.has(baseAssetOf(symbol));
}
export function coinLogoSrc(symbol: string): string {
    return `/coins/${baseAssetOf(symbol).toLowerCase()}.svg`;
}
