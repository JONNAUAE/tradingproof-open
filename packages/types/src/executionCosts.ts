import { categoryFor, getSymbolMeta } from './symbols';
export type CostMode = 'auto' | 'custom';
export type CostSource = 'market' | 'strategy' | 'request';
export interface ExecutionCosts {
    fee_pct: number;
    slippage_pct: number;
    spread_price: number;
    slippage_price: number;
}
export const EXECUTION_COST_KEYS = ['fee_pct', 'slippage_pct', 'spread_price', 'slippage_price'] as const;
export const CRYPTO_EXECUTION_COSTS: Readonly<ExecutionCosts> = Object.freeze({
    fee_pct: 0.001,
    slippage_pct: 0.0005,
    spread_price: 0,
    slippage_price: 0,
});
export type PricedCostMarket = 'metal' | 'fx_major' | 'fx_minor' | 'fx_exotic' | 'energy' | 'commodity_other';
export type CostMarket = PricedCostMarket | 'crypto';
export const MARKET_COST_PIPS: Readonly<Record<PricedCostMarket, {
    spread: number;
    slippage: number;
}>> = Object.freeze({
    metal: { spread: 30, slippage: 5 },
    fx_major: { spread: 1, slippage: 0.2 },
    fx_minor: { spread: 2, slippage: 0.3 },
    fx_exotic: { spread: 15, slippage: 1 },
    energy: { spread: 4, slippage: 1 },
    commodity_other: { spread: 5, slippage: 1 },
});
const PRICED_MARKETS = new Set<string>(Object.keys(MARKET_COST_PIPS));
export function costMarketFor(symbol: string | null | undefined): CostMarket {
    if (typeof symbol !== 'string' || symbol === '')
        return 'crypto';
    const meta = getSymbolMeta(symbol);
    if (!meta || meta.source === 'binance')
        return 'crypto';
    const cat = categoryFor(symbol);
    return PRICED_MARKETS.has(cat) ? (cat as PricedCostMarket) : 'crypto';
}
export function usesPricedCosts(symbol: string | null | undefined): boolean {
    return costMarketFor(symbol) !== 'crypto';
}
export function isFxCostMarket(market: CostMarket): boolean {
    return market === 'fx_major' || market === 'fx_minor' || market === 'fx_exotic';
}
function roundPrice(x: number): number {
    return Number(x.toPrecision(10));
}
export function defaultExecutionCostsFor(symbol: string | null | undefined): ExecutionCosts {
    const market = costMarketFor(symbol);
    if (market === 'crypto')
        return { ...CRYPTO_EXECUTION_COSTS };
    const pip = getSymbolMeta(symbol as string)!.pipSize;
    const p = MARKET_COST_PIPS[market];
    return {
        fee_pct: 0,
        slippage_pct: 0,
        spread_price: roundPrice(p.spread * pip),
        slippage_price: roundPrice(p.slippage * pip),
    };
}
export interface CostLayer {
    source: Exclude<CostSource, 'market'>;
    cfg: unknown;
}
export interface CostResolution {
    costs: ExecutionCosts;
    cost_mode: CostMode;
    cost_source: CostSource;
    market: CostMarket;
}
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const LEGACY_FEE = 0.001;
const LEGACY_SLIP = 0.0005;
export function resolveExecutionCosts(layers: readonly CostLayer[], symbol: string | null | undefined, opts: {
    present?: (v: unknown) => boolean;
} = {}): CostResolution {
    const present = opts.present ?? ((v: unknown) => v !== undefined && v !== null);
    const marketCosts = defaultExecutionCostsFor(symbol);
    const market = costMarketFor(symbol);
    const objs = layers.map((l) => ({ source: l.source, cfg: isObj(l.cfg) ? l.cfg : {} }));
    const explicitMode = (cfg: Record<string, unknown>): CostMode | undefined => cfg.cost_mode === 'auto' || cfg.cost_mode === 'custom' ? cfg.cost_mode : undefined;
    const suppliesAny = (cfg: Record<string, unknown>) => EXECUTION_COST_KEYS.some((k) => present(cfg[k]));
    let mode: CostMode | undefined;
    let anyExplicit = false;
    for (const o of objs) {
        const m = explicitMode(o.cfg);
        if (m) {
            anyExplicit = true;
        }
        const opinion = m ?? (suppliesAny(o.cfg) ? 'custom' : undefined);
        if (opinion) {
            mode = opinion;
            break;
        }
    }
    if (mode === 'auto') {
        return { costs: marketCosts, cost_mode: 'auto', cost_source: 'market', market };
    }
    const candidates = objs.filter((o) => explicitMode(o.cfg) !== 'auto');
    const suppliesPriced = candidates.some((o) => present(o.cfg.spread_price) || present(o.cfg.slippage_price));
    const legacyPct = mode === 'custom' && !anyExplicit && market !== 'crypto' && !suppliesPriced;
    const costs = legacyPct ? { ...CRYPTO_EXECUTION_COSTS } : { ...marketCosts };
    let source: CostSource = 'market';
    let sourceRank = Number.POSITIVE_INFINITY;
    for (const k of EXECUTION_COST_KEYS) {
        for (let i = 0; i < candidates.length; i++) {
            const v = candidates[i].cfg[k];
            if (present(v)) {
                costs[k] = v as number;
                if (i < sourceRank) {
                    sourceRank = i;
                    source = candidates[i].source;
                }
                break;
            }
        }
    }
    if (legacyPct && costs.fee_pct === LEGACY_FEE && costs.slippage_pct === LEGACY_SLIP) {
        return { costs: marketCosts, cost_mode: 'auto', cost_source: 'market', market };
    }
    return {
        costs,
        cost_mode: mode ?? 'auto',
        cost_source: source,
        market,
    };
}
