import type { OHLCV, TpoProfile, TpoRow, TpoSessionKind } from '@tp/types';
export type TpoSession = TpoSessionKind;
export type TpoBand = 'value_area' | 'initial_balance';
const HOUR_MS = 3600000;
const DAY_MS = 86400000;
const NEEDS_INTRADAY_MS = 4 * HOUR_MS;
const MAX_ROWS = 400;
export const DEFAULT_TPO_ROWS = 30;
export const DEFAULT_TPO_VALUE_AREA = 70;
export const DEFAULT_TPO_IB_BLOCKS = 2;
export const DEFAULT_TPO_BLOCK_MS = 1800000;
export const DEFAULT_TPO_SESSION: TpoSession = 'utc_day';
export const DEFAULT_TPO_BAND: TpoBand = 'value_area';
const SESSION_WINDOWS: Record<Exclude<TpoSession, 'utc_day' | 'custom'>, {
    lo: number;
    hi: number;
}> = {
    asia: { lo: 0, hi: 8 },
    london: { lo: 7, hi: 16 },
    new_york: { lo: 13, hi: 21 },
};
function isSession(v: unknown): v is TpoSession {
    return v === 'utc_day' || v === 'asia' || v === 'london' || v === 'new_york' || v === 'custom';
}
function isBand(v: unknown): v is TpoBand {
    return v === 'value_area' || v === 'initial_balance';
}
function clampInt(v: number | undefined, lo: number, hi: number, fallback: number): number {
    if (typeof v !== 'number' || !Number.isFinite(v))
        return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(v)));
}
function clampNum(v: number | undefined, lo: number, hi: number, fallback: number): number {
    if (typeof v !== 'number' || !Number.isFinite(v))
        return fallback;
    return Math.max(lo, Math.min(hi, v));
}
function clampHour(v: number | undefined, fallback: number): number {
    if (typeof v !== 'number' || !Number.isFinite(v))
        return fallback;
    return Math.max(0, Math.min(24, v));
}
export function parseBlockMs(block: unknown): number {
    if (typeof block === 'number' && Number.isFinite(block) && block > 0)
        return Math.floor(block);
    switch (block) {
        case '5m': return 300000;
        case '15m': return 900000;
        case '30m': return 1800000;
        case '1h': return 3600000;
        case '2h': return 7200000;
        case '4h': return 14400000;
        default: return DEFAULT_TPO_BLOCK_MS;
    }
}
function hourInWindow(hr: number, lo: number, hi: number): boolean {
    if (lo === hi)
        return true;
    if (lo < hi)
        return hr >= lo && hr < hi;
    return hr >= lo || hr < hi;
}
export function sessionBucketTpo(timeMs: number, kind: TpoSession, customStartHr = 0, customEndHr = 24): number | null {
    const day = Math.floor(timeMs / DAY_MS);
    if (kind === 'utc_day')
        return day;
    const hr = ((timeMs % DAY_MS) + DAY_MS) % DAY_MS / HOUR_MS;
    const win = kind === 'custom'
        ? { lo: clampHour(customStartHr, 0), hi: clampHour(customEndHr, 24) }
        : SESSION_WINDOWS[kind];
    return hourInWindow(hr, win.lo, win.hi) ? day : null;
}
function degenerateProfile(startIdx: number, endIdx: number, flat: number, session: TpoSession, blockMs: number, ibBlocks: number): TpoProfile {
    return {
        rows: [], poc: flat, vah: flat, val: flat,
        pocIdx: 0, vaLowIdx: 0, vaHighIdx: 0,
        ibHigh: flat, ibLow: flat, ibBlocks,
        hi: flat, lo: flat, binWidth: 0, blockCount: 0, singlePrintCount: 0,
        startIdx, endIdx, session, blockMs, needsIntraday: blockMs >= NEEDS_INTRADAY_MS,
    };
}
function rowOf(price: number, lo: number, bw: number, rows: number): number {
    let r = Math.floor((price - lo) / bw);
    if (r < 0)
        r = 0;
    if (r > rows - 1)
        r = rows - 1;
    return r;
}
export function computeTpoProfile(sessionCandles: ReadonlyArray<OHLCV>, startIdx: number, opts: {
    blockMs: number;
    rows: number;
    valueAreaPct: number;
    ibBlocks: number;
    session: TpoSession;
}): TpoProfile {
    const rows = clampInt(opts.rows, 1, MAX_ROWS, DEFAULT_TPO_ROWS);
    const vaPct = clampNum(opts.valueAreaPct, 1, 100, DEFAULT_TPO_VALUE_AREA);
    const ibBlocks = clampInt(opts.ibBlocks, 1, 64, DEFAULT_TPO_IB_BLOCKS);
    const blockMs = opts.blockMs > 0 ? Math.floor(opts.blockMs) : DEFAULT_TPO_BLOCK_MS;
    const session = opts.session;
    const endIdx = startIdx + Math.max(0, sessionCandles.length - 1);
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of sessionCandles) {
        if (c.low < lo)
            lo = c.low;
        if (c.high > hi)
            hi = c.high;
    }
    if (sessionCandles.length === 0 || !Number.isFinite(lo) || !Number.isFinite(hi) || hi === lo) {
        return degenerateProfile(startIdx, endIdx, Number.isFinite(lo) ? lo : 0, session, blockMs, ibBlocks);
    }
    const bw = (hi - lo) / rows;
    const sessionStart = sessionCandles[0].time;
    const rowBlocks: Set<number>[] = new Array(rows);
    for (let r = 0; r < rows; r++)
        rowBlocks[r] = new Set<number>();
    let maxBlock = 0;
    let ibLo = Infinity;
    let ibHi = -Infinity;
    for (const c of sessionCandles) {
        let blk = Math.floor((c.time - sessionStart) / blockMs);
        if (blk < 0)
            blk = 0;
        if (blk > maxBlock)
            maxBlock = blk;
        const rLo = rowOf(Math.min(c.low, c.high), lo, bw, rows);
        const rHi = rowOf(Math.max(c.low, c.high), lo, bw, rows);
        for (let r = rLo; r <= rHi; r++)
            rowBlocks[r].add(blk);
        if (blk < ibBlocks) {
            if (c.low < ibLo)
                ibLo = c.low;
            if (c.high > ibHi)
                ibHi = c.high;
        }
    }
    const blockCount = maxBlock + 1;
    const tpoRows: TpoRow[] = new Array(rows);
    let total = 0;
    for (let r = 0; r < rows; r++) {
        const set = rowBlocks[r];
        const count = set.size;
        total += count;
        const blocks = count > 0 ? Array.from(set).sort((a, b) => a - b) : [];
        tpoRows[r] = {
            price: lo + (r + 0.5) * bw, low: lo + r * bw, high: lo + (r + 1) * bw,
            count, blocks, singlePrint: count === 1, tail: false,
        };
    }
    if (total === 0) {
        return degenerateProfile(startIdx, endIdx, (lo + hi) / 2, session, blockMs, ibBlocks);
    }
    const center = (rows - 1) / 2;
    let pocIdx = 0;
    let maxCount = -1;
    for (let r = 0; r < rows; r++) {
        const cnt = tpoRows[r].count;
        if (cnt > maxCount || (cnt === maxCount && Math.abs(r - center) < Math.abs(pocIdx - center))) {
            maxCount = cnt;
            pocIdx = r;
        }
    }
    let upper = pocIdx;
    let lower = pocIdx;
    let cum = tpoRows[pocIdx].count;
    const target = (vaPct / 100) * total;
    while (cum < target && (upper < rows - 1 || lower > 0)) {
        const above = upper < rows - 1 ? tpoRows[upper + 1].count : -Infinity;
        const below = lower > 0 ? tpoRows[lower - 1].count : -Infinity;
        if (above >= below) {
            upper++;
            cum += above;
        }
        else {
            lower--;
            cum += below;
        }
    }
    const vah = tpoRows[upper].high;
    const val = tpoRows[lower].low;
    for (let r = rows - 1; r >= 0; r--) {
        if (tpoRows[r].count === 1)
            tpoRows[r].tail = true;
        else
            break;
    }
    for (let r = 0; r < rows; r++) {
        if (tpoRows[r].count === 1)
            tpoRows[r].tail = true;
        else
            break;
    }
    let singlePrintCount = 0;
    for (let r = 0; r < rows; r++)
        if (tpoRows[r].count === 1)
            singlePrintCount++;
    const ibHigh = Number.isFinite(ibHi) ? ibHi : hi;
    const ibLow = Number.isFinite(ibLo) ? ibLo : lo;
    return {
        rows: tpoRows, poc: tpoRows[pocIdx].price, vah, val,
        pocIdx, vaLowIdx: lower, vaHighIdx: upper,
        ibHigh, ibLow, ibBlocks,
        hi, lo, binWidth: bw, blockCount, singlePrintCount,
        startIdx, endIdx, session, blockMs, needsIntraday: blockMs >= NEEDS_INTRADAY_MS,
    };
}
export const TPO_OUTPUT_KEYS = [
    'poc', 'vah', 'val', 'ib_high', 'ib_low', 'single_print', 'upper', 'lower',
] as const;
function emptySeries(n: number): Record<string, (number | null)[]> {
    return {
        poc: new Array<number | null>(n).fill(null),
        vah: new Array<number | null>(n).fill(null),
        val: new Array<number | null>(n).fill(null),
        ib_high: new Array<number | null>(n).fill(null),
        ib_low: new Array<number | null>(n).fill(null),
        single_print: new Array<number | null>(n).fill(null),
        upper: new Array<number | null>(n).fill(null),
        lower: new Array<number | null>(n).fill(null),
    };
}
function fillRange(series: Record<string, (number | null)[]>, p: TpoProfile, band: TpoBand, from: number, to: number): void {
    const up = band === 'initial_balance' ? p.ibHigh : p.vah;
    const dn = band === 'initial_balance' ? p.ibLow : p.val;
    for (let i = from; i <= to; i++) {
        series.poc[i] = p.poc;
        series.vah[i] = p.vah;
        series.val[i] = p.val;
        series.ib_high[i] = p.ibHigh;
        series.ib_low[i] = p.ibLow;
        series.single_print[i] = p.singlePrintCount;
        series.upper[i] = up;
        series.lower[i] = dn;
    }
}
function inferTfMs(candles: ReadonlyArray<OHLCV>): number {
    let min = Infinity;
    for (let i = 1; i < candles.length; i++) {
        const d = candles[i].time - candles[i - 1].time;
        if (d > 0 && d < min)
            min = d;
    }
    return Number.isFinite(min) ? min : 0;
}
export interface TpoSeriesOptions {
    block?: string | number;
    rows?: number;
    valueArea?: number;
    ibBlocks?: number;
    session?: TpoSession | string;
    band?: TpoBand | string;
    customStart?: number;
    customEnd?: number;
    tfMs?: number;
}
export function computeTpoSeries(candles: ReadonlyArray<OHLCV>, opts: TpoSeriesOptions = {}): {
    values: Record<string, (number | null)[]>;
    tpo: TpoProfile | null;
} {
    const n = candles.length;
    const series = emptySeries(n);
    if (n === 0)
        return { values: series, tpo: null };
    const rows = clampInt(opts.rows, 1, MAX_ROWS, DEFAULT_TPO_ROWS);
    const valueAreaPct = clampNum(opts.valueArea, 1, 100, DEFAULT_TPO_VALUE_AREA);
    const ibBlocks = clampInt(opts.ibBlocks, 1, 64, DEFAULT_TPO_IB_BLOCKS);
    const session: TpoSession = isSession(opts.session) ? opts.session : DEFAULT_TPO_SESSION;
    const band: TpoBand = isBand(opts.band) ? opts.band : DEFAULT_TPO_BAND;
    const tfMs = typeof opts.tfMs === 'number' && opts.tfMs > 0 ? opts.tfMs : inferTfMs(candles);
    const blockMs = Math.max(parseBlockMs(opts.block), tfMs);
    const profOpts = { blockMs, rows, valueAreaPct, ibBlocks, session };
    const segs: Array<{
        s: number;
        e: number;
    }> = [];
    let segStart = -1;
    let curKey: number | null = null;
    for (let i = 0; i < n; i++) {
        const key = sessionBucketTpo(candles[i].time, session, opts.customStart, opts.customEnd);
        if (key === null) {
            if (segStart >= 0) {
                segs.push({ s: segStart, e: i - 1 });
                segStart = -1;
                curKey = null;
            }
            continue;
        }
        if (segStart < 0) {
            segStart = i;
            curKey = key;
        }
        else if (key !== curKey) {
            segs.push({ s: segStart, e: i - 1 });
            segStart = i;
            curKey = key;
        }
    }
    if (segStart >= 0)
        segs.push({ s: segStart, e: n - 1 });
    let prevProfile: TpoProfile | null = null;
    let lastProfile: TpoProfile | null = null;
    for (const seg of segs) {
        if (prevProfile)
            fillRange(series, prevProfile, band, seg.s, seg.e);
        const prof = computeTpoProfile(candles.slice(seg.s, seg.e + 1), seg.s, profOpts);
        prevProfile = prof;
        lastProfile = prof;
    }
    return { values: series, tpo: lastProfile };
}
