import type { OHLCV } from '@tp/types';
import { getSymbolMeta, isNyTradingWeekday, isOnNyGrid, nyTradingDayOf } from '@tp/types';
import type { CalcContext } from '@tp/indicators';
const DAY_MS = 86400000;
const HOUR_MS = 3600000;
export function chartPeriodContextEnabled(): boolean {
    return process.env.NEXT_PUBLIC_CHART_PERIOD_CONTEXT_ENABLED === 'true';
}
export const PERIOD_LEVEL_INDICATOR_IDS: ReadonlySet<string> = new Set(['pivot_points', 'prev_hl', 'camarilla_pivots', 'weekly_monthly_hl']);
export const PERIOD_DAILY_TF = '1D';
export function periodDailyStoreKey(symbol: string): string {
    return `${symbol}:${PERIOD_DAILY_TF}`;
}
const NOT_INTRADAY: ReadonlySet<string> = new Set(['1D', '1W', '1M']);
export function periodTimeframeIntraday(tf: string | null | undefined): boolean {
    return typeof tf === 'string' && tf.length > 0 && !NOT_INTRADAY.has(tf);
}
export function hasPeriodLevelIndicator(list: ReadonlyArray<{
    id?: unknown;
    visible?: unknown;
} | null | undefined> | null | undefined): boolean {
    return Array.isArray(list) && list.some((i) => !!i && !!i.visible && typeof i.id === 'string' && PERIOD_LEVEL_INDICATOR_IDS.has(i.id));
}
export function withPeriodDaily(htfs: string[], need: boolean): string[] {
    return need && !htfs.includes(PERIOD_DAILY_TF) ? [...htfs, PERIOD_DAILY_TF] : htfs;
}
export type PeriodDayGrid = 'ny' | 'utc';
export function periodDayGridOf(grid: string | null | undefined): PeriodDayGrid {
    return grid === 'ny17' ? 'ny' : 'utc';
}
export function periodMarketDay(t: number, grid: PeriodDayGrid): number {
    return grid === 'ny' ? Math.round(nyTradingDayOf(t) / DAY_MS) : Math.floor(t / DAY_MS);
}
function isMarketDay(day: number, grid: PeriodDayGrid): boolean {
    return grid !== 'ny' || isNyTradingWeekday(day * DAY_MS);
}
export function periodChartDay(lastTime: number | null | undefined, grid: PeriodDayGrid): number | null {
    if (typeof lastTime !== 'number' || !Number.isFinite(lastTime))
        return null;
    let day = periodMarketDay(lastTime, grid);
    if (grid === 'ny')
        while (!isNyTradingWeekday(day * DAY_MS))
            day--;
    return day;
}
export function periodHourOf(t: number | null | undefined): number | null {
    return typeof t === 'number' && Number.isFinite(t) ? Math.floor(t / HOUR_MS) * HOUR_MS : null;
}
export function periodLastCandleTime(candles: readonly OHLCV[] | null | undefined, live?: OHLCV | null): number | null {
    if (!Array.isArray(candles) || candles.length === 0)
        return null;
    const last = candles[candles.length - 1]?.time;
    const base = typeof last === 'number' && Number.isFinite(last) ? last : null;
    const lt = live?.time;
    if (typeof lt === 'number' && Number.isFinite(lt) && (base === null || lt >= base))
        return lt;
    return base;
}
export function periodWeekdayMarket(symbol: string | null | undefined): boolean {
    if (typeof symbol !== 'string' || symbol.length === 0)
        return false;
    const session = getSymbolMeta(symbol)?.session;
    return session !== undefined && session !== '24/7';
}
export function periodDailyOnGrid(openMs: number, grid: PeriodDayGrid, fromBroker = false): boolean {
    if (grid === 'ny' && isOnNyGrid(openMs, '1D'))
        return true;
    return openMs % DAY_MS === 0 && !(grid === 'ny' && fromBroker);
}
export function periodDailyLastDay(daily: readonly OHLCV[] | null | undefined, grid: PeriodDayGrid, fromBroker = false): number | null {
    if (!Array.isArray(daily) || daily.length === 0)
        return null;
    let lastT = -Infinity;
    let lastDay: number | null = null;
    for (const c of daily) {
        if (!c || !Number.isFinite(c.time) || !(c.time > lastT))
            continue;
        if (!Number.isFinite(c.open) || !Number.isFinite(c.high) || !Number.isFinite(c.low) || !Number.isFinite(c.close))
            continue;
        if (!periodDailyOnGrid(c.time, grid, fromBroker))
            return null;
        const day = periodMarketDay(c.time, grid);
        if (!isMarketDay(day, grid))
            continue;
        lastT = c.time;
        lastDay = day;
    }
    return lastDay;
}
export function periodPrevMarketDay(day: number, grid: PeriodDayGrid): number {
    let d = day - 1;
    if (grid === 'ny')
        while (!isNyTradingWeekday(d * DAY_MS))
            d--;
    return d;
}
function periodRequiredDay(chartDay: number, grid: PeriodDayGrid, fromBroker: boolean): number {
    return fromBroker ? periodPrevMarketDay(chartDay, grid) : chartDay;
}
export function buildPeriodContext(daily: OHLCV[] | null | undefined, grid: PeriodDayGrid, chartDay: number | null, symbol?: string | null, fromBroker = false): CalcContext {
    if (chartDay === null || !Array.isArray(daily))
        return { dayGrid: grid };
    if (grid === 'utc' && periodWeekdayMarket(symbol))
        return { dayGrid: grid };
    const lastDay = periodDailyLastDay(daily, grid, fromBroker);
    return lastDay !== null && lastDay >= periodRequiredDay(chartDay, grid, fromBroker)
        ? { dayGrid: grid, periods: { D: daily } }
        : { dayGrid: grid };
}
export function periodDailyBehind(daily: readonly OHLCV[] | null | undefined, grid: PeriodDayGrid, chartDay: number | null, fromBroker = false): boolean {
    if (chartDay === null)
        return false;
    const lastDay = periodDailyLastDay(daily, grid, fromBroker);
    return lastDay !== null && lastDay < periodRequiredDay(chartDay, grid, fromBroker);
}
export const PERIOD_REFETCH_DELAYS_MS: readonly number[] = Object.freeze([5000, 15000, 30000, 60000, 120000, 300000]);
export const PERIOD_REFETCH_MAX_TRIES = 12;
export const PERIOD_REFETCH_MAX_JITTER_MS = 3000;
export function periodRefetchDelayMs(attempt: number, random: () => number = Math.random): number | null {
    if (!Number.isInteger(attempt) || attempt < 0 || attempt >= PERIOD_REFETCH_MAX_TRIES)
        return null;
    const base = PERIOD_REFETCH_DELAYS_MS[Math.min(attempt, PERIOD_REFETCH_DELAYS_MS.length - 1)];
    const r = random();
    const x = Number.isFinite(r) ? Math.min(Math.max(r, 0), 1) : 0;
    return base + Math.min(Math.floor(x * PERIOD_REFETCH_MAX_JITTER_MS), PERIOD_REFETCH_MAX_JITTER_MS);
}
export interface PeriodRefetchTiming {
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (handle: unknown) => void;
    random?: () => number;
}
let testTiming: PeriodRefetchTiming | null = null;
export function _setPeriodRefetchTimingForTests(t: PeriodRefetchTiming | null): void {
    testTiming = t;
}
export function startPeriodRefetch(refetch: () => void, opts: PeriodRefetchTiming = {}): () => void {
    const setTimer = opts.setTimer ?? testTiming?.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
    const clearTimer = opts.clearTimer ?? testTiming?.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
    const random = opts.random ?? testTiming?.random;
    let attempt = 0;
    let timer: unknown = null;
    let stopped = false;
    const schedule = () => {
        const ms = periodRefetchDelayMs(attempt, random);
        if (ms === null)
            return;
        timer = setTimer(() => {
            timer = null;
            if (stopped)
                return;
            attempt++;
            try {
                refetch();
            }
            catch { }
            schedule();
        }, ms);
    };
    schedule();
    return () => {
        stopped = true;
        if (timer !== null) {
            clearTimer(timer);
            timer = null;
        }
    };
}
