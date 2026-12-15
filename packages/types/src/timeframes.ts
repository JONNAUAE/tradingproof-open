export type TimeframeId = '1m' | '3m' | '5m' | '15m' | '30m' | '1h' | '2h' | '4h' | '6h' | '12h' | '1D' | '1W' | '1M';
export type TimeframeGroup = 'minutes' | 'hours' | 'days';
export interface TimeframeMeta {
    id: TimeframeId;
    label: string;
    minutes: number;
    ms: number;
    group: TimeframeGroup;
    binance: string | null;
    td: string | null;
    intraday: boolean;
}
const MIN = 60000;
const HOUR = 3600000;
const DAY = 86400000;
export const TIMEFRAMES: readonly TimeframeMeta[] = Object.freeze([
    { id: '1m', label: '1m', minutes: 1, ms: 1 * MIN, group: 'minutes', binance: '1m', td: '1min', intraday: true },
    { id: '3m', label: '3m', minutes: 3, ms: 3 * MIN, group: 'minutes', binance: '3m', td: null, intraday: true },
    { id: '5m', label: '5m', minutes: 5, ms: 5 * MIN, group: 'minutes', binance: '5m', td: '5min', intraday: true },
    { id: '15m', label: '15m', minutes: 15, ms: 15 * MIN, group: 'minutes', binance: '15m', td: '15min', intraday: true },
    { id: '30m', label: '30m', minutes: 30, ms: 30 * MIN, group: 'minutes', binance: '30m', td: '30min', intraday: true },
    { id: '1h', label: '1h', minutes: 60, ms: 1 * HOUR, group: 'hours', binance: '1h', td: '1h', intraday: true },
    { id: '2h', label: '2h', minutes: 120, ms: 2 * HOUR, group: 'hours', binance: '2h', td: null, intraday: true },
    { id: '4h', label: '4h', minutes: 240, ms: 4 * HOUR, group: 'hours', binance: '4h', td: '4h', intraday: true },
    { id: '6h', label: '6h', minutes: 360, ms: 6 * HOUR, group: 'hours', binance: '6h', td: null, intraday: true },
    { id: '12h', label: '12h', minutes: 720, ms: 12 * HOUR, group: 'hours', binance: '12h', td: null, intraday: true },
    { id: '1D', label: '1D', minutes: 1440, ms: 1 * DAY, group: 'days', binance: '1d', td: '1day', intraday: false },
    { id: '1W', label: '1W', minutes: 10080, ms: 7 * DAY, group: 'days', binance: '1w', td: '1week', intraday: false },
    { id: '1M', label: '1M', minutes: 43200, ms: 30 * DAY, group: 'days', binance: '1M', td: null, intraday: false },
]);
export const TIMEFRAME_IDS: readonly TimeframeId[] = Object.freeze(TIMEFRAMES.map(m => m.id));
const BY_ID: ReadonlyMap<TimeframeId, TimeframeMeta> = new Map(TIMEFRAMES.map(m => [m.id, m]));
export const CLASSIC_TIMEFRAMES: readonly TimeframeId[] = Object.freeze(['1m', '5m', '15m', '1h', '4h', '1D', '1W']);
export const TF_MS: Readonly<Record<TimeframeId, number>> = Object.freeze(Object.fromEntries(TIMEFRAMES.map(m => [m.id, m.ms])) as Record<TimeframeId, number>);
export function isTimeframeId(s: string): s is TimeframeId {
    return BY_ID.has(s as TimeframeId);
}
export function timeframeMeta(tf: string): TimeframeMeta | undefined {
    return BY_ID.get(tf as TimeframeId);
}
export function toBinanceInterval(tf: string): string | null {
    return BY_ID.get(tf as TimeframeId)?.binance ?? null;
}
export function toTdIntervalCatalog(tf: string): string | null {
    return BY_ID.get(tf as TimeframeId)?.td ?? null;
}
export function isIntradayTf(tf: string): boolean {
    return BY_ID.get(tf as TimeframeId)?.intraday ?? false;
}
export function availableTimeframesFor(source: string | null | undefined): TimeframeId[] {
    if (usesTdTimeframes(source))
        return TIMEFRAMES.filter(m => m.td != null).map(m => m.id);
    return TIMEFRAMES.filter(m => m.binance != null).map(m => m.id);
}
export function isTimeframeAvailableFor(tf: string, source: string | null | undefined): boolean {
    const m = BY_ID.get(tf as TimeframeId);
    if (!m)
        return false;
    return usesTdTimeframes(source) ? m.td != null : m.binance != null;
}
function usesTdTimeframes(source: string | null | undefined): boolean {
    return source === 'twelvedata' || source === 'broker';
}
export function parseTimeframe(raw: string | null | undefined): TimeframeId | null {
    if (!raw)
        return null;
    const s = raw.trim();
    if (!s)
        return null;
    if (isTimeframeId(s))
        return s;
    const lower = s.toLowerCase();
    for (const m of TIMEFRAMES) {
        if (m.id === '1M')
            continue;
        if (m.id.toLowerCase() === lower)
            return m.id;
    }
    if (lower === '1mo' || lower === 'mo' || lower === '1month' || lower === 'month' || lower === 'mn')
        return '1M';
    return null;
}
export const DIGIT_MINUTES_TO_TF: Readonly<Record<string, TimeframeId>> = Object.freeze(Object.fromEntries(TIMEFRAMES.map(m => [String(m.minutes), m.id])) as Record<string, TimeframeId>);
export function digitBufferToTimeframe(buffer: string): TimeframeId | null {
    return DIGIT_MINUTES_TO_TF[buffer] ?? null;
}
export function tfIntervalMsAt(tf: string, atMs: number): number {
    if (tf === '1M') {
        const d = new Date(atMs);
        const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
        const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
        return next - start;
    }
    return BY_ID.get(tf as TimeframeId)?.ms ?? 0;
}
export function monthBucketStart(atMs: number): number {
    const d = new Date(atMs);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}
