import { getSymbolMeta } from '@tp/types';
import { buildObjectAlertAnchor, objectAlertLevels, objectAlertBarOpenAt, objectAlertBarsFromCandles, objectAlertCondition, objectAlertVwapSeed, relinkObjectAlertAnchor, isObjectAlertTool, OBJECT_ALERT_NY_GRID_SOURCE, type ObjectAlertAnchor, type ObjectAlertCandle, type ObjectAlertDrawingLike, type ObjectAlertOptions, } from './objectAlertGeometry';
import { symbolDayGrid } from './seriesDayGrid';
export function objectAlertSessionFor(symbol: string): string {
    return getSymbolMeta(symbol)?.session ?? '24/7';
}
export function objectAlertSourceFor(symbol: string): string {
    const source = getSymbolMeta(symbol)?.source ?? 'binance';
    return source === 'twelvedata' && symbolDayGrid(symbol) === 'ny17' ? OBJECT_ALERT_NY_GRID_SOURCE : source;
}
export function objectAlertLevelsAt(a: ObjectAlertAnchor, ms: number, symbol: string): number[] {
    const source = objectAlertSourceFor(symbol);
    const open = objectAlertBarOpenAt(a.tf, source, ms);
    return objectAlertLevels(a, Number.isFinite(open) ? open : ms, objectAlertSessionFor(symbol), source);
}
function candlesOnGrid(tf: string, source: string, candles: ReadonlyArray<{
    time: number;
}>): boolean {
    const tail = candles.slice(-5);
    if (tail.length < 2)
        return false;
    let prev = -Infinity;
    for (const c of tail) {
        if (objectAlertBarOpenAt(tf, source, c.time) !== c.time || !(c.time > prev))
            return false;
        prev = c.time;
    }
    return true;
}
function calibrated(anchor: ObjectAlertAnchor, symbol: string, candles: ReadonlyArray<{
    time: number;
}>): ObjectAlertAnchor {
    if (anchor.tool === 'anchored_vwap')
        return anchor;
    const { bars: _old, ...rest } = anchor;
    void _old;
    if (!candlesOnGrid(anchor.tf, objectAlertSourceFor(symbol), candles))
        return rest;
    const bars = objectAlertBarsFromCandles(anchor.points, candles);
    return bars ? { ...rest, bars } : rest;
}
export interface ChartBars {
    candles: ReadonlyArray<{
        time: number | string | bigint;
        high: number;
        low: number;
        close: number;
        volume: number;
    }>;
    livePrice?: number;
}
type BarLike = ChartBars['candles'][number];
export function mergeLiveBar<T extends BarLike>(candles: ReadonlyArray<T>, live: T | null | undefined): ReadonlyArray<T> {
    if (!live || !Number.isFinite(Number(live.time)) || candles.length === 0)
        return candles;
    const last = candles[candles.length - 1];
    const lt = Number(live.time), ct = Number(last.time);
    if (lt === ct)
        return [...candles.slice(0, -1), live];
    if (lt > ct)
        return [...candles, live];
    return candles;
}
export function liveBarOpenOf(candles: ReadonlyArray<BarLike>, live: BarLike | null | undefined): number | undefined {
    const last = candles[candles.length - 1];
    const ct = last ? Number(last.time) : undefined;
    const lt = live ? Number(live.time) : undefined;
    if (ct === undefined || !Number.isFinite(ct))
        return lt !== undefined && Number.isFinite(lt) ? lt : undefined;
    return lt !== undefined && Number.isFinite(lt) && lt > ct ? lt : ct;
}
function toCandles(c: ChartBars['candles']): ObjectAlertCandle[] {
    return c.map((x) => ({ time: Number(x.time), high: x.high, low: x.low, close: x.close, volume: x.volume }));
}
export type DrawingAlertResult = {
    ok: true;
    anchor: ObjectAlertAnchor;
    level: number;
    condition: 'above' | 'below';
} | {
    ok: false;
    reason: 'not_alertable' | 'no_candles' | 'out_of_span' | 'no_vwap';
};
export function buildDrawingAlert(d: ObjectAlertDrawingLike, symbol: string, opts: ObjectAlertOptions, bars: ChartBars): DrawingAlertResult {
    if (!isObjectAlertTool(d.tool))
        return { ok: false, reason: 'not_alertable' };
    let anchor = buildObjectAlertAnchor(d, opts);
    if (!anchor)
        return { ok: false, reason: 'not_alertable' };
    const candles = toCandles(bars.candles);
    const live = candles[candles.length - 1];
    if (!live || !Number.isFinite(live.time))
        return { ok: false, reason: 'no_candles' };
    if (anchor.tool === 'anchored_vwap') {
        const vwap = objectAlertVwapSeed(candles, anchor.points[0].time, live.time, anchor.source ?? 'hlc3');
        if (!vwap)
            return { ok: false, reason: 'no_vwap' };
        anchor = { ...anchor, vwap };
    }
    else {
        anchor = calibrated(anchor, symbol, candles);
    }
    const level = objectAlertLevelsAt(anchor, live.time, symbol)[0];
    if (!(Number.isFinite(level) && level > 0))
        return { ok: false, reason: 'out_of_span' };
    const price = bars.livePrice && bars.livePrice > 0 ? bars.livePrice : live.close;
    return { ok: true, anchor, level, condition: objectAlertCondition(anchor.cross, price, level) };
}
export interface ChartView {
    tf: string;
    candles: ChartBars['candles'];
}
export function objectAlertLevelNow(anchor: ObjectAlertAnchor, symbol: string, liveBarOpen: number | undefined, chart?: ChartView): number | undefined {
    if (liveBarOpen === undefined || !Number.isFinite(liveBarOpen))
        return undefined;
    let a = anchor;
    if (a.tool === 'anchored_vwap' && chart && chart.tf === a.tf && chart.candles.length > 0) {
        const candles = toCandles(chart.candles);
        if (candles[0].time <= a.points[0].time) {
            const before = objectAlertBarOpenAt(a.tf, objectAlertSourceFor(symbol), liveBarOpen);
            const vwap = objectAlertVwapSeed(candles, a.points[0].time, Number.isFinite(before) ? before : liveBarOpen, a.source ?? 'hlc3');
            if (vwap)
                a = { ...a, vwap };
        }
    }
    const l = objectAlertLevelsAt(a, liveBarOpen, symbol)[0];
    return Number.isFinite(l) && l > 0 ? l : undefined;
}
export function alertDisplayPrice(a: {
    price: number;
    symbol: string;
    anchor?: ObjectAlertAnchor;
}, liveBarOpen: number | undefined, enabled: boolean, chart?: ChartView): number | null {
    if (!enabled || !a.anchor || liveBarOpen === undefined || !Number.isFinite(liveBarOpen))
        return a.price;
    return objectAlertLevelNow(a.anchor, a.symbol, liveBarOpen, chart) ?? null;
}
export type RelinkStep = {
    id: string;
    kind: 'remove';
} | {
    id: string;
    kind: 'update';
    anchor: ObjectAlertAnchor;
    price?: number;
};
export function planObjectAlertRelink(alerts: ReadonlyArray<{
    id: string;
    symbol: string;
    price: number;
    anchor?: ObjectAlertAnchor;
}>, drawings: ReadonlyArray<ObjectAlertDrawingLike>, chart?: {
    symbol: string;
    tf: string;
    bars: ChartBars;
}): RelinkStep[] {
    const byId = new Map(drawings.map((d) => [d.id, d]));
    const out: RelinkStep[] = [];
    for (const a of alerts) {
        if (!a.anchor)
            continue;
        const d = byId.get(a.anchor.drawingId);
        if (!d)
            continue;
        const next = relinkObjectAlertAnchor(a.anchor, d);
        if (next === null) {
            out.push({ id: a.id, kind: 'remove' });
            continue;
        }
        if (next === a.anchor)
            continue;
        let anchor = next;
        const sameChart = chart && chart.symbol.toLowerCase() === a.symbol.toLowerCase() && chart.tf === anchor.tf;
        let price: number | undefined;
        if (sameChart && chart) {
            const candles = toCandles(chart.bars.candles);
            const live = candles[candles.length - 1];
            if (live && anchor.tool === 'anchored_vwap' && !anchor.vwap) {
                const vwap = objectAlertVwapSeed(candles, anchor.points[0].time, live.time, anchor.source ?? 'hlc3');
                if (vwap)
                    anchor = { ...anchor, vwap };
            }
            if (live && anchor.tool !== 'anchored_vwap' && !anchor.bars)
                anchor = calibrated(anchor, a.symbol, candles);
            if (live) {
                const l = objectAlertLevelsAt(anchor, live.time, a.symbol)[0];
                if (Number.isFinite(l) && l > 0)
                    price = l;
            }
        }
        out.push(price !== undefined ? { id: a.id, kind: 'update', anchor, price } : { id: a.id, kind: 'update', anchor });
    }
    return out;
}
export const OBJECT_ALERTS_CHANGED_EVENT = 'alerts:changed';
export function isObjectAlertsChangedEvent(raw: unknown): boolean {
    const r = raw as {
        v?: unknown;
        reason?: unknown;
    } | null;
    return !!r && typeof r === 'object' && r.v === 1 && r.reason === 'object_alert';
}
export function alertsForRemovedDrawings(alerts: ReadonlyArray<{
    id: string;
    anchor?: ObjectAlertAnchor;
}>, removedDrawingIds: readonly string[]): string[] {
    const set = new Set(removedDrawingIds);
    return alerts.filter((a) => a.anchor && set.has(a.anchor.drawingId)).map((a) => a.id);
}
