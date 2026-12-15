export type OfSide = 'buy' | 'sell';
export interface OfTrade {
    t: number;
    p: number;
    q: number;
    s: 1 | -1;
    id?: number;
}
export interface OfLevel {
    p: number;
    sell: number;
    buy: number;
}
export interface OfCandle {
    t: number;
    tfMs: number;
    bin: number;
    o: number;
    h: number;
    l: number;
    c: number;
    levels: OfLevel[];
    buy: number;
    sell: number;
    delta: number;
    trades: number;
    poc: number;
    live: boolean;
    partial?: boolean;
}
export interface OfHeatColumn {
    t: number;
    dtMs: number;
    p0: number;
    step: number;
    sizes: Float32Array | number[];
    mid: number;
}
export type OfEventKind = 'big_trade' | 'sweep' | 'stop_run' | 'absorption' | 'iceberg' | 'wall_add' | 'wall_pull' | 'liquidation';
export interface OfEvent {
    kind: OfEventKind;
    t: number;
    endT?: number;
    price: number;
    price2?: number;
    side: OfSide | 'none';
    qty: number;
    usd: number;
    basis: 'book' | 'tape';
    meta?: Record<string, number | string | boolean>;
}
export interface OfSymbolSpec {
    symbol: string;
    name: {
        es: string;
        en: string;
    };
    group: 'crypto' | 'commodity' | 'index' | 'stock';
    tick: number;
    bin: number;
    bigTradeUsd: number;
    wallUsd: number;
    core: boolean;
}
export const OF_CORE_SPECS: readonly OfSymbolSpec[] = [
    { symbol: 'BTCUSDT', name: { es: 'Bitcoin', en: 'Bitcoin' }, group: 'crypto', tick: 0.1, bin: 10, bigTradeUsd: 1000000, wallUsd: 2000000, core: true },
    { symbol: 'ETHUSDT', name: { es: 'Ethereum', en: 'Ethereum' }, group: 'crypto', tick: 0.01, bin: 1, bigTradeUsd: 500000, wallUsd: 1000000, core: true },
    { symbol: 'SOLUSDT', name: { es: 'Solana', en: 'Solana' }, group: 'crypto', tick: 0.01, bin: 0.1, bigTradeUsd: 250000, wallUsd: 500000, core: true },
    { symbol: 'XRPUSDT', name: { es: 'XRP', en: 'XRP' }, group: 'crypto', tick: 0.0001, bin: 0.001, bigTradeUsd: 150000, wallUsd: 300000, core: true },
    { symbol: 'XAUUSDT', name: { es: 'Oro', en: 'Gold' }, group: 'commodity', tick: 0.01, bin: 0.5, bigTradeUsd: 250000, wallUsd: 500000, core: true },
    { symbol: 'XAGUSDT', name: { es: 'Plata', en: 'Silver' }, group: 'commodity', tick: 0.01, bin: 0.02, bigTradeUsd: 150000, wallUsd: 300000, core: true },
    { symbol: 'QQQUSDT', name: { es: 'Nasdaq 100', en: 'Nasdaq 100' }, group: 'index', tick: 0.01, bin: 0.1, bigTradeUsd: 150000, wallUsd: 300000, core: true },
    { symbol: 'SPYUSDT', name: { es: 'S&P 500', en: 'S&P 500' }, group: 'index', tick: 0.01, bin: 0.1, bigTradeUsd: 100000, wallUsd: 200000, core: true },
    { symbol: 'CLUSDT', name: { es: 'Petróleo WTI', en: 'WTI crude oil' }, group: 'commodity', tick: 0.01, bin: 0.02, bigTradeUsd: 100000, wallUsd: 200000, core: true },
    { symbol: 'NVDAUSDT', name: { es: 'NVIDIA', en: 'NVIDIA' }, group: 'stock', tick: 0.01, bin: 0.05, bigTradeUsd: 150000, wallUsd: 300000, core: true },
];
const BY_SYMBOL = new Map(OF_CORE_SPECS.map((s) => [s.symbol, s]));
export function ofSpecFor(symbol: string): OfSymbolSpec | null {
    return BY_SYMBOL.get(String(symbol ?? '').toUpperCase()) ?? null;
}
export const OF_CG_SPECS: readonly OfSymbolSpec[] = [
    { symbol: 'SOLUSDCCG', name: { es: 'SOL/USDC · CoinGecko', en: 'SOL/USDC · CoinGecko' }, group: 'crypto', tick: 0.01, bin: 0.05, bigTradeUsd: 10000, wallUsd: 0, core: false },
    { symbol: 'CBBTCUSDCCG', name: { es: 'cbBTC/USDC · CoinGecko', en: 'cbBTC/USDC · CoinGecko' }, group: 'crypto', tick: 0.01, bin: 10, bigTradeUsd: 10000, wallUsd: 0, core: false },
];
const CG_BY_SYMBOL = new Map(OF_CG_SPECS.map((s) => [s.symbol, s]));
let _runtimeCgSpecResolver: ((id: string) => OfSymbolSpec | null) | null = null;
export function setRuntimeOfCgSpecResolver(fn: ((id: string) => OfSymbolSpec | null) | null): void {
    _runtimeCgSpecResolver = fn;
}
export function ofCgSpecFor(symbol: string): OfSymbolSpec | null {
    const id = String(symbol ?? '').toUpperCase();
    const fixed = CG_BY_SYMBOL.get(id);
    if (fixed)
        return fixed;
    if (!_runtimeCgSpecResolver || !id)
        return null;
    try {
        return _runtimeCgSpecResolver(id);
    }
    catch {
        return null;
    }
}
export function ofBinOf(price: number, bin: number): number {
    return Math.round(Math.floor(price / bin + 1e-9) * bin * 1e8) / 1e8;
}
export function ofValueArea(levels: ReadonlyArray<OfLevel>, pct = 0.7): {
    poc: number;
    vah: number;
    val: number;
} | null {
    if (levels.length === 0)
        return null;
    const tot = levels.reduce((a, l) => a + l.sell + l.buy, 0);
    if (!(tot > 0))
        return null;
    let k = 0;
    for (let i = 1; i < levels.length; i++)
        if (levels[i].sell + levels[i].buy > levels[k].sell + levels[k].buy)
            k = i;
    let lo = k, hi = k, acc = levels[k].sell + levels[k].buy;
    while (acc < tot * pct && (lo > 0 || hi < levels.length - 1)) {
        const up = hi < levels.length - 1 ? levels[hi + 1].sell + levels[hi + 1].buy : -1;
        const dn = lo > 0 ? levels[lo - 1].sell + levels[lo - 1].buy : -1;
        if (up >= dn) {
            hi++;
            acc += up;
        }
        else {
            lo--;
            acc += dn;
        }
    }
    return { poc: levels[k].p, vah: levels[hi].p, val: levels[lo].p };
}
export function ofImbalances(levels: ReadonlyArray<OfLevel>, ratio = 3, minVol = 0): Int8Array {
    const out = new Int8Array(levels.length);
    for (let j = 0; j < levels.length; j++) {
        const below = levels[j - 1], above = levels[j + 1], l = levels[j];
        if (below && l.buy >= minVol && l.buy >= ratio * Math.max(below.sell, 1e-12))
            out[j] = 1;
        if (above && l.sell >= minVol && l.sell >= ratio * Math.max(above.buy, 1e-12))
            out[j] = out[j] || -1;
    }
    return out;
}
