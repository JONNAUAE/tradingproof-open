import type { OHLCV } from '@tp/types';
import { hasOrderFlow, TF_MS } from '@tp/types';
import { isFootprintTfFactor } from './mergeCandles';
import { isMagnifierSymbol } from '@/lib/orderflow/clusterMagnifier/gate';
export const DELTA_CANDLE_INDICATORS = ['delta_volume', 'cvd'] as const;
export type DeltaCandleIndicatorId = (typeof DELTA_CANDLE_INDICATORS)[number];
export type DeltaCandleMode = 'delta' | 'cvd';
export type DeltaAnchor = 'none' | 'daily' | 'weekly' | 'monthly';
export function isDeltaCandlesIndicator(id: string): id is DeltaCandleIndicatorId {
    return (DELTA_CANDLE_INDICATORS as readonly string[]).includes(id);
}
export function deltaCandleModeFor(id: string): DeltaCandleMode {
    return id === 'cvd' ? 'cvd' : 'delta';
}
export function normalizeDeltaAnchor(v: unknown): DeltaAnchor {
    return v === 'daily' || v === 'weekly' || v === 'monthly' ? v : 'none';
}
export function deltaAnchorBucket(timeMs: number, anchor: DeltaAnchor): number {
    if (anchor === 'daily')
        return Math.floor(timeMs / 86400000);
    if (anchor === 'weekly')
        return Math.floor((Math.floor(timeMs / 86400000) - 4) / 7);
    if (anchor === 'monthly') {
        const d = new Date(timeMs);
        return d.getUTCFullYear() * 12 + d.getUTCMonth();
    }
    return 0;
}
export interface DeltaCandle {
    open: number;
    high: number;
    low: number;
    close: number;
    buy: number;
    sell: number;
}
export interface FpDeltaLike {
    volBuy: number;
    volSell: number;
}
export function buildDeltaCandles(chartCandles: ReadonlyArray<{
    time: number;
}>, fpAt: (absIdx: number) => FpDeltaLike | undefined, mode: DeltaCandleMode, anchor: DeltaAnchor = 'none'): (DeltaCandle | null)[] {
    const n = chartCandles.length;
    const out: (DeltaCandle | null)[] = new Array(n).fill(null);
    let run = 0;
    let prevBucket: number | null = null;
    for (let i = 0; i < n; i++) {
        const fp = fpAt(i);
        if (mode === 'cvd') {
            const b = deltaAnchorBucket(chartCandles[i].time, anchor);
            if (prevBucket !== null && b !== prevBucket)
                run = 0;
            prevBucket = b;
        }
        if (!fp)
            continue;
        const buy = Number.isFinite(fp.volBuy) ? fp.volBuy : 0;
        const sell = Number.isFinite(fp.volSell) ? fp.volSell : 0;
        const d = buy - sell;
        const open = mode === 'cvd' ? run : 0;
        const close = open + d;
        if (mode === 'cvd')
            run = close;
        out[i] = { open, close, high: Math.max(open, close), low: Math.min(open, close), buy, sell };
    }
    return out;
}
export function deltaCandlesExtent(arr: ReadonlyArray<DeltaCandle | null>, from: number, to: number): {
    min: number;
    max: number;
    count: number;
} | null {
    let min = Infinity, max = -Infinity, count = 0;
    const a = Math.max(0, from), b = Math.min(arr.length, to);
    for (let i = a; i < b; i++) {
        const c = arr[i];
        if (!c)
            continue;
        if (c.low < min)
            min = c.low;
        if (c.high > max)
            max = c.high;
        count++;
    }
    return count > 0 ? { min, max, count } : null;
}
export function deltaCandlesOffered(flagOn: boolean, symbol: string, timeframe: string): boolean {
    if (!flagOn)
        return false;
    if (!symbol || !hasOrderFlow(symbol))
        return false;
    const ms = (TF_MS as Record<string, number>)[timeframe];
    if (!ms)
        return false;
    return isFootprintTfFactor(Math.round(ms / 60000));
}
export function deltaCandlesRowVisible(pro: boolean, streamed: ReadonlySet<string> | null | undefined, symbol: string): boolean {
    const sym = String(symbol ?? '').toLowerCase();
    if (!sym)
        return false;
    return pro ? !!streamed?.has(sym) : isMagnifierSymbol(sym);
}
export function deltaCandlesPatch(flagOn: boolean, indicatorId: string, value: boolean): {
    deltaCandles?: boolean;
} {
    return flagOn && isDeltaCandlesIndicator(indicatorId) ? { deltaCandles: value } : {};
}
export function deltaCandleLegend(id: string, c: DeltaCandle, fmt: (v: number, decimals: number) => string, labels: {
    buy: string;
    sell: string;
}): string {
    return `${id.toUpperCase()} ${fmt(c.close, 2)} · ${labels.buy} ${fmt(c.buy, 2)} · ${labels.sell} ${fmt(c.sell, 2)}`;
}
export interface DeltaCandleSource {
    series(chartCandles: ReadonlyArray<OHLCV>): ReadonlyArray<DeltaCandle | null> | null;
}
const sources = new Map<string, DeltaCandleSource>();
export function registerDeltaCandleSource(instanceId: string, src: DeltaCandleSource): () => void {
    sources.set(instanceId, src);
    return () => { if (sources.get(instanceId) === src)
        sources.delete(instanceId); };
}
export function getDeltaCandleSource(instanceId: string): DeltaCandleSource | undefined {
    return sources.get(instanceId);
}
export function deltaCandlesForFrame(inst: {
    instanceId: string;
    id: string;
    deltaCandles?: boolean;
}, chartCandles: ReadonlyArray<OHLCV>, visFrom: number, visTo: number): ReadonlyArray<DeltaCandle | null> | null {
    if (inst.deltaCandles !== true || !isDeltaCandlesIndicator(inst.id))
        return null;
    const src = sources.get(inst.instanceId);
    if (!src)
        return null;
    try {
        const arr = src.series(chartCandles);
        if (!arr || arr.length !== chartCandles.length)
            return null;
        return deltaCandlesExtent(arr, visFrom, visTo) ? arr : null;
    }
    catch {
        return null;
    }
}
export function deltaCandleInstancesKey(active: ReadonlyArray<{
    instanceId: string;
    id: string;
    deltaCandles?: boolean;
    visible?: boolean;
    symbol?: string;
    params?: Record<string, unknown>;
}> | undefined, symbol: string): string {
    if (!Array.isArray(active))
        return '';
    const sym = (symbol ?? '').toLowerCase();
    const parts: string[] = [];
    for (const a of active) {
        if (a.deltaCandles !== true || !isDeltaCandlesIndicator(a.id))
            continue;
        if (a.visible === false)
            continue;
        if (a.symbol && sym && a.symbol !== sym)
            continue;
        parts.push(`${a.instanceId}:${a.id}:${normalizeDeltaAnchor(a.params?.anchor)}`);
    }
    return parts.join('|');
}
export function parseDeltaCandleInstancesKey(key: string): Array<{
    instanceId: string;
    id: DeltaCandleIndicatorId;
    anchor: DeltaAnchor;
}> {
    if (!key)
        return [];
    const out: Array<{
        instanceId: string;
        id: DeltaCandleIndicatorId;
        anchor: DeltaAnchor;
    }> = [];
    for (const part of key.split('|')) {
        const idx2 = part.lastIndexOf(':');
        const idx1 = part.lastIndexOf(':', idx2 - 1);
        if (idx1 <= 0 || idx2 <= idx1)
            continue;
        const id = part.slice(idx1 + 1, idx2);
        if (!isDeltaCandlesIndicator(id))
            continue;
        out.push({ instanceId: part.slice(0, idx1), id, anchor: normalizeDeltaAnchor(part.slice(idx2 + 1)) });
    }
    return out;
}
export function _resetDeltaCandleSources(): void {
    sources.clear();
}
