import { TIMEFRAMES, type TimeframeId, type TimeframeMeta } from './timeframes';
export const NY_TRADING_TIMEZONE = 'America/New_York';
export const NY_TRADING_DAY_CLOSE_HOUR = 17;
const MS_SECOND = 1000;
const MS_HOUR = 3600000;
const MS_DAY = 86400000;
const TRADING_DAY_SHIFT_MS = (24 - NY_TRADING_DAY_CLOSE_HOUR) * MS_HOUR;
const LABEL_TOLERANCE_MS = 12 * MS_HOUR;
function nthSundayUtc(year: number, month: number, n: number): number {
    const first = Date.UTC(year, month, 1);
    const dow = new Date(first).getUTCDay();
    return first + (((7 - dow) % 7) + (n - 1) * 7) * MS_DAY;
}
export function usEasternUtcOffsetHours(tsMs: number): number {
    const year = new Date(tsMs).getUTCFullYear();
    const dstStart = nthSundayUtc(year, 2, 2) + 7 * MS_HOUR;
    const dstEnd = nthSundayUtc(year, 10, 1) + 6 * MS_HOUR;
    return tsMs >= dstStart && tsMs < dstEnd ? -4 : -5;
}
export type NyWallFormatFactory = () => Intl.DateTimeFormat;
export interface NyWallClock {
    toWall(tsMs: number): number;
    fromWall(wallMs: number): number;
}
const intlNyWallFormat: NyWallFormatFactory = () => new Intl.DateTimeFormat('en-US', {
    timeZone: NY_TRADING_TIMEZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
});
const pureWall = (tsMs: number): number => tsMs + usEasternUtcOffsetHours(tsMs) * MS_HOUR;
const WALL_PROBES: ReadonlyArray<[
    number,
    number
]> = [
    [Date.UTC(2026, 0, 15, 12), Date.UTC(2026, 0, 15, 7)],
    [Date.UTC(2026, 6, 15, 12), Date.UTC(2026, 6, 15, 8)],
];
function resolveWall(makeFormat: NyWallFormatFactory): (tsMs: number) => number {
    try {
        const format = makeFormat();
        const intlWall = (tsMs: number): number => {
            const p: Record<string, number> = {};
            for (const part of format.formatToParts(new Date(tsMs))) {
                if (part.type !== 'literal')
                    p[part.type] = Number(part.value);
            }
            const ms = ((tsMs % MS_SECOND) + MS_SECOND) % MS_SECOND;
            return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) + ms;
        };
        if (WALL_PROBES.every(([ts, wall]) => intlWall(ts) === wall))
            return intlWall;
    }
    catch {
    }
    return pureWall;
}
export function createNyWallClock(makeFormat: NyWallFormatFactory = intlNyWallFormat): NyWallClock {
    let wall: ((tsMs: number) => number) | null = null;
    const toWall = (tsMs: number): number => {
        if (!wall)
            wall = resolveWall(makeFormat);
        return wall(tsMs);
    };
    return {
        toWall,
        fromWall(wallMs: number): number {
            const guess = wallMs - (toWall(wallMs) - wallMs);
            return wallMs - (toWall(guess) - guess);
        },
    };
}
let gridClock: NyWallClock = createNyWallClock();
export function _setNyWallFormatFactoryForTests(factory: NyWallFormatFactory | null): void {
    gridClock = createNyWallClock(factory ?? intlNyWallFormat);
}
export function nyTradingDayOf(tsMs: number, clock: NyWallClock = gridClock): number {
    return Math.floor((clock.toWall(tsMs) + TRADING_DAY_SHIFT_MS) / MS_DAY) * MS_DAY;
}
export function nyTradingDayOpen(dayMs: number, clock: NyWallClock = gridClock): number {
    return clock.fromWall(dayMs - TRADING_DAY_SHIFT_MS);
}
export function isNyTradingWeekday(dayMs: number): boolean {
    const dow = new Date(dayMs).getUTCDay();
    return dow >= 1 && dow <= 5;
}
export function isInNyTradingWeek(tsMs: number): boolean {
    return Number.isFinite(tsMs) && isNyTradingWeekday(nyTradingDayOf(tsMs));
}
function weekdayAtOrBefore(dayMs: number): number {
    const dow = new Date(dayMs).getUTCDay();
    return dow === 6 ? dayMs - MS_DAY : dow === 0 ? dayMs - 2 * MS_DAY : dayMs;
}
function weekdayAtOrAfter(dayMs: number): number {
    const dow = new Date(dayMs).getUTCDay();
    return dow === 6 ? dayMs + 2 * MS_DAY : dow === 0 ? dayMs + MS_DAY : dayMs;
}
export interface NyBucket {
    start: number;
    end: number;
}
export function nyDayBucket(tsMs: number, clock: NyWallClock = gridClock): NyBucket {
    const day = nyTradingDayOf(tsMs, clock);
    return { start: nyTradingDayOpen(day, clock), end: nyTradingDayOpen(day + MS_DAY, clock) };
}
export function nyIntradayBucket(tsMs: number, periodMs: number, clock: NyWallClock = gridClock): NyBucket {
    const day = nyDayBucket(tsMs, clock);
    const start = day.start + Math.floor((tsMs - day.start) / periodMs) * periodMs;
    return { start, end: Math.min(start + periodMs, day.end) };
}
type GridRule = {
    kind: 'fixed';
    ms: number;
} | {
    kind: 'intraday';
    ms: number;
} | {
    kind: 'day';
} | {
    kind: 'week';
} | {
    kind: 'month';
};
function gridRuleOf(m: TimeframeMeta): GridRule | null {
    if (m.id === '1D')
        return { kind: 'day' };
    if (m.id === '1W')
        return { kind: 'week' };
    if (m.id === '1M')
        return { kind: 'month' };
    if (!m.intraday)
        return null;
    return m.ms > MS_HOUR ? { kind: 'intraday', ms: m.ms } : { kind: 'fixed', ms: m.ms };
}
const GRID_RULES: ReadonlyMap<string, GridRule> = (() => {
    const rules = new Map<string, GridRule>();
    for (const m of TIMEFRAMES) {
        const rule = gridRuleOf(m);
        if (rule)
            rules.set(m.id, rule);
    }
    return rules;
})();
export const NY_GRID_ANCHORED_TIMEFRAMES: readonly TimeframeId[] = Object.freeze(TIMEFRAMES.filter((m) => {
    const rule = GRID_RULES.get(m.id);
    return rule !== undefined && rule.kind !== 'fixed';
}).map((m) => m.id));
export function isNyGridTimeframe(tf: string): boolean {
    return GRID_RULES.has(tf);
}
export interface NyGridBucket extends NyBucket {
    start: number;
    end: number;
    tradingDay: number;
    inTradingWeek: boolean;
}
export function nyGridBucket(tsMs: number, tf: string): NyGridBucket | null {
    const rule = GRID_RULES.get(tf);
    if (!rule || !Number.isFinite(tsMs))
        return null;
    const clock = gridClock;
    if (rule.kind === 'fixed') {
        const start = Math.floor(tsMs / rule.ms) * rule.ms;
        const day = nyTradingDayOf(start, clock);
        return { start, end: start + rule.ms, tradingDay: day, inTradingWeek: isNyTradingWeekday(day) };
    }
    const day = nyTradingDayOf(tsMs, clock);
    const inTradingWeek = isNyTradingWeekday(day);
    if (rule.kind === 'day' || rule.kind === 'intraday') {
        const dayStart = nyTradingDayOpen(day, clock);
        const dayEnd = nyTradingDayOpen(day + MS_DAY, clock);
        if (rule.kind === 'day')
            return { start: dayStart, end: dayEnd, tradingDay: day, inTradingWeek };
        const start = dayStart + Math.floor((tsMs - dayStart) / rule.ms) * rule.ms;
        return { start, end: Math.min(start + rule.ms, dayEnd), tradingDay: day, inTradingWeek };
    }
    const anchor = weekdayAtOrBefore(day);
    if (rule.kind === 'week') {
        const monday = anchor - (new Date(anchor).getUTCDay() - 1) * MS_DAY;
        return {
            start: nyTradingDayOpen(monday, clock),
            end: nyTradingDayOpen(monday + 5 * MS_DAY, clock),
            tradingDay: monday,
            inTradingWeek,
        };
    }
    const a = new Date(anchor);
    const first = weekdayAtOrAfter(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1));
    const last = weekdayAtOrBefore(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 0));
    return {
        start: nyTradingDayOpen(first, clock),
        end: nyTradingDayOpen(last + MS_DAY, clock),
        tradingDay: first,
        inTradingWeek,
    };
}
export function nyGridBucketStart(tsMs: number, tf: string): number {
    return nyGridBucket(tsMs, tf)?.start ?? NaN;
}
export function nyGridBucketEnd(tsMs: number, tf: string): number {
    return nyGridBucket(tsMs, tf)?.end ?? NaN;
}
export function nyGridNextBucket(tsMs: number, tf: string): NyGridBucket | null {
    const cur = nyGridBucket(tsMs, tf);
    if (!cur)
        return null;
    const day = nyTradingDayOf(cur.end);
    const next = weekdayAtOrAfter(day);
    return nyGridBucket(next === day ? cur.end : nyTradingDayOpen(next), tf);
}
export function isOnNyGrid(openMs: number, tf: string): boolean {
    const b = nyGridBucket(openMs, tf);
    return b !== null && b.start === openMs && b.inTradingWeek;
}
export function nyTradingDayLabel(openMs: number): number {
    if (!Number.isFinite(openMs))
        return NaN;
    const t = openMs + LABEL_TOLERANCE_MS;
    const wall = t + usEasternUtcOffsetHours(t) * MS_HOUR;
    return Math.floor((wall + TRADING_DAY_SHIFT_MS) / MS_DAY) * MS_DAY;
}
export function nyTradingPeriodLabel(openMs: number, tf: string): number {
    if (tf !== '1D' && tf !== '1W' && tf !== '1M')
        return NaN;
    const day = nyTradingDayLabel(openMs);
    if (Number.isNaN(day) || tf === '1D')
        return day;
    const d = new Date(day);
    if (tf === '1M')
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    const dow = d.getUTCDay();
    if (dow === 6 || dow === 0)
        return weekdayAtOrAfter(day);
    return day - (dow - 1) * MS_DAY;
}
