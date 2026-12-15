import type { OHLCV, VolumeProfileData, VolumeProfileBin, SymbolSession } from '@tp/types';
import { getSymbolMeta, decimalsForPrice, nyDayBucket, nyGridBucketStart, nyTradingDayOf, nyTradingDayOpen } from '@tp/types';
import { symbolDayGrid } from './seriesDayGrid';
import { computeVolumeProfileBins } from '@tp/indicators';
import type { VolumeProfileToolParams, VpAnchorMode, VpAutoAnchorRule, } from './volumeProfileTool';
import { VP_AUTO_RULES, VP_ANCHOR_MODES } from './volumeProfileTool';
const DAY_MS = 86400000;
export const VP_AUTO_LENGTH_DEFAULT = 20;
export const VP_AUTO_LENGTH_MIN = 1;
export const VP_AUTO_LENGTH_MAX = 5000;
export const VP_TICKS_PER_ROW_DEFAULT = 100;
export const VP_TICKS_PER_ROW_MIN = 1;
export const VP_TICKS_PER_ROW_MAX = 1000000;
export const VP_TICKS_MAX_ROWS = 1000;
export type VpPeriodRule = 'session' | 'week' | 'month' | 'quarter' | 'year' | 'decade' | 'century';
export type VpResolvedRule = Exclude<VpAutoAnchorRule, 'auto'>;
type TimeOnly = {
    time: number;
};
type PointLike = {
    price: number;
    time: number;
};
export function vpAnchorMode(vp: Partial<VolumeProfileToolParams> | undefined | null): VpAnchorMode {
    const a = vp?.anchor;
    return a && (VP_ANCHOR_MODES as readonly string[]).includes(a) ? a : 'fixed';
}
export function vpAutoRule(vp: Partial<VolumeProfileToolParams> | undefined | null): VpAutoAnchorRule {
    const r = vp?.autoRule;
    return r && (VP_AUTO_RULES as readonly string[]).includes(r) ? r : 'auto';
}
function clampInt(v: unknown, lo: number, hi: number, fallback: number): number {
    const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
    return Math.max(lo, Math.min(hi, n));
}
export function vpAutoLength(vp: Partial<VolumeProfileToolParams> | undefined | null): number {
    return clampInt(vp?.autoLength, VP_AUTO_LENGTH_MIN, VP_AUTO_LENGTH_MAX, VP_AUTO_LENGTH_DEFAULT);
}
export function vpTicksPerRow(vp: Partial<VolumeProfileToolParams> | undefined | null): number {
    return clampInt(vp?.ticksPerRow, VP_TICKS_PER_ROW_MIN, VP_TICKS_PER_ROW_MAX, VP_TICKS_PER_ROW_DEFAULT);
}
export function vpUsesTicks(vp: Partial<VolumeProfileToolParams> | undefined | null): boolean {
    return vp?.rowsMode === 'ticks';
}
export function vpHandleCount(vp: Partial<VolumeProfileToolParams> | undefined | null): number {
    const m = vpAnchorMode(vp);
    return m === 'fixed' ? 2 : m === 'anchored' ? 1 : 0;
}
export function lowerBoundTime(candles: ReadonlyArray<TimeOnly>, t: number): number {
    let lo = 0, hi = candles.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (candles[mid].time < t)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo;
}
export function upperBoundTime(candles: ReadonlyArray<TimeOnly>, t: number): number {
    let lo = 0, hi = candles.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (candles[mid].time <= t)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo;
}
export function inferIntervalMs(candles: ReadonlyArray<TimeOnly>): number {
    const n = candles.length;
    if (n < 2)
        return 3600000;
    let best = Infinity;
    for (let i = n - 1; i > 0 && i >= n - 50; i--) {
        const d = candles[i].time - candles[i - 1].time;
        if (d > 0 && d < best)
            best = d;
    }
    return Number.isFinite(best) ? best : 3600000;
}
export function vpCandleContains(candles: ReadonlyArray<TimeOnly>, i: number, t: number): boolean {
    const n = candles.length;
    if (i < 0 || i >= n || !(t >= candles[i].time))
        return false;
    if (i < n - 1 && t >= candles[i + 1].time)
        return false;
    const step = inferIntervalMs(candles);
    return t < candles[i].time + (step >= 27 * DAY_MS ? 31 * DAY_MS : step);
}
export function autoRuleForInterval(intervalMs: number): VpPeriodRule {
    const days = intervalMs / DAY_MS;
    if (days < 1 - 1e-9)
        return 'session';
    if (days < 1.5)
        return 'month';
    if (days < 10.5)
        return 'quarter';
    if (days < 60.5)
        return 'year';
    return 'decade';
}
export function vpSessionOf(symbol: string | null | undefined): SymbolSession {
    return (symbol ? getSymbolMeta(symbol)?.session : undefined) ?? '24/7';
}
export function vpDayGridOf(symbol: string | null | undefined): string | null {
    return symbolDayGrid(symbol);
}
export function periodStartMs(t: number, rule: VpPeriodRule, session: SymbolSession = '24/7', dayGrid: string | null = null): number {
    const nySession = session !== '24/7';
    if (rule === 'session')
        return nySession ? nyDayBucket(t).start : Math.floor(t / DAY_MS) * DAY_MS;
    if (rule === 'week') {
        if (nySession)
            return nyGridBucketStart(t, '1W');
        const day = Math.floor(t / DAY_MS);
        const weekIdx = Math.floor((day - 4) / 7);
        return (weekIdx * 7 + 4) * DAY_MS;
    }
    const tradingDays = nySession && dayGrid === 'ny17';
    const d = new Date(tradingDays ? nyTradingDayOf(t) : t);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    let day: number;
    switch (rule) {
        case 'month':
            day = Date.UTC(y, m, 1);
            break;
        case 'quarter':
            day = Date.UTC(y, m - (m % 3), 1);
            break;
        case 'year':
            day = Date.UTC(y, 0, 1);
            break;
        case 'decade':
            day = Date.UTC(y - (((y % 10) + 10) % 10), 0, 1);
            break;
        case 'century':
            day = Date.UTC(y - (((y % 100) + 100) % 100), 0, 1);
            break;
        default: return t;
    }
    return tradingDays ? nyTradingDayOpen(day) : day;
}
export interface VpAutoAnchor {
    index: number;
    rule: VpResolvedRule;
}
export function autoAnchorIndex(candles: ReadonlyArray<OHLCV>, rule: VpAutoAnchorRule, length: number = VP_AUTO_LENGTH_DEFAULT, intervalMs?: number, session: SymbolSession = '24/7', dayGrid: string | null = null): VpAutoAnchor | null {
    const n = candles.length;
    if (n === 0)
        return null;
    const eff: VpResolvedRule = rule === 'auto'
        ? autoRuleForInterval(intervalMs ?? inferIntervalMs(candles))
        : rule;
    const last = candles[n - 1];
    if (eff === 'highest_high' || eff === 'lowest_low' || eff === 'highest_volume') {
        const L = clampInt(length, VP_AUTO_LENGTH_MIN, VP_AUTO_LENGTH_MAX, VP_AUTO_LENGTH_DEFAULT);
        const from = Math.max(0, n - L);
        let best = from;
        for (let i = from; i < n; i++) {
            const c = candles[i], b = candles[best];
            if (eff === 'highest_high' ? c.high >= b.high
                : eff === 'lowest_low' ? c.low <= b.low
                    : (Number.isFinite(c.volume) ? c.volume : 0) >= (Number.isFinite(b.volume) ? b.volume : 0)) {
                best = i;
            }
        }
        return { index: best, rule: eff };
    }
    const start = periodStartMs(last.time, eff, session, dayGrid);
    const idx = Math.min(n - 1, lowerBoundTime(candles, start));
    return { index: idx, rule: eff };
}
export interface VpRange {
    mode: VpAnchorMode;
    t0: number;
    t1: number;
    start: number;
    end: number;
    live: boolean;
    rule?: VpResolvedRule;
}
export function resolveVpRange(points: ReadonlyArray<PointLike>, vp: Partial<VolumeProfileToolParams> | undefined | null, candles: ReadonlyArray<OHLCV>, symbol?: string | null): VpRange | null {
    const mode = vpAnchorMode(vp);
    const n = candles.length;
    if (mode === 'fixed') {
        if (points.length < 2)
            return null;
        const t0 = Math.min(points[0].time, points[1].time);
        const t1 = Math.max(points[0].time, points[1].time);
        let start = lowerBoundTime(candles, t0);
        const end = upperBoundTime(candles, t1);
        if (start >= end) {
            const c = upperBoundTime(candles, t0) - 1;
            if (vpCandleContains(candles, c, t0))
                start = c;
        }
        return { mode, t0, t1, start, end, live: n > 0 && end === n };
    }
    if (mode === 'anchored') {
        if (points.length < 1)
            return null;
        const t0 = points[0].time;
        if (n === 0) {
            const t1 = points.length > 1 ? Math.max(t0, points[1].time) : t0;
            return { mode, t0, t1, start: 0, end: 0, live: false };
        }
        const last = candles[n - 1];
        if (t0 > last.time && !vpCandleContains(candles, n - 1, t0))
            return { mode, t0, t1: t0, start: n, end: n, live: true };
        const start = Math.max(0, upperBoundTime(candles, t0) - 1);
        const ta = candles[start].time;
        return { mode, t0: ta, t1: Math.max(ta, last.time), start, end: n, live: true };
    }
    const a = autoAnchorIndex(candles, vpAutoRule(vp), vpAutoLength(vp), undefined, vpSessionOf(symbol), vpDayGridOf(symbol));
    if (!a) {
        if (points.length < 1)
            return null;
        const t0 = points[0].time;
        const t1 = points.length > 1 ? Math.max(t0, points[1].time) : t0;
        return { mode, t0, t1, start: 0, end: 0, live: false };
    }
    return { mode, t0: candles[a.index].time, t1: candles[n - 1].time, start: a.index, end: n, live: true, rule: a.rule };
}
export function vpEffectivePoints(points: ReadonlyArray<PointLike>, vp: Partial<VolumeProfileToolParams> | undefined | null, candles: ReadonlyArray<OHLCV>, symbol?: string | null): PointLike[] {
    if (vpAnchorMode(vp) === 'fixed')
        return points.slice();
    const r = resolveVpRange(points, vp, candles, symbol);
    if (!r)
        return points.slice();
    const p0 = points[0]?.price ?? 0;
    const p1 = points[1]?.price ?? p0;
    return [{ price: p0, time: r.t0 }, { price: p1, time: r.t1 }];
}
export function vpNearestCandleTime(candles: ReadonlyArray<TimeOnly>, t: number): number {
    const n = candles.length;
    if (n === 0)
        return t;
    const i = lowerBoundTime(candles, t);
    if (i <= 0)
        return candles[0].time;
    if (i >= n)
        return candles[n - 1].time;
    return (t - candles[i - 1].time) <= (candles[i].time - t) ? candles[i - 1].time : candles[i].time;
}
export function vpSnapAnchorPoints<P extends PointLike>(d: {
    tool: string;
    vp?: Partial<VolumeProfileToolParams> | null;
}, points: P[], candles: ReadonlyArray<TimeOnly>): P[] {
    if (d.tool !== 'vp_fixed_range' || vpAnchorMode(d.vp) !== 'anchored')
        return points;
    if (candles.length === 0 || points.length === 0)
        return points;
    const t = vpNearestCandleTime(candles, points[0].time);
    if (t === points[0].time)
        return points;
    const out = points.slice();
    out[0] = { ...points[0], time: t };
    return out;
}
export function buildVpCreation(kind: 'anchored' | 'auto', click: PointLike, candles: ReadonlyArray<OHLCV>, base: VolumeProfileToolParams, opts: {
    autoRule?: VpAutoAnchorRule;
    autoLength?: number;
    symbol?: string | null;
} = {}): {
    points: PointLike[];
    vp: VolumeProfileToolParams;
} {
    const n = candles.length;
    const lastTime = n ? candles[n - 1].time : click.time;
    if (kind === 'anchored') {
        const t = vpNearestCandleTime(candles, click.time);
        return {
            points: [{ price: click.price, time: t }, { price: click.price, time: Math.max(t, lastTime) }],
            vp: { ...base, anchor: 'anchored' },
        };
    }
    const autoRule = opts.autoRule && (VP_AUTO_RULES as readonly string[]).includes(opts.autoRule) ? opts.autoRule : 'auto';
    const vp: VolumeProfileToolParams = { ...base, anchor: 'auto', autoRule };
    if (opts.autoLength !== undefined)
        vp.autoLength = clampInt(opts.autoLength, VP_AUTO_LENGTH_MIN, VP_AUTO_LENGTH_MAX, VP_AUTO_LENGTH_DEFAULT);
    const a = autoAnchorIndex(candles, autoRule, vpAutoLength(vp), undefined, vpSessionOf(opts.symbol), vpDayGridOf(opts.symbol));
    const t = a ? candles[a.index].time : click.time;
    return { points: [{ price: click.price, time: t }, { price: click.price, time: Math.max(t, lastTime) }], vp };
}
export function vpTickSize(symbol: string | null | undefined, refPrice: number): number {
    const meta = symbol ? getSymbolMeta(symbol) : null;
    let d: number | null = meta ? meta.quotePrecision : decimalsForPrice(refPrice);
    if (d == null || !Number.isInteger(d) || d < 0 || d > 12)
        d = 2;
    return Number((10 ** -d).toFixed(d));
}
export interface VpGrid {
    lo: number;
    binWidth: number;
    rows: number;
    ticksPerRow?: number;
    tick?: number;
}
function snapRatio(q: number): number {
    const r = Math.round(q);
    return Math.abs(q - r) < 1e-7 ? r : q;
}
export function vpTickGrid(minLow: number, maxHigh: number, tick: number, ticksPerRow: number, maxRows: number = VP_TICKS_MAX_ROWS): VpGrid | null {
    if (!Number.isFinite(minLow) || !Number.isFinite(maxHigh) || maxHigh < minLow)
        return null;
    const tk = Number.isFinite(tick) && tick > 0 ? tick : 0.01;
    const cap = Math.max(1, Math.floor(maxRows));
    let tpr = clampInt(ticksPerRow, VP_TICKS_PER_ROW_MIN, VP_TICKS_PER_ROW_MAX, VP_TICKS_PER_ROW_DEFAULT);
    for (let guard = 0; guard < 64; guard++) {
        const rowSize = tpr * tk;
        const lo = Math.floor(snapRatio(minLow / rowSize)) * rowSize;
        let rows = Math.ceil(snapRatio((maxHigh - lo) / rowSize));
        if (rows < 1)
            rows = 1;
        if (rows <= cap)
            return { lo, binWidth: rowSize, rows, ticksPerRow: tpr, tick: tk };
        tpr = Math.max(tpr + 1, Math.ceil((tpr * rows) / cap));
    }
    return null;
}
export interface VpDeveloping {
    poc: Float64Array;
    vah: Float64Array;
    val: Float64Array;
}
export function computeVpOnGrid(window: ReadonlyArray<OHLCV>, grid: VpGrid, valueAreaPct: number, withDeveloping: boolean): {
    profile: VolumeProfileData;
    developing: VpDeveloping | null;
} {
    const r = Math.max(1, Math.floor(grid.rows));
    const bw = grid.binWidth;
    const lo = grid.lo;
    const n = window.length;
    const endIdx = Math.max(0, n - 1);
    const vaPct = Math.max(1, Math.min(100, Number.isFinite(valueAreaPct) ? valueAreaPct : 70));
    const vol = new Float64Array(r);
    const buy = new Float64Array(r);
    const sell = new Float64Array(r);
    const dev: VpDeveloping | null = withDeveloping
        ? { poc: new Float64Array(n).fill(NaN), vah: new Float64Array(n).fill(NaN), val: new Float64Array(n).fill(NaN) }
        : null;
    let tMin = r, tMax = -1;
    let pocIdx = 0, maxV = -Infinity;
    let runTotal = 0;
    let prevDir = 0;
    const add = (b: number, share: number, isBuy: boolean) => {
        vol[b] += share;
        runTotal += share;
        if (isBuy)
            buy[b] += share;
        else
            sell[b] += share;
        if (b < tMin)
            tMin = b;
        if (b > tMax)
            tMax = b;
        const x = vol[b];
        if (x > maxV || (x === maxV && b < pocIdx)) {
            maxV = x;
            pocIdx = b;
        }
    };
    for (let i = 0; i < n; i++) {
        const c = window[i];
        const v = Number.isFinite(c.volume) ? c.volume : 0;
        let dir: number;
        if (i === 0)
            dir = 0;
        else if (c.close > window[i - 1].close)
            dir = 1;
        else if (c.close < window[i - 1].close)
            dir = -1;
        else
            dir = prevDir;
        prevDir = dir;
        const isBuy = dir >= 0;
        if (v !== 0 && bw > 0) {
            if (c.low === c.high) {
                let idx = Math.floor((c.low - lo) / bw);
                if (idx < 0)
                    idx = 0;
                if (idx > r - 1)
                    idx = r - 1;
                add(idx, v, isBuy);
            }
            else {
                const range = c.high - c.low;
                let bLo = Math.floor((c.low - lo) / bw) - 1;
                let bHi = Math.floor((c.high - lo) / bw) + 1;
                if (bLo < 0)
                    bLo = 0;
                if (bHi > r - 1)
                    bHi = r - 1;
                for (let b = bLo; b <= bHi; b++) {
                    const binLo = lo + b * bw;
                    const binHi = lo + (b + 1) * bw;
                    const overlap = Math.min(c.high, binHi) - Math.max(c.low, binLo);
                    if (overlap > 0)
                        add(b, v * (overlap / range), isBuy);
                }
            }
        }
        if (dev && tMax >= 0) {
            let total = runTotal;
            if (i === n - 1) {
                total = 0;
                for (let b = tMin; b <= tMax; b++)
                    total += vol[b];
            }
            if (total > 0) {
                const va = valueAreaBounds(vol, pocIdx, tMin, tMax, (vaPct / 100) * total);
                dev.poc[i] = lo + (pocIdx + 0.5) * bw;
                dev.vah[i] = lo + (va.upper + 1) * bw;
                dev.val[i] = lo + va.lower * bw;
            }
        }
    }
    let total = 0;
    for (let b = 0; b < r; b++)
        total += vol[b];
    const bins: VolumeProfileBin[] = new Array(r);
    for (let b = 0; b < r; b++) {
        bins[b] = { price: lo + (b + 0.5) * bw, low: lo + b * bw, high: lo + (b + 1) * bw, volume: vol[b], buyVol: buy[b], sellVol: sell[b] };
    }
    const hi = lo + r * bw;
    if (total === 0 || tMax < 0) {
        return {
            profile: { bins, poc: (lo + hi) / 2, vah: hi, val: lo, pocIdx: 0, vaLowIdx: 0, vaHighIdx: r - 1, startIdx: 0, endIdx, binWidth: bw },
            developing: dev,
        };
    }
    let fPoc = 0, fMax = -Infinity;
    for (let b = 0; b < r; b++)
        if (vol[b] > fMax) {
            fMax = vol[b];
            fPoc = b;
        }
    const va = valueAreaBounds(vol, fPoc, 0, r - 1, (vaPct / 100) * total);
    return {
        profile: {
            bins,
            poc: lo + (fPoc + 0.5) * bw,
            vah: lo + (va.upper + 1) * bw,
            val: lo + va.lower * bw,
            pocIdx: fPoc, vaLowIdx: va.lower, vaHighIdx: va.upper,
            startIdx: 0, endIdx, binWidth: bw,
        },
        developing: dev,
    };
}
function valueAreaBounds(vol: Float64Array, pocIdx: number, tMin: number, tMax: number, target: number): {
    lower: number;
    upper: number;
} {
    let upper = pocIdx, lower = pocIdx, cum = vol[pocIdx];
    while (cum < target && (upper < tMax || lower > tMin)) {
        const aboveVol = upper < tMax ? vol[upper + 1] : -Infinity;
        const belowVol = lower > tMin ? vol[lower - 1] : -Infinity;
        if (aboveVol >= belowVol) {
            upper++;
            cum += aboveVol;
        }
        else {
            lower--;
            cum += belowVol;
        }
    }
    return { lower, upper };
}
export interface VpDrawingProfile {
    profile: VolumeProfileData;
    developing: VpDeveloping | null;
    effectiveTicksPerRow: number | null;
}
const EMPTY_PROFILE = (n: number): VolumeProfileData => ({
    bins: [], poc: 0, vah: 0, val: 0, pocIdx: 0, vaLowIdx: 0, vaHighIdx: 0, startIdx: 0, endIdx: Math.max(0, n - 1), binWidth: 0,
});
export function computeVpDrawingProfile(window: ReadonlyArray<OHLCV>, vp: VolumeProfileToolParams, tick: number): VpDrawingProfile {
    const wantDev = vp.devPoc === true || vp.devVa === true;
    if (!vpUsesTicks(vp)) {
        const profile = computeVolumeProfileBins(window as OHLCV[], vp.rows, vp.valueArea);
        if (!wantDev || profile.bins.length === 0)
            return { profile, developing: null, effectiveTicksPerRow: null };
        const grid: VpGrid = { lo: profile.bins[0].low, binWidth: profile.binWidth, rows: profile.bins.length };
        return { profile, developing: computeVpOnGrid(window, grid, vp.valueArea, true).developing, effectiveTicksPerRow: null };
    }
    let lo = Infinity, hi = -Infinity;
    for (const c of window) {
        if (c.low < lo)
            lo = c.low;
        if (c.high > hi)
            hi = c.high;
    }
    const grid = vpTickGrid(lo, hi, tick, vpTicksPerRow(vp));
    if (!grid)
        return { profile: EMPTY_PROFILE(window.length), developing: null, effectiveTicksPerRow: null };
    const g = computeVpOnGrid(window, grid, vp.valueArea, wantDev);
    return { profile: g.profile, developing: g.developing, effectiveTicksPerRow: grid.ticksPerRow ?? null };
}
export function vpBarGeometry(xL: number, xR: number, placement: VolumeProfileToolParams['placement'] | undefined): {
    x0: number;
    grow: 1 | -1;
    maxBarW: number;
} {
    const boxW = Math.max(4, xR - xL);
    const left = placement === 'left';
    return { x0: left ? xL : xR, grow: left ? 1 : -1, maxBarW: Math.max(4, boxW * 0.92) };
}
export interface VpBodyHitGeom {
    xL: number;
    xR: number;
    placement?: VolumeProfileToolParams['placement'];
    yOf: (price: number) => number;
    tol: number;
}
export const VP_BAR_HIT_PAD = 2;
export function vpAnchoredBodyHit(px: number, py: number, profile: VolumeProfileData | null | undefined, g: VpBodyHitGeom): boolean {
    if (Math.abs(px - g.xL) < g.tol)
        return true;
    if (!profile || profile.bins.length === 0)
        return false;
    let maxVol = 0;
    for (const b of profile.bins)
        if (b.volume > maxVol)
            maxVol = b.volume;
    if (!(maxVol > 0))
        return false;
    if (px >= g.xL - g.tol && px <= g.xR + g.tol && Math.abs(py - g.yOf(profile.poc)) < g.tol)
        return true;
    const bar = vpBarGeometry(g.xL, g.xR, g.placement);
    for (const b of profile.bins) {
        if (b.volume <= 0)
            continue;
        const yA = g.yOf(b.high), yB = g.yOf(b.low);
        if (!Number.isFinite(yA) || !Number.isFinite(yB))
            continue;
        const yTop = Math.min(yA, yB), yBot = Math.max(yA, yB, yTop + 1);
        if (py < yTop || py > yBot)
            continue;
        const len = (b.volume / maxVol) * bar.maxBarW;
        const bx0 = bar.grow < 0 ? bar.x0 - len : bar.x0;
        if (px >= bx0 - VP_BAR_HIT_PAD && px <= bx0 + len + VP_BAR_HIT_PAD)
            return true;
    }
    return false;
}
export function vpHasExtendedParams(vp: Partial<VolumeProfileToolParams> | undefined | null): boolean {
    if (!vp)
        return false;
    return vpAnchorMode(vp) !== 'fixed' || vpUsesTicks(vp) || vp.showValues === true || vp.devPoc === true || vp.devVa === true;
}
export interface VpLineCtx {
    strokeStyle: string | CanvasGradient | CanvasPattern;
    lineWidth: number;
    beginPath(): void;
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    stroke(): void;
    setLineDash(segments: number[]): void;
}
export interface VpDevelopingPaint {
    start: number;
    visFrom: number;
    visTo: number;
    xOfIdx: (absIdx: number) => number;
    yOf: (price: number) => number;
    poc: boolean;
    va: boolean;
    pocColor: string;
    vaColor: string;
}
export function paintVpDevelopingLines(ctx: VpLineCtx, dev: VpDeveloping, p: VpDevelopingPaint): void {
    const n = dev.poc.length;
    if (n === 0)
        return;
    const k0 = Math.max(0, Math.floor(p.visFrom) - p.start);
    const k1 = Math.min(n - 1, Math.ceil(p.visTo) - p.start);
    if (k1 < k0)
        return;
    const line = (arr: Float64Array) => {
        ctx.beginPath();
        let open = false;
        let prevY = 0;
        for (let k = k0; k <= k1; k++) {
            const v = arr[k];
            if (!Number.isFinite(v)) {
                open = false;
                continue;
            }
            const x = p.xOfIdx(p.start + k);
            const y = p.yOf(v);
            if (!Number.isFinite(x) || !Number.isFinite(y)) {
                open = false;
                continue;
            }
            if (!open) {
                ctx.moveTo(x, y);
                open = true;
            }
            else {
                ctx.lineTo(x, prevY);
                ctx.lineTo(x, y);
            }
            prevY = y;
        }
        ctx.stroke();
    };
    if (p.va) {
        ctx.strokeStyle = p.vaColor;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        line(dev.vah);
        line(dev.val);
        ctx.setLineDash([]);
    }
    if (p.poc) {
        ctx.strokeStyle = p.pocColor;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([]);
        line(dev.poc);
    }
}
export function vpFormatVolume(v: number): string {
    if (!Number.isFinite(v))
        return '';
    const a = Math.abs(v);
    if (a >= 1e9)
        return `${(v / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B`;
    if (a >= 1e6)
        return `${(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
    if (a >= 1e3)
        return `${(v / 1e3).toFixed(a >= 1e4 ? 0 : 1)}K`;
    return a >= 10 ? v.toFixed(0) : v.toFixed(2);
}
export const VP_VALUE_LABELS_MAX = 300;
export const VP_VALUE_LABEL_MIN_ROW_PX = 9;
export function vpVisibleIdxRange(viewStart: number, viewEnd: number): {
    from: number;
    to: number;
} {
    return { from: Math.floor(viewStart) - 1, to: Math.ceil(viewEnd) + 1 };
}
export function vpProfileKey(range: VpRange, vp: VolumeProfileToolParams, candles: ReadonlyArray<OHLCV>, tick: number): string {
    const n = candles.length;
    const first = n ? candles[0].time : 0;
    const last = n ? candles[n - 1] : null;
    const liveSig = range.live && last ? `${last.time}:${last.high}:${last.low}:${last.close}:${last.volume}` : '';
    return `${vpProfilePrefixKey(range, vp, candles, tick)}|${liveSig}`;
}
export function vpProfilePrefixKey(range: VpRange, vp: VolumeProfileToolParams, candles: ReadonlyArray<OHLCV>, tick: number): string {
    const n = candles.length;
    const first = n ? candles[0].time : 0;
    return [
        range.mode, range.t0, range.t1, range.start, range.end, n, first,
        vp.rows, vp.valueArea, vp.rowsMode ?? 'rows', vpUsesTicks(vp) ? `${vpTicksPerRow(vp)}@${tick}` : '',
        vp.devPoc ? 1 : 0, vp.devVa ? 1 : 0,
    ].join(':');
}
export const VP_LIVE_THROTTLE_MS = 500;
export const VP_LIVE_THROTTLE_MIN_BARS = 1500;
export function vpCanReuseLive(cached: {
    key: string;
    prefix: string;
    at: number;
} | undefined, key: string, prefix: string, bars: number, now: number): boolean {
    if (!cached)
        return false;
    if (cached.key === key)
        return true;
    return cached.prefix === prefix && bars >= VP_LIVE_THROTTLE_MIN_BARS && now - cached.at < VP_LIVE_THROTTLE_MS;
}
