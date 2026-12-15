import type { OHLCV } from '@tp/types';
import { nyTradingPeriodLabel } from '@tp/types';
import { symbolDayGrid } from './seriesDayGrid';
import { INDICATOR_PALETTE } from './designTokens';
export interface CompareOverlay {
    symbol: string;
    color: string;
    visible: boolean;
}
export const COMPARE_MAX_OVERLAYS = 5;
export const COMPARE_SYMBOL_RE = /^[a-z0-9]{5,20}$/;
export const COMPARE_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
export function normalizeCompareSymbol(raw: unknown): string | null {
    if (typeof raw !== 'string')
        return null;
    const s = raw.trim().toLowerCase();
    return COMPARE_SYMBOL_RE.test(s) ? s : null;
}
const COMPARE_PALETTE_ORDER = [3, 4, 6, 8, 7, 1, 2, 0, 5, 9];
export function nextCompareColor(existing: readonly Pick<CompareOverlay, 'color'>[]): string {
    const used = new Set(existing.map(o => o.color.toUpperCase()));
    const n = INDICATOR_PALETTE.length;
    const order = COMPARE_PALETTE_ORDER.filter(i => i < n);
    for (const i of order) {
        const c = INDICATOR_PALETTE[i];
        if (!used.has(c.toUpperCase()))
            return c;
    }
    return INDICATOR_PALETTE[order[existing.length % order.length] ?? 0];
}
export function sanitizeCompareOverlays(raw: unknown): CompareOverlay[] {
    if (!Array.isArray(raw))
        return [];
    const out: CompareOverlay[] = [];
    const seen = new Set<string>();
    for (const r of raw) {
        if (out.length >= COMPARE_MAX_OVERLAYS)
            break;
        if (!r || typeof r !== 'object')
            continue;
        const o = r as Record<string, unknown>;
        const symbol = normalizeCompareSymbol(o.symbol);
        if (!symbol || seen.has(symbol))
            continue;
        seen.add(symbol);
        const color = typeof o.color === 'string' && COMPARE_COLOR_RE.test(o.color) ? o.color : nextCompareColor(out);
        out.push({ symbol, color, visible: typeof o.visible === 'boolean' ? o.visible : true });
    }
    return out;
}
export type CompareAddResult = 'added' | 'duplicate' | 'full' | 'invalid';
export function addCompareOverlayTo(list: readonly CompareOverlay[], rawSymbol: unknown, color?: unknown): {
    list: CompareOverlay[];
    result: CompareAddResult;
} {
    const symbol = normalizeCompareSymbol(rawSymbol);
    if (!symbol)
        return { list: [...list], result: 'invalid' };
    if (list.some(o => o.symbol === symbol))
        return { list: [...list], result: 'duplicate' };
    if (list.length >= COMPARE_MAX_OVERLAYS)
        return { list: [...list], result: 'full' };
    const c = typeof color === 'string' && COMPARE_COLOR_RE.test(color) ? color : nextCompareColor(list);
    return { list: [...list, { symbol, color: c, visible: true }], result: 'added' };
}
export interface CompareOverlayTarget {
    compareOverlays?: readonly CompareOverlay[];
    addCompareOverlay?(symbol: string, color?: string): CompareAddResult;
    removeCompareOverlay?(symbol: string): void;
    updateCompareOverlay?(symbol: string, patch: {
        color?: string;
        visible?: boolean;
    }): void;
}
export function canApplyCompareOverlays(store: CompareOverlayTarget): boolean {
    return Array.isArray(store.compareOverlays)
        && typeof store.addCompareOverlay === 'function'
        && typeof store.removeCompareOverlay === 'function'
        && typeof store.updateCompareOverlay === 'function';
}
export function applyCompareOverlayList(store: CompareOverlayTarget, desired: unknown, mode: 'replace' | 'merge' = 'replace'): number {
    if (!canApplyCompareOverlays(store))
        return 0;
    const want = sanitizeCompareOverlays(desired);
    const cur = store.compareOverlays as readonly CompareOverlay[];
    const curBy = new Map(cur.map(o => [o.symbol, o]));
    let n = 0;
    if (mode === 'replace') {
        const keep = new Set(want.map(o => o.symbol));
        for (const o of cur)
            if (!keep.has(o.symbol)) {
                store.removeCompareOverlay!(o.symbol);
                n++;
            }
        for (const o of want) {
            const was = curBy.get(o.symbol);
            if (was && (was.color !== o.color || was.visible !== o.visible)) {
                store.updateCompareOverlay!(o.symbol, { color: o.color, visible: o.visible });
                n++;
            }
        }
    }
    for (const o of want) {
        if (curBy.has(o.symbol))
            continue;
        if (store.addCompareOverlay!(o.symbol, o.color) !== 'added')
            continue;
        n++;
        if (!o.visible)
            store.updateCompareOverlay!(o.symbol, { visible: false });
    }
    return n;
}
function lowerBound(arr: readonly {
    time: number;
}[], t: number): number {
    let lo = 0, hi = arr.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (arr[mid].time < t)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo;
}
export function alignOverlayCloses(main: readonly {
    time: number;
}[], start: number, end: number, overlay: readonly OHLCV[], interval: number | ((t: number) => number), presentMs?: number, dateTf?: string | null): (number | null)[] {
    const s = Math.max(0, Math.floor(start));
    const e = Math.min(main.length, Math.ceil(end));
    const out: (number | null)[] = new Array(Math.max(0, e - s)).fill(null);
    const fixed = typeof interval === 'number' ? interval : NaN;
    const ivAt = typeof interval === 'function'
        ? (t: number) => { const v = interval(t); return Number.isFinite(v) && v > 0 ? v : NaN; }
        : () => fixed;
    if (e <= s || overlay.length === 0 || (typeof interval === 'number' && !(fixed > 0)))
        return out;
    const cutoff = typeof presentMs === 'number' && Number.isFinite(presentMs) ? presentMs : Infinity;
    if (dateTf === '1D' || dateTf === '1W' || dateTf === '1M')
        return alignByTradingDay(main, s, e, overlay, ivAt, cutoff, dateTf, out);
    let k = lowerBound(overlay, main[s].time);
    for (let i = s; i < e && k < overlay.length; i++) {
        const t0 = main[i].time;
        const iv = ivAt(t0);
        if (!(iv > 0))
            continue;
        const next = i + 1 < main.length ? main[i + 1].time : Infinity;
        const t1 = Math.min(t0 + iv, next);
        while (k < overlay.length && overlay[k].time < t0)
            k++;
        let v: number | null = null;
        while (k < overlay.length && overlay[k].time < t1) {
            const o = overlay[k];
            const c = o.close;
            const future = cutoff !== Infinity && !(o.time + ivAt(o.time) <= cutoff);
            if (!future && typeof c === 'number' && Number.isFinite(c) && c > 0)
                v = c;
            k++;
        }
        out[i - s] = v;
    }
    return out;
}
const DATE_ALIGN_LOOKBACK_MS = 7 * 86400000;
function alignByTradingDay(main: readonly {
    time: number;
}[], s: number, e: number, overlay: readonly OHLCV[], ivAt: (t: number) => number, cutoff: number, tf: string, out: (number | null)[]): (number | null)[] {
    const key = (t: number) => nyTradingPeriodLabel(t, tf);
    let k = lowerBound(overlay, main[s].time - DATE_ALIGN_LOOKBACK_MS);
    for (let i = s; i < e && k < overlay.length; i++) {
        const want = key(main[i].time);
        if (!Number.isFinite(want))
            continue;
        while (k < overlay.length && !(key(overlay[k].time) >= want))
            k++;
        let v: number | null = null;
        while (k < overlay.length && key(overlay[k].time) === want) {
            const o = overlay[k];
            const c = o.close;
            const future = cutoff !== Infinity && !(o.time + ivAt(o.time) <= cutoff);
            if (!future && typeof c === 'number' && Number.isFinite(c) && c > 0)
                v = c;
            k++;
        }
        out[i - s] = v;
    }
    return out;
}
export function compareDateAlignTf(tf: string, mainDayGrid: string | null | undefined, overlayDayGrid: string | null | undefined): string | null {
    if (tf !== '1D' && tf !== '1W' && tf !== '1M')
        return null;
    return mainDayGrid === 'ny17' || overlayDayGrid === 'ny17' ? tf : null;
}
export function compareDateAlignTfFor(tf: string, mainDayGrid: string | null | undefined, overlaySymbol: string): string | null {
    return compareDateAlignTf(tf, mainDayGrid, symbolDayGrid(overlaySymbol));
}
export function overlaySeries(candles: readonly OHLCV[], live: OHLCV | null | undefined): readonly OHLCV[] {
    if (!live || !Number.isFinite(live.time))
        return candles;
    const last = candles[candles.length - 1];
    if (!last)
        return [live];
    if (live.time > last.time)
        return [...candles, live];
    if (live.time === last.time)
        return [...candles.slice(0, -1), live];
    return candles;
}
const seriesBySnapshot = new WeakMap<object, readonly OHLCV[]>();
export function overlaySeriesOf(snap: {
    candles: readonly OHLCV[];
    liveCandle: OHLCV | null;
}): readonly OHLCV[] {
    const hit = seriesBySnapshot.get(snap);
    if (hit)
        return hit;
    const out = overlaySeries(snap.candles, snap.liveCandle);
    seriesBySnapshot.set(snap, out);
    return out;
}
export interface RebasedOverlay {
    baseIdx: number;
    values: (number | null)[];
    pct: (number | null)[];
}
export function rebaseOverlay(mainCloses: readonly (number | null | undefined)[], overlayCloses: readonly (number | null)[]): RebasedOverlay {
    const n = overlayCloses.length;
    const values: (number | null)[] = new Array(n).fill(null);
    const pct: (number | null)[] = new Array(n).fill(null);
    let baseIdx = -1;
    for (let i = 0; i < n; i++) {
        const m = mainCloses[i];
        const o = overlayCloses[i];
        if (typeof m === 'number' && Number.isFinite(m) && m > 0 && typeof o === 'number' && Number.isFinite(o) && o > 0) {
            baseIdx = i;
            break;
        }
    }
    if (baseIdx < 0)
        return { baseIdx, values, pct };
    const mBase = mainCloses[baseIdx] as number;
    const oBase = overlayCloses[baseIdx] as number;
    for (let i = baseIdx; i < n; i++) {
        const o = overlayCloses[i];
        if (typeof o !== 'number' || !Number.isFinite(o) || o <= 0)
            continue;
        const ratio = o / oBase;
        values[i] = mBase * ratio;
        pct[i] = (ratio - 1) * 100;
    }
    return { baseIdx, values, pct };
}
export function firstValidCloseIdx(closes: readonly (number | null | undefined)[]): number {
    for (let i = 0; i < closes.length; i++) {
        const c = closes[i];
        if (typeof c === 'number' && Number.isFinite(c) && c > 0)
            return i;
    }
    return -1;
}
export function compareLabelIdx(values: readonly (number | null)[], probe: number, hasCursor: boolean): number | null {
    if (probe < 0 || probe >= values.length)
        return null;
    if (hasCursor)
        return values[probe] == null ? null : probe;
    for (let k = probe; k >= 0; k--)
        if (values[k] != null)
            return k;
    return null;
}
export function mainPctFromBase(mainCloses: readonly (number | null | undefined)[], baseIdx: number, i: number): number | null {
    const b = mainCloses[baseIdx];
    const v = mainCloses[i];
    if (typeof b !== 'number' || !(b > 0) || typeof v !== 'number' || !Number.isFinite(v))
        return null;
    return (v / b - 1) * 100;
}
export function rebasedRange(lines: readonly RebasedOverlay[]): {
    min: number;
    max: number;
} | null {
    let min = Infinity, max = -Infinity;
    for (const l of lines)
        for (const v of l.values) {
            if (v == null || !Number.isFinite(v))
                continue;
            if (v < min)
                min = v;
            if (v > max)
                max = v;
        }
    return min <= max ? { min, max } : null;
}
export function formatComparePct(p: number): string {
    const sign = p > 0 ? '+' : p < 0 ? '−' : '';
    return `${sign}${Math.abs(p).toFixed(2)}%`;
}
export function chartTypeSupportsCompare(chartType: string): boolean {
    return chartType !== 'renko';
}
