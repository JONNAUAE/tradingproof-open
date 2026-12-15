import { CANDLE_CLIENT_COMPAT_PARAM, CANDLE_CLIENT_COMPAT_VALUE } from '@tp/types';
import { usesBinanceFallback } from '@/lib/marketDataRouting';
export function candleCompatQuery(symbol: string): string {
    return usesBinanceFallback(symbol) ? '' : `&${CANDLE_CLIENT_COMPAT_PARAM}=${CANDLE_CLIENT_COMPAT_VALUE}`;
}
export function candleCompatField(symbol: string): {
    [CANDLE_CLIENT_COMPAT_PARAM]?: typeof CANDLE_CLIENT_COMPAT_VALUE;
} {
    return usesBinanceFallback(symbol) ? {} : { [CANDLE_CLIENT_COMPAT_PARAM]: CANDLE_CLIENT_COMPAT_VALUE };
}
