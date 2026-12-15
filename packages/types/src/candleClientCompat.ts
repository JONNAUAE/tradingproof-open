export const CANDLE_CLIENT_COMPAT_PARAM = 'cc' as const;
export const CANDLE_CLIENT_COMPAT_VALUE = '1' as const;
export const CANDLE_CLIENT_OUTDATED_REASON = 'client_outdated' as const;
export function isCandleClientCompat(value: unknown): boolean {
    return value === CANDLE_CLIENT_COMPAT_VALUE;
}
