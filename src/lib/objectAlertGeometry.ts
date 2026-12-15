export type ObjectAlertTool = 'trendline' | 'ray' | 'extended' | 'parallel_channel' | 'anchored_vwap';
export const OBJECT_ALERT_TOOLS: readonly ObjectAlertTool[] = ['trendline', 'ray', 'extended', 'parallel_channel', 'anchored_vwap'];
export type ObjectAlertCross = 'up' | 'down' | 'any';
export const OBJECT_ALERT_CROSSES: readonly ObjectAlertCross[] = ['up', 'down', 'any'];
export type ObjectAlertFrequency = 'once' | 'every_bar';
export const OBJECT_ALERT_FREQUENCIES: readonly ObjectAlertFrequency[] = ['once', 'every_bar'];
export type ObjectAlertEdge = 'upper' | 'lower' | 'both';
export const OBJECT_ALERT_EDGES: readonly ObjectAlertEdge[] = ['upper', 'lower', 'both'];
export type ObjectAlertSession = '24/7' | 'fx' | 'metal' | 'energy';
export type ObjectAlertSource = 'hlc3' | 'close';
export interface ObjectAlertPoint {
    time: number;
    price: number;
}
export interface ObjectAlertVwapState {
    pv: number;
    v: number;
    through: number;
}
export interface ObjectAlertBars {
    ref: number;
    x: number[];
}
export interface ObjectAlertAnchor {
    v: 1;
    drawingId: string;
    tool: ObjectAlertTool;
    points: ObjectAlertPoint[];
    tf: string;
    log: boolean;
    cross: ObjectAlertCross;
    frequency: ObjectAlertFrequency;
    edge?: ObjectAlertEdge;
    extendLeft?: boolean;
    extendRight?: boolean;
    source?: ObjectAlertSource;
    vwap?: ObjectAlertVwapState;
    lastFiredBar?: number;
    bars?: ObjectAlertBars;
}
const HOUR = 3600000;
const DAY = 86400000;
const WEEK = 7 * DAY;
const WALL_SUNDAY = Date.UTC(1970, 0, 4);
function nthSundayUtc(year: number, month: number, n: number): number {
    const first = Date.UTC(year, month, 1);
    const dow = new Date(first).getUTCDay();
    return first + (((7 - dow) % 7) + (n - 1) * 7) * DAY;
}
export function objectAlertNyOffsetHours(ts: number): number {
    const year = new Date(ts).getUTCFullYear();
    const dstStart = nthSundayUtc(year, 2, 2) + 7 * HOUR;
    const dstEnd = nthSundayUtc(year, 10, 1) + 6 * HOUR;
    return ts >= dstStart && ts < dstEnd ? -4 : -5;
}
type OpenWindow = readonly [
    number,
    number
];
const FX_WINDOWS: readonly OpenWindow[] = [[17 * HOUR, (5 * 24 + 17) * HOUR]];
const COMMODITY_WINDOWS: readonly OpenWindow[] = [0, 1, 2, 3, 4].map((k) => [(18 + 24 * k) * HOUR, (41 + 24 * k) * HOUR] as const);
function windowsFor(session: string): readonly OpenWindow[] | null {
    if (session === 'fx')
        return FX_WINDOWS;
    if (session === 'metal' || session === 'energy')
        return COMMODITY_WINDOWS;
    return null;
}
function openWithinWeek(rem: number, wins: readonly OpenWindow[]): number {
    let s = 0;
    for (const [a, b] of wins)
        s += Math.max(0, Math.min(rem, b) - a);
    return s;
}
export function sessionOpenX(session: string, ts: number): number {
    if (!Number.isFinite(ts))
        return NaN;
    const wins = windowsFor(session);
    if (!wins)
        return ts;
    const wall = ts + objectAlertNyOffsetHours(ts) * HOUR;
    const rel = wall - WALL_SUNDAY;
    const weeks = Math.floor(rel / WEEK);
    const rem = rel - weeks * WEEK;
    return weeks * openWithinWeek(WEEK, wins) + openWithinWeek(rem, wins);
}
export function objectAlertSessionOpen(session: string, ts: number): boolean {
    if (!Number.isFinite(ts))
        return false;
    const wins = windowsFor(session);
    return wins ? openAt(wins, ts) : true;
}
function openAt(wins: readonly OpenWindow[], ts: number): boolean {
    const rel = ts + objectAlertNyOffsetHours(ts) * HOUR - WALL_SUNDAY;
    const rem = rel - Math.floor(rel / WEEK) * WEEK;
    for (const [a, b] of wins)
        if (rem >= a && rem < b)
            return true;
    return false;
}
function sydneySwitchUtc(year: number, month0: number): number {
    const first = Date.UTC(year, month0, 1);
    return first + ((7 - new Date(first).getUTCDay()) % 7) * DAY - 8 * HOUR;
}
const TD_OCT_GRID_LAG = 20 * HOUR;
const FOUR_H = 4 * HOUR;
function tdFourHourIsOpen(h: number): boolean {
    const y = new Date(h).getUTCFullYear();
    const aedt = h < sydneySwitchUtc(y, 3) || h >= sydneySwitchUtc(y, 9) + TD_OCT_GRID_LAG;
    const off = aedt ? 0 : HOUR;
    return (((h - off) % FOUR_H) + FOUR_H) % FOUR_H === 0;
}
export const OBJECT_ALERT_TD_NY_SOURCE = 'twelvedata-ny17';
export const OBJECT_ALERT_NY_GRID_SOURCE = OBJECT_ALERT_TD_NY_SOURCE;
const NY_TRADING_SHIFT = 7 * HOUR;
const nyWallOf = (t: number): number => t + objectAlertNyOffsetHours(t) * HOUR;
function fromNyWall(w: number): number {
    const guess = w - (nyWallOf(w) - w);
    return w - (nyWallOf(guess) - guess);
}
const nyTradingDay = (t: number): number => Math.floor((nyWallOf(t) + NY_TRADING_SHIFT) / DAY) * DAY;
const nyTradingOpen = (d: number): number => fromNyWall(d - NY_TRADING_SHIFT);
function weekdayAtOrBefore(d: number): number {
    const w = new Date(d).getUTCDay();
    return w === 6 ? d - DAY : w === 0 ? d - 2 * DAY : d;
}
function weekdayAtOrAfter(d: number): number {
    const w = new Date(d).getUTCDay();
    return w === 6 ? d + 2 * DAY : w === 0 ? d + DAY : d;
}
function nyMondayOf(t: number): number {
    const a = weekdayAtOrBefore(nyTradingDay(t));
    return a - (new Date(a).getUTCDay() - 1) * DAY;
}
function nyFirstWeekdayOfMonth(t: number): number {
    const a = new Date(weekdayAtOrBefore(nyTradingDay(t)));
    return weekdayAtOrAfter(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1));
}
interface BarGrid {
    ms: number;
    open(t: number): number;
    next(b: number): number;
    off: number | null;
    realEnd?: boolean;
}
const UNIT_MS: Readonly<Record<string, number>> = { s: 1000, m: 60000, h: HOUR, D: DAY, W: WEEK };
function gridFor(tf: string, source: string | undefined): BarGrid | null {
    const m = /^([1-9][0-9]{0,2})([smhDWM])$/.exec(tf);
    if (!m)
        return null;
    const n = Number(m[1]);
    if (source === OBJECT_ALERT_TD_NY_SOURCE) {
        const ny = nyGridFor(m[2], n);
        if (ny)
            return ny;
    }
    if (m[2] === 'M') {
        const start = (t: number): [
            number,
            number
        ] => {
            const d = new Date(t);
            return [d.getUTCFullYear(), Math.floor(d.getUTCMonth() / n) * n];
        };
        return {
            ms: n * 30 * DAY,
            open: (t) => { const [y, mo] = start(t); return Date.UTC(y, mo, 1); },
            next: (b) => { const [y, mo] = start(b); return Date.UTC(y, mo + n, 1); },
            off: null,
        };
    }
    if (tf === '4h' && source === 'twelvedata') {
        return {
            ms: FOUR_H,
            open: (t) => {
                let h = Math.floor(t / HOUR) * HOUR;
                for (let k = 0; k <= 5; k++, h -= HOUR)
                    if (tdFourHourIsOpen(h))
                        return h;
                return NaN;
            },
            next: (b) => {
                for (let k = 3; k <= 5; k++)
                    if (tdFourHourIsOpen(b + k * HOUR))
                        return b + k * HOUR;
                return b + FOUR_H;
            },
            off: null,
        };
    }
    const ms = n * UNIT_MS[m[2]];
    const off = m[2] === 'W' ? 4 * DAY : 0;
    return { ms, open: (t) => Math.floor((t - off) / ms) * ms + off, next: (b) => b + ms, off };
}
function nyGridFor(unit: string, n: number): BarGrid | null {
    if (unit === 'h' && n > 1 && 24 % n === 0) {
        const ms = n * HOUR;
        const open = (t: number) => {
            const dayStart = nyTradingOpen(nyTradingDay(t));
            return dayStart + Math.floor((t - dayStart) / ms) * ms;
        };
        return {
            ms,
            open,
            next: (b) => Math.min(b + ms, nyTradingOpen(nyTradingDay(b) + DAY)),
            off: null,
            realEnd: true,
        };
    }
    if (n !== 1)
        return null;
    if (unit === 'D') {
        return {
            ms: DAY,
            open: (t) => nyTradingOpen(nyTradingDay(t)),
            next: (b) => nyTradingOpen(nyTradingDay(b) + DAY),
            off: null,
            realEnd: true,
        };
    }
    if (unit === 'W') {
        return {
            ms: WEEK,
            open: (t) => nyTradingOpen(nyMondayOf(t)),
            next: (b) => nyTradingOpen(nyMondayOf(b) + WEEK),
            off: null,
            realEnd: true,
        };
    }
    if (unit === 'M') {
        return {
            ms: 30 * DAY,
            open: (t) => nyTradingOpen(nyFirstWeekdayOfMonth(t)),
            next: (b) => {
                const f = new Date(nyFirstWeekdayOfMonth(b));
                return nyTradingOpen(weekdayAtOrAfter(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + 1, 1)));
            },
            off: null,
            realEnd: true,
        };
    }
    return null;
}
export function objectAlertBarOpenAt(tf: string, source: string | undefined, ms: number): number {
    const g = gridFor(tf, source);
    return g && Number.isFinite(ms) ? g.open(ms) : NaN;
}
interface BarAxis {
    key: string;
    grid: BarGrid;
    wins: readonly OpenWindow[] | null;
}
function axisFor(tf: string, session: string, source: string | undefined): BarAxis | null {
    const grid = gridFor(tf, source);
    if (!grid)
        return null;
    return { key: `${tf}|${session}|${source === 'twelvedata' ? 'td' : source === OBJECT_ALERT_TD_NY_SOURCE ? 'ny' : '-'}`, grid, wins: windowsFor(session) };
}
function counted(ax: BarAxis, b: number): boolean {
    const wins = ax.wins;
    if (!wins)
        return true;
    if (openAt(wins, b))
        return true;
    const end = ax.grid.realEnd ? ax.grid.next(b) : b + ax.grid.ms;
    for (let h = Math.floor(b / HOUR) * HOUR + HOUR; h < end; h += HOUR)
        if (openAt(wins, h))
            return true;
    return false;
}
const MAX_SKIP = 2000;
function lastCountedAtOrBefore(ax: BarAxis, t: number): number {
    let b = ax.grid.open(t);
    for (let k = 0; k < MAX_SKIP && Number.isFinite(b) && !counted(ax, b); k++)
        b = ax.grid.open(b - 1);
    return b;
}
function nextCountedAfter(ax: BarAxis, b: number): number {
    let q = ax.grid.next(b);
    for (let k = 0; k < MAX_SKIP && Number.isFinite(q) && !counted(ax, q); k++)
        q = ax.grid.next(q);
    return q;
}
const MAX_COUNT_STEPS = 125000;
const countMemo = new Map<string, number>();
function countBetween(ax: BarAxis, b0: number, b1: number): number {
    if (!(b1 > b0))
        return 0;
    const key = `${ax.key}|${b0}|${b1}`;
    const hit = countMemo.get(key);
    if (hit !== undefined)
        return hit;
    let n = 0;
    let steps = 0;
    let b = b0;
    for (; b < b1 && steps < MAX_COUNT_STEPS; b = ax.grid.next(b), steps++)
        if (counted(ax, b))
            n++;
    if (b < b1) {
        const rest = ax.wins ? openSpanMs(ax.wins, b, b1) : b1 - b;
        n += rest / ax.grid.ms;
    }
    if (countMemo.size >= 4096)
        countMemo.clear();
    countMemo.set(key, n);
    return n;
}
function openSpanMs(wins: readonly OpenWindow[], a: number, b: number): number {
    const x = (ts: number) => {
        const rel = ts + objectAlertNyOffsetHours(ts) * HOUR - WALL_SUNDAY;
        const weeks = Math.floor(rel / WEEK);
        return weeks * openWithinWeek(WEEK, wins) + openWithinWeek(rel - weeks * WEEK, wins);
    };
    return x(b) - x(a);
}
function nextOpenHour(wins: readonly OpenWindow[], t: number): number {
    let h = Math.floor(t / HOUR) * HOUR + HOUR;
    for (let k = 0; k < 24 * 9 && !openAt(wins, h); k++)
        h += HOUR;
    return h;
}
function lastOpenHour(wins: readonly OpenWindow[], t: number): number {
    let h = Math.floor(t / HOUR) * HOUR - HOUR;
    for (let k = 0; k < 24 * 9 && !openAt(wins, h); k++)
        h -= HOUR;
    return h;
}
function fastX(ax: BarAxis, wins: readonly OpenWindow[], t: number): number {
    const ms = ax.grid.ms;
    const b = ax.grid.open(t);
    if (openAt(wins, b)) {
        const q = openAt(wins, b + ms) ? b + ms : nextOpenHour(wins, b + ms);
        return Math.round(openSpanMs(wins, 0, b) / ms) + (t - b) / (q - b);
    }
    const h = lastOpenHour(wins, b);
    const p = h + HOUR - ms;
    const q = nextOpenHour(wins, b);
    return Math.round(openSpanMs(wins, 0, p) / ms) + (t - p) / (q - p);
}
function barPos(ax: BarAxis, t: number): [
    number,
    number
] {
    const b = lastCountedAtOrBefore(ax, t);
    const q = nextCountedAfter(ax, b);
    return [b, q > b ? (t - b) / (q - b) : 0];
}
export function objectAlertBarSpan(tf: string, session: string, source: string | undefined, t0: number, t1: number): number {
    if (!Number.isFinite(t0) || !Number.isFinite(t1))
        return NaN;
    const ax = axisFor(tf, session, source);
    if (!ax)
        return sessionOpenX(session, t1) - sessionOpenX(session, t0);
    if (t1 === t0)
        return 0;
    const { grid, wins } = ax;
    if (grid.off !== null && !wins)
        return (t1 - t0) / grid.ms;
    if (grid.off === 0 && wins && HOUR % grid.ms === 0)
        return fastX(ax, wins, t1) - fastX(ax, wins, t0);
    const [b0, f0] = barPos(ax, t0);
    const [b1, f1] = barPos(ax, t1);
    if (!Number.isFinite(b0) || !Number.isFinite(b1))
        return NaN;
    const n = b0 <= b1 ? countBetween(ax, b0, b1) : -countBetween(ax, b1, b0);
    return n + f1 - f0;
}
function chartFrac(time: number, data: ReadonlyArray<{
    time: number | string | bigint;
}>): number {
    const n = data.length;
    if (n <= 1)
        return 0;
    const t = (i: number) => Number(data[i].time);
    let lo = 0, hi = n - 1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (t(mid) <= time)
            lo = mid;
        else
            hi = mid - 1;
    }
    if (time < t(0)) {
        const iv = t(1) - t(0);
        return iv > 0 ? (time - t(0)) / iv : 0;
    }
    if (lo === n - 1) {
        const iv = t(n - 1) - t(n - 2);
        return iv > 0 ? (n - 1) + (time - t(n - 1)) / iv : n - 1;
    }
    const t0 = t(lo), t1 = t(lo + 1);
    return t1 !== t0 ? lo + (time - t0) / (t1 - t0) : lo;
}
export function objectAlertBarsFromCandles(points: ReadonlyArray<ObjectAlertPoint>, candles: ReadonlyArray<{
    time: number | string | bigint;
}>): ObjectAlertBars | undefined {
    const n = candles.length;
    if (n < 2 || !Array.isArray(points) || points.length === 0)
        return undefined;
    const ref = Number(candles[n - 1].time);
    const x = points.map((p) => chartFrac(p.time, candles) - (n - 1));
    if (!Number.isFinite(ref) || !x.every(Number.isFinite))
        return undefined;
    return { ref, x };
}
function anchorX(a: ObjectAlertAnchor, k: number, calibrated: boolean, span: (t: number) => number): number {
    const p = a.points[k];
    if (calibrated && a.bars && p.time <= a.bars.ref)
        return a.bars.x[k];
    return span(p.time);
}
function yOf(price: number, log: boolean): number { return log ? Math.log10(price) : price; }
function priceOf(y: number, log: boolean): number { return log ? Math.pow(10, y) : y; }
function inSpan(tool: ObjectAlertTool, x: number, xa: number, xb: number, extL: boolean, extR: boolean): boolean {
    if (tool === 'extended')
        return true;
    if (tool === 'ray')
        return x >= xa;
    const lo = Math.min(xa, xb), hi = Math.max(xa, xb);
    if (x < lo)
        return extL;
    if (x > hi)
        return extR;
    return true;
}
export function objectAlertLevels(a: ObjectAlertAnchor, barOpenMs: number, session: string, source?: string): number[] {
    if (!a || !Number.isFinite(barOpenMs))
        return [];
    const pts = a.points;
    if (!Array.isArray(pts) || pts.length === 0)
        return [];
    if (a.tool === 'anchored_vwap') {
        const s = a.vwap;
        if (!s || !(s.v > 0) || !Number.isFinite(s.pv) || barOpenMs < pts[0].time)
            return [];
        const lvl = s.pv / s.v;
        return Number.isFinite(lvl) && lvl > 0 ? [lvl] : [];
    }
    if (pts.length < 2)
        return [];
    const log = a.log === true && pts.every((p) => p.price > 0);
    const calibrated = !!a.bars && a.bars.x.length === pts.length && gridFor(a.tf, source) !== null;
    const ref = calibrated ? a.bars!.ref : pts[0].time;
    const span = (t: number) => objectAlertBarSpan(a.tf, session, source, ref, t);
    const x = span(barOpenMs);
    const xa = anchorX(a, 0, calibrated, span);
    const xb = anchorX(a, 1, calibrated, span);
    const ya = yOf(pts[0].price, log);
    const yb = yOf(pts[1].price, log);
    if (![x, xa, xb, ya, yb].every(Number.isFinite) || xa === xb)
        return [];
    const extL = a.tool === 'trendline' ? a.extendLeft === true : false;
    const extR = a.tool === 'trendline' ? a.extendRight === true : false;
    if (!inSpan(a.tool, x, xa, xb, extL, extR))
        return [];
    const m = (yb - ya) / (xb - xa);
    const yBase = ya + m * (x - xa);
    if (a.tool !== 'parallel_channel') {
        const p = priceOf(yBase, log);
        return Number.isFinite(p) && p > 0 ? [p] : [];
    }
    if (pts.length < 3)
        return [];
    const xc = anchorX(a, 2, calibrated, span);
    const yc = yOf(pts[2].price, log);
    if (!Number.isFinite(xc) || !Number.isFinite(yc))
        return [];
    const yPar = yc + m * (x - xc);
    const pBase = priceOf(yBase, log);
    const pPar = priceOf(yPar, log);
    if (!Number.isFinite(pBase) || !Number.isFinite(pPar) || pBase <= 0 || pPar <= 0)
        return [];
    const upper = Math.max(pBase, pPar), lower = Math.min(pBase, pPar);
    const edge = a.edge ?? 'both';
    if (edge === 'upper')
        return [upper];
    if (edge === 'lower')
        return [lower];
    return [upper, lower];
}
export function objectAlertCrossed(prevPrice: number, prevLevels: readonly number[], price: number, levels: readonly number[], cross: ObjectAlertCross): number | null {
    if (!Number.isFinite(prevPrice) || !Number.isFinite(price))
        return null;
    const n = Math.min(prevLevels.length, levels.length);
    for (let i = 0; i < n; i++) {
        const pl = prevLevels[i], l = levels[i];
        const up = prevPrice < pl && price >= l;
        const down = prevPrice > pl && price <= l;
        if ((cross === 'up' && up) || (cross === 'down' && down) || (cross === 'any' && (up || down)))
            return l;
    }
    return null;
}
export function objectAlertCondition(cross: ObjectAlertCross, price: number, level: number): 'above' | 'below' {
    if (cross === 'up')
        return 'above';
    if (cross === 'down')
        return 'below';
    return price < level ? 'above' : 'below';
}
export interface ObjectAlertCandle {
    time: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}
export function objectAlertVwapAdd(s: ObjectAlertVwapState | undefined, c: ObjectAlertCandle, source: ObjectAlertSource = 'hlc3'): ObjectAlertVwapState {
    const p = source === 'close' ? c.close : (c.high + c.low + c.close) / 3;
    const v = c.volume > 0 ? c.volume : 1;
    return { pv: (s?.pv ?? 0) + p * v, v: (s?.v ?? 0) + v, through: c.time };
}
export function objectAlertVwapSeed(candles: readonly ObjectAlertCandle[], anchorTime: number, beforeTime: number, source: ObjectAlertSource = 'hlc3'): ObjectAlertVwapState | undefined {
    let s: ObjectAlertVwapState | undefined;
    for (const c of candles) {
        if (!(c.time >= anchorTime) || !(c.time < beforeTime))
            continue;
        s = objectAlertVwapAdd(s, c, source);
    }
    return s;
}
export interface ObjectAlertDrawingLike {
    id: string;
    tool: string;
    points: ReadonlyArray<{
        time: number;
        price: number;
    }>;
    extendLeft?: boolean;
    extendRight?: boolean;
    avwap?: {
        source?: string;
    };
}
export interface ObjectAlertOptions {
    tf: string;
    log?: boolean;
    cross?: ObjectAlertCross;
    frequency?: ObjectAlertFrequency;
    edge?: ObjectAlertEdge;
}
const POINTS_NEEDED: Readonly<Record<ObjectAlertTool, number>> = {
    trendline: 2, ray: 2, extended: 2, parallel_channel: 3, anchored_vwap: 1,
};
export function isObjectAlertTool(tool: unknown): tool is ObjectAlertTool {
    return typeof tool === 'string' && (OBJECT_ALERT_TOOLS as readonly string[]).includes(tool);
}
function finitePoint(p: unknown): p is ObjectAlertPoint {
    const q = p as {
        time?: unknown;
        price?: unknown;
    } | null;
    return !!q && typeof q.time === 'number' && typeof q.price === 'number'
        && Number.isFinite(q.time) && Number.isFinite(q.price);
}
function geometryFrom(d: ObjectAlertDrawingLike): Pick<ObjectAlertAnchor, 'tool' | 'points' | 'extendLeft' | 'extendRight' | 'source'> | null {
    if (!d || !isObjectAlertTool(d.tool) || !Array.isArray(d.points))
        return null;
    const need = POINTS_NEEDED[d.tool];
    if (d.points.length < need)
        return null;
    const points = d.points.slice(0, need).map((p) => ({ time: Number(p.time), price: Number(p.price) }));
    if (!points.every(finitePoint))
        return null;
    const out: Pick<ObjectAlertAnchor, 'tool' | 'points' | 'extendLeft' | 'extendRight' | 'source'> = { tool: d.tool, points };
    if (d.tool === 'trendline') {
        if (d.extendLeft === true)
            out.extendLeft = true;
        if (d.extendRight === true)
            out.extendRight = true;
    }
    if (d.tool === 'anchored_vwap')
        out.source = d.avwap?.source === 'close' ? 'close' : 'hlc3';
    return out;
}
export function buildObjectAlertAnchor(d: ObjectAlertDrawingLike, opts: ObjectAlertOptions): ObjectAlertAnchor | null {
    const g = geometryFrom(d);
    if (!g || typeof d.id !== 'string' || !d.id)
        return null;
    const a: ObjectAlertAnchor = {
        v: 1,
        drawingId: d.id,
        ...g,
        tf: opts.tf,
        log: opts.log === true,
        cross: opts.cross ?? 'any',
        frequency: opts.frequency ?? 'once',
    };
    if (g.tool === 'parallel_channel')
        a.edge = opts.edge ?? 'both';
    return a;
}
export function objectAlertGeometryKey(a: Pick<ObjectAlertAnchor, 'tool' | 'points' | 'extendLeft' | 'extendRight' | 'source'>): string {
    return JSON.stringify([a.tool, a.points.map((p) => [p.time, p.price]), a.extendLeft === true, a.extendRight === true, a.source ?? null]);
}
export function relinkObjectAlertAnchor(a: ObjectAlertAnchor, d: ObjectAlertDrawingLike): ObjectAlertAnchor | null {
    const g = geometryFrom(d);
    if (!g || g.tool !== a.tool)
        return null;
    if (objectAlertGeometryKey(g) === objectAlertGeometryKey(a))
        return a;
    const { points: _p, extendLeft: _l, extendRight: _r, source: _s, vwap, bars, ...keep } = a;
    void _p;
    void _l;
    void _r;
    void _s;
    const next: ObjectAlertAnchor = { ...keep, ...g };
    if (a.tool === 'anchored_vwap' && vwap && g.points[0].time === a.points[0].time && (g.source ?? 'hlc3') === (a.source ?? 'hlc3')) {
        next.vwap = vwap;
    }
    if (bars && sameTimes(a.points, g.points))
        next.bars = bars;
    return next;
}
function sameTimes(a: ReadonlyArray<ObjectAlertPoint>, b: ReadonlyArray<ObjectAlertPoint>): boolean {
    return a.length === b.length && a.every((p, i) => p.time === b[i].time);
}
const TF_RE = /^[1-9][0-9]{0,2}[smhDWM]$/;
export function sanitizeObjectAlertAnchor(raw: unknown): ObjectAlertAnchor | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return null;
    const r = raw as Record<string, unknown>;
    if (r.v !== 1)
        return null;
    if (typeof r.drawingId !== 'string' || r.drawingId.length === 0 || r.drawingId.length > 200)
        return null;
    if (!isObjectAlertTool(r.tool))
        return null;
    if (!Array.isArray(r.points) || r.points.length !== POINTS_NEEDED[r.tool] || !r.points.every(finitePoint))
        return null;
    if (typeof r.tf !== 'string' || !TF_RE.test(r.tf))
        return null;
    if (typeof r.log !== 'boolean')
        return null;
    if (!(OBJECT_ALERT_CROSSES as readonly unknown[]).includes(r.cross))
        return null;
    if (!(OBJECT_ALERT_FREQUENCIES as readonly unknown[]).includes(r.frequency))
        return null;
    const out: ObjectAlertAnchor = {
        v: 1,
        drawingId: r.drawingId,
        tool: r.tool,
        points: (r.points as ObjectAlertPoint[]).map((p) => ({ time: p.time, price: p.price })),
        tf: r.tf,
        log: r.log,
        cross: r.cross as ObjectAlertCross,
        frequency: r.frequency as ObjectAlertFrequency,
    };
    if (r.tool === 'parallel_channel') {
        if (r.edge !== undefined && !(OBJECT_ALERT_EDGES as readonly unknown[]).includes(r.edge))
            return null;
        out.edge = (r.edge as ObjectAlertEdge | undefined) ?? 'both';
    }
    if (r.tool === 'trendline') {
        if (r.extendLeft === true)
            out.extendLeft = true;
        if (r.extendRight === true)
            out.extendRight = true;
    }
    if (r.tool === 'anchored_vwap') {
        if (r.source !== undefined && r.source !== 'hlc3' && r.source !== 'close')
            return null;
        out.source = (r.source as ObjectAlertSource | undefined) ?? 'hlc3';
        if (r.vwap !== undefined) {
            const w = r.vwap as Record<string, unknown> | null;
            if (!w || typeof w.pv !== 'number' || typeof w.v !== 'number' || typeof w.through !== 'number'
                || !Number.isFinite(w.pv) || !Number.isFinite(w.v) || !Number.isFinite(w.through) || w.v < 0)
                return null;
            out.vwap = { pv: w.pv, v: w.v, through: w.through };
        }
    }
    if (r.lastFiredBar !== undefined) {
        if (typeof r.lastFiredBar !== 'number' || !Number.isFinite(r.lastFiredBar))
            return null;
        out.lastFiredBar = r.lastFiredBar;
    }
    if (r.bars !== undefined) {
        const b = r.bars as Record<string, unknown> | null;
        if (r.tool === 'anchored_vwap' || !b || typeof b !== 'object' || typeof b.ref !== 'number' || !Number.isFinite(b.ref)
            || !Array.isArray(b.x) || b.x.length !== out.points.length
            || !b.x.every((v) => typeof v === 'number' && Number.isFinite(v)))
            return null;
        out.bars = { ref: b.ref, x: (b.x as number[]).slice() };
    }
    return out;
}
