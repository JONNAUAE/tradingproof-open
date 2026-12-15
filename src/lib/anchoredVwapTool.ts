import type { OHLCV } from '@tp/types';
export type AnchoredVwapSource = 'hlc3' | 'close';
export interface AnchoredVwapToolParams {
    source: AnchoredVwapSource;
}
export const DEFAULT_AVWAP_TOOL_PARAMS: AnchoredVwapToolParams = { source: 'hlc3' };
export function sourcePrice(c: OHLCV, source: AnchoredVwapSource): number {
    return source === 'close' ? c.close : (c.high + c.low + c.close) / 3;
}
export interface AvwapPoint {
    time: number;
    price: number;
}
export function computeAnchoredVwap(candles: OHLCV[], anchorTime: number, source: AnchoredVwapSource = 'hlc3'): AvwapPoint[] {
    const out: AvwapPoint[] = [];
    let cumPV = 0;
    let cumV = 0;
    for (const c of candles) {
        if (c.time < anchorTime)
            continue;
        const p = sourcePrice(c, source);
        const v = c.volume > 0 ? c.volume : 1;
        cumPV += p * v;
        cumV += v;
        if (cumV > 0)
            out.push({ time: c.time, price: cumPV / cumV });
    }
    return out;
}
