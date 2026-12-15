import type { OHLCV, VolumeProfileBin, SdProfileData, SdZone } from '@tp/types';
export type SdSource = 'tick_rule' | 'polarity' | 'pressure';
export type SdMode = 'visible' | 'rolling' | 'session';
export const DEFAULT_SD_ROWS = 24;
export const DEFAULT_SD_VALUE_AREA = 70;
export const DEFAULT_SD_THRESHOLD = 15;
export const DEFAULT_SD_SOURCE: SdSource = 'polarity';
export const DEFAULT_SD_MODE: SdMode = 'visible';
export const DEFAULT_SD_LOOKBACK = 200;
const MAX_ROWS = 400;
function isSource(v: unknown): v is SdSource {
    return v === 'tick_rule' || v === 'polarity' || v === 'pressure';
}
function isMode(v: unknown): v is SdMode {
    return v === 'visible' || v === 'rolling' || v === 'session';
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
export function splitBuySell(c: OHLCV, prevClose: number | null, source: SdSource): {
    buy: number;
    sell: number;
} {
    const v = Number.isFinite(c.volume) ? c.volume : 0;
    if (v <= 0)
        return { buy: 0, sell: 0 };
    if (source === 'polarity') {
        return c.close >= c.open ? { buy: v, sell: 0 } : { buy: 0, sell: v };
    }
    if (source === 'pressure') {
        const range = c.high - c.low;
        if (!(range > 0))
            return { buy: v, sell: 0 };
        const buy = v * ((c.close - c.low) / range);
        return { buy, sell: v - buy };
    }
    if (prevClose === null)
        return { buy: v, sell: 0 };
    if (c.close > prevClose)
        return { buy: v, sell: 0 };
    if (c.close < prevClose)
        return { buy: 0, sell: v };
    return { buy: v, sell: 0 };
}
export function computeSdProfileCore(window: ReadonlyArray<OHLCV>, rows: number, valueAreaPct: number, source: SdSource): SdProfileData {
    const r = Math.max(1, Math.min(MAX_ROWS, Math.floor(rows)));
    const vaPct = Math.max(1, Math.min(100, valueAreaPct));
    const endIdx = Math.max(0, window.length - 1);
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of window) {
        if (c.low < lo)
            lo = c.low;
        if (c.high > hi)
            hi = c.high;
    }
    if (window.length === 0 || !Number.isFinite(lo) || !Number.isFinite(hi) || hi === lo) {
        const flat = Number.isFinite(lo) ? lo : 0;
        return {
            bins: [], poc: flat, vah: flat, val: flat,
            pocIdx: 0, vaLowIdx: 0, vaHighIdx: 0, startIdx: 0, endIdx, binWidth: 0,
            supply: null, demand: null, sentiment: 0, buyTotal: 0, sellTotal: 0, source, mode: 'visible',
        };
    }
    const bw = (hi - lo) / r;
    const vol = new Array<number>(r).fill(0);
    const buy = new Array<number>(r).fill(0);
    const sell = new Array<number>(r).fill(0);
    let prevClose: number | null = null;
    for (let i = 0; i < window.length; i++) {
        const c = window[i];
        const split = splitBuySell(c, prevClose, source);
        prevClose = c.close;
        const v = split.buy + split.sell;
        if (v === 0)
            continue;
        const buyRatio = v > 0 ? split.buy / v : 0;
        if (c.low === c.high) {
            let idx = Math.floor((c.low - lo) / bw);
            if (idx < 0)
                idx = 0;
            if (idx > r - 1)
                idx = r - 1;
            vol[idx] += v;
            buy[idx] += v * buyRatio;
            sell[idx] += v * (1 - buyRatio);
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
                buy[b] += share * buyRatio;
                sell[b] += share * (1 - buyRatio);
            }
        }
    }
    let total = 0;
    let buyTotal = 0;
    let sellTotal = 0;
    for (let b = 0; b < r; b++) {
        total += vol[b];
        buyTotal += buy[b];
        sellTotal += sell[b];
    }
    const bins: VolumeProfileBin[] = new Array(r);
    for (let b = 0; b < r; b++) {
        bins[b] = {
            price: lo + (b + 0.5) * bw, low: lo + b * bw, high: lo + (b + 1) * bw,
            volume: vol[b], buyVol: buy[b], sellVol: sell[b],
        };
    }
    const sentiment = total > 0 ? (buyTotal - sellTotal) / total : 0;
    if (total === 0) {
        return {
            bins, poc: (lo + hi) / 2, vah: hi, val: lo,
            pocIdx: 0, vaLowIdx: 0, vaHighIdx: r - 1, startIdx: 0, endIdx, binWidth: bw,
            supply: null, demand: null, sentiment: 0, buyTotal: 0, sellTotal: 0, source, mode: 'visible',
        };
    }
    let pocIdx = 0;
    let maxVol = -Infinity;
    for (let b = 0; b < r; b++) {
        if (vol[b] > maxVol) {
            maxVol = vol[b];
            pocIdx = b;
        }
    }
    const poc = lo + (pocIdx + 0.5) * bw;
    let upper = pocIdx;
    let lower = pocIdx;
    let cum = vol[pocIdx];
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
    return {
        bins, poc, vah, val, pocIdx, vaLowIdx: lower, vaHighIdx: upper,
        startIdx: 0, endIdx, binWidth: bw,
        supply: null, demand: null, sentiment, buyTotal, sellTotal, source, mode: 'visible',
    };
}
export function computeSupplyDemand(profile: SdProfileData, thresholdPct: number): {
    supply: SdZone | null;
    demand: SdZone | null;
} {
    const bins = profile.bins;
    const r = bins.length;
    if (r === 0)
        return { supply: null, demand: null };
    let total = 0;
    for (const b of bins)
        total += b.volume;
    if (!(total > 0))
        return { supply: null, demand: null };
    const thresh = (Math.max(0, Math.min(100, thresholdPct)) / 100) * total;
    let sVol = 0;
    let sLo = r - 1;
    for (let b = r - 1; b >= 0; b--) {
        if (b < r - 1 && sVol + bins[b].volume > thresh)
            break;
        sVol += bins[b].volume;
        sLo = b;
    }
    const supply: SdZone = {
        kind: 'supply',
        top: bins[r - 1].high,
        bottom: bins[sLo].low,
        origin: bins[sLo].low,
        binLo: sLo, binHi: r - 1,
        volume: sVol,
        originIdx: profile.startIdx, endIdx: profile.endIdx, mitigated: false,
    };
    let dVol = 0;
    let dHi = 0;
    for (let b = 0; b < r; b++) {
        if (b > 0 && dVol + bins[b].volume > thresh)
            break;
        dVol += bins[b].volume;
        dHi = b;
    }
    const demand: SdZone = {
        kind: 'demand',
        top: bins[dHi].high,
        bottom: bins[0].low,
        origin: bins[dHi].high,
        binLo: 0, binHi: dHi,
        volume: dVol,
        originIdx: profile.startIdx, endIdx: profile.endIdx, mitigated: false,
    };
    return { supply, demand };
}
export function candleInZone(c: OHLCV, zone: SdZone): boolean {
    return c.low <= zone.top && c.high >= zone.bottom;
}
export function isZoneMitigated(zone: SdZone, candles: ReadonlyArray<OHLCV>, fromIdx: number, toIdx: number): boolean {
    const lo = Math.max(0, fromIdx + 1);
    const hi = Math.min(candles.length - 1, toIdx);
    for (let i = lo; i <= hi; i++) {
        const c = candles[i];
        if (c && candleInZone(c, zone))
            return true;
    }
    return false;
}
export class IncrementalProfile {
    private win: OHLCV[] = [];
    private cache: SdProfileData | null = null;
    private dirty = true;
    constructor(private readonly rows: number, private readonly valueArea: number, private readonly source: SdSource) { }
    get size(): number { return this.win.length; }
    push(c: OHLCV): void { this.win.push(c); this.dirty = true; }
    shift(): void { if (this.win.length > 0) {
        this.win.shift();
        this.dirty = true;
    } }
    setWindow(candles: ReadonlyArray<OHLCV>): void { this.win = candles.slice(); this.dirty = true; }
    snapshot(): SdProfileData {
        if (this.dirty || this.cache === null) {
            this.cache = computeSdProfileCore(this.win, this.rows, this.valueArea, this.source);
            this.dirty = false;
        }
        return this.cache;
    }
}
export interface SdSeriesOptions {
    rows?: number;
    valueArea?: number;
    source?: SdSource | string;
    sdThreshold?: number;
    mode?: SdMode | string;
    lookback?: number;
    startIdx?: number;
    endIdx?: number;
    from?: number;
}
export const SD_OUTPUT_KEYS = [
    'supply_top', 'supply_bottom', 'demand_top', 'demand_bottom',
    'poc', 'vah', 'val', 'sentiment', 'in_supply', 'in_demand',
] as const;
function emptySeries(n: number): Record<string, (number | null)[]> {
    return {
        supply_top: new Array<number | null>(n).fill(null),
        supply_bottom: new Array<number | null>(n).fill(null),
        demand_top: new Array<number | null>(n).fill(null),
        demand_bottom: new Array<number | null>(n).fill(null),
        poc: new Array<number | null>(n).fill(null),
        vah: new Array<number | null>(n).fill(null),
        val: new Array<number | null>(n).fill(null),
        sentiment: new Array<number | null>(n).fill(0),
        in_supply: new Array<number | null>(n).fill(0),
        in_demand: new Array<number | null>(n).fill(0),
    };
}
function fillRollingSeries(series: Record<string, (number | null)[]>, candles: ReadonlyArray<OHLCV>, rows: number, valueArea: number, source: SdSource, sdThreshold: number, lookback: number, from: number): void {
    const n = candles.length;
    if (from >= n)
        return;
    const r = Math.max(1, Math.min(MAX_ROWS, Math.floor(rows)));
    const vaPct = Math.max(1, Math.min(100, valueArea));
    const thresh01 = Math.max(0, Math.min(100, sdThreshold)) / 100;
    const startOf = (i: number): number => Math.max(0, i - lookback + 1);
    const first = startOf(from);
    const cap = Math.max(1, Math.min(lookback, n));
    const vEff = new Float64Array(n);
    const ratio = new Float64Array(n);
    const ratioC = new Float64Array(n);
    for (let j = first + 1; j < n; j++) {
        const split = splitBuySell(candles[j], candles[j - 1].close, source);
        const v = split.buy + split.sell;
        const br = v > 0 ? split.buy / v : 0;
        vEff[j] = v;
        ratio[j] = br;
        ratioC[j] = 1 - br;
    }
    const vol = new Float64Array(r);
    const buy = new Float64Array(r);
    const sell = new Float64Array(r);
    const edge = new Float64Array(r + 1);
    const keep = n - from > 32;
    const qShare = new Float64Array(keep ? r * cap : 0);
    const qIdx = new Int32Array(keep ? r * cap : 0);
    const qHead = new Int32Array(r);
    const qLen = new Int32Array(r);
    const cFirst = new Int32Array(cap);
    const cLast = new Int32Array(cap);
    let numeric = true;
    for (let j = first; j < n; j++) {
        const c = candles[j];
        if (typeof c.low !== 'number' || typeof c.high !== 'number') {
            numeric = false;
            break;
        }
    }
    const minQ = new Int32Array(numeric ? n : 0), maxQ = new Int32Array(numeric ? n : 0);
    let mh = 0, mt = 0, xh = 0, xt = 0, pushed = first;
    let lo = Infinity, hi = -Infinity, bw = 0;
    let curS = -1, curT = -1, filled = false;
    let s0 = -1, v0 = 0, r0 = 0, rc0 = 0;
    const add = (j: number, v: number, br: number, brc: number): void => {
        const c = candles[j];
        const slot = j % cap;
        cFirst[slot] = 0;
        cLast[slot] = -1;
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
            buy[idx] += v * br;
            sell[idx] += v * brc;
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
        let fst = -1, lst = -1;
        for (; b < r && edge[b] < c.high; b++) {
            const overlap = Math.min(c.high, edge[b + 1]) - Math.max(c.low, edge[b]);
            if (overlap > 0) {
                const share = v * (overlap / range);
                vol[b] += share;
                buy[b] += share * br;
                sell[b] += share * brc;
                if (keep) {
                    let p = qHead[b] + qLen[b];
                    if (p >= cap)
                        p -= cap;
                    qShare[b * cap + p] = share;
                    qIdx[b * cap + p] = j;
                    qLen[b]++;
                }
                if (fst < 0)
                    fst = b;
                lst = b;
            }
        }
        if (fst >= 0) {
            cFirst[slot] = fst;
            cLast[slot] = lst;
        }
    };
    const refold = (b: number): void => {
        let sv = 0, sb = 0, ss = 0, p = qHead[b];
        for (let k = qLen[b]; k > 0; k--) {
            const sh = qShare[b * cap + p], j = qIdx[b * cap + p];
            sv += sh;
            if (j === s0) {
                sb += sh * r0;
                ss += sh * rc0;
            }
            else {
                sb += sh * ratio[j];
                ss += sh * ratioC[j];
            }
            if (++p === cap)
                p = 0;
        }
        vol[b] = sv;
        buy[b] = sb;
        sell[b] = ss;
    };
    for (let i = from; i < n; i++) {
        const s = startOf(i);
        let wlo = Infinity, whi = -Infinity;
        if (numeric) {
            for (; pushed <= i; pushed++) {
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
            for (let j = s; j <= i; j++) {
                const c = candles[j];
                if (c.low < wlo)
                    wlo = c.low;
                if (c.high > whi)
                    whi = c.high;
            }
        }
        const c = candles[i];
        if (!Number.isFinite(wlo) || !Number.isFinite(whi) || whi === wlo) {
            const flat = Number.isFinite(wlo) ? wlo : 0;
            series.supply_top[i] = null;
            series.supply_bottom[i] = null;
            series.demand_top[i] = null;
            series.demand_bottom[i] = null;
            series.poc[i] = flat;
            series.vah[i] = flat;
            series.val[i] = flat;
            series.sentiment[i] = 0;
            series.in_supply[i] = 0;
            series.in_demand[i] = 0;
            filled = false;
            continue;
        }
        const sp = splitBuySell(candles[s], null, source);
        const fv = sp.buy + sp.sell;
        const fr = fv > 0 ? sp.buy / fv : 0;
        const sameRows = filled && Object.is(wlo, lo) && Object.is(whi, hi) && i === curT + 1;
        if (sameRows && s === curS) {
            add(i, vEff[i], ratio[i], ratioC[i]);
        }
        else if (keep && sameRows && s === curS + 1 && Object.is(fv, vEff[s])) {
            const ls = curS % cap, a0 = cFirst[ls], a1 = cLast[ls];
            for (let b = a0; b <= a1; b++) {
                if (qLen[b] > 0 && qIdx[b * cap + qHead[b]] === curS) {
                    qHead[b] = qHead[b] + 1 === cap ? 0 : qHead[b] + 1;
                    qLen[b]--;
                }
            }
            s0 = s;
            v0 = fv;
            r0 = fr;
            rc0 = 1 - fr;
            add(i, vEff[i], ratio[i], ratioC[i]);
            for (let b = a0; b <= a1; b++)
                refold(b);
            if (!Object.is(r0, ratio[s]) || !Object.is(rc0, ratioC[s])) {
                const fs = s % cap;
                for (let b = cFirst[fs]; b <= cLast[fs]; b++)
                    refold(b);
            }
        }
        else {
            lo = wlo;
            hi = whi;
            bw = (hi - lo) / r;
            for (let b = 0; b <= r; b++)
                edge[b] = lo + b * bw;
            vol.fill(0);
            buy.fill(0);
            sell.fill(0);
            qHead.fill(0);
            qLen.fill(0);
            s0 = s;
            v0 = fv;
            r0 = fr;
            rc0 = 1 - fr;
            add(s, v0, r0, rc0);
            for (let j = s + 1; j <= i; j++)
                add(j, vEff[j], ratio[j], ratioC[j]);
        }
        curS = s;
        curT = i;
        filled = true;
        let total = 0, buyTotal = 0, sellTotal = 0;
        for (let b = 0; b < r; b++) {
            total += vol[b];
            buyTotal += buy[b];
            sellTotal += sell[b];
        }
        const sentiment = total > 0 ? (buyTotal - sellTotal) / total : 0;
        let poc: number, vah: number, val: number;
        if (total === 0) {
            poc = (lo + hi) / 2;
            vah = hi;
            val = lo;
        }
        else {
            let pocIdx = 0;
            let maxVol = -Infinity;
            for (let b = 0; b < r; b++) {
                if (vol[b] > maxVol) {
                    maxVol = vol[b];
                    pocIdx = b;
                }
            }
            poc = lo + (pocIdx + 0.5) * bw;
            let upper = pocIdx;
            let lower = pocIdx;
            let cum = vol[pocIdx];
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
            vah = lo + (upper + 1) * bw;
            val = lo + lower * bw;
        }
        if (total > 0) {
            const thresh = thresh01 * total;
            let sVol = 0;
            let sLo = r - 1;
            for (let b = r - 1; b >= 0; b--) {
                if (b < r - 1 && sVol + vol[b] > thresh)
                    break;
                sVol += vol[b];
                sLo = b;
            }
            let dVol = 0;
            let dHi = 0;
            for (let b = 0; b < r; b++) {
                if (b > 0 && dVol + vol[b] > thresh)
                    break;
                dVol += vol[b];
                dHi = b;
            }
            const supplyTop = edge[r], supplyBottom = edge[sLo], demandTop = edge[dHi + 1], demandBottom = edge[0];
            series.supply_top[i] = supplyTop;
            series.supply_bottom[i] = supplyBottom;
            series.demand_top[i] = demandTop;
            series.demand_bottom[i] = demandBottom;
            series.in_supply[i] = c && c.low <= supplyTop && c.high >= supplyBottom ? 1 : 0;
            series.in_demand[i] = c && c.low <= demandTop && c.high >= demandBottom ? 1 : 0;
        }
        else {
            series.supply_top[i] = null;
            series.supply_bottom[i] = null;
            series.demand_top[i] = null;
            series.demand_bottom[i] = null;
            series.in_supply[i] = 0;
            series.in_demand[i] = 0;
        }
        series.poc[i] = poc;
        series.vah[i] = vah;
        series.val[i] = val;
        series.sentiment[i] = total === 0 ? 0 : sentiment;
    }
}
function fillRange(series: Record<string, (number | null)[]>, sd: SdProfileData, candles: ReadonlyArray<OHLCV>, from: number, to: number): void {
    const supply = sd.supply;
    const demand = sd.demand;
    for (let i = from; i <= to; i++) {
        series.supply_top[i] = supply ? supply.top : null;
        series.supply_bottom[i] = supply ? supply.bottom : null;
        series.demand_top[i] = demand ? demand.top : null;
        series.demand_bottom[i] = demand ? demand.bottom : null;
        series.poc[i] = sd.poc;
        series.vah[i] = sd.vah;
        series.val[i] = sd.val;
        series.sentiment[i] = sd.sentiment;
        const c = candles[i];
        series.in_supply[i] = supply && c && candleInZone(c, supply) ? 1 : 0;
        series.in_demand[i] = demand && c && candleInZone(c, demand) ? 1 : 0;
    }
}
export function computeSdSeries(candles: ReadonlyArray<OHLCV>, opts: SdSeriesOptions = {}): {
    values: Record<string, (number | null)[]>;
    sdProfile: SdProfileData | null;
} {
    const n = candles.length;
    const series = emptySeries(n);
    if (n === 0)
        return { values: series, sdProfile: null };
    const rows = clampInt(opts.rows, 1, MAX_ROWS, DEFAULT_SD_ROWS);
    const valueArea = clampNum(opts.valueArea, 1, 100, DEFAULT_SD_VALUE_AREA);
    const source: SdSource = isSource(opts.source) ? opts.source : DEFAULT_SD_SOURCE;
    const sdThreshold = clampNum(opts.sdThreshold, 1, 50, DEFAULT_SD_THRESHOLD);
    const mode: SdMode = isMode(opts.mode) ? opts.mode : DEFAULT_SD_MODE;
    const attachZones = (core: SdProfileData, base: number, mitFrom: number, mitTo: number): SdProfileData => {
        const sd: SdProfileData = { ...core, startIdx: base, endIdx: base + core.endIdx, mode };
        const zones = computeSupplyDemand(sd, sdThreshold);
        if (zones.supply) {
            zones.supply.originIdx = base;
            zones.supply.endIdx = sd.endIdx;
            zones.supply.mitigated = isZoneMitigated(zones.supply, candles, mitFrom, mitTo);
        }
        if (zones.demand) {
            zones.demand.originIdx = base;
            zones.demand.endIdx = sd.endIdx;
            zones.demand.mitigated = isZoneMitigated(zones.demand, candles, mitFrom, mitTo);
        }
        sd.supply = zones.supply;
        sd.demand = zones.demand;
        return sd;
    };
    if (mode === 'session') {
        const dayOf = (t: number) => Math.floor(t / 86400000);
        const segs: Array<{
            s: number;
            e: number;
        }> = [];
        let segStart = 0;
        let curDay = dayOf(candles[0].time);
        for (let i = 1; i < n; i++) {
            const d = dayOf(candles[i].time);
            if (d !== curDay) {
                segs.push({ s: segStart, e: i - 1 });
                segStart = i;
                curDay = d;
            }
        }
        segs.push({ s: segStart, e: n - 1 });
        let prevSd: SdProfileData | null = null;
        let lastCompleted: SdProfileData | null = null;
        for (let k = 0; k < segs.length; k++) {
            const seg = segs[k];
            if (prevSd)
                fillRange(series, prevSd, candles, seg.s, seg.e);
            const core = computeSdProfileCore(candles.slice(seg.s, seg.e + 1), rows, valueArea, source);
            const sd = attachZones(core, seg.s, seg.e, n - 1);
            lastCompleted = sd;
            prevSd = sd;
        }
        return { values: series, sdProfile: lastCompleted };
    }
    if (mode === 'rolling') {
        const lookback = clampInt(opts.lookback, 2, 5000, DEFAULT_SD_LOOKBACK);
        const from = typeof opts.from === 'number' && opts.from > 0 ? Math.floor(opts.from) : 0;
        fillRollingSeries(series, candles, rows, valueArea, source, sdThreshold, lookback, from);
        let lastSd: SdProfileData | null = null;
        if (n - 1 >= from) {
            const i = n - 1;
            const winStart = Math.max(0, i - lookback + 1);
            const core = computeSdProfileCore(candles.slice(winStart, i + 1), rows, valueArea, source);
            lastSd = attachZones(core, winStart, winStart, i);
        }
        return { values: series, sdProfile: lastSd };
    }
    const si = typeof opts.startIdx === 'number' ? Math.max(0, Math.floor(opts.startIdx)) : null;
    const ei = typeof opts.endIdx === 'number' ? Math.min(n - 1, Math.floor(opts.endIdx)) : null;
    const windowed = si != null && ei != null && ei >= si;
    const window = windowed ? candles.slice(si!, ei! + 1) : candles;
    const base = windowed ? si! : 0;
    const core = computeSdProfileCore(window, rows, valueArea, source);
    const sd = attachZones(core, base, base, windowed ? ei! : n - 1);
    fillRange(series, sd, candles, 0, n - 1);
    return { values: series, sdProfile: sd };
}
