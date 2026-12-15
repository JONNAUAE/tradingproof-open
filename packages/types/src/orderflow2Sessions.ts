import { ofValueArea, type OfLevel } from './orderflow2';
export type OfSessionMode = 'sessions' | 'day';
export type OfSessionId = 'asia' | 'london' | 'new_york' | 'close' | 'day';
const HOUR = 3600000;
const DAY = 86400000;
export interface OfSessionDef {
    id: OfSessionId;
    fromH: number;
    toH: number;
    name: {
        es: string;
        en: string;
    };
}
export const OF_SESSIONS_UTC: readonly OfSessionDef[] = Object.freeze([
    { id: 'asia', fromH: 0, toH: 8, name: { es: 'Asia', en: 'Asia' } },
    { id: 'london', fromH: 8, toH: 13, name: { es: 'Londres', en: 'London' } },
    { id: 'new_york', fromH: 13, toH: 21, name: { es: 'Nueva York', en: 'New York' } },
    { id: 'close', fromH: 21, toH: 24, name: { es: 'Cierre', en: 'Close' } },
]);
export const OF_SESSION_DAY: OfSessionDef = Object.freeze({ id: 'day', fromH: 0, toH: 24, name: { es: 'Día (UTC)', en: 'Day (UTC)' } });
export function isOfSessionMode(v: unknown): v is OfSessionMode {
    return v === 'sessions' || v === 'day';
}
export function ofSessionWindowAt(t: number, mode: OfSessionMode): {
    def: OfSessionDef;
    start: number;
    end: number;
} {
    const day0 = Math.floor(t / DAY) * DAY;
    if (mode === 'day')
        return { def: OF_SESSION_DAY, start: day0, end: day0 + DAY };
    const h = (t - day0) / HOUR;
    const def = OF_SESSIONS_UTC.find((s) => h >= s.fromH && h < s.toH) ?? OF_SESSIONS_UTC[OF_SESSIONS_UTC.length - 1];
    return { def, start: day0 + def.fromH * HOUR, end: day0 + def.toH * HOUR };
}
export interface OfProfileCandle {
    readonly t: number;
    readonly tfMs: number;
    readonly bin: number;
    readonly h: number;
    readonly l: number;
    readonly c: number;
    readonly levels: ReadonlyArray<OfLevel>;
    readonly live?: boolean;
}
export function ofAccumulateProfile(candles: ReadonlyArray<OfProfileCandle>, from: number, to: number): {
    levels: OfLevel[];
    bin: number;
} | null {
    const acc = new Map<number, OfLevel>();
    let bin = 0;
    for (const c of candles) {
        if (c.t < from || c.t > to)
            continue;
        if (!(c.bin > 0))
            continue;
        if (bin === 0)
            bin = c.bin;
        else if (c.bin !== bin)
            return null;
        for (const l of c.levels) {
            const cur = acc.get(l.p);
            if (cur) {
                cur.buy += l.buy;
                cur.sell += l.sell;
            }
            else
                acc.set(l.p, { p: l.p, buy: l.buy, sell: l.sell });
        }
    }
    if (acc.size === 0 || bin === 0)
        return null;
    return { levels: [...acc.values()].sort((a, b) => a.p - b.p), bin };
}
export const OF_HVN_RATIO = 1.2;
export const OF_LVN_RATIO = 0.85;
export const OF_NODE_SMOOTH = 3;
const r8 = (x: number) => Math.round(x * 1e8) / 1e8;
export interface OfProfileStats {
    bin: number;
    poc: number;
    pocMid: number;
    vah: number;
    val: number;
    hvn: number | null;
    lvn: number | null;
    buy: number;
    sell: number;
    maxLevel: number;
}
export function ofProfileStats(levels: ReadonlyArray<OfLevel>, bin: number): OfProfileStats | null {
    if (!(bin > 0) || levels.length === 0)
        return null;
    const va = ofValueArea(levels);
    if (!va)
        return null;
    const p0 = levels[0].p;
    const n = Math.round((levels[levels.length - 1].p - p0) / bin) + 1;
    if (!(n > 0) || n > 200000)
        return null;
    const vol = new Float64Array(n);
    let buy = 0, sell = 0, maxLevel = 0;
    for (const l of levels) {
        const k = Math.round((l.p - p0) / bin);
        if (k < 0 || k >= n)
            continue;
        const v = l.buy + l.sell;
        vol[k] += v;
        buy += l.buy;
        sell += l.sell;
    }
    for (let i = 0; i < n; i++)
        if (vol[i] > maxLevel)
            maxLevel = vol[i];
    const half = (OF_NODE_SMOOTH - 1) >> 1;
    const sm = new Float64Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) {
        let s = 0, c = 0;
        for (let j = Math.max(0, i - half); j <= Math.min(n - 1, i + half); j++) {
            s += vol[j];
            c++;
        }
        sm[i] = s / c;
        mean += sm[i];
    }
    mean /= n;
    const kPoc = Math.round((va.poc - p0) / bin);
    const kVah = Math.round((va.vah - p0) / bin);
    const kVal = Math.round((va.val - p0) / bin);
    let hvn = -1;
    for (let i = 0; i < n; i++) {
        const left = i > 0 ? sm[i - 1] : -Infinity;
        const right = i < n - 1 ? sm[i + 1] : -Infinity;
        if (sm[i] >= left && sm[i] >= right && sm[i] > 0 && sm[i] >= OF_HVN_RATIO * mean && Math.abs(i - kPoc) > 1) {
            if (hvn < 0 || sm[i] > sm[hvn])
                hvn = i;
        }
    }
    let lvn = -1;
    let lvnProm = 0;
    if (kVah - kVal >= 2) {
        const leftMax = new Float64Array(n);
        let m = 0;
        for (let i = kVal; i <= kVah; i++) {
            leftMax[i] = m;
            if (sm[i] > m)
                m = sm[i];
        }
        m = 0;
        for (let i = kVah; i >= kVal; i--) {
            const rightMax = m;
            if (sm[i] > m)
                m = sm[i];
            if (i <= kVal || i >= kVah)
                continue;
            const side = Math.min(leftMax[i], rightMax);
            if (!(sm[i] <= OF_LVN_RATIO * mean) || !(sm[i] <= OF_LVN_RATIO * side))
                continue;
            const prom = side - sm[i];
            if (lvn < 0 || prom > lvnProm || (prom === lvnProm && sm[i] < sm[lvn])) {
                lvn = i;
                lvnProm = prom;
            }
        }
    }
    return {
        bin, poc: va.poc, pocMid: r8(va.poc + bin / 2), vah: r8(va.vah + bin), val: va.val,
        hvn: hvn >= 0 ? r8(p0 + (hvn + 0.5) * bin) : null,
        lvn: lvn >= 0 ? r8(p0 + (lvn + 0.5) * bin) : null,
        buy: r8(buy), sell: r8(sell), maxLevel,
    };
}
export type OfValueMigration = 'up' | 'down' | 'same';
export type OfMigrationStatus = 'accepted' | 'rejected' | 'open';
export interface OfSessionLevels {
    id: OfSessionId;
    name: {
        es: string;
        en: string;
    };
    start: number;
    end: number;
    live: boolean;
    partial: boolean;
    firstT: number;
    lastT: number;
    stats: OfProfileStats;
    levels: OfLevel[];
    last: number;
    pocUntouched: boolean | null;
    pocTouchedAt: number | null;
    migration: {
        vsPrevious: OfValueMigration;
        status: OfMigrationStatus | null;
    } | null;
}
function crosses(c: OfProfileCandle, p: number): boolean {
    let lo = c.l, hi = c.h;
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
        if (c.levels.length === 0)
            return false;
        lo = c.levels[0].p;
        hi = c.levels[c.levels.length - 1].p + c.bin;
    }
    return lo <= p && p <= hi;
}
export function ofValueMigration(prev: OfProfileStats, cur: OfProfileStats, last: number): {
    vsPrevious: OfValueMigration;
    status: OfMigrationStatus | null;
} {
    const dir: OfValueMigration = cur.vah > prev.vah && cur.val >= prev.val ? 'up'
        : cur.val < prev.val && cur.vah <= prev.vah ? 'down' : 'same';
    if (dir === 'same')
        return { vsPrevious: 'same', status: null };
    if (dir === 'up') {
        if (cur.pocMid > prev.vah)
            return { vsPrevious: 'up', status: 'accepted' };
        return { vsPrevious: 'up', status: Number.isFinite(last) && last <= prev.vah ? 'rejected' : 'open' };
    }
    if (cur.pocMid < prev.val)
        return { vsPrevious: 'down', status: 'accepted' };
    return { vsPrevious: 'down', status: Number.isFinite(last) && last >= prev.val ? 'rejected' : 'open' };
}
export type OfSessionProfileCache = Map<number, {
    first: unknown;
    last: unknown;
    n: number;
    levels: OfLevel[];
    stats: OfProfileStats | null;
}>;
export function ofBuildSessions(candles: ReadonlyArray<OfProfileCandle>, mode: OfSessionMode, now: number = Date.now(), cache?: OfSessionProfileCache): OfSessionLevels[] {
    const out: OfSessionLevels[] = [];
    let i = 0;
    const N = candles.length;
    const seen = cache ? new Set<number>() : null;
    while (i < N) {
        const w = ofSessionWindowAt(candles[i].t, mode);
        let j = i;
        while (j < N && candles[j].t < w.end)
            j++;
        const closed = now >= w.end && candles[j - 1].live !== true;
        const hit = cache && closed ? cache.get(w.start) : undefined;
        let prof: {
            levels: OfLevel[];
            bin: number;
        } | null;
        let stats: OfProfileStats | null;
        if (hit && hit.first === candles[i] && hit.last === candles[j - 1] && hit.n === j - i) {
            prof = hit.stats ? { levels: hit.levels, bin: hit.stats.bin } : null;
            stats = hit.stats;
        }
        else {
            prof = ofAccumulateProfile(candles.slice(i, j), w.start, w.end - 1);
            stats = prof ? ofProfileStats(prof.levels, prof.bin) : null;
            if (cache && closed)
                cache.set(w.start, { first: candles[i], last: candles[j - 1], n: j - i, levels: prof?.levels ?? [], stats });
        }
        seen?.add(w.start);
        const group = { first: candles[i], last: candles[j - 1] };
        if (prof && stats) {
            const lastC = group.last;
            out.push({
                id: w.def.id, name: w.def.name, start: w.start, end: w.end,
                live: now < w.end || lastC.live === true,
                partial: i === 0 && group.first.t - w.start > Math.max(group.first.tfMs, 15 * 60000),
                firstT: group.first.t, lastT: lastC.t,
                stats, levels: prof.levels,
                last: Number.isFinite(lastC.c) ? lastC.c : Number.NaN,
                pocUntouched: null, pocTouchedAt: null, migration: null,
            });
            const s = out[out.length - 1];
            if (!s.live) {
                let touched: number | null = null;
                for (let k = j; k < N; k++)
                    if (crosses(candles[k], stats.pocMid)) {
                        touched = candles[k].t;
                        break;
                    }
                s.pocUntouched = touched === null;
                s.pocTouchedAt = touched;
            }
            if (out.length > 1)
                s.migration = ofValueMigration(out[out.length - 2].stats, stats, s.last);
        }
        i = j;
    }
    if (cache && seen)
        for (const k of [...cache.keys()])
            if (!seen.has(k))
                cache.delete(k);
    return out;
}
