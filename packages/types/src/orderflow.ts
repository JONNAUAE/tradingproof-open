export type StopRunSide = 'buy' | 'sell';
export interface StopRunParams {
    lookback: number;
    minRangeBins: number;
    minAggrShare: number;
    minNotionalUsd: number;
    minTrades: number;
    requireLiq: boolean;
    minLiqNotionalUsd: number;
    minLiqCount: number;
    pocReclaim: boolean;
    bias?: StopRunSide;
}
export const DEFAULT_STOP_RUN_PARAMS: StopRunParams = {
    lookback: 20,
    minRangeBins: 2,
    minAggrShare: 0.6,
    minNotionalUsd: 250000,
    minTrades: 50,
    requireLiq: false,
    minLiqNotionalUsd: 0,
    minLiqCount: 0,
    pocReclaim: false,
};
export const STOP_RUN_LOOKBACKS: readonly number[] = [10, 20, 60];
export interface StopRunLiq {
    confirmed: boolean;
    notionalUsd: number;
    count: number;
}
export interface StopRunEvent {
    side: StopRunSide;
    openTime: number;
    intervalMs: number;
    lookback: number;
    extreme: number;
    penetration: number;
    rangeBins: number;
    priceFrom: number;
    priceTo: number;
    aggrShare: number;
    volume: number;
    notionalUsd: number;
    trades: number;
    poc: number;
    pocReclaim: boolean;
    liq: StopRunLiq;
}
function safeShare(a: number, b: number): number {
    return b > 0 && Number.isFinite(a) && Number.isFinite(b) ? a / b : 0;
}
export function passesStopRunThresholds(ev: StopRunEvent, p: StopRunParams): boolean {
    if (!ev || !p)
        return false;
    const num = (v: number) => typeof v === 'number' && Number.isFinite(v);
    if (!num(p.minRangeBins) || !num(p.minAggrShare) || !num(p.minNotionalUsd) || !num(p.minTrades))
        return false;
    if (ev.rangeBins < Math.max(1, p.minRangeBins))
        return false;
    if (ev.aggrShare < p.minAggrShare)
        return false;
    if (ev.notionalUsd < p.minNotionalUsd)
        return false;
    if (ev.trades < p.minTrades)
        return false;
    if (p.bias !== undefined && p.bias !== ev.side)
        return false;
    if (p.pocReclaim && !ev.pocReclaim)
        return false;
    if (p.requireLiq) {
        if (!ev.liq.confirmed)
            return false;
        if (ev.liq.notionalUsd < (num(p.minLiqNotionalUsd) ? p.minLiqNotionalUsd : 0))
            return false;
        if (ev.liq.count < (num(p.minLiqCount) ? p.minLiqCount : 0))
            return false;
    }
    return true;
}
export function isValidStopRunParams(p: Partial<StopRunParams>): boolean {
    const posInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 1;
    const frac = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
    const nonNeg = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    if (!posInt(p.lookback) || (p.lookback as number) > 5000)
        return false;
    if (!posInt(p.minRangeBins))
        return false;
    if (!frac(p.minAggrShare))
        return false;
    if (!nonNeg(p.minNotionalUsd) || (p.minNotionalUsd as number) <= 0)
        return false;
    if (!posInt(p.minTrades))
        return false;
    if (typeof p.requireLiq !== 'boolean')
        return false;
    if (!nonNeg(p.minLiqNotionalUsd))
        return false;
    if (!Number.isInteger(p.minLiqCount) || (p.minLiqCount as number) < 0)
        return false;
    if (typeof p.pocReclaim !== 'boolean')
        return false;
    if (p.bias !== undefined && p.bias !== 'buy' && p.bias !== 'sell')
        return false;
    return true;
}
export { safeShare as stopRunSafeShare };
