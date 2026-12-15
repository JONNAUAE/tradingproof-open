import { nyTradingPeriodLabel, type OHLCV } from '@tp/types';
import { clampSpeedMs, cursorIdxForTs, isReplayTsAllowed, SPEED_MAX_MS, SPEED_MIN_MS, } from './replayEngine';
import type { Tier } from './tierLimits';
import { CHART_TZ_LOCAL, intlTimeZoneOf, parseZonedDatetimeLocal, toZonedDatetimeLocal, tradingDayWall } from './chartTimezone';
export const REPLAY_SPEED_SLIDER_MAX = 100;
export function speedSliderToMs(pos: number): number {
    const p = Number.isFinite(pos)
        ? Math.min(REPLAY_SPEED_SLIDER_MAX, Math.max(0, pos))
        : 0;
    const t = p / REPLAY_SPEED_SLIDER_MAX;
    const ms = SPEED_MAX_MS * Math.pow(SPEED_MIN_MS / SPEED_MAX_MS, t);
    return clampSpeedMs(ms);
}
export function msToSpeedSlider(ms: number): number {
    const m = clampSpeedMs(ms);
    const t = Math.log(SPEED_MAX_MS / m) / Math.log(SPEED_MAX_MS / SPEED_MIN_MS);
    return Math.round(t * REPLAY_SPEED_SLIDER_MAX);
}
export function formatCandlesPerSecond(ms: number): string {
    const cps = 1000 / clampSpeedMs(ms);
    const rounded = Math.round(cps * 10) / 10;
    return String(rounded);
}
const DATE_INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export function dateInputToUtcMs(value: string): number | null {
    const m = DATE_INPUT_RE.exec(value);
    if (!m)
        return null;
    const [, y, mo, d] = m;
    const year = Number(y), month = Number(mo), day = Number(d);
    if (month < 1 || month > 12 || day < 1 || day > 31)
        return null;
    const ms = Date.UTC(year, month - 1, day);
    const check = new Date(ms);
    if (check.getUTCFullYear() !== year ||
        check.getUTCMonth() !== month - 1 ||
        check.getUTCDate() !== day)
        return null;
    return ms;
}
export function dateInputToZoneMs(value: string, zone: string = CHART_TZ_LOCAL): number | null {
    const utc = dateInputToUtcMs(value);
    if (utc === null || zone === CHART_TZ_LOCAL)
        return utc;
    return parseZonedDatetimeLocal(`${value}T00:00`, zone);
}
export function msToDateInputValue(ms: number, zone: string = CHART_TZ_LOCAL, tf?: string | null, dayGrid?: string | null): string {
    const td = tradingDayWall(ms, tf, dayGrid);
    if (td)
        return `${td.year}-${String(td.month + 1).padStart(2, '0')}-${String(td.day).padStart(2, '0')}`;
    if (zone === CHART_TZ_LOCAL)
        return new Date(ms).toISOString().slice(0, 10);
    return toZonedDatetimeLocal(ms, zone).slice(0, 10);
}
export function replayCursorLabel(ms: number, locale: string, zone: string, tf?: string | null, dayGrid?: string | null): string {
    const td = tradingDayWall(ms, tf, dayGrid);
    if (td)
        return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(Date.UTC(td.year, td.month, td.day));
    return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: intlTimeZoneOf(zone) ?? 'UTC',
    }).format(ms);
}
export const REPLAY_SPEED_PRESETS_MS = [2000, 1000, 500, 250, 100, 50] as const;
export function nextReplaySpeedPreset(ms: number): number {
    const cur = clampSpeedMs(ms);
    const next = REPLAY_SPEED_PRESETS_MS.find((p) => p < cur - 0.5);
    return next ?? REPLAY_SPEED_PRESETS_MS[0];
}
export function replayCursorShortLabel(ms: number, locale: string, zone: string, tf?: string | null, dayGrid?: string | null): {
    date: string;
    time: string | null;
} {
    const td = tradingDayWall(ms, tf, dayGrid);
    if (td) {
        return { date: new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' }).format(Date.UTC(td.year, td.month, td.day)), time: null };
    }
    const timeZone = intlTimeZoneOf(zone) ?? 'UTC';
    return {
        date: new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: '2-digit', timeZone }).format(ms),
        time: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(ms),
    };
}
export function replayCursorIdxForDate(candles: readonly OHLCV[], value: string, ts: number, tf?: string | null, dayGrid?: string | null): number {
    const day = tradingDayWall(ts, tf, dayGrid) ? dateInputToUtcMs(value) : null;
    if (day === null)
        return cursorIdxForTs(candles, ts);
    const label = (i: number) => nyTradingPeriodLabel(candles[i].time, tf as string);
    const n = candles.length;
    if (n === 0)
        return -1;
    if (label(0) > day)
        return 0;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (label(mid) <= day)
            lo = mid;
        else
            hi = mid - 1;
    }
    return lo;
}
export type ReplayStartResult = {
    ok: true;
    ts: number;
} | {
    ok: false;
    reason: 'invalid' | 'future' | 'tier';
};
export function replayStartFromDateInput(value: string, tier: Tier, nowMs: number, zone: string = CHART_TZ_LOCAL): ReplayStartResult {
    const ts = dateInputToZoneMs(value, zone);
    if (ts === null)
        return { ok: false, reason: 'invalid' };
    if (ts > nowMs)
        return { ok: false, reason: 'future' };
    if (!isReplayTsAllowed(tier, ts, nowMs))
        return { ok: false, reason: 'tier' };
    return { ok: true, ts };
}
