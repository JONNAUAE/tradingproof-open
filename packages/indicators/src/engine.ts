import type { OHLCV, IndicatorResult, ICTZone, VolumeProfileData, VolumeProfileBin, VolumeNode } from '@tp/types';
import { isNyTradingWeekday, nyTradingDayOf, nyTradingDayOpen } from '@tp/types';
import { SMA, EMA, WMA, BollingerBands, ADX, RSI, Stochastic, MACD, CCI, WilliamsR, ROC, ATR, OBV, } from 'technicalindicators';
import { causalPatternSignals, detectChartPatterns } from './chartPatterns';
import { detectVolumeNodes, nodeTouchSeries, volumeNodeTouchCounts } from './volumeNodes';
import { computeSdSeries } from './sdVolumeProfile';
import { computeTpoSeries } from './tpo';
import { computeLevelFlip } from './levelFlip';
import { compileFormula, evaluateFormula } from './formulaEngine';
import { INDICATOR_BY_ID, INDICATOR_REGISTRY, PUBLIC_REGISTRY, type IndicatorMeta, type IndicatorRenderMeta } from './registry';
export interface CalcParams {
    [key: string]: number | boolean | string | undefined;
}
type NullableNum = number | null;
function padLeft(arr: NullableNum[], total: number): NullableNum[] {
    const nulls: NullableNum[] = new Array(Math.max(0, total - arr.length)).fill(null);
    return [...nulls, ...arr];
}
function closes(candles: OHLCV[]): number[] {
    if (!Array.isArray(candles))
        return [];
    return candles.map(c => c?.close ?? NaN);
}
function highs(candles: OHLCV[]): number[] {
    if (!Array.isArray(candles))
        return [];
    return candles.map(c => c?.high ?? NaN);
}
function lows(candles: OHLCV[]): number[] {
    if (!Array.isArray(candles))
        return [];
    return candles.map(c => c?.low ?? NaN);
}
function opens(candles: OHLCV[]): number[] {
    if (!Array.isArray(candles))
        return [];
    return candles.map(c => c?.open ?? NaN);
}
function volumes(candles: OHLCV[]): number[] {
    if (!Array.isArray(candles))
        return [];
    return candles.map(c => c?.volume ?? NaN);
}
function typicalPrice(c: OHLCV): number {
    return (c.high + c.low + c.close) / 3;
}
function toHeikinAshi(candles: OHLCV[]): OHLCV[] {
    const ha: OHLCV[] = [];
    for (let i = 0; i < candles.length; i++) {
        const c = candles[i];
        const hC = (c.open + c.high + c.low + c.close) / 4;
        const hO = i === 0 ? (c.open + c.close) / 2 : (ha[i - 1].open + ha[i - 1].close) / 2;
        ha.push({ ...c, open: hO, close: hC, high: Math.max(c.high, hO, hC), low: Math.min(c.low, hO, hC) });
    }
    return ha;
}
function emaManual(values: number[], period: number): number[] {
    if (values.length < period)
        return [];
    const k = 2 / (period + 1);
    const result: number[] = [];
    let prev = values.slice(0, period).reduce((a, b) => a + b) / period;
    result.push(prev);
    for (let i = period; i < values.length; i++) {
        prev = values[i] * k + prev * (1 - k);
        result.push(prev);
    }
    return result;
}
function smaManual(values: number[], period: number): number[] {
    const result: number[] = [];
    for (let i = period - 1; i < values.length; i++) {
        const sum = values.slice(i - period + 1, i + 1).reduce((a, b) => a + b);
        result.push(sum / period);
    }
    return result;
}
function wmaManual(values: number[], period: number): number[] {
    const denom = (period * (period + 1)) / 2;
    const result: number[] = [];
    for (let i = period - 1; i < values.length; i++) {
        let sum = 0;
        for (let j = 0; j < period; j++)
            sum += values[i - j] * (period - j);
        result.push(sum / denom);
    }
    return result;
}
function trueRange(candles: OHLCV[]): number[] {
    const tr: number[] = [];
    for (let i = 1; i < candles.length; i++) {
        const c = candles[i];
        const prev = candles[i - 1];
        tr.push(Math.max(c.high - c.low, Math.abs(c.high - prev.close), Math.abs(c.low - prev.close)));
    }
    return tr;
}
function atrManual(candles: OHLCV[], period: number): number[] {
    const tr = trueRange(candles);
    return smmaManual(tr, period);
}
function stdDevManual(values: number[], period: number): number[] {
    const result: number[] = [];
    for (let i = period - 1; i < values.length; i++) {
        const slice = values.slice(i - period + 1, i + 1);
        const mean = slice.reduce((a, b) => a + b) / period;
        const variance = slice.reduce((sum, v) => sum + (v - mean) ** 2, 0) / period;
        result.push(Math.sqrt(variance));
    }
    return result;
}
function pivotDivergence(price: number[], osc: NullableNum[], left: number, right: number, causal = false): {
    bull: NullableNum[];
    bear: NullableNum[];
    hiddenBull: NullableNum[];
    hiddenBear: NullableNum[];
} {
    const n = price.length;
    const bull: NullableNum[] = new Array(n).fill(null);
    const bear: NullableNum[] = new Array(n).fill(null);
    const hiddenBull: NullableNum[] = new Array(n).fill(null);
    const hiddenBear: NullableNum[] = new Array(n).fill(null);
    const isLow = (i: number): boolean => {
        if (i - left < 0 || i + right >= n)
            return false;
        for (let k = i - left; k <= i + right; k++) {
            if (k === i)
                continue;
            if (price[k] <= price[i])
                return false;
        }
        return true;
    };
    const isHigh = (i: number): boolean => {
        if (i - left < 0 || i + right >= n)
            return false;
        for (let k = i - left; k <= i + right; k++) {
            if (k === i)
                continue;
            if (price[k] >= price[i])
                return false;
        }
        return true;
    };
    let prevLow = -1, prevHigh = -1;
    for (let i = 0; i < n; i++) {
        const at = causal ? i + right : i;
        if (isLow(i) && osc[i] != null) {
            if (prevLow >= 0 && osc[prevLow] != null) {
                const pL = price[i] < price[prevLow], pH = price[i] > price[prevLow];
                const oH = (osc[i] as number) > (osc[prevLow] as number), oL = (osc[i] as number) < (osc[prevLow] as number);
                if (pL && oH)
                    bull[at] = price[i];
                else if (pH && oL)
                    hiddenBull[at] = price[i];
            }
            prevLow = i;
        }
        if (isHigh(i) && osc[i] != null) {
            if (prevHigh >= 0 && osc[prevHigh] != null) {
                const pH = price[i] > price[prevHigh], pL = price[i] < price[prevHigh];
                const oL = (osc[i] as number) < (osc[prevHigh] as number), oH = (osc[i] as number) > (osc[prevHigh] as number);
                if (pH && oL)
                    bear[at] = price[i];
                else if (pL && oH)
                    hiddenBear[at] = price[i];
            }
            prevHigh = i;
        }
    }
    return { bull, bear, hiddenBull, hiddenBear };
}
function smmaManual(values: number[], period: number): number[] {
    if (values.length < period)
        return [];
    const result: number[] = [];
    let prev = values.slice(0, period).reduce((a, b) => a + b) / period;
    result.push(prev);
    for (let i = period; i < values.length; i++) {
        prev = (prev * (period - 1) + values[i]) / period;
        result.push(prev);
    }
    return result;
}
function computeVolumeProfile(window: OHLCV[], rows: number, valueAreaPct: number): {
    poc: number;
    vah: number;
    val: number;
} {
    let lo = Infinity, hi = -Infinity;
    for (const c of window) {
        if (c.low < lo)
            lo = c.low;
        if (c.high > hi)
            hi = c.high;
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi === lo) {
        const flat = Number.isFinite(lo) ? lo : 0;
        return { poc: flat, vah: flat, val: flat };
    }
    const r = Math.max(1, Math.floor(rows));
    const bw = (hi - lo) / r;
    const bins = new Array<number>(r).fill(0);
    for (const c of window) {
        const vol = Number.isFinite(c.volume) ? c.volume : 0;
        if (vol === 0)
            continue;
        if (c.low === c.high) {
            let idx = Math.floor((c.low - lo) / bw);
            if (idx < 0)
                idx = 0;
            if (idx > r - 1)
                idx = r - 1;
            bins[idx] += vol;
            continue;
        }
        const range = c.high - c.low;
        for (let b = 0; b < r; b++) {
            const binLo = lo + b * bw;
            const binHi = lo + (b + 1) * bw;
            const overlap = Math.min(c.high, binHi) - Math.max(c.low, binLo);
            if (overlap > 0)
                bins[b] += vol * (overlap / range);
        }
    }
    let total = 0;
    for (const v of bins)
        total += v;
    if (total === 0) {
        return { poc: (lo + hi) / 2, vah: hi, val: lo };
    }
    let pocIdx = 0, maxVol = -Infinity;
    for (let b = 0; b < r; b++) {
        if (bins[b] > maxVol) {
            maxVol = bins[b];
            pocIdx = b;
        }
    }
    const poc = lo + (pocIdx + 0.5) * bw;
    let upper = pocIdx, lower = pocIdx, cum = bins[pocIdx];
    const target = (valueAreaPct / 100) * total;
    while (cum < target && (upper < r - 1 || lower > 0)) {
        const aboveVol = upper < r - 1 ? bins[upper + 1] : -Infinity;
        const belowVol = lower > 0 ? bins[lower - 1] : -Infinity;
        if (aboveVol >= belowVol) {
            upper++;
            cum += aboveVol;
        }
        else {
            lower--;
            cum += belowVol;
        }
    }
    const vah = lo + (upper + 1) * bw;
    const val = lo + lower * bw;
    return { poc, vah, val };
}
export function computeVolumeProfileBins(window: OHLCV[], rows: number, valueAreaPct: number): VolumeProfileData {
    let lo = Infinity, hi = -Infinity;
    for (const c of window) {
        if (c.low < lo)
            lo = c.low;
        if (c.high > hi)
            hi = c.high;
    }
    const endIdx = Math.max(0, window.length - 1);
    const toNum = (f: () => number): number => { try {
        return f();
    }
    catch {
        return NaN;
    } };
    const vaRaw = toNum(() => Math.min(100, valueAreaPct));
    const vaPct = Math.max(1, Number.isNaN(vaRaw) ? 70 : vaRaw);
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi === lo) {
        const flat = Number.isFinite(lo) ? lo : 0;
        return { bins: [], poc: flat, vah: flat, val: flat, pocIdx: 0, vaLowIdx: 0, vaHighIdx: 0, startIdx: 0, endIdx, binWidth: 0 };
    }
    const rowsFloor = toNum(() => Math.floor(rows));
    const r = Math.max(1, Math.min(400, Number.isNaN(rowsFloor) ? 24 : rowsFloor));
    const bw = (hi - lo) / r;
    const vol = new Array<number>(r).fill(0);
    const buy = new Array<number>(r).fill(0);
    const sell = new Array<number>(r).fill(0);
    let prevDir = 0;
    for (let i = 0; i < window.length; i++) {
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
        if (v === 0)
            continue;
        if (c.low === c.high) {
            let idx = Math.floor((c.low - lo) / bw);
            if (idx < 0)
                idx = 0;
            if (idx > r - 1)
                idx = r - 1;
            vol[idx] += v;
            if (isBuy)
                buy[idx] += v;
            else
                sell[idx] += v;
            continue;
        }
        const range = c.high - c.low;
        const b0 = Math.max(0, Math.floor((c.low - lo) / bw) - 2);
        const b1 = Math.min(r - 1, Math.floor((c.high - lo) / bw) + 2);
        for (let b = b0; b <= b1; b++) {
            const binLo = lo + b * bw;
            const binHi = lo + (b + 1) * bw;
            const overlap = Math.min(c.high, binHi) - Math.max(c.low, binLo);
            if (overlap > 0) {
                const share = v * (overlap / range);
                vol[b] += share;
                if (isBuy)
                    buy[b] += share;
                else
                    sell[b] += share;
            }
        }
    }
    let total = 0;
    for (const x of vol)
        total += x;
    const bins: VolumeProfileBin[] = new Array(r);
    for (let b = 0; b < r; b++) {
        bins[b] = { price: lo + (b + 0.5) * bw, low: lo + b * bw, high: lo + (b + 1) * bw, volume: vol[b], buyVol: buy[b], sellVol: sell[b] };
    }
    if (total === 0) {
        return { bins, poc: (lo + hi) / 2, vah: hi, val: lo, pocIdx: 0, vaLowIdx: 0, vaHighIdx: r - 1, startIdx: 0, endIdx, binWidth: bw };
    }
    let pocIdx = 0, maxVol = -Infinity;
    for (let b = 0; b < r; b++) {
        if (vol[b] > maxVol) {
            maxVol = vol[b];
            pocIdx = b;
        }
    }
    const poc = lo + (pocIdx + 0.5) * bw;
    let upper = pocIdx, lower = pocIdx, cum = vol[pocIdx];
    const target = (vaPct / 100) * total;
    while (cum < target && (upper < r - 1 || lower > 0)) {
        const aboveVol = upper < r - 1 ? vol[upper + 1] : -Infinity;
        const belowVol = lower > 0 ? vol[lower - 1] : -Infinity;
        if (aboveVol >= belowVol) {
            upper++;
            cum += aboveVol;
        }
        else {
            lower--;
            cum += belowVol;
        }
    }
    const vah = lo + (upper + 1) * bw;
    const val = lo + lower * bw;
    return { bins, poc, vah, val, pocIdx, vaLowIdx: lower, vaHighIdx: upper, startIdx: 0, endIdx, binWidth: bw };
}
function causalProfileLevels(candles: OHLCV[], rows: number, valueArea: number, startOf: (t: number) => number, nodeOpts: {
    hvnPct: number;
    lvnPct: number;
    maxNodes: number;
} | null, from = 0): {
    poc: NullableNum[];
    vah: NullableNum[];
    val: NullableNum[];
    hvn_touch: number[];
    lvn_touch: number[];
} {
    const n = candles.length;
    const poc: NullableNum[] = new Array(n).fill(null);
    const vah: NullableNum[] = new Array(n).fill(null);
    const val: NullableNum[] = new Array(n).fill(null);
    const hvn_touch = new Array<number>(n).fill(0);
    const lvn_touch = new Array<number>(n).fill(0);
    const t0 = Math.max(0, from);
    if (t0 >= n)
        return { poc, vah, val, hvn_touch, lvn_touch };
    const toNum = (f: () => number): number => { try {
        return f();
    }
    catch {
        return NaN;
    } };
    const vaRaw = toNum(() => Math.min(100, valueArea));
    const vaPct = Math.max(1, Number.isNaN(vaRaw) ? 70 : vaRaw);
    const rowsFloor = toNum(() => Math.floor(rows));
    const r = Math.max(1, Math.min(400, Number.isNaN(rowsFloor) ? 24 : rowsFloor));
    const starts = new Int32Array(n);
    let cap = 1;
    for (let t = t0; t < n; t++) {
        const s = startOf(t);
        starts[t] = s;
        if (t - s + 1 > cap)
            cap = t - s + 1;
    }
    const vol = new Float64Array(r);
    const edge = new Float64Array(r + 1);
    const keep = n - t0 > 32;
    const qShare = new Float64Array(keep ? r * cap : 0);
    const qIdx = new Int32Array(keep ? r * cap : 0);
    const qHead = new Int32Array(r);
    const qLen = new Int32Array(r);
    const cFirst = new Int32Array(cap);
    const cLast = new Int32Array(cap);
    let numeric = true;
    for (let j = starts[t0]; j < n; j++) {
        const c = candles[j];
        if (typeof c.low !== 'number' || typeof c.high !== 'number') {
            numeric = false;
            break;
        }
    }
    const minQ = new Int32Array(numeric ? n : 0), maxQ = new Int32Array(numeric ? n : 0);
    let mh = 0, mt = 0, xh = 0, xt = 0, pushed = starts[t0];
    let lo = Infinity, hi = -Infinity, bw = 0;
    let curS = -1, curT = -1, filled = false;
    const add = (j: number, slot: number): void => {
        const c = candles[j];
        cFirst[slot] = 0;
        cLast[slot] = -1;
        const v = Number.isFinite(c.volume) ? c.volume : 0;
        if (v === 0)
            return;
        if (c.low === c.high) {
            let idx = Math.floor((c.low - lo) / bw);
            if (idx < 0)
                idx = 0;
            if (idx > r - 1)
                idx = r - 1;
            if (!(idx >= 0 && idx <= r - 1))
                return;
            vol[idx] += v;
            if (keep) {
                let p = qHead[idx] + qLen[idx];
                if (p >= cap)
                    p -= cap;
                qShare[idx * cap + p] = v;
                qIdx[idx * cap + p] = j;
                qLen[idx]++;
            }
            cFirst[slot] = idx;
            cLast[slot] = idx;
            return;
        }
        const range = c.high - c.low;
        let b = Math.max(0, Math.floor((c.low - lo) / bw) - 2);
        while (b < r && edge[b + 1] <= c.low)
            b++;
        let first = -1, last = -1;
        for (; b < r && edge[b] < c.high; b++) {
            const overlap = Math.min(c.high, edge[b + 1]) - Math.max(c.low, edge[b]);
            if (overlap > 0) {
                const share = v * (overlap / range);
                vol[b] += share;
                if (keep) {
                    let p = qHead[b] + qLen[b];
                    if (p >= cap)
                        p -= cap;
                    qShare[b * cap + p] = share;
                    qIdx[b * cap + p] = j;
                    qLen[b]++;
                }
                if (first < 0)
                    first = b;
                last = b;
            }
        }
        if (first >= 0) {
            cFirst[slot] = first;
            cLast[slot] = last;
        }
    };
    for (let t = t0; t < n; t++) {
        const s = starts[t];
        let wlo = Infinity, whi = -Infinity;
        if (numeric) {
            for (; pushed <= t; pushed++) {
                const x = candles[pushed].low, y = candles[pushed].high;
                if (x === x) {
                    while (mt > mh && candles[minQ[mt - 1]].low > x)
                        mt--;
                    minQ[mt++] = pushed;
                }
                if (y === y) {
                    while (xt > xh && candles[maxQ[xt - 1]].high < y)
                        xt--;
                    maxQ[xt++] = pushed;
                }
            }
            while (mh < mt && minQ[mh] < s)
                mh++;
            while (xh < xt && maxQ[xh] < s)
                xh++;
            if (mh < mt)
                wlo = candles[minQ[mh]].low;
            if (xh < xt)
                whi = candles[maxQ[xh]].high;
        }
        else {
            for (let j = s; j <= t; j++) {
                const c = candles[j];
                if (c.low < wlo)
                    wlo = c.low;
                if (c.high > whi)
                    whi = c.high;
            }
        }
        if (!Number.isFinite(wlo) || !Number.isFinite(whi) || whi === wlo) {
            const flat = Number.isFinite(wlo) ? wlo : 0;
            poc[t] = flat;
            vah[t] = flat;
            val[t] = flat;
            filled = false;
            continue;
        }
        const sameRows = filled && Object.is(wlo, lo) && Object.is(whi, hi) && t === curT + 1;
        if (sameRows && s === curS) {
            add(t, t % cap);
        }
        else if (keep && sameRows && s === curS + 1) {
            const ls = curS % cap, a0 = cFirst[ls], a1 = cLast[ls];
            for (let b = a0; b <= a1; b++) {
                if (qLen[b] > 0 && qIdx[b * cap + qHead[b]] === curS) {
                    qHead[b] = qHead[b] + 1 === cap ? 0 : qHead[b] + 1;
                    qLen[b]--;
                }
            }
            add(t, t % cap);
            for (let b = a0; b <= a1; b++) {
                let sum = 0, p = qHead[b];
                for (let k = qLen[b]; k > 0; k--) {
                    sum += qShare[b * cap + p];
                    if (++p === cap)
                        p = 0;
                }
                vol[b] = sum;
            }
        }
        else {
            lo = wlo;
            hi = whi;
            bw = (hi - lo) / r;
            for (let b = 0; b <= r; b++)
                edge[b] = lo + b * bw;
            vol.fill(0);
            qHead.fill(0);
            qLen.fill(0);
            for (let j = s, slot = s % cap; j <= t; j++) {
                add(j, slot);
                if (++slot === cap)
                    slot = 0;
            }
        }
        curS = s;
        curT = t;
        filled = true;
        let total = 0;
        for (let b = 0; b < r; b++)
            total += vol[b];
        let pocIdx = 0;
        if (total === 0) {
            poc[t] = (lo + hi) / 2;
            vah[t] = hi;
            val[t] = lo;
        }
        else {
            let maxVol = -Infinity;
            for (let b = 0; b < r; b++) {
                if (vol[b] > maxVol) {
                    maxVol = vol[b];
                    pocIdx = b;
                }
            }
            poc[t] = lo + (pocIdx + 0.5) * bw;
            let upper = pocIdx, lower = pocIdx, cum = vol[pocIdx];
            const target = (vaPct / 100) * total;
            while (cum < target && (upper < r - 1 || lower > 0)) {
                const aboveVol = upper < r - 1 ? vol[upper + 1] : -Infinity;
                const belowVol = lower > 0 ? vol[lower - 1] : -Infinity;
                if (aboveVol >= belowVol) {
                    upper++;
                    cum += aboveVol;
                }
                else {
                    lower--;
                    cum += belowVol;
                }
            }
            vah[t] = lo + (upper + 1) * bw;
            val[t] = lo + lower * bw;
        }
        if (nodeOpts) {
            const c = candles[t];
            const k = volumeNodeTouchCounts(vol, r, pocIdx, edge, nodeOpts, c.low, c.high);
            hvn_touch[t] = k.hvn;
            lvn_touch[t] = k.lvn;
        }
    }
    return { poc, vah, val, hvn_touch, lvn_touch };
}
const VPOC_ROWS = 24;
function signedVolumeDelta(candles: OHLCV[]): number[] {
    const cl = closes(candles);
    const out: number[] = [];
    let prevDir = 0;
    for (let i = 0; i < candles.length; i++) {
        const vol = Number.isFinite(candles[i]?.volume) ? (candles[i].volume as number) : 0;
        let dir: number;
        if (i === 0)
            dir = 0;
        else if (cl[i] > cl[i - 1])
            dir = 1;
        else if (cl[i] < cl[i - 1])
            dir = -1;
        else
            dir = prevDir;
        let d = dir * vol;
        if (d === 0)
            d = 0;
        out.push(d);
        prevDir = dir;
    }
    return out;
}
function anchorBucket(timeMs: number, anchor: string): number {
    if (anchor === 'daily')
        return Math.floor(timeMs / 86400000);
    if (anchor === 'weekly')
        return Math.floor((Math.floor(timeMs / 86400000) - 4) / 7);
    if (anchor === 'monthly') {
        const d = new Date(timeMs);
        return d.getUTCFullYear() * 12 + d.getUTCMonth();
    }
    return 0;
}
type PeriodKey = 'D' | 'W' | 'M';
const PERIOD_MIN_MS: Readonly<Record<PeriodKey, number>> = { D: 86400000, W: 7 * 86400000, M: 28 * 86400000 };
const PERIOD_STEP_SLACK_MS = 2 * 3600000;
const PERIOD_DAY_MS = 86400000;
const PERIOD_HOUR_MS = 3600000;
export interface PeriodCandles {
    D?: OHLCV[];
    W?: OHLCV[];
    M?: OHLCV[];
}
export interface CalcContext {
    periods?: PeriodCandles;
    dayGrid?: 'ny' | 'utc';
    causal?: boolean;
    causalFrom?: number;
    periodsAligned?: boolean;
}
export const CAUSAL_RANGE_BARS = 200;
function causalFromOf(ctx: CalcContext | undefined): number {
    const f = ctx?.causalFrom;
    return typeof f === 'number' && f > 0 ? Math.floor(f) : 0;
}
interface PeriodOHLC {
    open: number;
    high: number;
    low: number;
    close: number;
}
interface PeriodLevels {
    prev: Array<PeriodOHLC | null>;
    curOpen: Array<number | null>;
}
function periodKeyOf(v: unknown): PeriodKey {
    const s = String(v ?? '').trim().toUpperCase();
    return s === 'W' ? 'W' : s === 'M' ? 'M' : 'D';
}
function marketDayReader(ny: boolean): (t: number) => number {
    if (!ny)
        return (t) => Math.floor(t / PERIOD_DAY_MS);
    let hour = NaN;
    let day = 0;
    return (t) => {
        const h = Math.floor(t / PERIOD_HOUR_MS);
        if (h !== hour) {
            hour = h;
            day = Math.round(nyTradingDayOf(h * PERIOD_HOUR_MS) / PERIOD_DAY_MS);
        }
        return day;
    };
}
function periodBucketOfDay(day: number, p: PeriodKey): number {
    if (p === 'D')
        return day;
    if (p === 'W')
        return Math.floor((day - 4) / 7);
    const d = new Date(day * PERIOD_DAY_MS);
    return d.getUTCFullYear() * 12 + d.getUTCMonth();
}
function periodStartOfDay(day: number, p: PeriodKey, ny: boolean): number {
    let start = day;
    if (p === 'W')
        start = Math.floor((day - 4) / 7) * 7 + 4;
    else if (p === 'M') {
        const d = new Date(day * PERIOD_DAY_MS);
        start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / PERIOD_DAY_MS;
    }
    if (!ny)
        return start * PERIOD_DAY_MS;
    if (p === 'M') {
        const dow = new Date(start * PERIOD_DAY_MS).getUTCDay();
        start += dow === 6 ? 2 : dow === 0 ? 1 : 0;
    }
    return nyTradingDayOpen(start * PERIOD_DAY_MS);
}
function higherPeriods(ctx: CalcContext | undefined, p: PeriodKey, ny: boolean, dayOf: (t: number) => number): {
    bucket: number[];
    ohlc: PeriodOHLC[];
    whole: boolean[];
} | null {
    const own = ctx?.periods?.[p];
    const useOwn = Array.isArray(own) && own.length > 0;
    const src = useOwn ? own : p !== 'D' ? ctx?.periods?.D : undefined;
    if (!Array.isArray(src) || src.length === 0)
        return null;
    const bucket: number[] = [];
    const ohlc: PeriodOHLC[] = [];
    const whole: boolean[] = [];
    let lastT = -Infinity;
    for (const c of src) {
        if (!c || !Number.isFinite(c.time) || !(c.time > lastT))
            continue;
        if (!Number.isFinite(c.open) || !Number.isFinite(c.high) || !Number.isFinite(c.low) || !Number.isFinite(c.close))
            continue;
        const day = dayOf(c.time);
        if (ny && !isNyTradingWeekday(day * PERIOD_DAY_MS))
            continue;
        const first = lastT === -Infinity;
        lastT = c.time;
        const b = periodBucketOfDay(day, p);
        const k = bucket.length - 1;
        if (k >= 0 && bucket[k] === b) {
            if (useOwn)
                continue;
            const g = ohlc[k];
            if (c.high > g.high)
                g.high = c.high;
            if (c.low < g.low)
                g.low = c.low;
            g.close = c.close;
            continue;
        }
        bucket.push(b);
        ohlc.push({ open: c.open, high: c.high, low: c.low, close: c.close });
        whole.push(useOwn || p === 'D' || !first || c.time === periodStartOfDay(day, p, ny));
    }
    return bucket.length > 0 ? { bucket, ohlc, whole } : null;
}
function periodCandlesJoin(t1: number, d1: number, t2: number, d2: number, step: number, ny: boolean): boolean {
    if (t2 - t1 < step + Math.min(step, PERIOD_STEP_SLACK_MS))
        return true;
    if (!ny || !(d2 > d1))
        return false;
    for (let d = d1 + 1; d < d2; d++)
        if (isNyTradingWeekday(d * PERIOD_DAY_MS))
            return false;
    return t1 + step >= periodStartOfDay(d1 + 1, 'D', true) && t2 <= periodStartOfDay(d2, 'D', true) + PERIOD_STEP_SLACK_MS;
}
function periodMarketEndOfDay(day: number, p: PeriodKey, ny: boolean): number {
    let last = day;
    if (p === 'W')
        last = Math.floor((day - 4) / 7) * 7 + 10;
    else if (p === 'M') {
        const d = new Date(day * PERIOD_DAY_MS);
        last = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / PERIOD_DAY_MS - 1;
    }
    if (ny)
        while (last > day && !isNyTradingWeekday(last * PERIOD_DAY_MS))
            last--;
    return periodStartOfDay(last + 1, 'D', ny);
}
function periodMerge(h: PeriodOHLC, seen: PeriodOHLC, sawStart: boolean, sawEnd: boolean): PeriodOHLC {
    const high = seen.high > h.high ? seen.high : h.high;
    const low = seen.low < h.low ? seen.low : h.low;
    const open = sawStart ? seen.open : h.open;
    const close = sawEnd ? seen.close : h.close;
    if (high === h.high && low === h.low && open === h.open && close === h.close)
        return h;
    return { open, high, low, close };
}
function periodLevels(candles: OHLCV[], period: unknown, ctx?: CalcContext): PeriodLevels {
    const n = Array.isArray(candles) ? candles.length : 0;
    const prevOut: Array<PeriodOHLC | null> = new Array(n).fill(null);
    const openOut: Array<number | null> = new Array(n).fill(null);
    if (n === 0)
        return { prev: prevOut, curOpen: openOut };
    const p = periodKeyOf(period);
    const ny = ctx?.dayGrid === 'ny';
    const dayOf = marketDayReader(ny);
    let step = Infinity;
    for (let i = 1; i < n; i++) {
        const d = candles[i].time - candles[i - 1].time;
        if (d > 0 && d < step)
            step = d;
    }
    const wholeCandles = step >= PERIOD_MIN_MS[p] - PERIOD_STEP_SLACK_MS;
    const htf = wholeCandles ? null : higherPeriods(ctx, p, ny, dayOf);
    const aligned = ctx?.periodsAligned !== false;
    let prev: PeriodOHLC | null = null;
    let prevSeen = -Infinity;
    let prevRaw: PeriodOHLC | null = null;
    let prevGap = false;
    let prevStart = false;
    let prevEnd = false;
    let merged: PeriodOHLC | null = null;
    let mergedSeen = NaN;
    let mergedK = -1;
    let cur: PeriodOHLC | null = null;
    let curBucket = NaN;
    let curFull = false;
    let curGap = false;
    let curOpenGap = false;
    let lastT = NaN;
    let lastDay = NaN;
    let k = -1;
    for (let i = 0; i < n; i++) {
        const c = candles[i];
        const day = dayOf(c.time);
        if (ny && !isNyTradingWeekday(day * PERIOD_DAY_MS)) {
            prevOut[i] = i > 0 ? prevOut[i - 1] : null;
            openOut[i] = i > 0 ? openOut[i - 1] : null;
            continue;
        }
        const b = periodBucketOfDay(day, p);
        const gap = !wholeCandles && Number.isFinite(lastT) && !periodCandlesJoin(lastT, lastDay, c.time, day, step, ny);
        if (cur === null || b !== curBucket) {
            const sawStart = cur !== null;
            const atStart = c.time === periodStartOfDay(day, p, ny);
            if (cur !== null) {
                prev = curFull ? cur : null;
                prevSeen = curBucket;
                prevRaw = cur;
                prevStart = curFull && !curOpenGap;
                prevEnd = !gap || lastT + step >= periodMarketEndOfDay(lastDay, p, ny);
                prevGap = curGap || !prevEnd;
            }
            cur = { open: c.open, high: c.high, low: c.low, close: c.close };
            curBucket = b;
            curFull = sawStart || wholeCandles || atStart;
            curOpenGap = gap && !atStart;
            curGap = curOpenGap;
        }
        else {
            if (c.high > cur.high)
                cur.high = c.high;
            if (c.low < cur.low)
                cur.low = c.low;
            cur.close = c.close;
            if (gap)
                curGap = true;
        }
        lastT = c.time;
        lastDay = day;
        let v = prev;
        let o: number | null = curFull ? cur.open : null;
        if (htf !== null) {
            while (k + 1 < htf.bucket.length && htf.bucket[k + 1] < b)
                k++;
            if (k >= 0 && htf.whole[k]) {
                const hb = htf.bucket[k];
                if (hb > prevSeen)
                    v = htf.ohlc[k];
                else if (hb === prevSeen && (v === null || (prevGap && aligned))) {
                    if (mergedSeen !== prevSeen || mergedK !== k) {
                        merged = prevRaw === null ? htf.ohlc[k] : periodMerge(htf.ohlc[k], prevRaw, prevStart, prevEnd);
                        mergedSeen = prevSeen;
                        mergedK = k;
                    }
                    v = merged;
                }
            }
            if ((o === null || (curOpenGap && aligned)) && k + 1 < htf.bucket.length && htf.bucket[k + 1] === b && htf.whole[k + 1])
                o = htf.ohlc[k + 1].open;
        }
        prevOut[i] = v;
        openOut[i] = o ?? (v !== null ? v.close : null);
    }
    return { prev: prevOut, curOpen: openOut };
}
function previousPeriodOHLC(candles: OHLCV[], period: unknown, ctx?: CalcContext): Array<PeriodOHLC | null> {
    return periodLevels(candles, period, ctx).prev;
}
export type CustomComputeFn = (candles: OHLCV[], params: CalcParams) => IndicatorResult;
const CUSTOM_COMPUTES = new Map<string, CustomComputeFn>();
export function setCustomCompute(id: string, fn: CustomComputeFn): void {
    CUSTOM_COMPUTES.set(id, fn);
}
export function deleteCustomCompute(id: string): void {
    CUSTOM_COMPUTES.delete(id);
}
export function hasCustomCompute(id: string): boolean {
    return CUSTOM_COMPUTES.has(id);
}
export function mergeCodeParams(stored: Readonly<Record<string, unknown>> | null | undefined, instance: Readonly<Record<string, unknown>> | null | undefined): Record<string, unknown> {
    const merged: Record<string, unknown> = stored && typeof stored === 'object' ? { ...stored } : {};
    if (instance && typeof instance === 'object') {
        for (const [k, v] of Object.entries(instance)) {
            if (typeof v === 'number' && Number.isFinite(v))
                merged[k] = v;
        }
    }
    return merged;
}
const CUSTOM_CODE_STORED_PARAMS = new Map<string, Readonly<Record<string, unknown>>>();
export function getCustomCodeStoredParams(fullId: string): Readonly<Record<string, unknown>> | undefined {
    return CUSTOM_CODE_STORED_PARAMS.get(fullId);
}
export function calculateIndicator(id: string, candles: OHLCV[], params: CalcParams, ctx?: CalcContext): IndicatorResult {
    const n = candles.length;
    if (!Array.isArray(candles) || candles.length === 0) {
        return { id, values: { [id]: [] } };
    }
    switch (id) {
        case 'sma': {
            const period = params.period as number;
            const values = smaManual(closes(candles), period);
            return { id, values: { sma: padLeft(values, n) } };
        }
        case 'ema': {
            const period = params.period as number;
            const values = emaManual(closes(candles), period);
            return { id, values: { ema: padLeft(values, n) } };
        }
        case 'wma': {
            const period = params.period as number;
            const values = wmaManual(closes(candles), period);
            return { id, values: { wma: padLeft(values, n) } };
        }
        case 'hma': {
            const period = params.period as number;
            const halfPeriod = Math.round(period / 2);
            const sqrtPeriod = Math.round(Math.sqrt(period));
            const cl = closes(candles);
            const wma1 = wmaManual(cl, halfPeriod);
            const wma2 = wmaManual(cl, period);
            const minLen = Math.min(wma1.length, wma2.length);
            const diff = wma1.slice(wma1.length - minLen).map((v, i) => 2 * v - wma2[wma2.length - minLen + i]);
            const hma = wmaManual(diff, sqrtPeriod);
            return { id, values: { hma: padLeft(hma, n) } };
        }
        case 'dema': {
            const period = params.period as number;
            const cl = closes(candles);
            const e1 = emaManual(cl, period);
            const e2 = emaManual(e1, period);
            const minLen = Math.min(e1.length, e2.length);
            const dema = e1.slice(e1.length - minLen).map((v, i) => 2 * v - e2[e2.length - minLen + i]);
            return { id, values: { dema: padLeft(dema, n) } };
        }
        case 'tema': {
            const period = params.period as number;
            const cl = closes(candles);
            const e1 = emaManual(cl, period);
            const e2 = emaManual(e1, period);
            const e3 = emaManual(e2, period);
            const minLen = Math.min(e1.length, e2.length, e3.length);
            const tema = e1.slice(e1.length - minLen).map((v, i) => 3 * v - 3 * e2[e2.length - minLen + i] + e3[e3.length - minLen + i]);
            return { id, values: { tema: padLeft(tema, n) } };
        }
        case 'kama': {
            const period = params.period as number;
            const fastN = params.fast as number;
            const slowN = params.slow as number;
            const cl = closes(candles);
            const fastSC = 2 / (fastN + 1);
            const slowSC = 2 / (slowN + 1);
            const kama: number[] = [];
            let prev = cl[period - 1];
            for (let i = period; i < cl.length; i++) {
                const direction = Math.abs(cl[i] - cl[i - period]);
                let noise = 0;
                for (let j = i - period + 1; j <= i; j++)
                    noise += Math.abs(cl[j] - cl[j - 1]);
                const er = noise === 0 ? 0 : direction / noise;
                const sc = (er * (fastSC - slowSC) + slowSC) ** 2;
                prev = prev + sc * (cl[i] - prev);
                kama.push(prev);
            }
            return { id, values: { kama: padLeft(kama, n) } };
        }
        case 'zlema': {
            const period = params.period as number;
            const cl = closes(candles);
            const lag = Math.round((period - 1) / 2);
            const adjusted: number[] = [];
            for (let i = lag; i < cl.length; i++)
                adjusted.push(2 * cl[i] - cl[i - lag]);
            const zlema = emaManual(adjusted, period);
            return { id, values: { zlema: padLeft(zlema, n) } };
        }
        case 'vwma': {
            const period = params.period as number;
            const result: number[] = [];
            const vol = volumes(candles);
            const cl = closes(candles);
            for (let i = period - 1; i < cl.length; i++) {
                let sumPV = 0, sumV = 0;
                for (let j = i - period + 1; j <= i; j++) {
                    sumPV += cl[j] * vol[j];
                    sumV += vol[j];
                }
                result.push(sumV === 0 ? cl[i] : sumPV / sumV);
            }
            return { id, values: { vwma: padLeft(result, n) } };
        }
        case 'vwap': {
            const showBands = params.bands as boolean;
            const mult = (params.multiplier as number) || 1;
            const anchor = (params.anchor_period as string) || 'session';
            const source = (params.source as string) || 'hlc3';
            const vwapValues: NullableNum[] = [];
            const upper1: NullableNum[] = [];
            const lower1: NullableNum[] = [];
            const upper2: NullableNum[] = [];
            const lower2: NullableNum[] = [];
            const upper3: NullableNum[] = [];
            const lower3: NullableNum[] = [];
            const srcPrice = (c: OHLCV): number => source === 'close' ? c.close
                : source === 'hl2' ? (c.high + c.low) / 2
                    : (c.high + c.low + c.close) / 3;
            const bucketOf = (t: number): number => {
                const day = Math.floor(t / 86400000);
                if (anchor === 'week')
                    return Math.floor((day - 4) / 7);
                if (anchor === 'month') {
                    const d = new Date(t);
                    return d.getUTCFullYear() * 12 + d.getUTCMonth();
                }
                return day;
            };
            let cumPV = 0, cumVol = 0, cumPV2 = 0;
            let curBucket: number | null = null;
            for (let i = 0; i < candles.length; i++) {
                const b = bucketOf(candles[i].time);
                if (curBucket === null || b !== curBucket) {
                    cumPV = 0;
                    cumVol = 0;
                    cumPV2 = 0;
                    curBucket = b;
                }
                const tp = srcPrice(candles[i]);
                const vol = candles[i].volume;
                cumPV += tp * vol;
                cumVol += vol;
                cumPV2 += tp * tp * vol;
                const vwap = cumVol === 0 ? tp : cumPV / cumVol;
                vwapValues.push(vwap);
                if (showBands) {
                    const variance = cumPV2 / cumVol - vwap * vwap;
                    const sd = Math.sqrt(Math.max(0, variance));
                    upper1.push(vwap + mult * sd);
                    lower1.push(vwap - mult * sd);
                    upper2.push(vwap + mult * 2 * sd);
                    lower2.push(vwap - mult * 2 * sd);
                    upper3.push(vwap + mult * 3 * sd);
                    lower3.push(vwap - mult * 3 * sd);
                }
                else {
                    upper1.push(null);
                    lower1.push(null);
                    upper2.push(null);
                    lower2.push(null);
                    upper3.push(null);
                    lower3.push(null);
                }
            }
            return { id, values: { vwap: vwapValues, upper1, lower1, upper2, lower2, upper3, lower3 } };
        }
        case 'bb': {
            const period = params.period as number;
            const stddev = params.stddev as number;
            const cl = closes(candles);
            const middle = smaManual(cl, period);
            const sd = stdDevManual(cl, period);
            const upper: NullableNum[] = [], lower: NullableNum[] = [], width: NullableNum[] = [], pct_b: NullableNum[] = [];
            for (let i = 0; i < middle.length; i++) {
                const u = middle[i] + stddev * sd[i];
                const l = middle[i] - stddev * sd[i];
                upper.push(u);
                lower.push(l);
                width.push(u - l);
                const idx = i + (period - 1);
                pct_b.push((l === u) ? 0.5 : (cl[idx] - l) / (u - l));
            }
            return { id, values: {
                    upper: padLeft(upper, n),
                    middle: padLeft(middle, n),
                    lower: padLeft(lower, n),
                    width: padLeft(width, n),
                    pct_b: padLeft(pct_b, n)
                } };
        }
        case 'keltner': {
            const period = params.period as number;
            const atr_mult = params.atr_mult as number;
            const atr_period = params.atr_period as number;
            const cl = closes(candles);
            const middle = emaManual(cl, period);
            const atr = atrManual(candles, atr_period);
            const minLen = Math.min(middle.length, atr.length);
            const upper: NullableNum[] = [], lower: NullableNum[] = [];
            for (let i = 0; i < minLen; i++) {
                upper.push(middle[middle.length - minLen + i] + atr_mult * atr[atr.length - minLen + i]);
                lower.push(middle[middle.length - minLen + i] - atr_mult * atr[atr.length - minLen + i]);
            }
            return { id, values: {
                    upper: padLeft(upper, n),
                    middle: padLeft(emaManual(cl, period), n),
                    lower: padLeft(lower, n)
                } };
        }
        case 'donchian': {
            const period = params.period as number;
            const h = highs(candles), l = lows(candles);
            const upper: NullableNum[] = [], lower: NullableNum[] = [], middle: NullableNum[] = [];
            for (let i = period - 1; i < candles.length; i++) {
                const maxH = Math.max(...h.slice(i - period + 1, i + 1));
                const minL = Math.min(...l.slice(i - period + 1, i + 1));
                upper.push(maxH);
                lower.push(minL);
                middle.push((maxH + minL) / 2);
            }
            return { id, values: { upper: padLeft(upper, n), middle: padLeft(middle, n), lower: padLeft(lower, n) } };
        }
        case 'ichimoku': {
            const tenkanP = params.tenkan as number;
            const kijunP = params.kijun as number;
            const senkouP = params.senkou as number;
            const h = highs(candles), l = lows(candles), cl = closes(candles);
            const pivot = (arr: number[], from: number, to: number) => (Math.max(...arr.slice(from, to + 1)) + Math.min(...arr.slice(from, to + 1))) / 2;
            const tenkan: NullableNum[] = [], kijun: NullableNum[] = [];
            const senkou_a: NullableNum[] = [], senkou_b: NullableNum[] = [];
            const chikou: NullableNum[] = [];
            for (let i = 0; i < n; i++) {
                tenkan.push(i >= tenkanP - 1 ? pivot(h, i - tenkanP + 1, i) - pivot(l, i - tenkanP + 1, i) : null);
                const tk = i >= tenkanP - 1
                    ? (Math.max(...h.slice(i - tenkanP + 1, i + 1)) + Math.min(...l.slice(i - tenkanP + 1, i + 1))) / 2
                    : null;
                tenkan[i] = tk;
                const kj = i >= kijunP - 1
                    ? (Math.max(...h.slice(i - kijunP + 1, i + 1)) + Math.min(...l.slice(i - kijunP + 1, i + 1))) / 2
                    : null;
                kijun[i] = kj;
                senkou_a.push((tk !== null && kj !== null) ? (tk + kj) / 2 : null);
                const sb = i >= senkouP - 1
                    ? (Math.max(...h.slice(i - senkouP + 1, i + 1)) + Math.min(...l.slice(i - senkouP + 1, i + 1))) / 2
                    : null;
                senkou_b.push(sb);
                chikou.push(i + kijunP < n || ctx?.causal === true ? cl[i] : null);
            }
            return { id, values: { tenkan, kijun, senkou_a, senkou_b, chikou } };
        }
        case 'supertrend': {
            const period = params.period as number;
            const mult = params.multiplier as number;
            const atr = atrManual(candles, period);
            const supertrend: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            const offset = n - atr.length;
            let prevST = 0, prevDir = 1;
            for (let i = 0; i < atr.length; i++) {
                const idx = i + offset;
                const c = candles[idx];
                const hl2 = (c.high + c.low) / 2;
                const upperBand = hl2 + mult * atr[i];
                const lowerBand = hl2 - mult * atr[i];
                let st: number;
                if (prevDir === 1) {
                    st = Math.max(lowerBand, prevST);
                    direction[idx] = c.close < st ? -1 : 1;
                }
                else {
                    st = Math.min(upperBand, prevST);
                    direction[idx] = c.close > st ? 1 : -1;
                }
                supertrend[idx] = st;
                prevST = st;
                prevDir = direction[idx] as number;
            }
            return { id, values: { supertrend, direction } };
        }
        case 'parabolic_sar': {
            const step = (params.step as number) || 0.02;
            const maxAF = (params.max as number) || 0.2;
            const sar: NullableNum[] = [null];
            let af = step, bull = true;
            let ep = candles[0].low, prevSar = candles[0].high;
            for (let i = 1; i < n; i++) {
                let nextSar = prevSar + af * (ep - prevSar);
                if (bull) {
                    nextSar = Math.min(nextSar, candles[i - 1].low, i > 1 ? candles[i - 2].low : candles[i - 1].low);
                    if (candles[i].low < nextSar) {
                        bull = false;
                        nextSar = ep;
                        ep = candles[i].low;
                        af = step;
                    }
                    else {
                        if (candles[i].high > ep) {
                            ep = candles[i].high;
                            af = Math.min(af + step, maxAF);
                        }
                    }
                }
                else {
                    nextSar = Math.max(nextSar, candles[i - 1].high, i > 1 ? candles[i - 2].high : candles[i - 1].high);
                    if (candles[i].high > nextSar) {
                        bull = true;
                        nextSar = ep;
                        ep = candles[i].high;
                        af = step;
                    }
                    else {
                        if (candles[i].low < ep) {
                            ep = candles[i].low;
                            af = Math.min(af + step, maxAF);
                        }
                    }
                }
                sar.push(nextSar);
                prevSar = nextSar;
            }
            return { id, values: { sar } };
        }
        case 'adx': {
            const period = params.period as number;
            const adx: NullableNum[] = [], di_plus: NullableNum[] = [], di_minus: NullableNum[] = [];
            const tr: number[] = [], pdm: number[] = [], ndm: number[] = [];
            for (let i = 1; i < n; i++) {
                const c = candles[i], p = candles[i - 1];
                tr.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
                const up = c.high - p.high, down = p.low - c.low;
                pdm.push(up > down && up > 0 ? up : 0);
                ndm.push(down > up && down > 0 ? down : 0);
            }
            const smoothTR = smmaManual(tr, period);
            const smoothPDM = smmaManual(pdm, period);
            const smoothNDM = smmaManual(ndm, period);
            const dx: number[] = [];
            for (let i = 0; i < smoothTR.length; i++) {
                const dip = smoothTR[i] === 0 ? 0 : (smoothPDM[i] / smoothTR[i]) * 100;
                const dim = smoothTR[i] === 0 ? 0 : (smoothNDM[i] / smoothTR[i]) * 100;
                di_plus.push(dip);
                di_minus.push(dim);
                dx.push(dip + dim === 0 ? 0 : Math.abs(dip - dim) / (dip + dim) * 100);
            }
            const adxValues = smmaManual(dx, period);
            const adxOffset = di_plus.length - adxValues.length;
            for (let i = 0; i < di_plus.length; i++)
                adx.push(i >= adxOffset ? adxValues[i - adxOffset] : null);
            return { id, values: {
                    adx: padLeft(adx, n),
                    di_plus: padLeft(di_plus, n),
                    di_minus: padLeft(di_minus, n)
                } };
        }
        case 'rsi': {
            const period = params.period as number;
            const cl = closes(candles);
            const gains: number[] = [], losses: number[] = [];
            for (let i = 1; i < cl.length; i++) {
                const diff = cl[i] - cl[i - 1];
                gains.push(diff > 0 ? diff : 0);
                losses.push(diff < 0 ? -diff : 0);
            }
            if (gains.length === 0 || gains.length < period)
                return { id, values: { rsi: new Array(n).fill(null) } };
            const rsiValues: NullableNum[] = [];
            let avgGain = gains.slice(0, period).reduce((a, b) => a + b) / period;
            let avgLoss = losses.slice(0, period).reduce((a, b) => a + b) / period;
            rsiValues.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
            for (let i = period; i < gains.length; i++) {
                avgGain = (avgGain * (period - 1) + gains[i]) / period;
                avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
                rsiValues.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
            }
            return { id, values: { rsi: padLeft(rsiValues, n) } };
        }
        case 'macd': {
            const fast = params.fast as number;
            const slow = params.slow as number;
            const signal = params.signal as number;
            const cl = closes(candles);
            const emaFast = emaManual(cl, fast);
            const emaSlow = emaManual(cl, slow);
            const minLen = Math.min(emaFast.length, emaSlow.length);
            const macdLine = emaFast.slice(emaFast.length - minLen).map((v, i) => v - emaSlow[emaSlow.length - minLen + i]);
            const signalLine = emaManual(macdLine, signal);
            const sigLen = signalLine.length;
            const hist = macdLine.slice(macdLine.length - sigLen).map((v, i) => v - signalLine[i]);
            return { id, values: {
                    macd: padLeft(macdLine, n),
                    signal: padLeft(signalLine, n),
                    histogram: padLeft(hist, n)
                } };
        }
        case 'stoch': {
            const kPeriod = params.k_period as number;
            const dPeriod = params.d_period as number;
            const slowing = params.slowing as number;
            const h = highs(candles), l = lows(candles), cl = closes(candles);
            const rawK: number[] = [];
            for (let i = kPeriod - 1; i < n; i++) {
                const maxH = Math.max(...h.slice(i - kPeriod + 1, i + 1));
                const minL = Math.min(...l.slice(i - kPeriod + 1, i + 1));
                rawK.push(maxH === minL ? 50 : ((cl[i] - minL) / (maxH - minL)) * 100);
            }
            const smoothK = smaManual(rawK, slowing);
            const d = smaManual(smoothK, dPeriod);
            return { id, values: { k: padLeft(smoothK, n), d: padLeft(d, n) } };
        }
        case 'stoch_rsi': {
            const rsiP = params.rsi_period as number;
            const stochP = params.stoch_period as number;
            const kP = params.k_period as number;
            const dP = params.d_period as number;
            const rsiResult = calculateIndicator('rsi', candles, { period: rsiP });
            const rsiVals = (rsiResult.values.rsi.filter(v => v !== null) as number[]);
            const rawK: number[] = [];
            for (let i = stochP - 1; i < rsiVals.length; i++) {
                const slice = rsiVals.slice(i - stochP + 1, i + 1);
                const maxR = Math.max(...slice), minR = Math.min(...slice);
                rawK.push(maxR === minR ? 50 : ((rsiVals[i] - minR) / (maxR - minR)) * 100);
            }
            const k = smaManual(rawK, kP);
            const d = smaManual(k, dP);
            const kPad = padLeft(k, n);
            const dPad = padLeft(d, n);
            const kdHist: NullableNum[] = kPad.map((kv, i) => kv === null || dPad[i] === null ? null : (kv as number) - (dPad[i] as number));
            return { id, values: { k: kPad, d: dPad, kd_hist: kdHist } };
        }
        case 'cci': {
            const period = params.period as number;
            const tp = candles.map(typicalPrice);
            const cci: NullableNum[] = [];
            for (let i = period - 1; i < n; i++) {
                const slice = tp.slice(i - period + 1, i + 1);
                const mean = slice.reduce((a, b) => a + b) / period;
                const mad = slice.reduce((sum, v) => sum + Math.abs(v - mean), 0) / period;
                cci.push(mad === 0 ? 0 : (tp[i] - mean) / (0.015 * mad));
            }
            return { id, values: { cci: padLeft(cci, n) } };
        }
        case 'williams_r': {
            const period = params.period as number;
            const h = highs(candles), l = lows(candles), cl = closes(candles);
            const wr: NullableNum[] = [];
            for (let i = period - 1; i < n; i++) {
                const maxH = Math.max(...h.slice(i - period + 1, i + 1));
                const minL = Math.min(...l.slice(i - period + 1, i + 1));
                wr.push(maxH === minL ? -50 : ((maxH - cl[i]) / (maxH - minL)) * -100);
            }
            return { id, values: { wr: padLeft(wr, n) } };
        }
        case 'roc': {
            const period = params.period as number;
            const cl = closes(candles);
            const roc: NullableNum[] = [];
            for (let i = period; i < n; i++) {
                roc.push(cl[i - period] === 0 ? 0 : ((cl[i] - cl[i - period]) / cl[i - period]) * 100);
            }
            return { id, values: { roc: padLeft(roc, n) } };
        }
        case 'momentum_osc': {
            const period = params.period as number;
            const cl = closes(candles);
            const mom: NullableNum[] = [];
            for (let i = period; i < n; i++)
                mom.push(cl[i] - cl[i - period]);
            return { id, values: { momentum: padLeft(mom, n) } };
        }
        case 'mfi': {
            const period = params.period as number;
            const mfi: NullableNum[] = [];
            const tpArr = candles.map(typicalPrice);
            const vol = volumes(candles);
            for (let i = period; i < n; i++) {
                let posFlow = 0, negFlow = 0;
                for (let j = i - period + 1; j <= i; j++) {
                    const mf = tpArr[j] * vol[j];
                    if (tpArr[j] > tpArr[j - 1])
                        posFlow += mf;
                    else if (tpArr[j] < tpArr[j - 1])
                        negFlow += mf;
                }
                mfi.push(negFlow === 0 ? 100 : 100 - 100 / (1 + posFlow / negFlow));
            }
            return { id, values: { mfi: padLeft(mfi, n) } };
        }
        case 'atr': {
            const period = params.period as number;
            const values = atrManual(candles, period);
            return { id, values: { atr: padLeft(values, n) } };
        }
        case 'natr': {
            const period = params.period as number;
            const atr = atrManual(candles, period);
            const cl = closes(candles);
            const natr = atr.map((v, i) => {
                const idx = i + (n - atr.length);
                return cl[idx] === 0 ? 0 : (v / cl[idx]) * 100;
            });
            return { id, values: { natr: padLeft(natr, n) } };
        }
        case 'stddev': {
            const period = params.period as number;
            const values = stdDevManual(closes(candles), period);
            return { id, values: { stddev: padLeft(values, n) } };
        }
        case 'historical_vol': {
            const period = params.period as number;
            const annual = (params.annual as number) || 365;
            const cl = closes(candles);
            const logReturns: number[] = [];
            for (let i = 1; i < cl.length; i++)
                logReturns.push(Math.log(cl[i] / cl[i - 1]));
            const hv = stdDevManual(logReturns, period).map(v => v * Math.sqrt(annual) * 100);
            return { id, values: { hv: padLeft(hv, n) } };
        }
        case 'true_range': {
            const tr = trueRange(candles);
            return { id, values: { tr: padLeft(tr, n) } };
        }
        case 'bb_width': {
            const period = params.period as number;
            const stddev = params.stddev as number;
            const cl = closes(candles);
            const middle = smaManual(cl, period);
            const sd = stdDevManual(cl, period);
            const width = middle.map((m, i) => (2 * stddev * sd[i]) / m);
            return { id, values: { width: padLeft(width, n) } };
        }
        case 'choppiness': {
            const period = params.period as number;
            const h = highs(candles), l = lows(candles);
            const tr = trueRange(candles);
            const chop: NullableNum[] = [];
            for (let i = period - 1; i < n - 1; i++) {
                const sumTR = tr.slice(i - period + 1, i + 1).reduce((a, b) => a + b);
                const maxH = Math.max(...h.slice(i - period + 1, i + 1));
                const minL = Math.min(...l.slice(i - period + 1, i + 1));
                const range = maxH - minL;
                chop.push(range === 0 ? 50 : (Math.log10(sumTR / range) / Math.log10(period)) * 100);
            }
            return { id, values: { chop: padLeft(chop, n) } };
        }
        case 'obv': {
            const cl = closes(candles), vol = volumes(candles);
            const obv: number[] = [0];
            for (let i = 1; i < n; i++) {
                obv.push(obv[i - 1] + (cl[i] > cl[i - 1] ? vol[i] : cl[i] < cl[i - 1] ? -vol[i] : 0));
            }
            return { id, values: { obv } };
        }
        case 'cmf': {
            const period = params.period as number;
            const h = highs(candles), l = lows(candles), cl = closes(candles), vol = volumes(candles);
            const cmf: NullableNum[] = [];
            for (let i = period - 1; i < n; i++) {
                let mfvSum = 0, volSum = 0;
                for (let j = i - period + 1; j <= i; j++) {
                    const range = h[j] - l[j];
                    const mfm = range === 0 ? 0 : ((cl[j] - l[j]) - (h[j] - cl[j])) / range;
                    mfvSum += mfm * vol[j];
                    volSum += vol[j];
                }
                cmf.push(volSum === 0 ? 0 : mfvSum / volSum);
            }
            return { id, values: { cmf: padLeft(cmf, n) } };
        }
        case 'ad_line': {
            const h = highs(candles), l = lows(candles), cl = closes(candles), vol = volumes(candles);
            const ad: number[] = [];
            for (let i = 0; i < n; i++) {
                const range = h[i] - l[i];
                const mfm = range === 0 ? 0 : ((cl[i] - l[i]) - (h[i] - cl[i])) / range;
                ad.push((ad[i - 1] ?? 0) + mfm * vol[i]);
            }
            return { id, values: { ad } };
        }
        case 'volume_osc': {
            const fast = params.fast as number;
            const slow = params.slow as number;
            const vol = volumes(candles);
            const fastMA = smaManual(vol, fast);
            const slowMA = smaManual(vol, slow);
            const minLen = Math.min(fastMA.length, slowMA.length);
            const vo = fastMA.slice(fastMA.length - minLen).map((v, i) => {
                const sv = slowMA[slowMA.length - minLen + i];
                return sv === 0 ? 0 : ((v - sv) / sv) * 100;
            });
            return { id, values: { vo: padLeft(vo, n) } };
        }
        case 'rvol': {
            const period = params.period as number;
            const vol = volumes(candles);
            const avgVol = smaManual(vol, period);
            const rvol: NullableNum[] = [];
            for (let i = 0; i < avgVol.length; i++) {
                const idx = i + period - 1;
                rvol.push(avgVol[i] === 0 ? 1 : vol[idx] / avgVol[i]);
            }
            return { id, values: { rvol: padLeft(rvol, n) } };
        }
        case 'volume_ma': {
            const period = params.period as number;
            const values = smaManual(volumes(candles), period);
            return { id, values: { vol_ma: padLeft(values, n) } };
        }
        case 'volume_profile': {
            const rows = (params.rows as number) ?? 24;
            const valueArea = (params.value_area as number) ?? 70;
            const si = typeof params.start_idx === 'number' ? Math.max(0, Math.floor(params.start_idx)) : null;
            const ei = typeof params.end_idx === 'number' ? Math.min(n - 1, Math.floor(params.end_idx)) : null;
            const windowed = si != null && ei != null && ei >= si;
            const window = windowed ? candles.slice(si!, ei! + 1) : candles;
            const p = computeVolumeProfileBins(window, rows, valueArea);
            const base = windowed ? si! : 0;
            const profile: VolumeProfileData = { ...p, startIdx: base, endIdx: base + p.endIdx };
            let hvn_touch = new Array<number>(n).fill(0);
            let lvn_touch = new Array<number>(n).fill(0);
            if (params.nodes) {
                const nodes = detectVolumeNodes(profile, {
                    hvnPct: params.hvn_pct as number,
                    lvnPct: params.lvn_pct as number,
                    maxNodes: params.max_nodes as number,
                });
                profile.nodes = nodes;
                const touch = nodeTouchSeries(candles, nodes, n);
                hvn_touch = touch.hvn_touch;
                lvn_touch = touch.lvn_touch;
            }
            if (ctx?.causal === true) {
                const cz = causalProfileLevels(candles, rows, valueArea, (t) => Math.max(0, t - CAUSAL_RANGE_BARS + 1), params.nodes ? { hvnPct: params.hvn_pct as number, lvnPct: params.lvn_pct as number, maxNodes: params.max_nodes as number } : null, causalFromOf(ctx));
                return { id, values: cz, profile };
            }
            return {
                id,
                values: {
                    poc: new Array(n).fill(p.poc),
                    vah: new Array(n).fill(p.vah),
                    val: new Array(n).fill(p.val),
                    hvn_touch,
                    lvn_touch,
                },
                profile,
            };
        }
        case 'session_volume_profile': {
            const rows = (params.rows as number) ?? 24;
            const valueArea = (params.value_area as number) ?? 70;
            const profiles: VolumeProfileData[] = [];
            const poc: NullableNum[] = new Array(n).fill(null);
            const vah: NullableNum[] = new Array(n).fill(null);
            const val: NullableNum[] = new Array(n).fill(null);
            const wantNodes = !!params.nodes;
            const nodeOpts = { hvnPct: params.hvn_pct as number, lvnPct: params.lvn_pct as number, maxNodes: params.max_nodes as number };
            const allNodes: VolumeNode[] = [];
            const dayOf = (t: number) => Math.floor(t / 86400000);
            const flush = (s: number, e: number) => {
                const p = computeVolumeProfileBins(candles.slice(s, e + 1), rows, valueArea);
                const prof: VolumeProfileData = { ...p, startIdx: s, endIdx: s + p.endIdx };
                if (wantNodes) {
                    const nds = detectVolumeNodes(prof, nodeOpts);
                    prof.nodes = nds;
                    for (const nd of nds)
                        allNodes.push(nd);
                }
                profiles.push(prof);
                for (let k = s; k <= e; k++) {
                    poc[k] = p.poc;
                    vah[k] = p.vah;
                    val[k] = p.val;
                }
            };
            let segStart = 0;
            let curDay = dayOf(candles[0].time);
            for (let i = 1; i < n; i++) {
                const d = dayOf(candles[i].time);
                if (d !== curDay) {
                    flush(segStart, i - 1);
                    segStart = i;
                    curDay = d;
                }
            }
            flush(segStart, n - 1);
            if (ctx?.causal === true) {
                const dayStart: number[] = new Array(n).fill(0);
                for (let i = 1; i < n; i++)
                    dayStart[i] = dayOf(candles[i].time) === dayOf(candles[i - 1].time) ? dayStart[i - 1] : i;
                const cz = causalProfileLevels(candles, rows, valueArea, (t) => Math.max(dayStart[t], t - CAUSAL_RANGE_BARS + 1), wantNodes ? nodeOpts : null, causalFromOf(ctx));
                return { id, values: cz, profiles };
            }
            const touch = wantNodes
                ? nodeTouchSeries(candles, allNodes, n)
                : { hvn_touch: new Array<number>(n).fill(0), lvn_touch: new Array<number>(n).fill(0) };
            return { id, values: { poc, vah, val, hvn_touch: touch.hvn_touch, lvn_touch: touch.lvn_touch }, profiles };
        }
        case 'sd_volume_profile': {
            const from = ctx?.causal === true ? causalFromOf(ctx) : 0;
            const out = computeSdSeries(candles, {
                rows: params.rows as number, valueArea: params.value_area as number,
                source: params.source as string, sdThreshold: params.sd_threshold as number,
                mode: params.mode as string, lookback: params.lookback as number,
                startIdx: params.start_idx as number, endIdx: params.end_idx as number, from,
            });
            const mode = typeof params.mode === 'string' ? params.mode : 'visible';
            if (ctx?.causal === true && mode !== 'rolling' && mode !== 'session') {
                const causal = computeSdSeries(candles, {
                    rows: params.rows as number, valueArea: params.value_area as number,
                    source: params.source as string, sdThreshold: params.sd_threshold as number,
                    mode: 'rolling', lookback: CAUSAL_RANGE_BARS, from,
                });
                return out.sdProfile ? { id, values: causal.values, sdProfile: out.sdProfile } : { id, values: causal.values };
            }
            return out.sdProfile ? { id, values: out.values, sdProfile: out.sdProfile } : { id, values: out.values };
        }
        case 'vpoc': {
            const period = (params.period as number) ?? 50;
            const vpoc: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                const window = candles.slice(i - period + 1, i + 1);
                vpoc[i] = computeVolumeProfile(window, VPOC_ROWS, 70).poc;
            }
            return { id, values: { vpoc } };
        }
        case 'delta_volume': {
            const anchor = (params.anchor as string) || 'none';
            const signed = signedVolumeDelta(candles);
            const delta: NullableNum[] = signed.slice();
            const cumulative_delta: number[] = [];
            let acc = 0, curBucket: number | null = null;
            for (let i = 0; i < n; i++) {
                const bk = anchorBucket(candles[i].time, anchor);
                if (curBucket !== null && bk !== curBucket)
                    acc = 0;
                curBucket = bk;
                acc += signed[i];
                cumulative_delta.push(acc);
            }
            return { id, values: { delta, cumulative_delta } };
        }
        case 'cvd': {
            const anchor = (params.anchor as string) || 'none';
            const signed = signedVolumeDelta(candles);
            const cvd: number[] = [];
            let acc = 0, curBucket: number | null = null;
            for (let i = 0; i < n; i++) {
                const bk = anchorBucket(candles[i].time, anchor);
                if (curBucket !== null && bk !== curBucket)
                    acc = 0;
                curBucket = bk;
                acc += signed[i];
                cvd.push(acc);
            }
            return { id, values: { cvd } };
        }
        case 'z_score': {
            const period = params.period as number;
            const cl = closes(candles);
            const z: NullableNum[] = [];
            for (let i = period - 1; i < n; i++) {
                const slice = cl.slice(i - period + 1, i + 1);
                const mean = slice.reduce((a, b) => a + b) / period;
                const std = Math.sqrt(slice.reduce((sum, v) => sum + (v - mean) ** 2, 0) / period);
                z.push(std === 0 ? 0 : (cl[i] - mean) / std);
            }
            return { id, values: { z: padLeft(z, n) } };
        }
        case 'percentile_rank': {
            const period = params.period as number;
            const cl = closes(candles);
            const rank: NullableNum[] = [];
            for (let i = period - 1; i < n; i++) {
                const slice = cl.slice(i - period + 1, i + 1);
                const sorted = [...slice].sort((a, b) => a - b);
                const pos = sorted.findIndex(v => v >= cl[i]);
                rank.push((pos / period) * 100);
            }
            return { id, values: { rank: padLeft(rank, n) } };
        }
        case 'hurst': {
            const period = params.period as number;
            const cl = closes(candles);
            const hurst: NullableNum[] = [];
            for (let i = period - 1; i < n; i++) {
                const slice = cl.slice(i - period + 1, i + 1);
                const logReturns = slice.slice(1).map((v, j) => Math.log(v / slice[j]));
                const mean = logReturns.reduce((a, b) => a + b) / logReturns.length;
                const devs = logReturns.map(v => v - mean);
                const cumDev: number[] = [];
                let sum = 0;
                devs.forEach(d => { sum += d; cumDev.push(sum); });
                const R = Math.max(...cumDev) - Math.min(...cumDev);
                const S = Math.sqrt(devs.reduce((a, b) => a + b ** 2, 0) / devs.length);
                hurst.push(S === 0 ? 0.5 : Math.log(R / S) / Math.log(period));
            }
            return { id, values: { hurst: padLeft(hurst, n) } };
        }
        case 'rolling_sharpe': {
            const period = params.period as number;
            const cl = closes(candles);
            const returns: number[] = [];
            for (let i = 1; i < n; i++)
                returns.push((cl[i] - cl[i - 1]) / cl[i - 1]);
            const sharpe: NullableNum[] = [];
            for (let i = period - 1; i < returns.length; i++) {
                const slice = returns.slice(i - period + 1, i + 1);
                const mean = slice.reduce((a, b) => a + b) / period;
                const std = Math.sqrt(slice.reduce((sum, v) => sum + (v - mean) ** 2, 0) / period);
                sharpe.push(std === 0 ? 0 : (mean / std) * Math.sqrt(365));
            }
            return { id, values: { sharpe: padLeft(sharpe, n) } };
        }
        case 'div_rsi': {
            const rsiP = (params.rsi_period as number) || 14;
            const arm = Math.max(2, Math.min(10, (params.lookback as number) || 5));
            const cl = closes(candles);
            const rsiVals = (calculateIndicator('rsi', candles, { period: rsiP }).values.rsi ?? []) as NullableNum[];
            const d = pivotDivergence(cl, rsiVals, arm, arm, ctx?.causal === true);
            return { id, values: {
                    bull_div: d.bull, bear_div: d.bear,
                    hidden_bull_div: d.hiddenBull, hidden_bear_div: d.hiddenBear,
                } };
        }
        case 'mtf_trend':
        case 'mtf_rsi':
        case 'mtf_ema':
        case 'mtf_structure':
        case 'mtf_sr':
        case 'mtf_confluence': {
            return { id, values: { score: new Array(n).fill(null) } };
        }
        case 'ai_confluence': {
            return { id, values: {
                    score: new Array(n).fill(null),
                    recommendation: new Array(n).fill(null),
                    confidence: new Array(n).fill(null)
                } };
        }
        case 'pat_engulfing': {
            const o = opens(candles), cl = closes(candles);
            const h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                const prevBull = cl[i - 1] > o[i - 1], currBull = cl[i] > o[i];
                const prevBody = Math.abs(cl[i - 1] - o[i - 1]);
                const currBody = Math.abs(cl[i] - o[i]);
                if (currBody < prevBody * 0.5)
                    continue;
                if (!prevBull && currBull && o[i] <= cl[i - 1] && cl[i] >= o[i - 1])
                    signal[i] = 1;
                else if (prevBull && !currBull && o[i] >= cl[i - 1] && cl[i] <= o[i - 1])
                    signal[i] = -1;
            }
            return { id, values: { signal } };
        }
        case 'pat_doji': {
            const bodyPct = (params.body_pct as number ?? 5) / 100;
            const o = opens(candles), cl = closes(candles);
            const h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const type: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const range = h[i] - l[i];
                if (range === 0)
                    continue;
                const body = Math.abs(cl[i] - o[i]);
                if (body / range > bodyPct)
                    continue;
                const upperWick = h[i] - Math.max(o[i], cl[i]);
                const lowerWick = Math.min(o[i], cl[i]) - l[i];
                signal[i] = 0;
                if (lowerWick > upperWick * 3)
                    type[i] = 1;
                else if (upperWick > lowerWick * 3)
                    type[i] = 2;
                else if (lowerWick > range * 0.3 && upperWick > range * 0.3)
                    type[i] = 3;
                else
                    type[i] = 4;
            }
            return { id, values: { signal, type } };
        }
        case 'pat_hammer': {
            const shadowRatio = params.shadow_ratio as number ?? 2;
            const o = opens(candles), cl = closes(candles);
            const h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                const bodyTop = Math.max(o[i], cl[i]);
                const bodyBot = Math.min(o[i], cl[i]);
                const body = bodyTop - bodyBot;
                const range = h[i] - l[i];
                if (range === 0 || body === 0)
                    continue;
                const lowerWick = bodyBot - l[i];
                const upperWick = h[i] - bodyTop;
                if (lowerWick >= body * shadowRatio && upperWick <= body * 0.3) {
                    const downtrend = cl[i - 1] < cl[Math.max(0, i - 3)];
                    signal[i] = 1;
                    direction[i] = downtrend ? 1 : -1;
                    if (!downtrend)
                        signal[i] = -1;
                }
                else if (upperWick >= body * shadowRatio && lowerWick <= body * 0.3) {
                    signal[i] = -1;
                    direction[i] = -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_pin_bar': {
            const wickPct = (params.wick_pct as number ?? 66) / 100;
            const o = opens(candles), cl = closes(candles);
            const h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const range = h[i] - l[i];
                if (range === 0)
                    continue;
                const bodyTop = Math.max(o[i], cl[i]);
                const bodyBot = Math.min(o[i], cl[i]);
                const upperWick = h[i] - bodyTop;
                const lowerWick = bodyBot - l[i];
                if (lowerWick / range >= wickPct) {
                    signal[i] = 1;
                    direction[i] = 1;
                }
                else if (upperWick / range >= wickPct) {
                    signal[i] = -1;
                    direction[i] = -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_morning_star': {
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 2; i < n; i++) {
                const body1 = Math.abs(cl[i - 2] - o[i - 2]);
                const body2 = Math.abs(cl[i - 1] - o[i - 1]);
                const body3 = Math.abs(cl[i] - o[i]);
                const range1 = h[i - 2] - l[i - 2];
                if (cl[i - 2] < o[i - 2] &&
                    body2 < body1 * 0.4 &&
                    Math.max(o[i - 1], cl[i - 1]) < cl[i - 2] &&
                    cl[i] > o[i] &&
                    body3 >= body1 * 0.5 &&
                    cl[i] > (o[i - 2] + cl[i - 2]) / 2) {
                    signal[i] = 1;
                    direction[i] = 1;
                }
                else if (cl[i - 2] > o[i - 2] &&
                    body2 < body1 * 0.4 &&
                    Math.min(o[i - 1], cl[i - 1]) > cl[i - 2] &&
                    cl[i] < o[i] &&
                    body3 >= body1 * 0.5 &&
                    cl[i] < (o[i - 2] + cl[i - 2]) / 2) {
                    signal[i] = -1;
                    direction[i] = -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_three_ws': {
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 2; i < n; i++) {
                const b0 = Math.abs(cl[i - 2] - o[i - 2]), b1 = Math.abs(cl[i - 1] - o[i - 1]), b2 = Math.abs(cl[i] - o[i]);
                const minBody = Math.min(b0, b1, b2);
                if (minBody === 0)
                    continue;
                if (cl[i - 2] > o[i - 2] && cl[i - 1] > o[i - 1] && cl[i] > o[i] &&
                    cl[i - 1] > cl[i - 2] && cl[i] > cl[i - 1] &&
                    o[i - 1] > o[i - 2] && o[i - 1] < cl[i - 2] &&
                    o[i] > o[i - 1] && o[i] < cl[i - 1]) {
                    signal[i] = 1;
                    direction[i] = 1;
                }
                else if (cl[i - 2] < o[i - 2] && cl[i - 1] < o[i - 1] && cl[i] < o[i] &&
                    cl[i - 1] < cl[i - 2] && cl[i] < cl[i - 1] &&
                    o[i - 1] < o[i - 2] && o[i - 1] > cl[i - 2] &&
                    o[i] < o[i - 1] && o[i] > cl[i - 1]) {
                    signal[i] = -1;
                    direction[i] = -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_harami': {
            const o = opens(candles), cl = closes(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                const prevHi = Math.max(o[i - 1], cl[i - 1]), prevLo = Math.min(o[i - 1], cl[i - 1]);
                const currHi = Math.max(o[i], cl[i]), currLo = Math.min(o[i], cl[i]);
                if (currHi <= prevHi && currLo >= prevLo && Math.abs(cl[i - 1] - o[i - 1]) > 0) {
                    const bullish = cl[i - 1] < o[i - 1];
                    signal[i] = bullish ? 1 : -1;
                    direction[i] = bullish ? 1 : -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_marubozu': {
            const wickPct = (params.wick_pct as number ?? 5) / 100;
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const range = h[i] - l[i];
                if (range === 0)
                    continue;
                const upperWick = h[i] - Math.max(o[i], cl[i]);
                const lowerWick = Math.min(o[i], cl[i]) - l[i];
                if (upperWick / range <= wickPct && lowerWick / range <= wickPct) {
                    const bull = cl[i] > o[i];
                    signal[i] = bull ? 1 : -1;
                    direction[i] = bull ? 1 : -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_tweezer': {
            const tol = (params.tolerance as number ?? 0.1) / 100;
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                const prevBull = cl[i - 1] > o[i - 1], currBull = cl[i] > o[i];
                if (prevBull && !currBull && Math.abs(h[i] - h[i - 1]) / h[i] <= tol) {
                    signal[i] = -1;
                    direction[i] = -1;
                }
                else if (!prevBull && currBull && Math.abs(l[i] - l[i - 1]) / l[i] <= tol) {
                    signal[i] = 1;
                    direction[i] = 1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_inside_bar': {
            const h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                if (h[i] < h[i - 1] && l[i] > l[i - 1])
                    signal[i] = 0;
            }
            return { id, values: { signal } };
        }
        case 'pat_outside_bar': {
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                if (h[i] > h[i - 1] && l[i] < l[i - 1]) {
                    const bull = cl[i] > o[i];
                    signal[i] = bull ? 1 : -1;
                    direction[i] = bull ? 1 : -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_dark_cloud': {
            const o = opens(candles), cl = closes(candles), h = highs(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                const midPrev = (o[i - 1] + cl[i - 1]) / 2;
                if (cl[i - 1] > o[i - 1] &&
                    o[i] > h[i - 1] &&
                    cl[i] < midPrev &&
                    cl[i] > o[i - 1])
                    signal[i] = -1;
            }
            return { id, values: { signal } };
        }
        case 'pat_piercing': {
            const o = opens(candles), cl = closes(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                const midPrev = (o[i - 1] + cl[i - 1]) / 2;
                if (cl[i - 1] < o[i - 1] &&
                    o[i] < l[i - 1] &&
                    cl[i] > midPrev &&
                    cl[i] < o[i - 1])
                    signal[i] = 1;
            }
            return { id, values: { signal } };
        }
        case 'pat_spinning_top': {
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const range = h[i] - l[i];
                if (range === 0)
                    continue;
                const body = Math.abs(cl[i] - o[i]);
                const bodyPct = body / range;
                const upperW = h[i] - Math.max(o[i], cl[i]);
                const lowerW = Math.min(o[i], cl[i]) - l[i];
                if (bodyPct < 0.3 && upperW > body * 0.5 && lowerW > body * 0.5) {
                    signal[i] = 0;
                }
            }
            return { id, values: { signal } };
        }
        case 'pat_abandoned_baby': {
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 2; i < n; i++) {
                const range2 = h[i - 1] - l[i - 1];
                if (range2 === 0)
                    continue;
                const body2 = Math.abs(cl[i - 1] - o[i - 1]);
                const isDoji = body2 / range2 < 0.05;
                if (!isDoji)
                    continue;
                if (cl[i - 2] < o[i - 2] &&
                    h[i - 1] < l[i - 2] &&
                    l[i] > h[i - 1] &&
                    cl[i] > o[i]) {
                    signal[i] = 1;
                    direction[i] = 1;
                }
                else if (cl[i - 2] > o[i - 2] &&
                    l[i - 1] > h[i - 2] &&
                    h[i] < l[i - 1] &&
                    cl[i] < o[i]) {
                    signal[i] = -1;
                    direction[i] = -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_rising_falling_three': {
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 4; i < n; i++) {
                const body0 = cl[i - 4] - o[i - 4];
                const body4 = cl[i] - o[i];
                const hi0 = h[i - 4], lo0 = l[i - 4];
                if (body0 > 0 && body4 > 0) {
                    const allSmall = [i - 3, i - 2, i - 1].every(j => h[j] < hi0 && l[j] > lo0 && Math.abs(cl[j] - o[j]) < Math.abs(body0) * 0.5);
                    if (allSmall && cl[i] > cl[i - 4]) {
                        signal[i] = 1;
                        direction[i] = 1;
                    }
                }
                if (body0 < 0 && body4 < 0) {
                    const allSmall = [i - 3, i - 2, i - 1].every(j => h[j] < hi0 && l[j] > lo0 && Math.abs(cl[j] - o[j]) < Math.abs(body0) * 0.5);
                    if (allSmall && cl[i] < cl[i - 4]) {
                        signal[i] = -1;
                        direction[i] = -1;
                    }
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_heikin_trend': {
            const minCandles = params.min_candles as number ?? 3;
            const ha = toHeikinAshi(candles);
            const trend: NullableNum[] = new Array(n).fill(null);
            const strength: NullableNum[] = new Array(n).fill(null);
            let streak = 0, streakDir = 0;
            for (let i = 0; i < n; i++) {
                const haBull = ha[i].close > ha[i].open;
                const noLowerWick = haBull && ha[i].open <= ha[i].low + (ha[i].high - ha[i].low) * 0.05;
                const noUpperWick = !haBull && ha[i].open >= ha[i].high - (ha[i].high - ha[i].low) * 0.05;
                const strong = haBull ? noLowerWick : noUpperWick;
                const dir = haBull ? 1 : -1;
                if (dir === streakDir && strong)
                    streak++;
                else {
                    streak = strong ? 1 : 0;
                    streakDir = dir;
                }
                if (streak >= minCandles) {
                    trend[i] = dir;
                    strength[i] = streak;
                }
            }
            return { id, values: { trend, strength } };
        }
        case 'pat_three_line_strike': {
            const o = opens(candles), cl = closes(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 3; i < n; i++) {
                const allBull = [i - 3, i - 2, i - 1].every(j => cl[j] > o[j] && cl[j] > cl[j - 1]);
                const allBear = [i - 3, i - 2, i - 1].every(j => cl[j] < o[j] && cl[j] < cl[j - 1]);
                if (allBull && cl[i] < o[i] && o[i] >= cl[i - 1] && cl[i] <= o[i - 3]) {
                    signal[i] = 1;
                    direction[i] = 1;
                }
                else if (allBear && cl[i] > o[i] && o[i] <= cl[i - 1] && cl[i] >= o[i - 3]) {
                    signal[i] = -1;
                    direction[i] = -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_kicker': {
            const o = opens(candles), cl = closes(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                const prevBull = cl[i - 1] > o[i - 1];
                const currBull = cl[i] > o[i];
                if (!prevBull && currBull && o[i] > o[i - 1] && cl[i] > cl[i - 1]) {
                    signal[i] = 1;
                    direction[i] = 1;
                }
                else if (prevBull && !currBull && o[i] < o[i - 1] && cl[i] < cl[i - 1]) {
                    signal[i] = -1;
                    direction[i] = -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'pat_tasuki_gap': {
            const o = opens(candles), cl = closes(candles);
            const signal: NullableNum[] = new Array(n).fill(null);
            const direction: NullableNum[] = new Array(n).fill(null);
            for (let i = 2; i < n; i++) {
                if (cl[i - 2] > o[i - 2] && cl[i - 1] > o[i - 1] &&
                    o[i - 1] > cl[i - 2] &&
                    cl[i] < o[i] &&
                    o[i] < cl[i - 1] && o[i] > cl[i - 2] &&
                    cl[i] > cl[i - 2]) {
                    signal[i] = 1;
                    direction[i] = 1;
                }
                else if (cl[i - 2] < o[i - 2] && cl[i - 1] < o[i - 1] &&
                    o[i - 1] < cl[i - 2] &&
                    cl[i] > o[i] &&
                    o[i] > cl[i - 1] && o[i] < cl[i - 2] &&
                    cl[i] < cl[i - 2]) {
                    signal[i] = -1;
                    direction[i] = -1;
                }
            }
            return { id, values: { signal, direction } };
        }
        case 'aroon': {
            const period = (params.period as number) ?? 25;
            const h = highs(candles), l = lows(candles);
            const aroon_up: NullableNum[] = new Array(n).fill(null);
            const aroon_down: NullableNum[] = new Array(n).fill(null);
            const aroon_osc: NullableNum[] = new Array(n).fill(null);
            for (let i = period; i < n; i++) {
                let highIdx = i, lowIdx = i;
                for (let j = i - period; j <= i; j++) {
                    if (h[j] > h[highIdx])
                        highIdx = j;
                    if (l[j] < l[lowIdx])
                        lowIdx = j;
                }
                const up = ((period - (i - highIdx)) / period) * 100;
                const down = ((period - (i - lowIdx)) / period) * 100;
                aroon_up[i] = up;
                aroon_down[i] = down;
                aroon_osc[i] = up - down;
            }
            return { id, values: { aroon_up, aroon_down, aroon_osc } };
        }
        case 'linear_reg': {
            const period = (params.period as number) ?? 14;
            const mult = (params.stddev_mult as number) ?? 2;
            const source = (params.source as string) ?? 'close';
            const cl = closes(candles), h = highs(candles), l = lows(candles);
            const series: number[] = source === 'hl2' ? h.map((hi, i) => (hi + l[i]) / 2)
                : source === 'hlc3' ? h.map((hi, i) => (hi + l[i] + cl[i]) / 3)
                    : cl;
            const value: NullableNum[] = new Array(n).fill(null);
            const upper: NullableNum[] = new Array(n).fill(null);
            const lower: NullableNum[] = new Array(n).fill(null);
            const r2: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
                for (let j = 0; j < period; j++) {
                    const x = j;
                    const y = series[i - period + 1 + j];
                    sumX += x;
                    sumY += y;
                    sumXY += x * y;
                    sumX2 += x * x;
                }
                const slope = (period * sumXY - sumX * sumY) / (period * sumX2 - sumX * sumX);
                const intercept = (sumY - slope * sumX) / period;
                const lr = slope * (period - 1) + intercept;
                const meanY = sumY / period;
                let ssRes = 0, ssTot = 0;
                for (let j = 0; j < period; j++) {
                    const y = series[i - period + 1 + j];
                    const fitted = slope * j + intercept;
                    ssRes += (y - fitted) * (y - fitted);
                    ssTot += (y - meanY) * (y - meanY);
                }
                const stddev = Math.sqrt(ssRes / period);
                value[i] = lr;
                upper[i] = lr + mult * stddev;
                lower[i] = lr - mult * stddev;
                r2[i] = ssTot === 0 ? null : 1 - ssRes / ssTot;
            }
            return { id, values: { value, upper, lower, r2 } };
        }
        case 'pivot_points': {
            const type = String(params.type ?? 'classic').trim().toLowerCase();
            const levels = periodLevels(candles, 'D', ctx);
            const base = levels.prev;
            const pp: NullableNum[] = new Array(n).fill(null);
            const r1: NullableNum[] = new Array(n).fill(null);
            const r2: NullableNum[] = new Array(n).fill(null);
            const r3: NullableNum[] = new Array(n).fill(null);
            const s1: NullableNum[] = new Array(n).fill(null);
            const s2: NullableNum[] = new Array(n).fill(null);
            const s3: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const b = base[i];
                if (b === null)
                    continue;
                const ph = b.high, pl = b.low, pc = b.close, po = b.open;
                const range = ph - pl;
                if (type === 'fibonacci') {
                    const p = (ph + pl + pc) / 3;
                    pp[i] = p;
                    r1[i] = p + 0.382 * range;
                    r2[i] = p + 0.618 * range;
                    r3[i] = p + range;
                    s1[i] = p - 0.382 * range;
                    s2[i] = p - 0.618 * range;
                    s3[i] = p - range;
                }
                else if (type === 'camarilla') {
                    pp[i] = (ph + pl + pc) / 3;
                    r1[i] = pc + range * 1.1 / 12;
                    r2[i] = pc + range * 1.1 / 6;
                    r3[i] = pc + range * 1.1 / 4;
                    s1[i] = pc - range * 1.1 / 12;
                    s2[i] = pc - range * 1.1 / 6;
                    s3[i] = pc - range * 1.1 / 4;
                }
                else if (type === 'demark') {
                    const x = pc < po ? ph + 2 * pl + pc : pc > po ? 2 * ph + pl + pc : ph + pl + 2 * pc;
                    pp[i] = x / 4;
                    r1[i] = x / 2 - pl;
                    s1[i] = x / 2 - ph;
                }
                else {
                    const co = levels.curOpen[i] ?? pc;
                    const p = type === 'woodie' ? (ph + pl + 2 * co) / 4 : (ph + pl + pc) / 3;
                    pp[i] = p;
                    r1[i] = 2 * p - pl;
                    s1[i] = 2 * p - ph;
                    r2[i] = p + (ph - pl);
                    s2[i] = p - (ph - pl);
                    r3[i] = ph + 2 * (p - pl);
                    s3[i] = pl - 2 * (ph - p);
                }
            }
            return { id, values: { pp, r1, r2, r3, s1, s2, s3 } };
        }
        case 'awesome_osc': {
            const fast = (params.fast as number) ?? 5;
            const slow = (params.slow as number) ?? 34;
            const h = highs(candles), l = lows(candles);
            const mid = h.map((hi, i) => (hi + l[i]) / 2);
            const fastSma = smaManual(mid, fast);
            const slowSma = smaManual(mid, slow);
            const ao: NullableNum[] = new Array(n).fill(null);
            for (let i = slow - 1; i < n; i++) {
                const fIdx = i - (fast - 1);
                const sIdx = i - (slow - 1);
                if (fIdx >= 0 && sIdx >= 0) {
                    ao[i] = fastSma[fIdx] - slowSma[sIdx];
                }
            }
            return { id, values: { ao } };
        }
        case 'ppo': {
            const fast = (params.fast as number) ?? 12;
            const slow = (params.slow as number) ?? 26;
            const sigP = (params.signal as number) ?? 9;
            const cl = closes(candles);
            const fastE = emaManual(cl, fast);
            const slowE = emaManual(cl, slow);
            const ppoLine: NullableNum[] = new Array(n).fill(null);
            const offsetFast = fast - 1;
            const offsetSlow = slow - 1;
            for (let i = 0; i < n; i++) {
                const fIdx = i - offsetFast;
                const sIdx = i - offsetSlow;
                if (fIdx >= 0 && sIdx >= 0 && slowE[sIdx] !== 0) {
                    ppoLine[i] = ((fastE[fIdx] - slowE[sIdx]) / slowE[sIdx]) * 100;
                }
            }
            const ppoNumeric: number[] = ppoLine.filter(v => v !== null) as number[];
            const sigArr = emaManual(ppoNumeric, sigP);
            const signal: NullableNum[] = new Array(n).fill(null);
            const histogram: NullableNum[] = new Array(n).fill(null);
            let firstPpoIdx = ppoLine.findIndex(v => v !== null);
            if (firstPpoIdx === -1)
                firstPpoIdx = n;
            for (let k = 0; k < sigArr.length; k++) {
                const i = firstPpoIdx + (sigP - 1) + k;
                if (i < n) {
                    signal[i] = sigArr[k];
                    if (ppoLine[i] !== null)
                        histogram[i] = (ppoLine[i] as number) - sigArr[k];
                }
            }
            return { id, values: { ppo: ppoLine, signal, histogram } };
        }
        case 'cmo': {
            const period = (params.period as number) ?? 14;
            const cl = closes(candles);
            const cmo: NullableNum[] = new Array(n).fill(null);
            for (let i = period; i < n; i++) {
                let sumUp = 0, sumDown = 0;
                for (let j = i - period + 1; j <= i; j++) {
                    const diff = cl[j] - cl[j - 1];
                    if (diff > 0)
                        sumUp += diff;
                    else
                        sumDown += -diff;
                }
                const denom = sumUp + sumDown;
                cmo[i] = denom === 0 ? 0 : ((sumUp - sumDown) / denom) * 100;
            }
            return { id, values: { cmo } };
        }
        case 'ultimate_osc': {
            const p1 = (params.period1 as number) ?? 7;
            const p2 = (params.period2 as number) ?? 14;
            const p3 = (params.period3 as number) ?? 28;
            const h = highs(candles), l = lows(candles), cl = closes(candles);
            const bp: number[] = new Array(n).fill(0);
            const tr: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                const trueLow = Math.min(l[i], cl[i - 1]);
                bp[i] = cl[i] - trueLow;
                tr[i] = Math.max(h[i], cl[i - 1]) - trueLow;
            }
            const uo: NullableNum[] = new Array(n).fill(null);
            const startIdx = Math.max(p1, p2, p3);
            for (let i = startIdx; i < n; i++) {
                const sumBp1 = bp.slice(i - p1 + 1, i + 1).reduce((a, b) => a + b, 0);
                const sumTr1 = tr.slice(i - p1 + 1, i + 1).reduce((a, b) => a + b, 0);
                const sumBp2 = bp.slice(i - p2 + 1, i + 1).reduce((a, b) => a + b, 0);
                const sumTr2 = tr.slice(i - p2 + 1, i + 1).reduce((a, b) => a + b, 0);
                const sumBp3 = bp.slice(i - p3 + 1, i + 1).reduce((a, b) => a + b, 0);
                const sumTr3 = tr.slice(i - p3 + 1, i + 1).reduce((a, b) => a + b, 0);
                const a1 = sumTr1 === 0 ? 0 : sumBp1 / sumTr1;
                const a2 = sumTr2 === 0 ? 0 : sumBp2 / sumTr2;
                const a3 = sumTr3 === 0 ? 0 : sumBp3 / sumTr3;
                uo[i] = (100 * (4 * a1 + 2 * a2 + a3)) / 7;
            }
            return { id, values: { uo } };
        }
        case 'pvt': {
            const cl = closes(candles), v = volumes(candles);
            const pvt: NullableNum[] = new Array(n).fill(null);
            let cumulative = 0;
            for (let i = 1; i < n; i++) {
                if (cl[i - 1] === 0) {
                    pvt[i] = cumulative;
                    continue;
                }
                cumulative += ((cl[i] - cl[i - 1]) / cl[i - 1]) * v[i];
                pvt[i] = cumulative;
            }
            return { id, values: { pvt } };
        }
        case 'eom': {
            const period = (params.period as number) ?? 14;
            const h = highs(candles), l = lows(candles), v = volumes(candles);
            const raw: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                const distance = ((h[i] + l[i]) / 2) - ((h[i - 1] + l[i - 1]) / 2);
                const boxRatio = v[i] === 0 ? 0 : (v[i] / 100000000) / (h[i] - l[i] || 1e-9);
                raw[i] = boxRatio === 0 ? 0 : distance / boxRatio;
            }
            const eom: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                const sum = raw.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
                eom[i] = sum / period;
            }
            return { id, values: { eom } };
        }
        case 'prev_hl': {
            const base = previousPeriodOHLC(candles, params.period ?? 'D', ctx);
            const prev_high: NullableNum[] = new Array(n).fill(null);
            const prev_low: NullableNum[] = new Array(n).fill(null);
            const prev_open: NullableNum[] = new Array(n).fill(null);
            const prev_close: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const b = base[i];
                if (b === null)
                    continue;
                prev_high[i] = b.high;
                prev_low[i] = b.low;
                prev_open[i] = b.open;
                prev_close[i] = b.close;
            }
            return { id, values: { prev_high, prev_low, prev_open, prev_close } };
        }
        case 'round_numbers': {
            const inc = (params.increment as number) ?? 1;
            const cl = closes(candles);
            const levels: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const price = cl[i];
                const log10 = Math.floor(Math.log10(price));
                const step = Math.pow(10, log10) * (inc / 100) * 100;
                levels[i] = Math.round(price / step) * step;
            }
            return { id, values: { levels } };
        }
        case 'alligator': {
            const jawP = (params.jaw_period as number) ?? 13;
            const teethP = (params.teeth_period as number) ?? 8;
            const lipsP = (params.lips_period as number) ?? 5;
            const h = highs(candles), l = lows(candles);
            const median = h.map((hi, i) => (hi + l[i]) / 2);
            return {
                id,
                values: {
                    jaw: padLeft(smmaManual(median, jawP), n),
                    teeth: padLeft(smmaManual(median, teethP), n),
                    lips: padLeft(smmaManual(median, lipsP), n),
                },
            };
        }
        case 'fractal_chaos': {
            const period = (params.period as number) ?? 14;
            const h = highs(candles), l = lows(candles);
            const upper: NullableNum[] = new Array(n).fill(null);
            const lower: NullableNum[] = new Array(n).fill(null);
            let lastUp = -1, lastDn = -1;
            for (let i = 0; i < n; i++) {
                const j = i - 2;
                if (j >= 2) {
                    if (h[j] > h[j - 1] && h[j] > h[j - 2] && h[j] > h[j + 1] && h[j] > h[j + 2])
                        lastUp = j;
                    if (l[j] < l[j - 1] && l[j] < l[j - 2] && l[j] < l[j + 1] && l[j] < l[j + 2])
                        lastDn = j;
                }
                if (i < period - 1)
                    continue;
                const from = i - period + 1;
                let hi = -Infinity, lo = Infinity;
                for (let m = from; m <= i; m++) {
                    if (h[m] > hi)
                        hi = h[m];
                    if (l[m] < lo)
                        lo = l[m];
                }
                upper[i] = lastUp >= from ? h[lastUp] : hi;
                lower[i] = lastDn >= from ? l[lastDn] : lo;
            }
            return { id, values: { upper, lower } };
        }
        case 'tsi': {
            const longP = (params.long as number) ?? 25;
            const shortP = (params.short as number) ?? 13;
            const sigP = (params.signal as number) ?? 7;
            const cl = closes(candles);
            const pc: number[] = [];
            const apc: number[] = [];
            for (let i = 1; i < n; i++) {
                const d = cl[i] - cl[i - 1];
                pc.push(d);
                apc.push(Math.abs(d));
            }
            const ema1Pc = emaManual(pc, longP);
            const ema1Apc = emaManual(apc, longP);
            const ema2Pc = emaManual(ema1Pc, shortP);
            const ema2Apc = emaManual(ema1Apc, shortP);
            const tsiVals: number[] = ema2Pc.map((v, i) => ema2Apc[i] === 0 ? 0 : 100 * v / ema2Apc[i]);
            const sigVals = emaManual(tsiVals, sigP);
            return {
                id,
                values: {
                    tsi: padLeft(tsiVals, n),
                    signal: padLeft(sigVals, n),
                },
            };
        }
        case 'dpo': {
            const period = (params.period as number) ?? 20;
            const shift = Math.floor(period / 2) + 1;
            const cl = closes(candles);
            const sma = smaManual(cl, period);
            const dpo: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                const smaIdx = i - (period - 1);
                const closeIdx = i - shift;
                if (closeIdx >= 0) {
                    dpo[i] = cl[closeIdx] - sma[smaIdx];
                }
            }
            return { id, values: { dpo } };
        }
        case 'rvi': {
            const period = (params.period as number) ?? 10;
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const num: number[] = new Array(n);
            const den: number[] = new Array(n);
            for (let i = 0; i < n; i++) {
                num[i] = cl[i] - o[i];
                den[i] = h[i] - l[i];
            }
            const numSma = smaManual(num, period);
            const denSma = smaManual(den, period);
            const rviVals: number[] = numSma.map((v, i) => denSma[i] === 0 ? 0 : v / denSma[i]);
            const sigVals = smaManual(rviVals, 4);
            return {
                id,
                values: {
                    rvi: padLeft(rviVals, n),
                    signal: padLeft(sigVals, n),
                },
            };
        }
        case 'fisher': {
            const period = (params.period as number) ?? 9;
            const h = highs(candles), l = lows(candles);
            const fisher: NullableNum[] = new Array(n).fill(null);
            const trigger: NullableNum[] = new Array(n).fill(null);
            let prevValue = 0;
            let prevFisher = 0;
            for (let i = period - 1; i < n; i++) {
                let hi = -Infinity, lo = Infinity;
                for (let j = i - period + 1; j <= i; j++) {
                    if (h[j] > hi)
                        hi = h[j];
                    if (l[j] < lo)
                        lo = l[j];
                }
                const mid = (h[i] + l[i]) / 2;
                const range = hi - lo;
                let value = range === 0
                    ? 0
                    : 0.66 * ((mid - lo) / range - 0.5) + 0.67 * prevValue;
                value = Math.max(-0.999, Math.min(0.999, value));
                const f = 0.5 * Math.log((1 + value) / (1 - value)) + 0.5 * prevFisher;
                fisher[i] = f;
                trigger[i] = prevFisher;
                prevValue = value;
                prevFisher = f;
            }
            return { id, values: { fisher, trigger } };
        }
        case 'bulls_bears': {
            const period = (params.period as number) ?? 13;
            const cl = closes(candles), h = highs(candles), l = lows(candles);
            const ema = emaManual(cl, period);
            const bull: NullableNum[] = new Array(n).fill(null);
            const bear: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                const k = i - (period - 1);
                bull[i] = h[i] - ema[k];
                bear[i] = l[i] - ema[k];
            }
            return { id, values: { bull, bear } };
        }
        case 'elder_ray': {
            const period = (params.period as number) ?? 13;
            const cl = closes(candles), h = highs(candles), l = lows(candles);
            const ema = emaManual(cl, period);
            const bull_power: NullableNum[] = new Array(n).fill(null);
            const bear_power: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                const k = i - (period - 1);
                bull_power[i] = h[i] - ema[k];
                bear_power[i] = l[i] - ema[k];
            }
            return { id, values: { bull_power, bear_power } };
        }
        case 'balance_power': {
            const smooth = (params.smooth as number) ?? 1;
            const o = opens(candles), cl = closes(candles), h = highs(candles), l = lows(candles);
            const raw: number[] = new Array(n);
            for (let i = 0; i < n; i++) {
                const range = h[i] - l[i];
                raw[i] = range === 0 ? 0 : (cl[i] - o[i]) / range;
            }
            if (smooth <= 1) {
                return { id, values: { bop: raw as NullableNum[] } };
            }
            return { id, values: { bop: padLeft(smaManual(raw, smooth), n) } };
        }
        case 'heikin_ashi_osc': {
            const smooth = (params.smooth as number) ?? 1;
            const ha = toHeikinAshi(candles);
            const raw: number[] = ha.map(c => c.close - c.open);
            if (smooth <= 1) {
                return { id, values: { ha_momentum: raw as NullableNum[] } };
            }
            return { id, values: { ha_momentum: padLeft(smaManual(raw, smooth), n) } };
        }
        case 'vix_proxy': {
            const period = (params.period as number) ?? 21;
            const cl = closes(candles);
            const lnRet: number[] = new Array(Math.max(0, n - 1)).fill(0);
            for (let i = 1; i < n; i++) {
                if (cl[i - 1] > 0 && cl[i] > 0)
                    lnRet[i - 1] = Math.log(cl[i] / cl[i - 1]);
            }
            const vix_proxy: NullableNum[] = new Array(n).fill(null);
            const annualFactor = Math.sqrt(365);
            for (let i = period; i < n; i++) {
                const win = lnRet.slice(i - period, i);
                const m = win.reduce((a, b) => a + b, 0) / period;
                const v = win.reduce((a, b) => a + (b - m) ** 2, 0) / period;
                vix_proxy[i] = Math.sqrt(v) * annualFactor * 100;
            }
            return { id, values: { vix_proxy } };
        }
        case 'chaikin_vol': {
            const period = (params.period as number) ?? 10;
            const rocP = (params.roc as number) ?? 10;
            const h = highs(candles), l = lows(candles);
            const hl = h.map((hi, i) => hi - l[i]);
            const ema = emaManual(hl, period);
            const cv: NullableNum[] = new Array(n).fill(null);
            for (let i = rocP; i < ema.length; i++) {
                const originalIdx = (period - 1) + i;
                if (originalIdx < n && ema[i - rocP] !== 0) {
                    cv[originalIdx] = ((ema[i] - ema[i - rocP]) / ema[i - rocP]) * 100;
                }
            }
            return { id, values: { cv } };
        }
        case 'ulcer_index': {
            const period = (params.period as number) ?? 14;
            const cl = closes(candles);
            const drawdownPct: number[] = new Array(n).fill(0);
            for (let i = 0; i < n; i++) {
                let maxClose = -Infinity;
                const start = Math.max(0, i - period + 1);
                for (let j = start; j <= i; j++) {
                    if (cl[j] > maxClose)
                        maxClose = cl[j];
                }
                drawdownPct[i] = maxClose === 0 ? 0 : ((cl[i] - maxClose) / maxClose) * 100;
            }
            const ui: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                let sumSq = 0;
                for (let j = i - period + 1; j <= i; j++) {
                    sumSq += drawdownPct[j] * drawdownPct[j];
                }
                ui[i] = Math.sqrt(sumSq / period);
            }
            return { id, values: { ui } };
        }
        case 'mass_index': {
            const fast = (params.fast as number) ?? 9;
            const slow = (params.slow as number) ?? 25;
            const h = highs(candles), l = lows(candles);
            const hl = h.map((hi, i) => hi - l[i]);
            const ema1 = emaManual(hl, fast);
            const ema2 = emaManual(ema1, fast);
            const ratio: number[] = [];
            for (let k = 0; k < ema2.length; k++) {
                const e1 = ema1[k + (fast - 1)];
                const e2 = ema2[k];
                ratio.push(e2 === 0 ? 0 : e1 / e2);
            }
            const mi: NullableNum[] = new Array(n).fill(null);
            for (let k = slow - 1; k < ratio.length; k++) {
                let sum = 0;
                for (let j = k - slow + 1; j <= k; j++)
                    sum += ratio[j];
                const originalIdx = (2 * fast - 2) + k;
                if (originalIdx < n)
                    mi[originalIdx] = sum;
            }
            return { id, values: { mi } };
        }
        case 'rvi_vol': {
            const period = (params.period as number) ?? 14;
            const smooth = (params.smooth as number) ?? 14;
            const cl = closes(candles);
            const sd: number[] = new Array(n).fill(0);
            for (let i = period - 1; i < n; i++) {
                const win = cl.slice(i - period + 1, i + 1);
                const m = win.reduce((a, b) => a + b, 0) / period;
                sd[i] = Math.sqrt(win.reduce((a, b) => a + (b - m) ** 2, 0) / period);
            }
            const upSeries: number[] = new Array(n).fill(0);
            const downSeries: number[] = new Array(n).fill(0);
            for (let i = period; i < n; i++) {
                if (cl[i] > cl[i - 1])
                    upSeries[i] = sd[i];
                else if (cl[i] < cl[i - 1])
                    downSeries[i] = sd[i];
            }
            const validStart = period;
            const upRel = upSeries.slice(validStart);
            const downRel = downSeries.slice(validStart);
            const upEma = emaManual(upRel, smooth);
            const downEma = emaManual(downRel, smooth);
            const rvi: NullableNum[] = new Array(n).fill(null);
            for (let k = 0; k < upEma.length; k++) {
                const sum = upEma[k] + downEma[k];
                const originalIdx = validStart + (smooth - 1) + k;
                if (originalIdx < n) {
                    rvi[originalIdx] = sum === 0 ? 50 : 100 * upEma[k] / sum;
                }
            }
            return { id, values: { rvi } };
        }
        case 'garman_klass': {
            const period = (params.period as number) ?? 21;
            const o = opens(candles), h = highs(candles), l = lows(candles), cl = closes(candles);
            const comp: number[] = new Array(n).fill(0);
            const k2 = 2 * Math.log(2) - 1;
            for (let i = 0; i < n; i++) {
                if (h[i] > 0 && l[i] > 0 && o[i] > 0 && cl[i] > 0) {
                    const lnHL = Math.log(h[i] / l[i]);
                    const lnCO = Math.log(cl[i] / o[i]);
                    comp[i] = 0.5 * lnHL * lnHL - k2 * lnCO * lnCO;
                }
            }
            const gk: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                const sum = comp.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
                gk[i] = Math.sqrt(Math.max(0, sum / period)) * Math.sqrt(365) * 100;
            }
            return { id, values: { gk } };
        }
        case 'yang_zhang': {
            const period = (params.period as number) ?? 21;
            const o = opens(candles), h = highs(candles), l = lows(candles), cl = closes(candles);
            const yz: NullableNum[] = new Array(n).fill(null);
            if (period < 2)
                return { id, values: { yz } };
            const ho: number[] = new Array(n).fill(0);
            const lo: number[] = new Array(n).fill(0);
            const co: number[] = new Array(n).fill(0);
            const oc1: number[] = new Array(n).fill(0);
            for (let i = 0; i < n; i++) {
                if (h[i] > 0 && l[i] > 0 && o[i] > 0 && cl[i] > 0) {
                    ho[i] = Math.log(h[i] / o[i]);
                    lo[i] = Math.log(l[i] / o[i]);
                    co[i] = Math.log(cl[i] / o[i]);
                    if (i > 0 && cl[i - 1] > 0)
                        oc1[i] = Math.log(o[i] / cl[i - 1]);
                }
            }
            const k = 0.34 / (1.34 + (period + 1) / (period - 1));
            for (let i = period; i < n; i++) {
                const start = i - period + 1;
                const ocWin = oc1.slice(start, i + 1);
                const ocMean = ocWin.reduce((a, b) => a + b, 0) / period;
                const sigmaO2 = ocWin.reduce((a, b) => a + (b - ocMean) ** 2, 0) / (period - 1);
                const coWin = co.slice(start, i + 1);
                const coMean = coWin.reduce((a, b) => a + b, 0) / period;
                const sigmaOC2 = coWin.reduce((a, b) => a + (b - coMean) ** 2, 0) / (period - 1);
                let sigmaRS2 = 0;
                for (let j = start; j <= i; j++) {
                    sigmaRS2 += ho[j] * (ho[j] - co[j]) + lo[j] * (lo[j] - co[j]);
                }
                sigmaRS2 /= period;
                const v = sigmaO2 + k * sigmaOC2 + (1 - k) * sigmaRS2;
                yz[i] = Math.sqrt(Math.max(0, v)) * Math.sqrt(365) * 100;
            }
            return { id, values: { yz } };
        }
        case 'volatility_regime': {
            const atrP = (params.period as number) ?? 14;
            const lookback = (params.lookback as number) ?? 100;
            const h = highs(candles), l = lows(candles), cl = closes(candles);
            const tr: number[] = new Array(n).fill(0);
            tr[0] = h[0] - l[0];
            for (let i = 1; i < n; i++) {
                tr[i] = Math.max(h[i] - l[i], Math.abs(h[i] - cl[i - 1]), Math.abs(l[i] - cl[i - 1]));
            }
            const atrSeries: number[] = new Array(n).fill(0);
            if (n >= atrP) {
                let prevAtr = tr.slice(0, atrP).reduce((a, b) => a + b, 0) / atrP;
                atrSeries[atrP - 1] = prevAtr;
                for (let i = atrP; i < n; i++) {
                    prevAtr = (prevAtr * (atrP - 1) + tr[i]) / atrP;
                    atrSeries[i] = prevAtr;
                }
            }
            const regime: NullableNum[] = new Array(n).fill(null);
            const percentile: NullableNum[] = new Array(n).fill(null);
            for (let i = atrP + lookback - 1; i < n; i++) {
                const win = atrSeries.slice(i - lookback + 1, i + 1);
                const cur = atrSeries[i];
                const rank = (win.filter(v => v <= cur).length / lookback) * 100;
                percentile[i] = rank;
                regime[i] = rank < 33 ? 0 : rank < 67 ? 1 : 2;
            }
            return { id, values: { regime, percentile } };
        }
        case 'hv_ratio': {
            const period = (params.period as number) ?? 21;
            const cl = closes(candles);
            const hvSeries: number[] = new Array(n).fill(0);
            for (let i = period; i < n; i++) {
                const ret: number[] = [];
                for (let j = i - period + 1; j <= i; j++) {
                    if (cl[j - 1] > 0 && cl[j] > 0)
                        ret.push(Math.log(cl[j] / cl[j - 1]));
                }
                if (ret.length === 0)
                    continue;
                const m = ret.reduce((a, b) => a + b, 0) / ret.length;
                const v = ret.reduce((a, b) => a + (b - m) ** 2, 0) / ret.length;
                hvSeries[i] = Math.sqrt(v) * Math.sqrt(365) * 100;
            }
            const hv: NullableNum[] = new Array(n).fill(null);
            const p10: NullableNum[] = new Array(n).fill(null);
            const p25: NullableNum[] = new Array(n).fill(null);
            const p50: NullableNum[] = new Array(n).fill(null);
            const p75: NullableNum[] = new Array(n).fill(null);
            const p90: NullableNum[] = new Array(n).fill(null);
            for (let i = period; i < n; i++) {
                hv[i] = hvSeries[i];
                if (i >= period * 2) {
                    const win = hvSeries.slice(period, i + 1).filter(v => v > 0).sort((a, b) => a - b);
                    if (win.length > 0) {
                        const pct = (q: number) => win[Math.min(win.length - 1, Math.floor(q * win.length))];
                        p10[i] = pct(0.10);
                        p25[i] = pct(0.25);
                        p50[i] = pct(0.50);
                        p75[i] = pct(0.75);
                        p90[i] = pct(0.90);
                    }
                }
            }
            return { id, values: { hv, p10, p25, p50, p75, p90 } };
        }
        case 'pkr': {
            const period = (params.period as number) ?? 21;
            const h = highs(candles), l = lows(candles);
            const comp: number[] = new Array(n).fill(0);
            const factor = 1 / (4 * Math.log(2));
            for (let i = 0; i < n; i++) {
                if (h[i] > 0 && l[i] > 0) {
                    const lnHL = Math.log(h[i] / l[i]);
                    comp[i] = factor * lnHL * lnHL;
                }
            }
            const pkr: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                const sum = comp.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
                pkr[i] = Math.sqrt(Math.max(0, sum / period)) * Math.sqrt(365) * 100;
            }
            return { id, values: { pkr } };
        }
        case 'vol_stop': {
            const period = (params.period as number) ?? 14;
            const mult = (params.multiplier as number) ?? 2;
            const h = highs(candles), l = lows(candles), cl = closes(candles);
            const tr: number[] = new Array(n).fill(0);
            tr[0] = h[0] - l[0];
            for (let i = 1; i < n; i++) {
                tr[i] = Math.max(h[i] - l[i], Math.abs(h[i] - cl[i - 1]), Math.abs(l[i] - cl[i - 1]));
            }
            const atrSeries: number[] = new Array(n).fill(0);
            if (n >= period) {
                let prevAtr = tr.slice(0, period).reduce((a, b) => a + b, 0) / period;
                atrSeries[period - 1] = prevAtr;
                for (let i = period; i < n; i++) {
                    prevAtr = (prevAtr * (period - 1) + tr[i]) / period;
                    atrSeries[i] = prevAtr;
                }
            }
            const long_stop: NullableNum[] = new Array(n).fill(null);
            const short_stop: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                long_stop[i] = h[i] - mult * atrSeries[i];
                short_stop[i] = l[i] + mult * atrSeries[i];
            }
            return { id, values: { long_stop, short_stop } };
        }
        case 'nvi': {
            const cl = closes(candles), v = volumes(candles);
            const nvi: NullableNum[] = new Array(n).fill(null);
            let cur = 1000;
            nvi[0] = cur;
            for (let i = 1; i < n; i++) {
                if (v[i] < v[i - 1] && cl[i - 1] > 0) {
                    cur = cur * (1 + (cl[i] - cl[i - 1]) / cl[i - 1]);
                }
                nvi[i] = cur;
            }
            return { id, values: { nvi } };
        }
        case 'pvi': {
            const cl = closes(candles), v = volumes(candles);
            const pvi: NullableNum[] = new Array(n).fill(null);
            let cur = 1000;
            pvi[0] = cur;
            for (let i = 1; i < n; i++) {
                if (v[i] > v[i - 1] && cl[i - 1] > 0) {
                    cur = cur * (1 + (cl[i] - cl[i - 1]) / cl[i - 1]);
                }
                pvi[i] = cur;
            }
            return { id, values: { pvi } };
        }
        case 'tpv': {
            const period = (params.period as number) ?? 14;
            const h = highs(candles), l = lows(candles), cl = closes(candles), v = volumes(candles);
            const tpv: number[] = new Array(n);
            for (let i = 0; i < n; i++) {
                const tp = (h[i] + l[i] + cl[i]) / 3;
                tpv[i] = tp * v[i];
            }
            return { id, values: { tpv: padLeft(smaManual(tpv, period), n) } };
        }
        case 'wad': {
            const cl = closes(candles), h = highs(candles), l = lows(candles);
            const wad: NullableNum[] = new Array(n).fill(null);
            let cum = 0;
            wad[0] = 0;
            for (let i = 1; i < n; i++) {
                let ad = 0;
                if (cl[i] > cl[i - 1])
                    ad = cl[i] - Math.min(l[i], cl[i - 1]);
                else if (cl[i] < cl[i - 1])
                    ad = cl[i] - Math.max(h[i], cl[i - 1]);
                cum += ad;
                wad[i] = cum;
            }
            return { id, values: { wad } };
        }
        case 'volume_rsi': {
            const period = (params.period as number) ?? 14;
            const v = volumes(candles);
            const gains: number[] = new Array(n).fill(0);
            const losses: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                const diff = v[i] - v[i - 1];
                if (diff > 0)
                    gains[i] = diff;
                if (diff < 0)
                    losses[i] = -diff;
            }
            const vrsi: NullableNum[] = new Array(n).fill(null);
            if (n > period) {
                let avgG = gains.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
                let avgL = losses.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
                vrsi[period] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
                for (let i = period + 1; i < n; i++) {
                    avgG = (avgG * (period - 1) + gains[i]) / period;
                    avgL = (avgL * (period - 1) + losses[i]) / period;
                    vrsi[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
                }
            }
            return { id, values: { vrsi } };
        }
        case 'vzo': {
            const period = (params.period as number) ?? 14;
            const cl = closes(candles), v = volumes(candles);
            const signedVol: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                signedVol[i] = cl[i] > cl[i - 1] ? v[i]
                    : cl[i] < cl[i - 1] ? -v[i]
                        : 0;
            }
            const emaSV = emaManual(signedVol, period);
            const emaV = emaManual(v, period);
            const vzoVals: number[] = emaSV.map((s, i) => emaV[i] === 0 ? 0 : 100 * s / emaV[i]);
            return { id, values: { vzo: padLeft(vzoVals, n) } };
        }
        case 'klinger': {
            const fastP = (params.fast as number) ?? 34;
            const slowP = (params.slow as number) ?? 55;
            const sigP = (params.signal as number) ?? 13;
            const h = highs(candles), l = lows(candles), cl = closes(candles), v = volumes(candles);
            const tp = h.map((hi, i) => (hi + l[i] + cl[i]) / 3);
            const dm = h.map((hi, i) => hi - l[i]);
            let prevSign = 0;
            let cm = 0;
            const vf: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                const trend = tp[i] > tp[i - 1] ? 1 : tp[i] < tp[i - 1] ? -1 : prevSign;
                cm = trend === prevSign ? cm + dm[i] : dm[i - 1] + dm[i];
                const ratio = cm === 0 ? 0 : Math.abs(2 * (dm[i] / cm) - 1);
                vf[i] = v[i] * trend * ratio * 100;
                prevSign = trend;
            }
            const fastEma = emaManual(vf, fastP);
            const slowEma = emaManual(vf, slowP);
            const kvoVals: number[] = [];
            const offsetFast = fastP - 1;
            const offsetSlow = slowP - 1;
            const offsetDiff = offsetSlow - offsetFast;
            for (let k = 0; k < slowEma.length; k++) {
                kvoVals.push(fastEma[k + offsetDiff] - slowEma[k]);
            }
            const sigVals = emaManual(kvoVals, sigP);
            return {
                id,
                values: {
                    kvo: padLeft(kvoVals, n),
                    signal: padLeft(sigVals, n),
                },
            };
        }
        case 'schaff': {
            const fastP = (params.fast as number) ?? 23;
            const slowP = (params.slow as number) ?? 50;
            const cycleP = (params.cycle as number) ?? 10;
            const cl = closes(candles);
            const fastE = emaManual(cl, fastP);
            const slowE = emaManual(cl, slowP);
            const macdVals: number[] = [];
            const offsetFast = fastP - 1;
            const offsetSlow = slowP - 1;
            const offsetDiff = offsetSlow - offsetFast;
            for (let k = 0; k < slowE.length; k++) {
                macdVals.push(fastE[k + offsetDiff] - slowE[k]);
            }
            if (macdVals.length === 0)
                return { id, values: { stc: new Array(n).fill(null) } };
            function rollingStoch(arr: number[], period: number): number[] {
                const out: number[] = new Array(arr.length).fill(0);
                for (let i = period - 1; i < arr.length; i++) {
                    let lo = Infinity, hi = -Infinity;
                    for (let j = i - period + 1; j <= i; j++) {
                        if (arr[j] < lo)
                            lo = arr[j];
                        if (arr[j] > hi)
                            hi = arr[j];
                    }
                    const range = hi - lo;
                    out[i] = range === 0 ? 50 : ((arr[i] - lo) / range) * 100;
                }
                return out;
            }
            const stc1Raw = rollingStoch(macdVals, cycleP);
            const stc1: number[] = new Array(stc1Raw.length).fill(0);
            stc1[0] = stc1Raw[0];
            for (let i = 1; i < stc1Raw.length; i++) {
                stc1[i] = stc1[i - 1] + 0.5 * (stc1Raw[i] - stc1[i - 1]);
            }
            const stc2Raw = rollingStoch(stc1, cycleP);
            const stc2: number[] = new Array(stc2Raw.length).fill(0);
            stc2[0] = stc2Raw[0];
            for (let i = 1; i < stc2Raw.length; i++) {
                stc2[i] = stc2[i - 1] + 0.5 * (stc2Raw[i] - stc2[i - 1]);
            }
            return { id, values: { stc: padLeft(stc2, n) } };
        }
        case 'squeeze_mom': {
            const length = (params.length as number) ?? 20;
            const bbMult = (params.bb_mult as number) ?? 2;
            const kcMult = (params.kc_mult as number) ?? 1.5;
            const h = highs(candles), l = lows(candles), cl = closes(candles);
            const sma = smaManual(cl, length);
            const sd = stdDevManual(cl, length);
            const ema = emaManual(cl, length);
            const tr: number[] = new Array(n).fill(0);
            tr[0] = h[0] - l[0];
            for (let i = 1; i < n; i++) {
                tr[i] = Math.max(h[i] - l[i], Math.abs(h[i] - cl[i - 1]), Math.abs(l[i] - cl[i - 1]));
            }
            const atrSma = smaManual(tr, length);
            const squeeze: NullableNum[] = new Array(n).fill(null);
            const histogram: NullableNum[] = new Array(n).fill(null);
            for (let i = length - 1; i < n; i++) {
                const k = i - (length - 1);
                const bbU = sma[k] + bbMult * sd[k];
                const bbL = sma[k] - bbMult * sd[k];
                const kcU = ema[k] + kcMult * atrSma[k];
                const kcL = ema[k] - kcMult * atrSma[k];
                squeeze[i] = (bbU < kcU && bbL > kcL) ? 1 : 0;
                let hh = -Infinity, ll = Infinity;
                for (let j = i - length + 1; j <= i; j++) {
                    if (h[j] > hh)
                        hh = h[j];
                    if (l[j] < ll)
                        ll = l[j];
                }
                const avg = ((hh + ll) / 2 + sma[k]) / 2;
                const target = cl[i] - avg;
                let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
                for (let m = 0; m < length; m++) {
                    const x = m;
                    const y = cl[i - length + 1 + m] - avg;
                    sumX += x;
                    sumY += y;
                    sumXY += x * y;
                    sumX2 += x * x;
                }
                const slope = (length * sumXY - sumX * sumY) / (length * sumX2 - sumX * sumX);
                const intercept = (sumY - slope * sumX) / length;
                const lrEnd = slope * (length - 1) + intercept;
                histogram[i] = lrEnd;
                void target;
            }
            return { id, values: { squeeze, histogram } };
        }
        case 'dmi_adx': {
            const adxP = (params.adx_period as number) ?? 14;
            const threshold = (params.threshold as number) ?? 25;
            const h = highs(candles), l = lows(candles), cl = closes(candles);
            const tr: number[] = new Array(n).fill(0);
            const dmP: number[] = new Array(n).fill(0);
            const dmM: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                tr[i] = Math.max(h[i] - l[i], Math.abs(h[i] - cl[i - 1]), Math.abs(l[i] - cl[i - 1]));
                const upMove = h[i] - h[i - 1];
                const dnMove = l[i - 1] - l[i];
                if (upMove > dnMove && upMove > 0)
                    dmP[i] = upMove;
                if (dnMove > upMove && dnMove > 0)
                    dmM[i] = dnMove;
            }
            const filtered_signal: NullableNum[] = new Array(n).fill(null);
            if (n > adxP) {
                let trS = tr.slice(1, adxP + 1).reduce((a, b) => a + b, 0);
                let dmPS = dmP.slice(1, adxP + 1).reduce((a, b) => a + b, 0);
                let dmMS = dmM.slice(1, adxP + 1).reduce((a, b) => a + b, 0);
                const dxArr: number[] = [];
                for (let i = adxP + 1; i < n; i++) {
                    trS = trS - trS / adxP + tr[i];
                    dmPS = dmPS - dmPS / adxP + dmP[i];
                    dmMS = dmMS - dmMS / adxP + dmM[i];
                    const diP = trS === 0 ? 0 : 100 * dmPS / trS;
                    const diM = trS === 0 ? 0 : 100 * dmMS / trS;
                    const sum = diP + diM;
                    const dx = sum === 0 ? 0 : 100 * Math.abs(diP - diM) / sum;
                    dxArr.push(dx);
                    if (dxArr.length >= adxP) {
                        const adx = dxArr.slice(dxArr.length - adxP).reduce((a, b) => a + b, 0) / adxP;
                        filtered_signal[i] = adx > threshold ? 1 : 0;
                    }
                }
            }
            return { id, values: { filtered_signal } };
        }
        case 'didi_index': {
            const sP = (params.short as number) ?? 3;
            const mP = (params.medium as number) ?? 8;
            const lP = (params.long as number) ?? 20;
            const cl = closes(candles);
            const sSma = smaManual(cl, sP);
            const mSma = smaManual(cl, mP);
            const lSma = smaManual(cl, lP);
            const short_ratio: NullableNum[] = new Array(n).fill(null);
            const long_ratio: NullableNum[] = new Array(n).fill(null);
            const startIdx = lP - 1;
            for (let i = startIdx; i < n; i++) {
                const sIdx = i - (sP - 1);
                const mIdx = i - (mP - 1);
                const lIdx = i - (lP - 1);
                if (mSma[mIdx] !== 0) {
                    short_ratio[i] = sSma[sIdx] / mSma[mIdx];
                    long_ratio[i] = lSma[lIdx] / mSma[mIdx];
                }
            }
            return { id, values: { short_ratio, long_ratio } };
        }
        case 'connors_rsi': {
            const rsiP = (params.rsi_period as number) ?? 3;
            const streakP = (params.streak as number) ?? 2;
            const rankP = (params.rank as number) ?? 100;
            const cl = closes(candles);
            const gains: number[] = new Array(n).fill(0);
            const losses: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                const d = cl[i] - cl[i - 1];
                if (d > 0)
                    gains[i] = d;
                if (d < 0)
                    losses[i] = -d;
            }
            const rsi1: number[] = new Array(n).fill(50);
            if (n > rsiP) {
                let avgG = gains.slice(1, rsiP + 1).reduce((a, b) => a + b, 0) / rsiP;
                let avgL = losses.slice(1, rsiP + 1).reduce((a, b) => a + b, 0) / rsiP;
                rsi1[rsiP] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
                for (let i = rsiP + 1; i < n; i++) {
                    avgG = (avgG * (rsiP - 1) + gains[i]) / rsiP;
                    avgL = (avgL * (rsiP - 1) + losses[i]) / rsiP;
                    rsi1[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
                }
            }
            const streak: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                if (cl[i] > cl[i - 1])
                    streak[i] = (streak[i - 1] >= 0 ? streak[i - 1] : 0) + 1;
                else if (cl[i] < cl[i - 1])
                    streak[i] = (streak[i - 1] <= 0 ? streak[i - 1] : 0) - 1;
                else
                    streak[i] = 0;
            }
            const sgains: number[] = new Array(n).fill(0);
            const slosses: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                const d = streak[i] - streak[i - 1];
                if (d > 0)
                    sgains[i] = d;
                if (d < 0)
                    slosses[i] = -d;
            }
            const rsi2: number[] = new Array(n).fill(50);
            if (n > streakP) {
                let avgG = sgains.slice(1, streakP + 1).reduce((a, b) => a + b, 0) / streakP;
                let avgL = slosses.slice(1, streakP + 1).reduce((a, b) => a + b, 0) / streakP;
                rsi2[streakP] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
                for (let i = streakP + 1; i < n; i++) {
                    avgG = (avgG * (streakP - 1) + sgains[i]) / streakP;
                    avgL = (avgL * (streakP - 1) + slosses[i]) / streakP;
                    rsi2[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
                }
            }
            const roc: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                roc[i] = cl[i - 1] === 0 ? 0 : ((cl[i] - cl[i - 1]) / cl[i - 1]) * 100;
            }
            const crsi: NullableNum[] = new Array(n).fill(null);
            const startIdx = Math.max(rsiP, streakP, rankP);
            for (let i = startIdx; i < n; i++) {
                const win = roc.slice(i - rankP + 1, i + 1);
                const cur = roc[i];
                const rank = (win.filter(v => v < cur).length / rankP) * 100;
                crsi[i] = (rsi1[i] + rsi2[i] + rank) / 3;
            }
            return { id, values: { crsi } };
        }
        case 'eri': {
            const period = (params.period as number) ?? 13;
            const cl = closes(candles), v = volumes(candles);
            const fi: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                fi[i] = (cl[i] - cl[i - 1]) * v[i];
            }
            const slice = fi.slice(1);
            const ema = emaManual(slice, period);
            const efi: NullableNum[] = new Array(n).fill(null);
            for (let k = 0; k < ema.length; k++) {
                const oi = period + k;
                if (oi < n)
                    efi[oi] = ema[k];
            }
            return { id, values: { efi } };
        }
        case 'correlation': {
            const period = (params.period as number) ?? 20;
            const source = (params.source as string) ?? 'close';
            const cl = closes(candles), h = highs(candles), l = lows(candles);
            const series: number[] = source === 'hl2' ? h.map((hi, i) => (hi + l[i]) / 2)
                : source === 'hlc3' ? h.map((hi, i) => (hi + l[i] + cl[i]) / 3)
                    : cl;
            const r: NullableNum[] = new Array(n).fill(null);
            for (let i = period; i < n; i++) {
                let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
                for (let j = i - period + 1; j <= i; j++) {
                    const x = series[j];
                    const y = series[j - 1];
                    sumX += x;
                    sumY += y;
                    sumXY += x * y;
                    sumX2 += x * x;
                    sumY2 += y * y;
                }
                const num = period * sumXY - sumX * sumY;
                const den = Math.sqrt((period * sumX2 - sumX * sumX) * (period * sumY2 - sumY * sumY));
                r[i] = den === 0 ? 0 : num / den;
            }
            return { id, values: { r } };
        }
        case 'beta': {
            const period = (params.period as number) ?? 60;
            const cl = closes(candles);
            const ret: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                if (cl[i - 1] > 0)
                    ret[i] = Math.log(cl[i] / cl[i - 1]);
            }
            const beta: NullableNum[] = new Array(n).fill(null);
            for (let i = period + 1; i < n; i++) {
                const xs: number[] = [];
                const ys: number[] = [];
                for (let j = i - period + 1; j <= i; j++) {
                    xs.push(ret[j]);
                    ys.push(ret[j - 1]);
                }
                const mx = xs.reduce((a, b) => a + b, 0) / period;
                const my = ys.reduce((a, b) => a + b, 0) / period;
                let cov = 0, varY = 0;
                for (let k = 0; k < period; k++) {
                    cov += (xs[k] - mx) * (ys[k] - my);
                    varY += (ys[k] - my) * (ys[k] - my);
                }
                beta[i] = varY === 0 ? 0 : cov / varY;
            }
            return { id, values: { beta } };
        }
        case 'entropy': {
            const period = (params.period as number) ?? 20;
            const cl = closes(candles);
            const ret: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                if (cl[i - 1] > 0)
                    ret[i] = Math.log(cl[i] / cl[i - 1]);
            }
            const entropy: NullableNum[] = new Array(n).fill(null);
            const bins = 10;
            for (let i = period; i < n; i++) {
                const win = ret.slice(i - period + 1, i + 1);
                const min = Math.min(...win), max = Math.max(...win);
                const range = max - min;
                if (range === 0) {
                    entropy[i] = 0;
                    continue;
                }
                const counts: number[] = new Array(bins).fill(0);
                for (const v of win) {
                    const idx = Math.min(bins - 1, Math.floor(((v - min) / range) * bins));
                    counts[idx]++;
                }
                let h = 0;
                for (const c of counts) {
                    if (c > 0) {
                        const p = c / period;
                        h -= p * Math.log2(p);
                    }
                }
                entropy[i] = h;
            }
            return { id, values: { entropy } };
        }
        case 'skewness': {
            const period = (params.period as number) ?? 20;
            const cl = closes(candles);
            const ret: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                if (cl[i - 1] > 0)
                    ret[i] = Math.log(cl[i] / cl[i - 1]);
            }
            const skew: NullableNum[] = new Array(n).fill(null);
            for (let i = period; i < n; i++) {
                const win = ret.slice(i - period + 1, i + 1);
                const m = win.reduce((a, b) => a + b, 0) / period;
                let m2 = 0, m3 = 0;
                for (const v of win) {
                    const d = v - m;
                    m2 += d * d;
                    m3 += d * d * d;
                }
                m2 /= period;
                m3 /= period;
                const sd3 = Math.pow(m2, 1.5);
                skew[i] = sd3 === 0 ? 0 : m3 / sd3;
            }
            return { id, values: { skew } };
        }
        case 'kurtosis': {
            const period = (params.period as number) ?? 20;
            const cl = closes(candles);
            const ret: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                if (cl[i - 1] > 0)
                    ret[i] = Math.log(cl[i] / cl[i - 1]);
            }
            const kurt: NullableNum[] = new Array(n).fill(null);
            for (let i = period; i < n; i++) {
                const win = ret.slice(i - period + 1, i + 1);
                const m = win.reduce((a, b) => a + b, 0) / period;
                let m2 = 0, m4 = 0;
                for (const v of win) {
                    const d = v - m;
                    m2 += d * d;
                    m4 += d * d * d * d;
                }
                m2 /= period;
                m4 /= period;
                kurt[i] = m2 === 0 ? 0 : (m4 / (m2 * m2)) - 3;
            }
            return { id, values: { kurtosis: kurt } };
        }
        case 'fractal_dimension': {
            const period = (params.period as number) ?? 30;
            const cl = closes(candles);
            const fd: NullableNum[] = new Array(n).fill(null);
            for (let i = period - 1; i < n; i++) {
                const win = cl.slice(i - period + 1, i + 1);
                let length = 0;
                for (let j = 1; j < win.length; j++) {
                    length += Math.abs(win[j] - win[j - 1]);
                }
                const hi = Math.max(...win), lo = Math.min(...win);
                const range = hi - lo;
                if (range === 0 || length === 0) {
                    fd[i] = 1;
                    continue;
                }
                fd[i] = 1 + Math.log(length / range) / Math.log(period);
            }
            return { id, values: { fd } };
        }
        case 'rolling_sortino': {
            const period = (params.period as number) ?? 60;
            const cl = closes(candles);
            const ret: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                if (cl[i - 1] > 0)
                    ret[i] = Math.log(cl[i] / cl[i - 1]);
            }
            const sortino: NullableNum[] = new Array(n).fill(null);
            for (let i = period; i < n; i++) {
                const win = ret.slice(i - period + 1, i + 1);
                const m = win.reduce((a, b) => a + b, 0) / period;
                let dsq = 0, count = 0;
                for (const v of win) {
                    if (v < 0) {
                        dsq += v * v;
                        count++;
                    }
                }
                if (count === 0) {
                    sortino[i] = m > 0 ? 999 : 0;
                    continue;
                }
                const downsideSD = Math.sqrt(dsq / period);
                sortino[i] = downsideSD === 0 ? 0 : (m / downsideSD) * Math.sqrt(365);
            }
            return { id, values: { sortino } };
        }
        case 'var_cvar': {
            const period = (params.period as number) ?? 100;
            const cl = closes(candles);
            const ret: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                if (cl[i - 1] > 0)
                    ret[i] = (cl[i] - cl[i - 1]) / cl[i - 1];
            }
            const var95: NullableNum[] = new Array(n).fill(null);
            const cvar95: NullableNum[] = new Array(n).fill(null);
            for (let i = period; i < n; i++) {
                const sorted = ret.slice(i - period + 1, i + 1).slice().sort((a, b) => a - b);
                const idx5 = Math.floor(0.05 * period);
                var95[i] = sorted[idx5] * 100;
                let sumTail = 0;
                for (let k = 0; k <= idx5; k++)
                    sumTail += sorted[k];
                cvar95[i] = (sumTail / (idx5 + 1)) * 100;
            }
            return { id, values: { var95, cvar95 } };
        }
        case 'kelly_criterion': {
            const period = (params.period as number) ?? 50;
            const cl = closes(candles);
            const ret: number[] = new Array(n).fill(0);
            for (let i = 1; i < n; i++) {
                if (cl[i - 1] > 0)
                    ret[i] = (cl[i] - cl[i - 1]) / cl[i - 1];
            }
            const kelly_pct: NullableNum[] = new Array(n).fill(null);
            for (let i = period; i < n; i++) {
                const win = ret.slice(i - period + 1, i + 1);
                const wins = win.filter(v => v > 0);
                const losses = win.filter(v => v < 0);
                if (wins.length === 0 || losses.length === 0) {
                    kelly_pct[i] = 0;
                    continue;
                }
                const winRate = wins.length / period;
                const avgWin = wins.reduce((a, b) => a + b, 0) / wins.length;
                const avgLoss = Math.abs(losses.reduce((a, b) => a + b, 0) / losses.length);
                const b = avgLoss === 0 ? 0 : avgWin / avgLoss;
                if (b === 0) {
                    kelly_pct[i] = 0;
                    continue;
                }
                const k = (winRate * b - (1 - winRate)) / b;
                kelly_pct[i] = Math.max(-1, Math.min(1, k)) * 100;
            }
            return { id, values: { kelly_pct } };
        }
        case 'div_macd': {
            const fast = (params.fast as number) ?? 12;
            const slow = (params.slow as number) ?? 26;
            const signal = (params.signal as number) ?? 9;
            const cl = closes(candles);
            const macdRes = calculateIndicator('macd', candles, { fast, slow, signal });
            const macdVals = (macdRes.values.histogram ?? macdRes.values.MACD ?? []) as NullableNum[];
            const lookback = 14;
            const bull_div: NullableNum[] = new Array(n).fill(null);
            const bear_div: NullableNum[] = new Array(n).fill(null);
            for (let i = lookback; i < n; i++) {
                const v = macdVals[i], v0 = macdVals[i - lookback];
                if (v == null || v0 == null)
                    continue;
                if (cl[i] < cl[i - lookback] && v > v0)
                    bull_div[i] = cl[i];
                if (cl[i] > cl[i - lookback] && v < v0)
                    bear_div[i] = cl[i];
            }
            return { id, values: { bull_div, bear_div } };
        }
        case 'div_stoch': {
            const period = (params.period as number) ?? 14;
            const cl = closes(candles);
            const stochRes = calculateIndicator('stoch', candles, { k_period: period, d_period: 3, slowing: 3 });
            const stochK = (stochRes.values.k ?? []) as NullableNum[];
            const lookback = 14;
            const bull_div: NullableNum[] = new Array(n).fill(null);
            const bear_div: NullableNum[] = new Array(n).fill(null);
            for (let i = lookback; i < n; i++) {
                const v = stochK[i], v0 = stochK[i - lookback];
                if (v == null || v0 == null)
                    continue;
                if (cl[i] < cl[i - lookback] && v > v0)
                    bull_div[i] = cl[i];
                if (cl[i] > cl[i - lookback] && v < v0)
                    bear_div[i] = cl[i];
            }
            return { id, values: { bull_div, bear_div } };
        }
        case 'div_obv': {
            const lookback = (params.lookback as number) ?? 20;
            const cl = closes(candles);
            const obvRes = calculateIndicator('obv', candles, {});
            const obvVals = (obvRes.values.obv ?? []) as NullableNum[];
            const bull_div: NullableNum[] = new Array(n).fill(null);
            const bear_div: NullableNum[] = new Array(n).fill(null);
            for (let i = lookback; i < n; i++) {
                const v = obvVals[i], v0 = obvVals[i - lookback];
                if (v == null || v0 == null)
                    continue;
                if (cl[i] < cl[i - lookback] && v > v0)
                    bull_div[i] = cl[i];
                if (cl[i] > cl[i - lookback] && v < v0)
                    bear_div[i] = cl[i];
            }
            return { id, values: { bull_div, bear_div } };
        }
        case 'div_cci': {
            const period = (params.period as number) ?? 20;
            const cl = closes(candles);
            const cciRes = calculateIndicator('cci', candles, { period });
            const cciVals = (cciRes.values.cci ?? []) as NullableNum[];
            const lookback = 14;
            const bull_div: NullableNum[] = new Array(n).fill(null);
            const bear_div: NullableNum[] = new Array(n).fill(null);
            for (let i = lookback; i < n; i++) {
                const v = cciVals[i], v0 = cciVals[i - lookback];
                if (v == null || v0 == null)
                    continue;
                if (cl[i] < cl[i - lookback] && v > v0)
                    bull_div[i] = cl[i];
                if (cl[i] > cl[i - lookback] && v < v0)
                    bear_div[i] = cl[i];
            }
            return { id, values: { bull_div, bear_div } };
        }
        case 'div_mfi': {
            const period = (params.period as number) ?? 14;
            const cl = closes(candles);
            const mfiRes = calculateIndicator('mfi', candles, { period });
            const mfiVals = (mfiRes.values.mfi ?? []) as NullableNum[];
            const lookback = 14;
            const bull_div: NullableNum[] = new Array(n).fill(null);
            const bear_div: NullableNum[] = new Array(n).fill(null);
            for (let i = lookback; i < n; i++) {
                const v = mfiVals[i], v0 = mfiVals[i - lookback];
                if (v == null || v0 == null)
                    continue;
                if (cl[i] < cl[i - lookback] && v > v0)
                    bull_div[i] = cl[i];
                if (cl[i] > cl[i - lookback] && v < v0)
                    bear_div[i] = cl[i];
            }
            return { id, values: { bull_div, bear_div } };
        }
        case 'div_rvi': {
            const period = (params.period as number) ?? 10;
            const cl = closes(candles);
            const rviRes = calculateIndicator('rvi', candles, { period });
            const rviVals = (rviRes.values.rvi ?? []) as NullableNum[];
            const lookback = 14;
            const bull_div: NullableNum[] = new Array(n).fill(null);
            const bear_div: NullableNum[] = new Array(n).fill(null);
            for (let i = lookback; i < n; i++) {
                const v = rviVals[i], v0 = rviVals[i - lookback];
                if (v == null || v0 == null)
                    continue;
                if (cl[i] < cl[i - lookback] && v > v0)
                    bull_div[i] = cl[i];
                if (cl[i] > cl[i - lookback] && v < v0)
                    bear_div[i] = cl[i];
            }
            return { id, values: { bull_div, bear_div } };
        }
        case 'div_composite': {
            const lookback = (params.lookback as number) ?? 14;
            const oscIds = ['div_rsi', 'div_macd', 'div_stoch', 'div_cci', 'div_mfi'] as const;
            const sources = oscIds.map(oid => calculateIndicator(oid, candles, { lookback }, ctx?.causal === true ? { causal: true } : undefined));
            const bull_div: NullableNum[] = new Array(n).fill(null);
            const bear_div: NullableNum[] = new Array(n).fill(null);
            for (let i = lookback; i < n; i++) {
                let bull = 0, bear = 0;
                for (const src of sources) {
                    if ((src.values.bull_div as NullableNum[])[i] != null)
                        bull++;
                    if ((src.values.bear_div as NullableNum[])[i] != null)
                        bear++;
                }
                bull_div[i] = bull;
                bear_div[i] = bear;
            }
            return { id, values: { bull_div, bear_div } };
        }
        case 'fibonacci': {
            const swingP = (params.swing_period as number) ?? 20;
            const showExt = params.show_ext === true;
            const h = highs(candles), l = lows(candles);
            const fib0: NullableNum[] = new Array(n).fill(null);
            const fib236: NullableNum[] = new Array(n).fill(null);
            const fib382: NullableNum[] = new Array(n).fill(null);
            const fib500: NullableNum[] = new Array(n).fill(null);
            const fib618: NullableNum[] = new Array(n).fill(null);
            const fib786: NullableNum[] = new Array(n).fill(null);
            const fib100: NullableNum[] = new Array(n).fill(null);
            const fib1272: NullableNum[] = new Array(n).fill(null);
            const fib1618: NullableNum[] = new Array(n).fill(null);
            for (let i = swingP - 1; i < n; i++) {
                let hi = -Infinity, lo = Infinity, hiIdx = i, loIdx = i;
                for (let j = i - swingP + 1; j <= i; j++) {
                    if (h[j] > hi) {
                        hi = h[j];
                        hiIdx = j;
                    }
                    if (l[j] < lo) {
                        lo = l[j];
                        loIdx = j;
                    }
                }
                const range = hi - lo;
                if (hiIdx > loIdx) {
                    fib0[i] = hi;
                    fib236[i] = hi - 0.236 * range;
                    fib382[i] = hi - 0.382 * range;
                    fib500[i] = hi - 0.500 * range;
                    fib618[i] = hi - 0.618 * range;
                    fib786[i] = hi - 0.786 * range;
                    fib100[i] = lo;
                    if (showExt) {
                        fib1272[i] = hi - 1.272 * range;
                        fib1618[i] = hi - 1.618 * range;
                    }
                }
                else {
                    fib0[i] = lo;
                    fib236[i] = lo + 0.236 * range;
                    fib382[i] = lo + 0.382 * range;
                    fib500[i] = lo + 0.500 * range;
                    fib618[i] = lo + 0.618 * range;
                    fib786[i] = lo + 0.786 * range;
                    fib100[i] = hi;
                    if (showExt) {
                        fib1272[i] = lo + 1.272 * range;
                        fib1618[i] = lo + 1.618 * range;
                    }
                }
            }
            return { id, values: { fib0, fib236, fib382, fib500, fib618, fib786, fib100, fib1272, fib1618 } };
        }
        case 'auto_sr': {
            const lookback = (params.lookback as number) ?? 50;
            const minTouches = (params.strength as number) ?? 2;
            const h = highs(candles), l = lows(candles);
            const resistance: NullableNum[] = new Array(n).fill(null);
            const support: NullableNum[] = new Array(n).fill(null);
            for (let i = lookback - 1; i < n; i++) {
                const win = i - lookback + 1;
                const pivotsHigh: number[] = [];
                const pivotsLow: number[] = [];
                for (let j = win + 2; j <= i - 2; j++) {
                    if (h[j] > h[j - 1] && h[j] > h[j - 2] && h[j] > h[j + 1] && h[j] > h[j + 2])
                        pivotsHigh.push(h[j]);
                    if (l[j] < l[j - 1] && l[j] < l[j - 2] && l[j] < l[j + 1] && l[j] < l[j + 2])
                        pivotsLow.push(l[j]);
                }
                const tolerance = 0.003;
                const cluster = (arr: number[]) => {
                    let bestPrice = NaN, bestCount = 0;
                    for (const p of arr) {
                        const cnt = arr.filter(q => Math.abs(q - p) / p < tolerance).length;
                        if (cnt > bestCount) {
                            bestCount = cnt;
                            bestPrice = p;
                        }
                    }
                    return bestCount >= minTouches ? bestPrice : NaN;
                };
                const r = cluster(pivotsHigh);
                const s = cluster(pivotsLow);
                if (!isNaN(r))
                    resistance[i] = r;
                if (!isNaN(s))
                    support[i] = s;
            }
            return { id, values: { resistance, support } };
        }
        case 'gap_levels': {
            const minGapPct = (params.min_gap_pct as number) ?? 0.5;
            const o = opens(candles), cl = closes(candles);
            const gap_up: NullableNum[] = new Array(n).fill(null);
            const gap_down: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                const prevClose = cl[i - 1];
                if (prevClose <= 0)
                    continue;
                const gapPct = ((o[i] - prevClose) / prevClose) * 100;
                if (gapPct > minGapPct)
                    gap_up[i] = prevClose;
                if (gapPct < -minGapPct)
                    gap_down[i] = prevClose;
            }
            return { id, values: { gap_up, gap_down } };
        }
        case 'swing_hl': {
            const left = (params.left_bars as number) ?? 5;
            const right = (params.right_bars as number) ?? 5;
            const h = highs(candles), l = lows(candles);
            const swing_high: NullableNum[] = new Array(n).fill(null);
            const swing_low: NullableNum[] = new Array(n).fill(null);
            const lag = ctx?.causal === true ? right : 0;
            for (let i = left; i < n - right; i++) {
                let isHigh = true, isLow = true;
                for (let j = i - left; j <= i + right; j++) {
                    if (j === i)
                        continue;
                    if (h[j] >= h[i])
                        isHigh = false;
                    if (l[j] <= l[i])
                        isLow = false;
                }
                if (isHigh)
                    swing_high[i + lag] = h[i];
                if (isLow)
                    swing_low[i + lag] = l[i];
            }
            return { id, values: { swing_high, swing_low } };
        }
        case 'equal_hl': {
            const tolerance = (params.tolerance as number) ?? 0.1;
            const h = highs(candles), l = lows(candles);
            const equal_high: NullableNum[] = new Array(n).fill(null);
            const equal_low: NullableNum[] = new Array(n).fill(null);
            const tol = tolerance / 100;
            const lookback = 20;
            for (let i = lookback; i < n; i++) {
                for (let j = i - lookback; j < i; j++) {
                    if (h[j] > 0 && Math.abs(h[i] - h[j]) / h[j] < tol) {
                        equal_high[i] = h[i];
                        break;
                    }
                }
                for (let j = i - lookback; j < i; j++) {
                    if (l[j] > 0 && Math.abs(l[i] - l[j]) / l[j] < tol) {
                        equal_low[i] = l[i];
                        break;
                    }
                }
            }
            return { id, values: { equal_high, equal_low } };
        }
        case 'weekly_monthly_hl': {
            const wk = previousPeriodOHLC(candles, 'W', ctx);
            const mo = previousPeriodOHLC(candles, 'M', ctx);
            const wk_high: NullableNum[] = new Array(n).fill(null);
            const wk_low: NullableNum[] = new Array(n).fill(null);
            const mo_high: NullableNum[] = new Array(n).fill(null);
            const mo_low: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const w = wk[i], m = mo[i];
                if (w !== null) {
                    wk_high[i] = w.high;
                    wk_low[i] = w.low;
                }
                if (m !== null) {
                    mo_high[i] = m.high;
                    mo_low[i] = m.low;
                }
            }
            return { id, values: { wk_high, wk_low, mo_high, mo_low } };
        }
        case 'camarilla_pivots': {
            const base = previousPeriodOHLC(candles, 'D', ctx);
            const r1: NullableNum[] = new Array(n).fill(null);
            const r2: NullableNum[] = new Array(n).fill(null);
            const r3: NullableNum[] = new Array(n).fill(null);
            const r4: NullableNum[] = new Array(n).fill(null);
            const s1: NullableNum[] = new Array(n).fill(null);
            const s2: NullableNum[] = new Array(n).fill(null);
            const s3: NullableNum[] = new Array(n).fill(null);
            const s4: NullableNum[] = new Array(n).fill(null);
            const pp: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const b = base[i];
                if (b === null)
                    continue;
                const ph = b.high, pl = b.low, pc = b.close;
                const range = ph - pl;
                pp[i] = (ph + pl + pc) / 3;
                r1[i] = pc + range * 1.1 / 12;
                r2[i] = pc + range * 1.1 / 6;
                r3[i] = pc + range * 1.1 / 4;
                r4[i] = pc + range * 1.1 / 2;
                s1[i] = pc - range * 1.1 / 12;
                s2[i] = pc - range * 1.1 / 6;
                s3[i] = pc - range * 1.1 / 4;
                s4[i] = pc - range * 1.1 / 2;
            }
            return { id, values: { r4, r3, r2, r1, pp, s1, s2, s3, s4 } };
        }
        case 'market_structure': {
            const period = (params.period as number) ?? 10;
            const h = highs(candles), l = lows(candles), cl = closes(candles);
            const structure: NullableNum[] = new Array(n).fill(null);
            const bos: NullableNum[] = new Array(n).fill(null);
            const choch: NullableNum[] = new Array(n).fill(null);
            const isPH: boolean[] = new Array(n).fill(false);
            const isPL: boolean[] = new Array(n).fill(false);
            for (let i = period; i < n - period; i++) {
                let isHigh = true, isLow = true;
                for (let j = i - period; j <= i + period; j++) {
                    if (j === i)
                        continue;
                    if (h[j] >= h[i])
                        isHigh = false;
                    if (l[j] <= l[i])
                        isLow = false;
                }
                if (isHigh)
                    isPH[i] = true;
                if (isLow)
                    isPL[i] = true;
            }
            let prevPH: number | null = null;
            let prevPL: number | null = null;
            for (let i = 0; i < n; i++) {
                if (isPH[i]) {
                    if (prevPH !== null)
                        structure[i] = h[i] > prevPH ? 2 : -1;
                    prevPH = h[i];
                }
                if (isPL[i]) {
                    if (prevPL !== null)
                        structure[i] = l[i] > prevPL ? 1 : -2;
                    prevPL = l[i];
                }
            }
            let trend = 0;
            let activeHigh: number | null = null, activeHighUsed = false;
            let activeLow: number | null = null, activeLowUsed = false;
            for (let i = 0; i < n; i++) {
                const conf = i - period;
                if (conf >= 0) {
                    if (isPH[conf]) {
                        activeHigh = h[conf];
                        activeHighUsed = false;
                    }
                    if (isPL[conf]) {
                        activeLow = l[conf];
                        activeLowUsed = false;
                    }
                }
                if (activeHigh !== null && !activeHighUsed && cl[i] > activeHigh) {
                    if (trend === -1)
                        choch[i] = activeHigh;
                    else
                        bos[i] = activeHigh;
                    trend = 1;
                    activeHighUsed = true;
                }
                else if (activeLow !== null && !activeLowUsed && cl[i] < activeLow) {
                    if (trend === 1)
                        choch[i] = activeLow;
                    else
                        bos[i] = activeLow;
                    trend = -1;
                    activeLowUsed = true;
                }
            }
            if (ctx?.causal === true) {
                const confirmed: NullableNum[] = new Array(n).fill(null);
                for (let i = 0; i + period < n; i++)
                    confirmed[i + period] = structure[i];
                return { id, values: { structure: confirmed, bos, choch } };
            }
            return { id, values: { structure, bos, choch } };
        }
        case 'order_blocks': {
            const lookback = (params.period as number) ?? 50;
            const minMove = (params.min_move as number) ?? 0.5;
            const K = 3;
            const o = opens(candles), h = highs(candles), l = lows(candles), c = closes(candles);
            const bull_ob: NullableNum[] = new Array(n).fill(null);
            const bear_ob: NullableNum[] = new Array(n).fill(null);
            const bullZones: ICTZone[] = [];
            const bearZones: ICTZone[] = [];
            const startScan = Math.max(0, n - lookback);
            for (let i = 0; i <= n - 1 - K; i++) {
                if (o[i] === c[i])
                    continue;
                const movePct = ((c[i + K] - c[i]) / c[i]) * 100;
                const nextBull = c[i + 1] > o[i + 1];
                const nextBear = c[i + 1] < o[i + 1];
                const drawn = i >= startScan;
                if (movePct > minMove && c[i] < o[i] && nextBull) {
                    bull_ob[i + K] = h[i];
                    if (!drawn)
                        continue;
                    const zone: ICTZone = { top: h[i], bottom: l[i], startIdx: i, endIdx: n - 1, type: 'bull', mitigated: false };
                    let left = false;
                    for (let j = i + 1; j < n; j++) {
                        if (!left) {
                            if (l[j] > zone.top)
                                left = true;
                            else if (c[j] < zone.bottom) {
                                zone.mitigated = true;
                                zone.endIdx = j;
                                break;
                            }
                            continue;
                        }
                        if (l[j] <= zone.top) {
                            zone.mitigated = true;
                            zone.endIdx = j;
                            break;
                        }
                    }
                    bullZones.push(zone);
                }
                else if (movePct < -minMove && c[i] > o[i] && nextBear) {
                    bear_ob[i + K] = h[i];
                    if (!drawn)
                        continue;
                    const zone: ICTZone = { top: h[i], bottom: l[i], startIdx: i, endIdx: n - 1, type: 'bear', mitigated: false };
                    let left = false;
                    for (let j = i + 1; j < n; j++) {
                        if (!left) {
                            if (h[j] < zone.bottom)
                                left = true;
                            else if (c[j] > zone.top) {
                                zone.mitigated = true;
                                zone.endIdx = j;
                                break;
                            }
                            continue;
                        }
                        if (h[j] >= zone.bottom) {
                            zone.mitigated = true;
                            zone.endIdx = j;
                            break;
                        }
                    }
                    bearZones.push(zone);
                }
            }
            return { id, values: { bull_ob, bear_ob }, zones: { bull_ob: bullZones, bear_ob: bearZones } };
        }
        case 'fair_value_gaps': {
            const minSize = (params.min_size as number) ?? 0.1;
            const h = highs(candles), l = lows(candles), c = closes(candles);
            const bull_fvg: NullableNum[] = new Array(n).fill(null);
            const bear_fvg: NullableNum[] = new Array(n).fill(null);
            const bullZones: ICTZone[] = [];
            const bearZones: ICTZone[] = [];
            for (let i = 1; i <= n - 2; i++) {
                const ref = c[i];
                if (l[i + 1] > h[i - 1]) {
                    const bottom = h[i - 1], top = l[i + 1];
                    if (((top - bottom) / ref) * 100 >= minSize) {
                        const zone: ICTZone = { top, bottom, startIdx: i, endIdx: n - 1, type: 'bull', filled: false };
                        for (let j = i + 2; j < n; j++) {
                            if (l[j] <= bottom) {
                                zone.filled = true;
                                zone.endIdx = j;
                                break;
                            }
                        }
                        bullZones.push(zone);
                        bull_fvg[i + 1] = top;
                    }
                }
                else if (h[i + 1] < l[i - 1]) {
                    const bottom = h[i + 1], top = l[i - 1];
                    if (((top - bottom) / ref) * 100 >= minSize) {
                        const zone: ICTZone = { top, bottom, startIdx: i, endIdx: n - 1, type: 'bear', filled: false };
                        for (let j = i + 2; j < n; j++) {
                            if (h[j] >= top) {
                                zone.filled = true;
                                zone.endIdx = j;
                                break;
                            }
                        }
                        bearZones.push(zone);
                        bear_fvg[i + 1] = top;
                    }
                }
            }
            return { id, values: { bull_fvg, bear_fvg }, zones: { bull_fvg: bullZones, bear_fvg: bearZones } };
        }
        case 'ma_ribbon': {
            const cl = closes(candles);
            const count = Math.max(2, Math.min(12, (params.count as number) || 6));
            const base = (params.base_period as number) || 10;
            const step = (params.step as number) || 10;
            const type = (params.ma_type as string) || 'ema';
            const maOf = (period: number): NullableNum[] => {
                const p = Math.max(1, Math.round(period));
                if (type === 'sma')
                    return padLeft(smaManual(cl, p), n);
                if (type === 'wma')
                    return padLeft(wmaManual(cl, p), n);
                return padLeft(emaManual(cl, p), n);
            };
            const MAX_SLOTS = 12;
            const values: Record<string, NullableNum[]> = {};
            const series: NullableNum[][] = [];
            for (let k = 0; k < MAX_SLOTS; k++) {
                if (k < count) {
                    const s = maOf(base + k * step);
                    values[`ma${k}`] = s;
                    series.push(s);
                }
                else {
                    values[`ma${k}`] = new Array(n).fill(null);
                }
            }
            const dir: NullableNum[] = new Array(n).fill(null);
            for (let i = 1; i < n; i++) {
                let ordUp = true, ordDown = true;
                for (let k = 0; k < count; k++) {
                    const cur = series[k][i], prev = series[k][i - 1];
                    if (cur == null || prev == null) {
                        ordUp = ordDown = false;
                        break;
                    }
                    if (k > 0) {
                        const above = series[k - 1][i];
                        if (above == null || !((above as number) >= (cur as number)))
                            ordUp = false;
                        if (above == null || !((above as number) <= (cur as number)))
                            ordDown = false;
                    }
                    if (!((cur as number) >= (prev as number)))
                        ordUp = false;
                    if (!((cur as number) <= (prev as number)))
                        ordDown = false;
                }
                dir[i] = ordUp ? 1 : ordDown ? -1 : 0;
            }
            values['ribbon_dir'] = dir;
            return { id, values };
        }
        case 'technical_rating': {
            const cl = closes(candles);
            const maPeriods = [10, 20, 30, 50, 100, 200];
            const maSeries = maPeriods.map(p => padLeft(emaManual(cl, p), n));
            const rsiRes = calculateIndicator('rsi', candles, { period: 14 });
            const rsi = (rsiRes.values.rsi ?? []) as NullableNum[];
            const macdRes = calculateIndicator('macd', candles, { fast: 12, slow: 26, signal: 9 });
            const macdHist = (macdRes.values.histogram ?? macdRes.values.macd_histogram ?? []) as NullableNum[];
            const cciRes = calculateIndicator('cci', candles, { period: 20 });
            const cci = (cciRes.values.cci ?? []) as NullableNum[];
            const rating: NullableNum[] = new Array(n).fill(null);
            const rating_ma: NullableNum[] = new Array(n).fill(null);
            const rating_osc: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const price = cl[i];
                let maVotes = 0, maCount = 0;
                for (const s of maSeries) {
                    const v = s[i];
                    if (v == null)
                        continue;
                    maCount++;
                    maVotes += price > (v as number) ? 1 : -1;
                }
                let oscVotes = 0, oscCount = 0;
                const r = rsi[i];
                if (r != null) {
                    oscCount++;
                    oscVotes += (r as number) < 30 ? 1 : (r as number) > 70 ? -1 : 0;
                }
                const mh = macdHist[i];
                if (mh != null) {
                    oscCount++;
                    oscVotes += (mh as number) > 0 ? 1 : (mh as number) < 0 ? -1 : 0;
                }
                const cc = cci[i];
                if (cc != null) {
                    oscCount++;
                    oscVotes += (cc as number) < -100 ? 1 : (cc as number) > 100 ? -1 : 0;
                }
                const maScore = maCount ? maVotes / maCount : null;
                const oscScore = oscCount ? oscVotes / oscCount : null;
                rating_ma[i] = maScore;
                rating_osc[i] = oscScore;
                if (maScore != null || oscScore != null) {
                    const parts = [maScore, oscScore].filter(v => v != null) as number[];
                    rating[i] = parts.reduce((a, b) => a + b, 0) / parts.length;
                }
            }
            return { id, values: { rating, rating_ma, rating_osc } };
        }
        case 'bbtrend': {
            const cl = closes(candles);
            const shortP = (params.short_period as number) || 20;
            const longP = (params.long_period as number) || 50;
            const mult = (params.stddev as number) || 2;
            const midS = padLeft(smaManual(cl, shortP), n);
            const midL = padLeft(smaManual(cl, longP), n);
            const sdS = padLeft(stdDevManual(cl, shortP), n);
            const sdL = padLeft(stdDevManual(cl, longP), n);
            const bbtrend: NullableNum[] = new Array(n).fill(null);
            for (let i = 0; i < n; i++) {
                const mS = midS[i], mL = midL[i], dS = sdS[i], dL = sdL[i];
                if (mS == null || mL == null || dS == null || dL == null || (mL as number) === 0)
                    continue;
                const upperS = (mS as number) + mult * (dS as number);
                const lowerS = (mS as number) - mult * (dS as number);
                const upperL = (mL as number) + mult * (dL as number);
                const lowerL = (mL as number) - mult * (dL as number);
                bbtrend[i] = ((Math.abs(lowerS - lowerL) - Math.abs(upperS - upperL)) / (mL as number)) * 100;
            }
            return { id, values: { bbtrend } };
        }
        case 'pat_all': {
            const FAMILIES: Record<string, string[]> = {
                reversal: [
                    'pat_engulfing', 'pat_hammer', 'pat_morning_star', 'pat_harami', 'pat_tweezer',
                    'pat_dark_cloud', 'pat_piercing', 'pat_abandoned_baby', 'pat_kicker',
                    'pat_three_line_strike', 'pat_pin_bar', 'pat_outside_bar'
                ],
                continuation: [
                    'pat_three_ws', 'pat_marubozu', 'pat_rising_falling_three', 'pat_heikin_trend', 'pat_tasuki_gap'
                ],
                indecision: [
                    'pat_doji', 'pat_inside_bar', 'pat_spinning_top'
                ]
            };
            const active: string[] = [];
            if (params.reversal !== false)
                active.push(...FAMILIES.reversal);
            if (params.continuation !== false)
                active.push(...FAMILIES.continuation);
            if (params.indecision !== false)
                active.push(...FAMILIES.indecision);
            const bull_count: NullableNum[] = new Array(n).fill(0);
            const bear_count: NullableNum[] = new Array(n).fill(0);
            const signal: NullableNum[] = new Array(n).fill(null);
            for (const pid of active) {
                const sub = calculateIndicator(pid, candles, {});
                const series = (sub.values.signal ?? sub.values.trend) as NullableNum[] | undefined;
                if (!series)
                    continue;
                for (let i = 0; i < n; i++) {
                    const v = series[i];
                    if (v === 1)
                        bull_count[i] = (bull_count[i] as number) + 1;
                    else if (v === -1)
                        bear_count[i] = (bear_count[i] as number) + 1;
                }
            }
            for (let i = 0; i < n; i++) {
                const b = bull_count[i] as number;
                const r = bear_count[i] as number;
                if (b > r)
                    signal[i] = 1;
                else if (r > b)
                    signal[i] = -1;
                else if (b + r > 0)
                    signal[i] = 0;
            }
            return { id, values: { bull_count, bear_count, signal } };
        }
        case 'auto_patterns': {
            const mode = (params.mode as string) === 'percent' ? 'percent' as const : 'atr' as const;
            const deviation = (params.sensitivity as number) > 0 ? (params.sensitivity as number) : 2;
            const pivotArm = (params.pivot_arm as number) >= 1 ? (params.pivot_arm as number) : 3;
            const minAccuracy = typeof params.min_accuracy === 'number' ? (params.min_accuracy as number) : 60;
            const includeInProgress = params.show_in_progress === true;
            const patterns = detectChartPatterns(candles, {
                mode,
                deviation,
                pivotArm,
                minAccuracy,
                includeInProgress,
                families: {
                    hs: params.fam_hs !== false,
                    invHs: params.fam_inv_hs !== false,
                    double: params.fam_double !== false,
                    triangle: params.fam_triangle !== false,
                    wedge: params.fam_wedge !== false,
                    rectangle: params.fam_rectangle !== false,
                },
            });
            const signal: NullableNum[] = new Array(n).fill(null);
            if (ctx?.causal === true) {
                const opts = {
                    mode, deviation, pivotArm, minAccuracy, includeInProgress,
                    families: {
                        hs: params.fam_hs !== false, invHs: params.fam_inv_hs !== false, double: params.fam_double !== false,
                        triangle: params.fam_triangle !== false, wedge: params.fam_wedge !== false, rectangle: params.fam_rectangle !== false,
                    },
                };
                return { id, values: { signal: causalPatternSignals(candles, opts, CAUSAL_RANGE_BARS, causalFromOf(ctx)) }, patterns };
            }
            for (const p of patterns) {
                if (p.status === 'confirmed' && p.breakoutIdx !== undefined) {
                    signal[p.breakoutIdx] = p.direction === 'bull' ? 1 : -1;
                }
            }
            return { id, values: { signal }, patterns };
        }
        case 'tpo': {
            const out = computeTpoSeries(candles, {
                block: params.block as string, rows: params.rows as number,
                valueArea: params.value_area as number, ibBlocks: params.ib_blocks as number,
                session: params.session as string, band: params.band as string,
                customStart: params.custom_start as number, customEnd: params.custom_end as number,
            });
            return out.tpo ? { id, values: out.values, tpo: out.tpo } : { id, values: out.values };
        }
        case 'level_flip': {
            const out = computeLevelFlip(candles, {
                tolerancePct: params.tolerance_pct as number, pivotArm: params.pivot_arm as number,
                lookback: params.lookback as number, minBreakPct: params.min_break_pct as number,
                minBreakVolume: params.min_break_volume as number, maxPullback: params.max_pullback as number,
                confirmBars: params.confirm_bars as number, maxLevels: params.max_levels as number,
            });
            return out.levels.length ? { id, values: out.values, levels: out.levels } : { id, values: out.values };
        }
        case 'div_pvt': {
            const arm = Math.max(2, Math.min(10, (params.lookback as number) || 5));
            const cl = closes(candles);
            const pvtVals = (calculateIndicator('pvt', candles, {}).values.pvt ?? []) as NullableNum[];
            const d = pivotDivergence(cl, pvtVals, arm, arm, ctx?.causal === true);
            return { id, values: {
                    bull_div: d.bull, bear_div: d.bear,
                    hidden_bull_div: d.hiddenBull, hidden_bear_div: d.hiddenBear,
                } };
        }
        default: {
            const customCompute = CUSTOM_COMPUTES.get(id);
            if (customCompute) {
                try {
                    return customCompute(candles, params);
                }
                catch {
                    return { id, values: { value: new Array(n).fill(null) } };
                }
            }
            return { id, values: { value: new Array(n).fill(null) } };
        }
    }
}
export function calculateAll(requests: Array<{
    id: string;
    params: CalcParams;
}>, candles: OHLCV[]): IndicatorResult[] {
    if (!Array.isArray(requests))
        return [];
    if (!Array.isArray(candles)) {
        return requests.map(req => ({ id: req.id, values: {} }));
    }
    return requests.map(req => {
        try {
            return calculateIndicator(req.id, candles, req.params);
        }
        catch (err) {
            console.error(`[IndicatorEngine] Error calculating ${req.id}:`, err);
            return { id: req.id, values: { error: [] } };
        }
    });
}
export const CUSTOM_INDICATOR_PREFIX = 'custom:';
export interface CustomOutputStyle {
    color?: string;
    lineWidth?: number;
    dash?: number[];
    hidden?: boolean;
    shift?: number;
    renderType?: 'line' | 'dots' | 'histogram' | 'step' | 'area';
}
export interface CustomDrawStyle {
    hide?: Array<'arrow' | 'label' | 'line' | 'box' | 'zone' | 'shape' | 'hline'>;
    placement?: 'overlay' | 'right' | 'pane';
}
export interface CustomIndicatorStyle {
    color?: string;
    lineWidth?: number;
    display?: 'overlay' | 'pane';
    outputs?: Record<string, CustomOutputStyle>;
    bands?: Array<{
        upper: string;
        lower: string;
        color?: string;
        alpha?: number;
    }>;
    zones?: CustomZoneSpec[];
    draw?: CustomDrawStyle;
}
export interface CustomZoneSpec {
    trigger: string;
    top: string;
    bottom: string;
    until?: string;
    extend?: number;
    color?: string;
    kind?: 'bull' | 'bear';
    label?: string;
}
export const CUSTOM_ZONE_MAX_SPECS = 8;
export const CUSTOM_ZONE_MAX_PER_SPEC = 200;
export const CUSTOM_ZONE_MAX_EXTEND = 1000;
export function buildCustomZones(specs: readonly CustomZoneSpec[] | undefined | null, values: Record<string, (number | null)[]>, n: number): Record<string, ICTZone[]> | undefined {
    if (!Array.isArray(specs) || specs.length === 0 || !values || n <= 0)
        return undefined;
    const truthy = (v: number | null | undefined): boolean => v !== null && v !== undefined && v !== 0 && Number.isFinite(v);
    const finite = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
    const out: Record<string, ICTZone[]> = {};
    const list = specs.slice(0, CUSTOM_ZONE_MAX_SPECS);
    for (let specIdx = 0; specIdx < list.length; specIdx++) {
        const spec = list[specIdx];
        if (!spec || typeof spec !== 'object')
            continue;
        const trig = values[spec.trigger];
        const topS = values[spec.top];
        const botS = values[spec.bottom];
        if (!Array.isArray(trig) || !Array.isArray(topS) || !Array.isArray(botS))
            continue;
        const untilS = spec.until ? values[spec.until] : undefined;
        const type: 'bull' | 'bear' = spec.kind === 'bear' ? 'bear' : 'bull';
        const extend = typeof spec.extend === 'number' && Number.isFinite(spec.extend)
            ? Math.max(1, Math.min(CUSTOM_ZONE_MAX_EXTEND, Math.floor(spec.extend)))
            : undefined;
        const color = typeof spec.color === 'string' && spec.color.length > 0 ? spec.color : undefined;
        const label = typeof spec.label === 'string' && spec.label.length > 0 ? spec.label.slice(0, 8) : undefined;
        const zones: ICTZone[] = [];
        for (let i = 0; i < n; i++) {
            if (!truthy(trig[i]))
                continue;
            const top = topS[i];
            const bottom = botS[i];
            if (!finite(top) || !finite(bottom))
                continue;
            const hi = Math.max(top, bottom);
            const lo = Math.min(top, bottom);
            let endIdx = extend !== undefined ? Math.min(n - 1, i + extend) : n - 1;
            if (Array.isArray(untilS)) {
                const cap = endIdx;
                for (let j = i + 1; j <= cap; j++) {
                    if (truthy(untilS[j])) {
                        endIdx = j;
                        break;
                    }
                }
            }
            const z: ICTZone = { top: hi, bottom: lo, startIdx: i, endIdx, type };
            if (color)
                z.color = color;
            if (label)
                z.label = label;
            zones.push(z);
        }
        const capped = zones.length > CUSTOM_ZONE_MAX_PER_SPEC
            ? zones.slice(zones.length - CUSTOM_ZONE_MAX_PER_SPEC)
            : zones;
        if (capped.length > 0)
            out[`custom_zone_${specIdx}`] = capped;
    }
    return Object.keys(out).length > 0 ? out : undefined;
}
export interface CustomIndicatorDef {
    id: string;
    name: string;
    formula: string;
    params?: Record<string, number> | null;
    style?: CustomIndicatorStyle | null;
    origin?: string | null;
    kind?: 'formula' | 'code' | null;
    outputs?: readonly string[] | null;
}
export type CustomCodeSeriesProvider = (fullId: string, candles: ReadonlyArray<{
    time: number;
    volume?: number;
}>, params?: Readonly<Record<string, unknown>> | null) => Record<string, (number | null)[]> | null;
export interface RegisterCustomIndicatorsOptions {
    getCodeSeries?: CustomCodeSeriesProvider;
}
const CODE_OUTPUT_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/;
const CODE_MAX_OUTPUTS = 16;
function cleanCodeOutputs(raw: unknown): string[] {
    if (!Array.isArray(raw))
        return [];
    const out: string[] = [];
    for (const n of raw) {
        if (typeof n !== 'string' || !CODE_OUTPUT_NAME_RE.test(n) || n === '__proto__' || out.includes(n))
            continue;
        out.push(n);
        if (out.length >= CODE_MAX_OUTPUTS)
            break;
    }
    return out;
}
export function buildCustomRenderMeta(style: CustomIndicatorStyle | null | undefined, outputNames: readonly string[]): IndicatorRenderMeta | undefined {
    if (!style || typeof style !== 'object')
        return undefined;
    const declared = new Set(outputNames);
    const render: IndicatorRenderMeta = {};
    const series: Record<string, {
        width?: number;
        dash?: number[];
        alpha?: number;
        hidden?: boolean;
    }> = {};
    const seriesColors: Record<string, string> = {};
    const shift: Record<string, number | {
        param: string;
        negate?: boolean;
    }> = {};
    const dots: string[] = [];
    let histogram: {
        key: string;
        mode?: 'sign' | 'delta';
    } | undefined;
    if (style.outputs && typeof style.outputs === 'object') {
        for (const [name, raw] of Object.entries(style.outputs)) {
            if (!declared.has(name) || !raw || typeof raw !== 'object')
                continue;
            const s = raw as CustomOutputStyle;
            const entry: {
                width?: number;
                dash?: number[];
                hidden?: boolean;
            } = {};
            if (typeof s.lineWidth === 'number' && Number.isFinite(s.lineWidth))
                entry.width = s.lineWidth;
            if (Array.isArray(s.dash) && s.dash.length > 0)
                entry.dash = s.dash.slice();
            if (s.hidden === true)
                entry.hidden = true;
            if (entry.width !== undefined || entry.dash !== undefined || entry.hidden !== undefined) {
                series[name] = entry;
            }
            if (typeof s.color === 'string' && s.color.length > 0)
                seriesColors[name] = s.color;
            if (typeof s.shift === 'number' && Number.isFinite(s.shift))
                shift[name] = Math.round(s.shift);
            if (s.renderType === 'dots')
                dots.push(name);
        }
        const outs = style.outputs as Record<string, unknown>;
        for (const name of outputNames) {
            const raw = Object.prototype.hasOwnProperty.call(outs, name) ? outs[name] : undefined;
            if (!raw || typeof raw !== 'object')
                continue;
            const s = raw as CustomOutputStyle;
            if (s.renderType === 'histogram' && s.hidden !== true && !histogram)
                histogram = { key: name };
        }
    }
    if (Array.isArray(style.bands)) {
        const bands = style.bands
            .filter(b => b && declared.has(b.upper) && declared.has(b.lower))
            .map(b => {
            const band: {
                upper: string;
                lower: string;
                alpha?: number;
                bullColor?: string;
                bearColor?: string;
            } = {
                upper: b.upper, lower: b.lower,
            };
            if (typeof b.alpha === 'number' && Number.isFinite(b.alpha))
                band.alpha = b.alpha;
            if (typeof b.color === 'string' && b.color.length > 0) {
                band.bullColor = b.color;
                band.bearColor = b.color;
            }
            return band;
        });
        if (bands.length > 0)
            render.bands = bands;
    }
    if (Object.keys(series).length > 0)
        render.series = series;
    if (Object.keys(seriesColors).length > 0)
        render.seriesColors = seriesColors;
    if (Object.keys(shift).length > 0)
        render.shift = shift;
    if (dots.length > 0)
        render.dots = dots;
    if (histogram)
        render.histogram = histogram;
    return Object.keys(render).length > 0 ? render : undefined;
}
export interface RegisterCustomIndicatorsResult {
    registered: string[];
    failed: Array<{
        id: string;
        error: string;
    }>;
}
export function customIndicatorId(rawId: string): string {
    return rawId.startsWith(CUSTOM_INDICATOR_PREFIX) ? rawId : `${CUSTOM_INDICATOR_PREFIX}${rawId}`;
}
export function isCustomIndicatorId(id: string): boolean {
    return typeof id === 'string' && id.startsWith(CUSTOM_INDICATOR_PREFIX);
}
export function registerCustomIndicators(defs: readonly CustomIndicatorDef[], opts: RegisterCustomIndicatorsOptions = {}): RegisterCustomIndicatorsResult {
    const registered: string[] = [];
    const failed: Array<{
        id: string;
        error: string;
    }> = [];
    for (const def of Array.isArray(defs) ? defs : []) {
        if (!def || typeof def.id !== 'string' || def.id.length === 0)
            continue;
        const fullId = customIndicatorId(def.id);
        if (def.kind === 'code') {
            const outputs = cleanCodeOutputs(def.outputs);
            if (outputs.length === 0) {
                failed.push({ id: fullId, error: '[E_CODE_OUTPUTS] code algorithm without declared outputs' });
                continue;
            }
            const provider = opts.getCodeSeries;
            if (typeof provider !== 'function') {
                failed.push({ id: fullId, error: '[E_CODE_PROVIDER] no series provider for code algorithms' });
                continue;
            }
            const stored = def.params && typeof def.params === 'object' ? def.params : {};
            const paramSpecs = Object.entries(stored)
                .filter(([, v]) => typeof v === 'number' && Number.isFinite(v))
                .map(([key, v]) => ({ key, label: key, type: 'number' as const, default: v as number }));
            const render = buildCustomRenderMeta(def.style, outputs);
            const name = typeof def.name === 'string' && def.name.trim().length > 0 ? def.name.trim() : fullId;
            const meta: IndicatorMeta = {
                id: fullId,
                name,
                category: 'custom',
                description: name,
                outputs: outputs.slice(),
                params: paramSpecs,
                defaultVisible: true,
                ...(render ? { render } : {}),
            };
            const idx = INDICATOR_REGISTRY.findIndex(m => m.id === fullId);
            if (idx >= 0)
                INDICATOR_REGISTRY[idx] = meta;
            else
                INDICATOR_REGISTRY.push(meta);
            INDICATOR_BY_ID[fullId] = meta;
            const zoneSpecs = def.style && typeof def.style === 'object' && Array.isArray(def.style.zones)
                ? def.style.zones
                : undefined;
            CUSTOM_CODE_STORED_PARAMS.set(fullId, stored);
            setCustomCompute(fullId, (candles, params) => {
                const n = Array.isArray(candles) ? candles.length : 0;
                const merged = mergeCodeParams(stored, params);
                let got: Record<string, (number | null)[]> | null = null;
                try {
                    got = provider(fullId, Array.isArray(candles) ? candles : [], merged);
                }
                catch {
                    got = null;
                }
                const values: Record<string, (number | null)[]> = {};
                for (const out of outputs) {
                    const series = got?.[out];
                    values[out] = Array.isArray(series) && series.length === n
                        ? series.map(v => (typeof v === 'number' && Number.isFinite(v) ? v : null))
                        : new Array<number | null>(n).fill(null);
                }
                const res = { id: fullId, values };
                if (zoneSpecs) {
                    const zones = buildCustomZones(zoneSpecs, values, n);
                    if (zones)
                        return { ...res, zones } as any;
                }
                return res as any;
            });
            registered.push(fullId);
            continue;
        }
        const compiled = compileFormula(String(def.formula ?? ''), PUBLIC_REGISTRY);
        if (!compiled.ok) {
            failed.push({ id: fullId, error: `[${compiled.error.code}] ${compiled.error.hint}` });
            continue;
        }
        const formula = compiled.formula;
        const overrides = def.params && typeof def.params === 'object' ? def.params : {};
        const render = buildCustomRenderMeta(def.style, formula.outputNames);
        const meta: IndicatorMeta = {
            id: fullId,
            name: typeof def.name === 'string' && def.name.trim().length > 0 ? def.name.trim() : fullId,
            category: 'custom',
            description: def.formula.length > 120 ? `${def.formula.slice(0, 117)}…` : def.formula,
            outputs: formula.outputNames.slice(),
            params: formula.params.map(p => ({
                key: p.name,
                label: p.name,
                type: 'number' as const,
                default: typeof overrides[p.name] === 'number' && Number.isFinite(overrides[p.name])
                    ? (overrides[p.name] as number)
                    : p.default,
            })),
            defaultVisible: true,
            ...(render ? { render } : {}),
        };
        const idx = INDICATOR_REGISTRY.findIndex(m => m.id === fullId);
        if (idx >= 0)
            INDICATOR_REGISTRY[idx] = meta;
        else
            INDICATOR_REGISTRY.push(meta);
        INDICATOR_BY_ID[fullId] = meta;
        const zoneSpecs = def.style && typeof def.style === 'object' && Array.isArray(def.style.zones)
            ? def.style.zones
            : undefined;
        CUSTOM_CODE_STORED_PARAMS.delete(fullId);
        setCustomCompute(fullId, (candles, params) => {
            const paramValues: Record<string, number> = {};
            for (const spec of formula.params) {
                const v = params?.[spec.name];
                const metaDefault = meta.params.find(p => p.key === spec.name)?.default;
                paramValues[spec.name] =
                    typeof v === 'number' && Number.isFinite(v) ? v
                        : typeof metaDefault === 'number' ? metaDefault
                            : spec.default;
            }
            const res = evaluateFormula(formula, candles, { calculateIndicator, paramValues, id: fullId });
            if (zoneSpecs) {
                const zones = buildCustomZones(zoneSpecs, res.values, Array.isArray(candles) ? candles.length : 0);
                if (zones)
                    return { ...res, zones };
            }
            return res;
        });
        registered.push(fullId);
    }
    return { registered, failed };
}
export function unregisterCustomIndicator(rawId: string): boolean {
    const fullId = customIndicatorId(rawId);
    const idx = INDICATOR_REGISTRY.findIndex(m => m.id === fullId);
    if (idx >= 0)
        INDICATOR_REGISTRY.splice(idx, 1);
    const hadRecord = fullId in INDICATOR_BY_ID;
    if (hadRecord)
        delete INDICATOR_BY_ID[fullId];
    const hadCompute = hasCustomCompute(fullId);
    deleteCustomCompute(fullId);
    CUSTOM_CODE_STORED_PARAMS.delete(fullId);
    return idx >= 0 || hadRecord || hadCompute;
}
export function pruneOrphanCustomIds<T extends {
    id: string;
}>(active: readonly T[], validCustomIds: ReadonlySet<string>): {
    kept: T[];
    removed: T[];
} {
    const kept: T[] = [];
    const removed: T[] = [];
    for (const item of Array.isArray(active) ? active : []) {
        if (isCustomIndicatorId(item.id) && !validCustomIds.has(item.id))
            removed.push(item);
        else
            kept.push(item);
    }
    return { kept, removed };
}
