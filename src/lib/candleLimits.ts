export const INITIAL_CANDLE_LIMIT: Readonly<Record<string, number>> = {
    '5s': 1500,
    '10s': 1500,
    '15s': 1500,
    '30s': 1500,
    '1m': 1500,
    '3m': 1500,
    '5m': 1500,
    '15m': 1500,
    '30m': 1500,
    '1h': 1000,
    '2h': 1000,
    '4h': 500,
    '6h': 500,
    '12h': 500,
    '1D': 500,
    '1W': 200,
    '1M': 120,
};
export function initialCandleLimit(timeframe: string): number {
    return INITIAL_CANDLE_LIMIT[timeframe] ?? 500;
}
