import { TD_FOREX_PAIRS_BY_GROUP, TD_COMMODITIES, TD_PRICE_DECIMALS, type TdForexGroup } from './tdCatalog';
import { ofCgSpecFor, ofSpecFor } from './orderflow2';
export type AssetClass = 'crypto' | 'forex' | 'metal' | 'commodity' | 'index' | 'stock';
export type SymbolSource = 'binance' | 'twelvedata' | 'broker' | 'coingecko';
export type BinanceMarket = 'spot' | 'um';
export type SymbolSession = '24/7' | 'fx' | 'metal' | 'energy' | 'index_globex' | 'index_de' | 'index_uk';
export type SymbolCategory = 'crypto' | 'fx_major' | 'fx_minor' | 'fx_exotic' | 'metal' | 'energy' | 'commodity_other' | 'index' | 'stock';
export const SYMBOL_CATEGORIES: readonly SymbolCategory[] = [
    'crypto', 'fx_major', 'fx_minor', 'fx_exotic', 'metal', 'energy', 'commodity_other', 'index', 'stock',
];
export interface SymbolMeta {
    id: string;
    display: string;
    assetClass: AssetClass;
    source: SymbolSource;
    quotePrecision: number;
    pipSize: number;
    session: SymbolSession;
    providerSymbol: string;
    category?: SymbolCategory;
    name?: string;
    precisionSource?: 'price' | 'rule' | 'class';
    market?: BinanceMarket;
    attribution?: string;
}
function crypto(id: string, quotePrecision: number): SymbolMeta {
    return {
        id,
        display: id.replace('USDT', ''),
        assetClass: 'crypto',
        source: 'binance',
        quotePrecision,
        pipSize: Number((10 ** -quotePrecision).toFixed(quotePrecision)),
        session: '24/7',
        providerSymbol: id,
    };
}
function fx(base: string, quote: string, opts: {
    assetClass?: AssetClass;
    quotePrecision?: number;
    pipSize?: number;
    session?: SymbolSession;
} = {}): SymbolMeta {
    const isJpy = quote === 'JPY';
    const quotePrecision = opts.quotePrecision ?? (isJpy ? 3 : 5);
    const pipSize = opts.pipSize ?? (isJpy ? 0.01 : 0.0001);
    return {
        id: `${base}${quote}`,
        display: `${base}/${quote}`,
        assetClass: opts.assetClass ?? 'forex',
        source: 'twelvedata',
        quotePrecision,
        pipSize,
        session: opts.session ?? 'fx',
        providerSymbol: `${base}/${quote}`,
    };
}
export const CRYPTO_SYMBOL_METAS: readonly SymbolMeta[] = [
    crypto('BTCUSDT', 2), crypto('ETHUSDT', 2), crypto('BNBUSDT', 2),
    crypto('XRPUSDT', 4), crypto('LTCUSDT', 2),
    crypto('LINKUSDT', 3), crypto('ADAUSDT', 4), crypto('DOTUSDT', 3),
    crypto('DOGEUSDT', 5), crypto('UNIUSDT', 3),
    crypto('ATOMUSDT', 3), crypto('FTMUSDT', 4), crypto('SOLUSDT', 2),
    crypto('AVAXUSDT', 2), crypto('NEARUSDT', 3),
    crypto('MATICUSDT', 4), crypto('SANDUSDT', 4), crypto('MANAUSDT', 4),
    crypto('AXSUSDT', 3), crypto('INJUSDT', 3),
    crypto('ARBUSDT', 4), crypto('OPUSDT', 4), crypto('SUIUSDT', 4),
    crypto('PEPEUSDT', 8), crypto('SHIBUSDT', 8), crypto('WIFUSDT', 4),
];
export const FOREX_METAL_SYMBOL_METAS: readonly SymbolMeta[] = [
    fx('EUR', 'USD'), fx('USD', 'JPY'), fx('GBP', 'USD'), fx('USD', 'CHF'),
    fx('AUD', 'USD'), fx('USD', 'CAD'), fx('NZD', 'USD'),
    fx('EUR', 'GBP'), fx('EUR', 'JPY'), fx('GBP', 'JPY'), fx('EUR', 'CHF'),
    fx('AUD', 'JPY'), fx('EUR', 'AUD'), fx('GBP', 'AUD'), fx('CHF', 'JPY'),
    fx('XAU', 'USD', { assetClass: 'metal', quotePrecision: 2, pipSize: 0.01, session: 'metal' }),
    fx('XAG', 'USD', { assetClass: 'metal', quotePrecision: 3, pipSize: 0.001, session: 'metal' }),
];
export function decimalsForPrice(price: number): number | null {
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0)
        return null;
    return Math.min(8, Math.max(2, 5 - Math.floor(Math.log10(price))));
}
export function pipForDecimals(decimals: number, kind: 'fx' | 'commodity'): number {
    const exp = kind === 'fx' ? (decimals === 4 ? 4 : Math.max(1, decimals - 1)) : decimals;
    return Number((10 ** -exp).toFixed(exp));
}
const GOLD_LIKE = new Set(['XAU', 'XPT', 'XPD', 'GAU']);
const SILVER_LIKE = new Set(['XAG', 'XAGG']);
const COPPER_LIKE = new Set(['HG1']);
export function tdPrecisionFor(base: string, quote: string, category: SymbolCategory, observed: number | undefined): {
    quotePrecision: number;
    pipSize: number;
    precisionSource: 'price' | 'rule' | 'class';
} {
    const B = base.toUpperCase();
    if (GOLD_LIKE.has(B))
        return { quotePrecision: 2, pipSize: 0.01, precisionSource: 'class' };
    if (SILVER_LIKE.has(B))
        return { quotePrecision: 3, pipSize: 0.001, precisionSource: 'class' };
    if (COPPER_LIKE.has(B))
        return { quotePrecision: 4, pipSize: 0.0001, precisionSource: 'class' };
    if (category === 'energy')
        return { quotePrecision: 2, pipSize: 0.01, precisionSource: 'class' };
    const kind: 'fx' | 'commodity' = category === 'metal' || category === 'commodity_other' ? 'commodity' : 'fx';
    if (typeof observed === 'number') {
        const pip = kind === 'fx' && quote === 'JPY' ? 0.01 : pipForDecimals(observed, kind);
        return { quotePrecision: observed, pipSize: pip, precisionSource: 'price' };
    }
    if (quote === 'JPY')
        return { quotePrecision: 3, pipSize: 0.01, precisionSource: 'rule' };
    return { quotePrecision: 5, pipSize: 0.0001, precisionSource: 'rule' };
}
function tdPrecision(provider: string, base: string, quote: string, category: SymbolCategory): {
    quotePrecision: number;
    pipSize: number;
    precisionSource: 'price' | 'rule' | 'class';
} {
    return tdPrecisionFor(base, quote, category, TD_PRICE_DECIMALS[provider]);
}
export function tdProviderToId(provider: string): string {
    return provider.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}
export const FX_MAJOR_CURRENCIES: ReadonlySet<string> = new Set(['EUR', 'JPY', 'GBP', 'CHF', 'AUD', 'CAD', 'NZD']);
export function fxCategoryFor(base: string, quote: string): SymbolCategory {
    const b = base.toUpperCase();
    const q = quote.toUpperCase();
    if ((b === 'USD' && FX_MAJOR_CURRENCIES.has(q)) || (q === 'USD' && FX_MAJOR_CURRENCIES.has(b)))
        return 'fx_major';
    if (FX_MAJOR_CURRENCIES.has(b) && FX_MAJOR_CURRENCIES.has(q))
        return 'fx_minor';
    return 'fx_exotic';
}
function commodityCategory(providerCategory: string): SymbolCategory {
    if (/metal/i.test(providerCategory))
        return 'metal';
    if (/energy/i.test(providerCategory))
        return 'energy';
    return 'commodity_other';
}
function buildTdCatalogMetas(): SymbolMeta[] {
    const taken = new Set<string>([...CRYPTO_SYMBOL_METAS, ...FOREX_METAL_SYMBOL_METAS].map(m => m.id));
    const out: SymbolMeta[] = [];
    const push = (m: SymbolMeta) => {
        if (taken.has(m.id) || !/^[A-Z0-9]{2,20}$/.test(m.id))
            return;
        taken.add(m.id);
        out.push(m);
    };
    for (const g of Object.keys(TD_FOREX_PAIRS_BY_GROUP) as TdForexGroup[]) {
        for (const provider of TD_FOREX_PAIRS_BY_GROUP[g].split(/\s+/)) {
            if (!provider)
                continue;
            const [base, quote = ''] = provider.split('/');
            const category = fxCategoryFor(base, quote);
            push({
                id: tdProviderToId(provider),
                display: provider,
                assetClass: 'forex',
                source: 'twelvedata',
                ...tdPrecision(provider, base, quote, category),
                session: 'fx',
                providerSymbol: provider,
                category,
            });
        }
    }
    for (const [provider, name, providerCategory] of TD_COMMODITIES) {
        const [base, quote = ''] = provider.split('/');
        const category = commodityCategory(providerCategory);
        push({
            id: tdProviderToId(provider),
            display: provider,
            assetClass: category === 'metal' ? 'metal' : 'commodity',
            source: 'twelvedata',
            ...tdPrecision(provider, base, quote, category),
            session: category === 'energy' ? 'energy' : 'metal',
            providerSymbol: provider,
            category,
            name,
        });
    }
    return out;
}
export const TD_EXTRA_SYMBOL_METAS: readonly SymbolMeta[] = buildTdCatalogMetas();
export const TD_CATALOG_SYMBOL_METAS: readonly SymbolMeta[] = [...FOREX_METAL_SYMBOL_METAS, ...TD_EXTRA_SYMBOL_METAS];
function brokerIndex(id: string, name: string, session: SymbolSession): SymbolMeta {
    return {
        id,
        display: id,
        assetClass: 'index',
        source: 'broker',
        quotePrecision: 2,
        pipSize: 1,
        session,
        providerSymbol: id,
        name,
    };
}
export const INDEX_SYMBOL_METAS: readonly SymbolMeta[] = [
    brokerIndex('NAS100', 'US Tech 100', 'index_globex'),
    brokerIndex('US30', 'Wall Street 30', 'index_globex'),
    brokerIndex('US500', 'US 500', 'index_globex'),
    brokerIndex('GER40', 'Germany 40', 'index_de'),
    brokerIndex('UK100', 'UK 100', 'index_uk'),
    brokerIndex('JP225', 'Japan 225', 'index_globex'),
];
export function decimalsFromTick(tick: number): number {
    if (!(typeof tick === 'number' && Number.isFinite(tick) && tick > 0))
        throw new Error(`tick inválido: ${tick}`);
    const s = tick.toFixed(12).replace(/0+$/, '');
    const dot = s.indexOf('.');
    return dot < 0 || dot === s.length - 1 ? 0 : s.length - dot - 1;
}
function binanceUm(id: string, assetClass: AssetClass, category: SymbolCategory, name: string, tick = 0.01): SymbolMeta {
    return {
        id,
        display: id,
        assetClass,
        source: 'binance',
        quotePrecision: decimalsFromTick(tick),
        pipSize: tick,
        session: '24/7',
        providerSymbol: id,
        category,
        name,
        market: 'um',
    };
}
export const FUTURES_SYMBOL_METAS: readonly SymbolMeta[] = [
    binanceUm('XAUUSDT', 'metal', 'metal', 'Gold (Binance)'),
    binanceUm('XAGUSDT', 'metal', 'metal', 'Silver (Binance)'),
    binanceUm('CLUSDT', 'commodity', 'energy', 'WTI crude oil (Binance)'),
    binanceUm('BZUSDT', 'commodity', 'energy', 'Brent crude oil (Binance)'),
    binanceUm('QQQUSDT', 'index', 'index', 'Nasdaq 100 (Binance)'),
    binanceUm('SPYUSDT', 'index', 'index', 'S&P 500 (Binance)'),
    binanceUm('NVDAUSDT', 'stock', 'stock', 'NVIDIA (Binance)'),
    binanceUm('TSLAUSDT', 'stock', 'stock', 'Tesla (Binance)'),
    binanceUm('AAPLUSDT', 'stock', 'stock', 'Apple (Binance)'),
    binanceUm('GOOGLUSDT', 'stock', 'stock', 'Alphabet (Binance)'),
    binanceUm('AMZNUSDT', 'stock', 'stock', 'Amazon (Binance)'),
    binanceUm('METAUSDT', 'stock', 'stock', 'Meta (Binance)'),
    binanceUm('MSFTUSDT', 'stock', 'stock', 'Microsoft (Binance)'),
    binanceUm('AMDUSDT', 'stock', 'stock', 'AMD (Binance)'),
    binanceUm('MUUSDT', 'stock', 'stock', 'Micron (Binance)'),
    binanceUm('INTCUSDT', 'stock', 'stock', 'Intel (Binance)'),
    binanceUm('MSTRUSDT', 'stock', 'stock', 'Strategy (Binance)'),
    binanceUm('COINUSDT', 'stock', 'stock', 'Coinbase (Binance)'),
    binanceUm('CRCLUSDT', 'stock', 'stock', 'Circle (Binance)'),
    binanceUm('PLTRUSDT', 'stock', 'stock', 'Palantir (Binance)'),
    binanceUm('AVGOUSDT', 'stock', 'stock', 'Broadcom (Binance)'),
    binanceUm('CRWVUSDT', 'stock', 'stock', 'CoreWeave (Binance)'),
    binanceUm('TSMUSDT', 'stock', 'stock', 'TSMC (Binance)'),
    binanceUm('HOODUSDT', 'stock', 'stock', 'Robinhood (Binance)'),
    binanceUm('BABAUSDT', 'stock', 'stock', 'Alibaba (Binance)'),
    binanceUm('NFLXUSDT', 'stock', 'stock', 'Netflix (Binance)'),
];
export const SYMBOL_REGISTRY: readonly SymbolMeta[] = [
    ...CRYPTO_SYMBOL_METAS,
    ...FOREX_METAL_SYMBOL_METAS,
    ...TD_EXTRA_SYMBOL_METAS,
    ...INDEX_SYMBOL_METAS,
    ...FUTURES_SYMBOL_METAS,
];
export const CRYPTO_SYMBOL_IDS: readonly string[] = CRYPTO_SYMBOL_METAS.map(m => m.id);
export const FOREX_METAL_SYMBOL_IDS: readonly string[] = FOREX_METAL_SYMBOL_METAS.map(m => m.id);
export const TD_CATALOG_SYMBOL_IDS: readonly string[] = TD_CATALOG_SYMBOL_METAS.map(m => m.id);
export const INDEX_SYMBOL_IDS: readonly string[] = INDEX_SYMBOL_METAS.map(m => m.id);
export const FUTURES_SYMBOL_IDS: readonly string[] = FUTURES_SYMBOL_METAS.map(m => m.id);
export const CG_ATTRIBUTION_TEXT = 'Data by CoinGecko API';
export const CG_PAIR_SYMBOL_METAS: readonly SymbolMeta[] = [
    {
        id: 'SOLUSDCCG', display: 'SOL/USDC · CoinGecko', assetClass: 'crypto', source: 'coingecko',
        quotePrecision: 2, pipSize: 0.01, session: '24/7', providerSymbol: 'SOL/USDC',
        name: 'SOL/USDC · Solana (CoinGecko)', attribution: CG_ATTRIBUTION_TEXT,
    },
    {
        id: 'CBBTCUSDCCG', display: 'cbBTC/USDC · CoinGecko', assetClass: 'crypto', source: 'coingecko',
        quotePrecision: 2, pipSize: 0.01, session: '24/7', providerSymbol: 'cbBTC/USDC',
        name: 'cbBTC/USDC · Solana (CoinGecko)', attribution: CG_ATTRIBUTION_TEXT,
    },
];
export const CG_PAIR_SYMBOL_IDS: readonly string[] = CG_PAIR_SYMBOL_METAS.map(m => m.id);
const _byId = new Map<string, SymbolMeta>(SYMBOL_REGISTRY.map(m => [m.id, m]));
export function registerCoinGeckoPairs(): void {
    for (const m of CG_PAIR_SYMBOL_METAS)
        _byId.set(m.id, m);
}
export function coinGeckoPairsRegistered(): boolean {
    return _byId.has('SOLUSDCCG');
}
export function __unregisterCoinGeckoPairsForTests(): void {
    for (const m of CG_PAIR_SYMBOL_METAS)
        _byId.delete(m.id);
}
let _runtimeSymbolResolver: ((id: string) => SymbolMeta | null) | null = null;
export function setRuntimeSymbolResolver(fn: ((id: string) => SymbolMeta | null) | null): void {
    _runtimeSymbolResolver = fn;
}
export function runtimeSymbolMeta(id: string): SymbolMeta | null {
    if (!_runtimeSymbolResolver || !id)
        return null;
    try {
        return _runtimeSymbolResolver(id);
    }
    catch {
        return null;
    }
}
export function cgPairSymbolMeta(symbol: string): SymbolMeta | null {
    const id = String(symbol ?? '').trim().toUpperCase();
    return CG_PAIR_SYMBOL_METAS.find(m => m.id === id) ?? runtimeSymbolMeta(id);
}
const _byTdProvider = new Map<string, SymbolMeta>(TD_CATALOG_SYMBOL_METAS.map(m => [m.providerSymbol, m]));
const _tdNameByProvider = new Map<string, string>(TD_COMMODITIES.map(([p, name]) => [p, name]));
export function symbolNameFor(symbol: string): string | null {
    const meta = getSymbolMeta(symbol);
    if (!meta)
        return null;
    return meta.name ?? _tdNameByProvider.get(meta.providerSymbol) ?? null;
}
export function getTdMetaByProvider(provider: string): SymbolMeta | null {
    return _byTdProvider.get(provider) ?? null;
}
export function categoryFor(symbol: string): SymbolCategory {
    const meta = getSymbolMeta(symbol);
    if (!meta)
        return 'crypto';
    if (meta.category)
        return meta.category;
    switch (meta.assetClass) {
        case 'crypto': return 'crypto';
        case 'index': return 'index';
        case 'metal': return 'metal';
        case 'commodity': return 'commodity_other';
        case 'stock': return 'stock';
        default: {
            const [base, quote = ''] = meta.providerSymbol.split('/');
            return fxCategoryFor(base, quote);
        }
    }
}
export function getSymbolMeta(symbol: string): SymbolMeta | null {
    const id = symbol.toUpperCase();
    return _byId.get(id) ?? runtimeSymbolMeta(id);
}
export function sourceFor(symbol: string): SymbolSource {
    return getSymbolMeta(symbol)?.source ?? 'binance';
}
export function assetClassFor(symbol: string): AssetClass {
    return getSymbolMeta(symbol)?.assetClass ?? 'crypto';
}
export function hasOrderFlow(symbol: string): boolean {
    if (ofSpecFor(symbol) !== null)
        return true;
    if (sourceFor(symbol) === 'coingecko')
        return ofCgSpecFor(symbol) !== null;
    return assetClassFor(symbol) === 'crypto' && sourceFor(symbol) === 'binance';
}
export function isCoinGeckoPairSymbol(symbol: string): boolean {
    return cgPairSymbolMeta(symbol) !== null;
}
export function binanceMarketFor(symbol: string): BinanceMarket | null {
    const meta = getSymbolMeta(String(symbol ?? ''));
    if (!meta)
        return 'spot';
    if (meta.source !== 'binance')
        return null;
    return meta.market ?? 'spot';
}
export function isBinanceFuturesSymbol(symbol: string): boolean {
    return getSymbolMeta(String(symbol ?? ''))?.market === 'um';
}
const _tdExtraIds = new Set(TD_EXTRA_SYMBOL_METAS.map(m => m.id));
export function isTdCatalogExtraSymbol(symbol: string): boolean {
    return _tdExtraIds.has(String(symbol).toUpperCase());
}
export function isForexOrMetalSymbol(symbol: string): boolean {
    const meta = getSymbolMeta(symbol);
    return meta !== null && meta.source !== 'binance' && (meta.assetClass === 'forex' || meta.assetClass === 'metal');
}
export function isBrokerOnlySymbol(symbol: string): boolean {
    return getSymbolMeta(String(symbol ?? ''))?.source === 'broker';
}
export function toDbSymbol(symbolId: string): string {
    return symbolId.toLowerCase();
}
