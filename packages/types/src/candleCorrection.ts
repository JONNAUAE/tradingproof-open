export const CANDLE_CORRECTED_EVENT = 'candle:corrected' as const;
export const CANDLE_CORRECTION_MAX_BARS = 500;
export interface CandleCorrectionBar {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}
export interface CandleCorrection {
    symbol: string;
    timeframe: string;
    candles: CandleCorrectionBar[];
    dayGrid: 'ny17' | null;
    normalized?: 'continuity';
}
export function candleCorrectedEvent(symbol: string, timeframe: string): string {
    return `${CANDLE_CORRECTED_EVENT}:${symbol}:${timeframe}`;
}
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function parseCandleCorrection(raw: unknown, symbol: string, timeframe: string): CandleCorrection | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return null;
    const p = raw as Record<string, unknown>;
    if (p.symbol !== symbol || p.timeframe !== timeframe)
        return null;
    const dayGrid = p.dayGrid === 'ny17' ? 'ny17' : p.dayGrid == null ? null : undefined;
    if (dayGrid === undefined)
        return null;
    if (p.normalized !== undefined && p.normalized !== 'continuity')
        return null;
    if (!Array.isArray(p.candles) || p.candles.length === 0 || p.candles.length > CANDLE_CORRECTION_MAX_BARS)
        return null;
    const candles: CandleCorrectionBar[] = [];
    for (const c of p.candles as unknown[]) {
        if (!c || typeof c !== 'object')
            return null;
        const { time, open, high, low, close, volume } = c as Record<string, unknown>;
        if (!finite(time) || !finite(open) || !finite(high) || !finite(low) || !finite(close))
            return null;
        if (candles.length > 0 && !(time > candles[candles.length - 1].time))
            return null;
        candles.push({ time, open, high, low, close, volume: finite(volume) ? volume : 0 });
    }
    return { symbol, timeframe, candles, dayGrid, ...(p.normalized === 'continuity' ? { normalized: 'continuity' as const } : {}) };
}
