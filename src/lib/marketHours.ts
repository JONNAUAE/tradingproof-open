import type { SymbolSession } from '@tp/types';
export const FX_BOUNDARY_NY_HOUR = 17;
export const FX_BOUNDARY_UTC_HOUR = 21;
const DAY_MS = 86400000;
const WEEK_MS = 7 * DAY_MS;
export function isFxOpen(ts: number): boolean {
    if (!Number.isFinite(ts))
        return false;
    const d = nyWall(ts);
    const dow = d.getUTCDay();
    if (dow === 6)
        return false;
    if (dow === 5)
        return d.getUTCHours() < FX_BOUNDARY_NY_HOUR;
    if (dow === 0)
        return d.getUTCHours() >= FX_BOUNDARY_NY_HOUR;
    return true;
}
function nextNyWeekdayAt(ts: number, dow: number, nyHour: number): number {
    const d = nyWall(ts);
    const day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    for (let k = 0; k <= 8; k++) {
        const dayStart = day0 + k * DAY_MS;
        if (new Date(dayStart).getUTCDay() !== dow)
            continue;
        const candidate = nyWallToUtc(dayStart + nyHour * HOUR_MS);
        if (candidate > ts)
            return candidate;
    }
    return ts + WEEK_MS;
}
export function nextFxOpenMs(ts: number): number {
    return nextNyWeekdayAt(ts, 0, FX_BOUNDARY_NY_HOUR);
}
export function nextFxCloseMs(ts: number): number {
    return nextNyWeekdayAt(ts, 5, FX_BOUNDARY_NY_HOUR);
}
export interface MarketSession {
    open: boolean;
    nextOpenMs: number | null;
    nextCloseMs: number | null;
}
export const ALWAYS_OPEN_SESSION: MarketSession = Object.freeze({
    open: true,
    nextOpenMs: null,
    nextCloseMs: null,
});
export const COMMODITY_CLOSE_NY_HOUR = 17;
export const COMMODITY_OPEN_NY_HOUR = 18;
const HOUR_MS = 3600000;
function nthSundayUtc(year: number, month: number, n: number): number {
    const first = Date.UTC(year, month, 1);
    const dow = new Date(first).getUTCDay();
    return first + (((7 - dow) % 7) + (n - 1) * 7) * DAY_MS;
}
export function nyUtcOffsetHours(ts: number): number {
    const year = new Date(ts).getUTCFullYear();
    const dstStart = nthSundayUtc(year, 2, 2) + 7 * HOUR_MS;
    const dstEnd = nthSundayUtc(year, 10, 1) + 6 * HOUR_MS;
    return ts >= dstStart && ts < dstEnd ? -4 : -5;
}
function nyWall(ts: number): Date {
    return new Date(ts + nyUtcOffsetHours(ts) * HOUR_MS);
}
function nyWallToUtc(wallMs: number): number {
    const guess = wallMs + 5 * HOUR_MS;
    return wallMs - nyUtcOffsetHours(guess) * HOUR_MS;
}
export function isCommodityOpen(ts: number): boolean {
    const d = nyWall(ts);
    const dow = d.getUTCDay();
    const h = d.getUTCHours();
    if (dow === 6)
        return false;
    if (dow === 5)
        return h < COMMODITY_CLOSE_NY_HOUR;
    if (dow === 0)
        return h >= COMMODITY_OPEN_NY_HOUR;
    return h < COMMODITY_CLOSE_NY_HOUR || h >= COMMODITY_OPEN_NY_HOUR;
}
export function nextCommodityOpenMs(ts: number): number {
    const d = nyWall(ts);
    const day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    for (let k = 0; k <= 8; k++) {
        const dayStart = day0 + k * DAY_MS;
        const dow = new Date(dayStart).getUTCDay();
        if (dow > 4)
            continue;
        const candidate = nyWallToUtc(dayStart + COMMODITY_OPEN_NY_HOUR * HOUR_MS);
        if (candidate > ts)
            return candidate;
    }
    return ts + WEEK_MS;
}
export function nextCommodityCloseMs(ts: number): number {
    const d = nyWall(ts);
    const day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    for (let k = 0; k <= 8; k++) {
        const dayStart = day0 + k * DAY_MS;
        const dow = new Date(dayStart).getUTCDay();
        if (dow === 0 || dow === 6)
            continue;
        const candidate = nyWallToUtc(dayStart + COMMODITY_CLOSE_NY_HOUR * HOUR_MS);
        if (candidate > ts)
            return candidate;
    }
    return ts + WEEK_MS;
}
interface EuDailySession {
    openMin: number;
    closeMin: number;
    winterOffsetHours: number;
}
export const INDEX_DE_SESSION: Readonly<EuDailySession> = Object.freeze({ openMin: 75, closeMin: 22 * 60, winterOffsetHours: 1 });
export const INDEX_UK_SESSION: Readonly<EuDailySession> = Object.freeze({ openMin: 60, closeMin: 21 * 60, winterOffsetHours: 0 });
function lastSundayUtc(year: number, month: number): number {
    const last = Date.UTC(year, month + 1, 0);
    return last - new Date(last).getUTCDay() * DAY_MS;
}
export function euSummerTime(ts: number): boolean {
    const year = new Date(ts).getUTCFullYear();
    return ts >= lastSundayUtc(year, 2) + HOUR_MS && ts < lastSundayUtc(year, 9) + HOUR_MS;
}
function euOffsetHours(s: EuDailySession, ts: number): number {
    return s.winterOffsetHours + (euSummerTime(ts) ? 1 : 0);
}
function euWallToUtc(s: EuDailySession, wallMs: number): number {
    return wallMs - euOffsetHours(s, wallMs - s.winterOffsetHours * HOUR_MS) * HOUR_MS;
}
function isEuSessionOpen(s: EuDailySession, ts: number): boolean {
    if (!Number.isFinite(ts))
        return false;
    const d = new Date(ts + euOffsetHours(s, ts) * HOUR_MS);
    const dow = d.getUTCDay();
    if (dow === 0 || dow === 6)
        return false;
    const min = d.getUTCHours() * 60 + d.getUTCMinutes();
    return min >= s.openMin && min < s.closeMin;
}
function nextEuWeekdayAt(s: EuDailySession, ts: number, min: number): number {
    const d = new Date(ts + euOffsetHours(s, ts) * HOUR_MS);
    const day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    for (let k = 0; k <= 8; k++) {
        const dayStart = day0 + k * DAY_MS;
        const dow = new Date(dayStart).getUTCDay();
        if (dow === 0 || dow === 6)
            continue;
        const candidate = euWallToUtc(s, dayStart + min * 60000);
        if (candidate > ts)
            return candidate;
    }
    return ts + WEEK_MS;
}
function euSessionStatus(s: EuDailySession, ts: number): MarketSession {
    return { open: isEuSessionOpen(s, ts), nextOpenMs: nextEuWeekdayAt(s, ts, s.openMin), nextCloseMs: nextEuWeekdayAt(s, ts, s.closeMin) };
}
function euSessionOf(session: SymbolSession): EuDailySession | null {
    if (session === 'index_de')
        return INDEX_DE_SESSION;
    if (session === 'index_uk')
        return INDEX_UK_SESSION;
    return null;
}
function isGlobexLike(session: SymbolSession): boolean {
    return session === 'metal' || session === 'energy' || session === 'index_globex';
}
export function isSessionOpen(session: SymbolSession, ts: number): boolean {
    if (session === 'fx')
        return isFxOpen(ts);
    if (isGlobexLike(session))
        return isCommodityOpen(ts);
    const eu = euSessionOf(session);
    if (eu)
        return isEuSessionOpen(eu, ts);
    return true;
}
export function closedMsBetween(session: SymbolSession, fromMs: number, toMs: number): number {
    if (session === '24/7' || !(toMs > fromMs))
        return 0;
    const STEP = session === 'index_de' ? 15 * 60000 : 3600000;
    const span = toMs - fromMs;
    if (span > 120 * DAY_MS) {
        const ref = Date.UTC(2026, 0, 4);
        return Math.round(span * (closedMsBetween(session, ref, ref + WEEK_MS) / WEEK_MS));
    }
    let closed = 0;
    let t = fromMs;
    while (t < toMs) {
        const next = Math.min(toMs, (Math.floor(t / STEP) + 1) * STEP);
        if (!isSessionOpen(session, t))
            closed += next - t;
        t = next;
    }
    return closed;
}
export function sessionStatus(session: SymbolSession, ts: number): MarketSession {
    if (isGlobexLike(session)) {
        return { open: isCommodityOpen(ts), nextOpenMs: nextCommodityOpenMs(ts), nextCloseMs: nextCommodityCloseMs(ts) };
    }
    const eu = euSessionOf(session);
    if (eu)
        return euSessionStatus(eu, ts);
    if (session !== 'fx')
        return ALWAYS_OPEN_SESSION;
    return { open: isFxOpen(ts), nextOpenMs: nextFxOpenMs(ts), nextCloseMs: nextFxCloseMs(ts) };
}
export type WeeklyWindows = ReadonlyArray<readonly [
    number,
    number
]>;
const UTC_SUNDAY_ORIGIN = Date.UTC(1970, 0, 4);
export function isWeeklyWindows(v: unknown): v is WeeklyWindows {
    if (!Array.isArray(v) || v.length === 0 || v.length > 64)
        return false;
    return v.every((w) => Array.isArray(w) && w.length === 2 &&
        Number.isFinite(w[0]) && Number.isFinite(w[1]) && w[0] >= 0 && w[0] < w[1] && w[1] <= WEEK_MS);
}
export function weeklyWindowsStatus(windows: WeeklyWindows, ts: number): MarketSession {
    if (!isWeeklyWindows(windows) || !Number.isFinite(ts))
        return ALWAYS_OPEN_SESSION;
    const week0 = ts - (((ts - UTC_SUNDAY_ORIGIN) % WEEK_MS) + WEEK_MS) % WEEK_MS;
    const spans: Array<[
        number,
        number
    ]> = [];
    for (let k = -1; k <= 1; k++)
        for (const [a, b] of windows)
            spans.push([week0 + k * WEEK_MS + a, week0 + k * WEEK_MS + b]);
    spans.sort((x, y) => x[0] - y[0]);
    const merged: Array<[
        number,
        number
    ]> = [];
    for (const s of spans) {
        const last = merged[merged.length - 1];
        if (last && s[0] <= last[1])
            last[1] = Math.max(last[1], s[1]);
        else
            merged.push([s[0], s[1]]);
    }
    if (merged.length === 1 && merged[0][0] <= week0 - WEEK_MS && merged[0][1] >= week0 + 2 * WEEK_MS)
        return ALWAYS_OPEN_SESSION;
    const current = merged.find(([a, b]) => a <= ts && ts < b) ?? null;
    const upcoming = merged.find(([a]) => a > ts) ?? null;
    return {
        open: current !== null,
        nextOpenMs: upcoming ? upcoming[0] : null,
        nextCloseMs: current ? current[1] : upcoming ? upcoming[1] : null,
    };
}
