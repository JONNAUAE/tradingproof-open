import type { OHLCV } from '@tp/types';
import { TF_MS } from '@tp/types';
const sameCandle = (a: OHLCV, b: OHLCV): boolean => a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;
function strictlyAscending(candles: readonly OHLCV[]): boolean {
    for (let i = 1; i < candles.length; i++)
        if (!(candles[i].time > candles[i - 1].time))
            return false;
    return true;
}
function normalized(candles: readonly OHLCV[]): OHLCV[] {
    const byTime = new Map<number, OHLCV>();
    for (const c of candles)
        byTime.set(c.time, c);
    return [...byTime.values()].sort((a, b) => a.time - b.time);
}
export interface MergeFreshOptions {
    keep?: (time: number) => boolean;
    dropMissing?: boolean;
    volumeGrows?: boolean;
}
export function pageContiguous(page: readonly OHLCV[], timeframe: string): boolean {
    if (page.length < 2)
        return true;
    const step = (TF_MS as Record<string, number>)[timeframe];
    if (timeframe !== '1M' && !(step > 0))
        return false;
    for (let i = 1; i < page.length; i++) {
        const prev = page[i - 1].time;
        const next = timeframe === '1M'
            ? (() => { const d = new Date(prev); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()); })()
            : prev + step;
        if (page[i].time !== next)
            return false;
    }
    return true;
}
export function mergeFreshCandles(existing: readonly OHLCV[], incoming: readonly OHLCV[], opts: MergeFreshOptions = {}): OHLCV[] {
    if (incoming.length === 0)
        return existing as OHLCV[];
    if (existing.length === 0)
        return strictlyAscending(incoming) ? (incoming as OHLCV[]) : normalized(incoming);
    const cur = strictlyAscending(existing) ? existing : normalized(existing);
    const page = strictlyAscending(incoming) ? incoming : normalized(incoming);
    const keep = opts.keep;
    const pageFirst = page[0].time;
    const pageLast = page[page.length - 1].time;
    const seriesLast = cur[cur.length - 1].time;
    const out: OHLCV[] = [];
    let changed = cur !== existing;
    let i = 0;
    let j = 0;
    while (i < cur.length && j < page.length) {
        const a = cur[i];
        const b = page[j];
        if (a.time < b.time) {
            if (opts.dropMissing && a.time >= pageFirst && !keep?.(a.time)) {
                i++;
                changed = true;
                continue;
            }
            out.push(a);
            i++;
            continue;
        }
        if (b.time < a.time) {
            out.push(b);
            j++;
            changed = true;
            continue;
        }
        const stale = b.time === pageLast && seriesLast > pageLast;
        const shrinks = opts.volumeGrows === true && Number.isFinite(a.volume) && Number.isFinite(b.volume) && b.volume < a.volume;
        if (stale || shrinks || keep?.(a.time) || sameCandle(a, b))
            out.push(a);
        else {
            out.push(b);
            changed = true;
        }
        i++;
        j++;
    }
    for (; i < cur.length; i++)
        out.push(cur[i]);
    for (; j < page.length; j++) {
        out.push(page[j]);
        changed = true;
    }
    return changed ? out : (existing as OHLCV[]);
}
export function foldFreshIntoLive(live: OHLCV, fresh: OHLCV): OHLCV {
    if (fresh.time !== live.time)
        return live;
    const vals = [fresh.open, fresh.high, fresh.low, fresh.close, fresh.volume];
    if (!vals.every(Number.isFinite))
        return live;
    const high = Math.max(live.high, fresh.high);
    const low = Math.min(live.low, fresh.low);
    const close = fresh.volume > live.volume ? fresh.close : live.close;
    const volume = Math.max(live.volume, fresh.volume);
    const open = fresh.open;
    if (open === live.open && high === live.high && low === live.low && close === live.close && volume === live.volume)
        return live;
    return { ...live, open, high, low, close, volume };
}
const CONFIRMED_MAX = 32;
let _confirmed: {
    series: string;
    times: number[];
} = { series: '', times: [] };
export function noteLiveClosed(series: string, time: number): void {
    if (!Number.isFinite(time))
        return;
    if (_confirmed.series !== series)
        _confirmed = { series, times: [] };
    if (_confirmed.times.includes(time))
        return;
    _confirmed.times.push(time);
    if (_confirmed.times.length > CONFIRMED_MAX)
        _confirmed.times.shift();
}
export function wasLiveClosed(series: string, time: number): boolean {
    return _confirmed.series === series && _confirmed.times.includes(time);
}
export function _resetLiveClosedForTests(): void {
    _confirmed = { series: '', times: [] };
}
export function mergeTailIntoPage(page: readonly OHLCV[], tail: readonly OHLCV[], limit: number): OHLCV[] | null {
    if (page.length === 0 || tail.length === 0)
        return null;
    const fresh = strictlyAscending(tail) ? tail : normalized(tail);
    const from = fresh[0].time;
    if (from > page[page.length - 1].time)
        return null;
    let cut = page.length;
    while (cut > 0 && page[cut - 1].time >= from)
        cut--;
    const merged = [...page.slice(0, cut), ...fresh];
    return limit > 0 && merged.length > limit ? merged.slice(merged.length - limit) : merged;
}
