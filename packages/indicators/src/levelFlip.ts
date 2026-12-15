import type { OHLCV, LevelFlipLevel, LevelFlipRole, LevelFlipState } from '@tp/types';
const MAX_PIVOTS_TO_CLUSTER = 4000;
export const DEFAULT_LF_TOLERANCE_PCT = 0.25;
export const DEFAULT_LF_PIVOT_ARM = 3;
export const DEFAULT_LF_LOOKBACK = 150;
export const DEFAULT_LF_MIN_BREAK_PCT = 0.05;
export const DEFAULT_LF_MIN_BREAK_VOLUME = 0;
export const DEFAULT_LF_MAX_PULLBACK = 30;
export const DEFAULT_LF_CONFIRM_BARS = 1;
export const DEFAULT_LF_MAX_LEVELS = 6;
export const LEVEL_FLIP_OUTPUT_KEYS = ['signal', 'level', 'role'] as const;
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
interface Pivot {
    idx: number;
    price: number;
    kind: 'H' | 'L';
    confirmedAt: number;
}
function fractalPivots(candles: ReadonlyArray<OHLCV>, arm: number): Pivot[] {
    const n = candles.length;
    const out: Pivot[] = [];
    if (n < arm * 2 + 1)
        return out;
    for (let i = arm; i < n - arm; i++) {
        const c = candles[i];
        let isH = true;
        let isL = true;
        for (let j = i - arm; j <= i + arm && (isH || isL); j++) {
            if (j === i)
                continue;
            const o = candles[j];
            if (j < i) {
                if (o.high > c.high)
                    isH = false;
                if (o.low < c.low)
                    isL = false;
            }
            else {
                if (o.high >= c.high)
                    isH = false;
                if (o.low <= c.low)
                    isL = false;
            }
        }
        if (isH)
            out.push({ idx: i, price: c.high, kind: 'H', confirmedAt: i + arm });
        if (isL)
            out.push({ idx: i, price: c.low, kind: 'L', confirmedAt: i + arm });
        if (out.length >= MAX_PIVOTS_TO_CLUSTER)
            break;
    }
    return out;
}
interface WorkLevel {
    id: string;
    price: number;
    initialRole: LevelFlipRole;
    role: LevelFlipRole;
    state: LevelFlipState;
    createdIdx: number;
    touches: number;
    brokenIdx: number;
    breakDir: 0 | 1 | -1;
    retestIdx: number;
    confirmedIdx: number;
    confirmProgress: number;
    lastIdx: number;
}
function priceKey(price: number): string {
    return price.toFixed(price >= 1 ? 2 : 8);
}
function toPublic(l: WorkLevel): LevelFlipLevel {
    return {
        id: l.id,
        price: l.price,
        initialRole: l.initialRole,
        role: l.role,
        state: l.state,
        createdIdx: l.createdIdx,
        touches: l.touches,
        brokenIdx: l.brokenIdx >= 0 ? l.brokenIdx : undefined,
        breakDir: l.breakDir !== 0 ? l.breakDir : undefined,
        retestIdx: l.retestIdx >= 0 ? l.retestIdx : undefined,
        confirmedIdx: l.confirmedIdx >= 0 ? l.confirmedIdx : undefined,
        lastIdx: l.lastIdx,
    };
}
export interface LevelFlipOptions {
    tolerancePct?: number;
    pivotArm?: number;
    lookback?: number;
    minBreakPct?: number;
    minBreakVolume?: number;
    maxPullback?: number;
    confirmBars?: number;
    maxLevels?: number;
}
export interface LevelFlipResult {
    values: Record<string, (number | null)[]>;
    levels: LevelFlipLevel[];
}
export function computeLevelFlip(candles: ReadonlyArray<OHLCV>, opts: LevelFlipOptions = {}): LevelFlipResult {
    const n = candles.length;
    const signal = new Array<number | null>(n).fill(null);
    const levelSeries = new Array<number | null>(n).fill(null);
    const roleSeries = new Array<number | null>(n).fill(null);
    const values: Record<string, (number | null)[]> = { signal, level: levelSeries, role: roleSeries };
    if (n === 0)
        return { values, levels: [] };
    const tol = clampNum(opts.tolerancePct, 0.001, 50, DEFAULT_LF_TOLERANCE_PCT) / 100;
    const arm = clampInt(opts.pivotArm, 1, 50, DEFAULT_LF_PIVOT_ARM);
    const lookback = clampInt(opts.lookback, 10, 5000, DEFAULT_LF_LOOKBACK);
    const breakBuf = clampNum(opts.minBreakPct, 0, 50, DEFAULT_LF_MIN_BREAK_PCT) / 100;
    const minBreakVol = clampNum(opts.minBreakVolume, 0, 1000, DEFAULT_LF_MIN_BREAK_VOLUME);
    const maxPullback = clampInt(opts.maxPullback, 1, 5000, DEFAULT_LF_MAX_PULLBACK);
    const confirmBars = clampInt(opts.confirmBars, 1, 50, DEFAULT_LF_CONFIRM_BARS);
    const maxLevels = clampInt(opts.maxLevels, 1, 200, DEFAULT_LF_MAX_LEVELS);
    const volPrefix = new Array<number>(n + 1);
    volPrefix[0] = 0;
    for (let i = 0; i < n; i++)
        volPrefix[i + 1] = volPrefix[i] + (candles[i].volume || 0);
    const avgVolAt = (i: number): number => {
        const from = Math.max(0, i - lookback + 1);
        const cnt = i - from + 1;
        return cnt > 0 ? (volPrefix[i + 1] - volPrefix[from]) / cnt : 0;
    };
    const pivots = fractalPivots(candles, arm);
    const pivotsAt = new Map<number, Pivot[]>();
    for (const p of pivots) {
        const arr = pivotsAt.get(p.confirmedAt);
        if (arr)
            arr.push(p);
        else
            pivotsAt.set(p.confirmedAt, [p]);
    }
    const live: WorkLevel[] = [];
    const done: WorkLevel[] = [];
    const ingestPivot = (p: Pivot, atIdx: number): void => {
        const role: LevelFlipRole = p.kind === 'H' ? 'resistance' : 'support';
        for (const l of live) {
            if (l.initialRole !== role)
                continue;
            if (l.state !== 'forming' && l.state !== 'active')
                continue;
            if (Math.abs(p.price - l.price) <= l.price * tol) {
                l.touches++;
                return;
            }
        }
        live.push({
            id: `${role[0]}${atIdx}_${priceKey(p.price)}`,
            price: p.price,
            initialRole: role,
            role,
            state: 'forming',
            createdIdx: atIdx,
            touches: 1,
            brokenIdx: -1,
            breakDir: 0,
            retestIdx: -1,
            confirmedIdx: -1,
            confirmProgress: 0,
            lastIdx: atIdx,
        });
    };
    let lastConfPrice: number | null = null;
    let lastConfRole: number | null = null;
    for (let i = 0; i < n; i++) {
        const newP = pivotsAt.get(i);
        if (newP)
            for (const p of newP)
                ingestPivot(p, i);
        const c = candles[i];
        for (let k = live.length - 1; k >= 0; k--) {
            const l = live[k];
            l.lastIdx = i;
            if (l.state === 'forming') {
                if (i > l.createdIdx)
                    l.state = 'active';
                continue;
            }
            if (l.state === 'active' && i - l.createdIdx > lookback) {
                l.state = 'expired';
                live.splice(k, 1);
                continue;
            }
            if (l.state === 'active') {
                const volOk = minBreakVol <= 0 || (c.volume || 0) >= minBreakVol * avgVolAt(i);
                if (l.initialRole === 'resistance' && c.close > l.price * (1 + breakBuf) && volOk) {
                    l.state = 'broken';
                    l.breakDir = 1;
                    l.brokenIdx = i;
                }
                else if (l.initialRole === 'support' && c.close < l.price * (1 - breakBuf) && volOk) {
                    l.state = 'broken';
                    l.breakDir = -1;
                    l.brokenIdx = i;
                }
                continue;
            }
            if (l.state === 'broken') {
                if (l.breakDir === 1 && c.close < l.price * (1 - breakBuf)) {
                    l.state = 'failed';
                    live.splice(k, 1);
                    continue;
                }
                if (l.breakDir === -1 && c.close > l.price * (1 + breakBuf)) {
                    l.state = 'failed';
                    live.splice(k, 1);
                    continue;
                }
                if (i - l.brokenIdx > maxPullback) {
                    l.state = 'expired';
                    live.splice(k, 1);
                    continue;
                }
                if (l.breakDir === 1 && c.low <= l.price * (1 + tol)) {
                    l.state = 'retest';
                    l.retestIdx = i;
                    l.confirmProgress = 0;
                }
                else if (l.breakDir === -1 && c.high >= l.price * (1 - tol)) {
                    l.state = 'retest';
                    l.retestIdx = i;
                    l.confirmProgress = 0;
                }
                if (l.state !== 'retest')
                    continue;
            }
            if (l.state === 'retest') {
                if (l.breakDir === 1 && c.close < l.price * (1 - breakBuf)) {
                    l.state = 'failed';
                    live.splice(k, 1);
                    continue;
                }
                if (l.breakDir === -1 && c.close > l.price * (1 + breakBuf)) {
                    l.state = 'failed';
                    live.splice(k, 1);
                    continue;
                }
                const holds = l.breakDir === 1 ? c.close > l.price : c.close < l.price;
                if (holds) {
                    l.confirmProgress++;
                    if (l.confirmProgress >= confirmBars) {
                        l.state = 'confirmed';
                        l.confirmedIdx = i;
                        l.role = l.breakDir === 1 ? 'support' : 'resistance';
                        const sig = l.breakDir === 1 ? 1 : -1;
                        signal[i] = sig;
                        lastConfPrice = l.price;
                        lastConfRole = l.role === 'support' ? 1 : -1;
                        done.push(l);
                        live.splice(k, 1);
                    }
                }
                else {
                    l.confirmProgress = 0;
                    if (i - l.brokenIdx > maxPullback) {
                        l.state = 'expired';
                        live.splice(k, 1);
                        continue;
                    }
                }
                continue;
            }
        }
        levelSeries[i] = lastConfPrice;
        roleSeries[i] = lastConfRole;
    }
    const paintable: WorkLevel[] = [];
    for (const l of live)
        if (l.state === 'active' || l.state === 'broken' || l.state === 'retest')
            paintable.push(l);
    for (const l of done)
        paintable.push(l);
    paintable.sort((a, b) => b.createdIdx - a.createdIdx);
    const culled = paintable.slice(0, maxLevels).map(toPublic);
    return { values, levels: culled };
}
