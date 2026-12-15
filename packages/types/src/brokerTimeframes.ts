import { TF_MS, isTimeframeId, type TimeframeId } from './timeframes';
export type BrokerSecondsTimeframeId = '5s' | '10s' | '15s' | '30s';
export interface BrokerSecondsTimeframeMeta {
    id: BrokerSecondsTimeframeId;
    label: string;
    ms: number;
    oanda: string;
}
export const BROKER_SECONDS_TIMEFRAMES: readonly BrokerSecondsTimeframeMeta[] = Object.freeze([
    { id: '5s', label: '5s', ms: 5000, oanda: 'S5' },
    { id: '10s', label: '10s', ms: 10000, oanda: 'S10' },
    { id: '15s', label: '15s', ms: 15000, oanda: 'S15' },
    { id: '30s', label: '30s', ms: 30000, oanda: 'S30' },
]);
export const BROKER_SECONDS_TIMEFRAME_IDS: readonly BrokerSecondsTimeframeId[] = Object.freeze(BROKER_SECONDS_TIMEFRAMES.map(m => m.id));
export const BROKER_SECONDS_TF_MS: Readonly<Record<BrokerSecondsTimeframeId, number>> = Object.freeze(Object.fromEntries(BROKER_SECONDS_TIMEFRAMES.map(m => [m.id, m.ms])) as Record<BrokerSecondsTimeframeId, number>);
const SECONDS_BY_ID: ReadonlyMap<string, BrokerSecondsTimeframeMeta> = new Map(BROKER_SECONDS_TIMEFRAMES.map(m => [m.id, m]));
export function isBrokerSecondsTimeframe(tf: string | null | undefined): tf is BrokerSecondsTimeframeId {
    return typeof tf === 'string' && SECONDS_BY_ID.has(tf);
}
export function brokerSecondsTimeframeMeta(tf: string | null | undefined): BrokerSecondsTimeframeMeta | undefined {
    return typeof tf === 'string' ? SECONDS_BY_ID.get(tf) : undefined;
}
export type ChartTimeframeId = TimeframeId | BrokerSecondsTimeframeId;
export const CHART_TF_MS: Readonly<Record<ChartTimeframeId, number>> = Object.freeze({
    ...TF_MS,
    ...BROKER_SECONDS_TF_MS,
});
export function chartTfMs(tf: string | null | undefined): number {
    if (typeof tf !== 'string')
        return 0;
    return (CHART_TF_MS as Record<string, number>)[tf] ?? 0;
}
export function toCatalogTimeframe(tf: string | null | undefined): TimeframeId {
    return typeof tf === 'string' && isTimeframeId(tf) ? tf : '1m';
}
