export const OSC_ALERTS_ENABLED = process.env.NEXT_PUBLIC_OSC_ALERTS_ENABLED === 'true';
export interface OscAlertSpec {
    indicator: string;
    period: number;
    tf: string;
    firedBar?: number;
    firedValue?: number;
    firedClose?: number;
}
export interface OscIndicatorOption {
    id: string;
    short: string;
    period: number;
    min: number;
    max: number;
    level: number;
    range?: readonly [
        number,
        number
    ];
}
export const OSC_INDICATOR_OPTIONS: readonly OscIndicatorOption[] = [
    { id: 'rsi', short: 'RSI', period: 14, min: 2, max: 200, level: 70, range: [0, 100] },
    { id: 'stoch', short: 'Stoch %K', period: 14, min: 1, max: 100, level: 80, range: [0, 100] },
    { id: 'stoch_rsi', short: 'StochRSI %K', period: 14, min: 2, max: 100, level: 80, range: [0, 100] },
    { id: 'mfi', short: 'MFI', period: 14, min: 2, max: 100, level: 80, range: [0, 100] },
    { id: 'williams_r', short: 'Williams %R', period: 14, min: 2, max: 200, level: -20, range: [-100, 0] },
    { id: 'cci', short: 'CCI', period: 20, min: 2, max: 200, level: 100 },
    { id: 'cmo', short: 'CMO', period: 14, min: 2, max: 200, level: 50, range: [-100, 100] },
    { id: 'roc', short: 'ROC', period: 12, min: 1, max: 200, level: 0 },
    { id: 'ultimate_osc', short: 'UO', period: 7, min: 2, max: 50, level: 70, range: [0, 100] },
    { id: 'choppiness', short: 'CHOP', period: 14, min: 2, max: 200, level: 61.8, range: [0, 100] },
    { id: 'adx', short: 'ADX', period: 14, min: 2, max: 100, level: 25, range: [0, 100] },
    { id: 'macd', short: 'MACD', period: 12, min: 2, max: 100, level: 0 },
];
export const OSC_TIMEFRAMES: readonly string[] = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1D', '1W', '1M'];
export function oscOption(id: string | undefined): OscIndicatorOption | undefined {
    return OSC_INDICATOR_OPTIONS.find((o) => o.id === id);
}
export function oscPeriodValid(id: string, period: number): boolean {
    const o = oscOption(id);
    return !!o && Number.isInteger(period) && period >= o.min && period <= o.max;
}
export function oscLevelValid(id: string, level: number): boolean {
    if (!Number.isFinite(level))
        return false;
    const r = oscOption(id)?.range;
    return !r || (level >= r[0] && level <= r[1]);
}
export function oscTimeframeFor(chartTf: string | undefined): string {
    return chartTf && OSC_TIMEFRAMES.includes(chartTf) ? chartTf : '1h';
}
export function fmtOscNumber(n: number): string {
    if (!Number.isFinite(n))
        return '—';
    return String(Number(n.toFixed(Math.abs(n) >= 100 ? 1 : 2)));
}
export function oscAlertText(a: {
    price: number;
    condition: 'above' | 'below';
    osc?: OscAlertSpec;
}): string {
    const o = a.osc;
    if (!o)
        return '';
    const name = oscOption(o.indicator)?.short ?? o.indicator.toUpperCase();
    return `${name}(${o.period}) · ${o.tf} ${a.condition === 'below' ? '↓' : '↑'} ${fmtOscNumber(a.price)}`;
}
