import type { XrayModel, XrayView } from './model';
export interface XraySummary {
    readonly symbol: string;
    readonly hasData: boolean;
    readonly tfMs: number;
    readonly from: number;
    readonly to: number;
    readonly lastClose: number;
    readonly firstOpen: number;
    readonly totBuy: number;
    readonly totSell: number;
    readonly buyPct: number | null;
    readonly delta: number;
    readonly biggest: {
        readonly usd: number;
        readonly side: 'buy' | 'sell';
        readonly price: number;
        readonly t: number;
        readonly basis: 'book' | 'tape';
    } | null;
    readonly heaviest: {
        readonly t: number;
        readonly delta: number;
    } | null;
    readonly zones: number;
    readonly vaTop: number | null;
    readonly vaBottom: number | null;
    readonly reason: 'ok' | 'none' | 'mismatch' | 'empty' | 'unsupported';
}
export const EMPTY_SUMMARY: XraySummary = Object.freeze({
    symbol: '', hasData: false, tfMs: 0, from: 0, to: 0, lastClose: NaN, firstOpen: NaN, totBuy: 0, totSell: 0,
    buyPct: null, delta: 0, biggest: null, heaviest: null, zones: 0, vaTop: null, vaBottom: null, reason: 'none',
});
export function summarize(symbol: string, model: XrayModel | null, v: XrayView, reason: XraySummary['reason'] = 'ok'): XraySummary {
    if (!model || v.first < 0 || v.first > v.last || v.last >= model.candles.length) {
        return { ...EMPTY_SUMMARY, symbol, reason: reason === 'ok' ? 'none' : reason };
    }
    const first = model.candles[v.first];
    const last = model.candles[v.last];
    const from = first.t;
    const to = last.t + last.tfMs;
    let biggest: XraySummary['biggest'] = null;
    for (const b of model.big) {
        if (b.t >= from && b.t < to) {
            biggest = { usd: b.usd, side: b.side, price: b.price, t: b.t, basis: b.basis };
            break;
        }
    }
    let zones = 0;
    for (const z of model.zones)
        if (z.ci >= v.first && z.ci <= v.last)
            zones++;
    const tot = v.totBuy + v.totSell;
    const heavy = v.heaviest >= 0 ? model.candles[v.heaviest] : null;
    return {
        symbol, hasData: true, tfMs: last.tfMs, from, to,
        lastClose: last.c, firstOpen: first.o,
        totBuy: v.totBuy, totSell: v.totSell,
        buyPct: tot > 0 ? (v.totBuy / tot) * 100 : null,
        delta: v.totBuy - v.totSell,
        biggest,
        heaviest: heavy ? { t: heavy.t, delta: heavy.delta } : null,
        zones,
        vaTop: v.hasValue ? v.vaTop : null,
        vaBottom: v.hasValue ? v.vaBottom : null,
        reason: 'ok',
    };
}
function same(a: XraySummary, b: XraySummary): boolean {
    return a.symbol === b.symbol && a.hasData === b.hasData && a.reason === b.reason && a.from === b.from && a.to === b.to &&
        a.lastClose === b.lastClose && a.totBuy === b.totBuy && a.totSell === b.totSell && a.zones === b.zones &&
        a.vaTop === b.vaTop && a.vaBottom === b.vaBottom &&
        (a.biggest?.t ?? -1) === (b.biggest?.t ?? -1) && (a.biggest?.usd ?? -1) === (b.biggest?.usd ?? -1) &&
        (a.heaviest?.t ?? -1) === (b.heaviest?.t ?? -1) && (a.heaviest?.delta ?? 0) === (b.heaviest?.delta ?? 0);
}
type Listener = () => void;
const listeners = new Set<Listener>();
let current: XraySummary = EMPTY_SUMMARY;
let pending: (() => XraySummary) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
export const SUMMARY_MIN_MS = 250;
export function markXraySummary(make: () => XraySummary): void {
    pending = make;
    if (timer !== null)
        return;
    timer = setTimeout(flushXraySummary, SUMMARY_MIN_MS);
}
export function flushXraySummary(): void {
    timer = null;
    const make = pending;
    pending = null;
    if (!make)
        return;
    const next = make();
    if (same(next, current))
        return;
    current = next;
    for (const cb of Array.from(listeners)) {
        try {
            cb();
        }
        catch (err) {
            console.error('[TradingProof] orderflow2: un oyente del resumen falló', err);
        }
    }
}
export function setXraySummary(s: XraySummary): void {
    if (same(s, current))
        return;
    current = s;
    for (const cb of Array.from(listeners)) {
        try {
            cb();
        }
        catch (err) {
            console.error('[TradingProof] orderflow2: un oyente del resumen falló', err);
        }
    }
}
export function getXraySummary(): XraySummary { return current; }
export function subscribeXraySummary(cb: Listener): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
}
export function _resetXraySummary(): void {
    if (timer !== null)
        clearTimeout(timer);
    timer = null;
    pending = null;
    current = EMPTY_SUMMARY;
    listeners.clear();
}
