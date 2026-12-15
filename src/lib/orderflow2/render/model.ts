import { ofBinOf, ofImbalances, type OfCandle, type OfEvent, type OfLevel } from '@tp/types';
export interface XrayCandle {
    readonly src: OfCandle;
    readonly t: number;
    readonly tfMs: number;
    readonly o: number;
    readonly h: number;
    readonly l: number;
    readonly c: number;
    readonly live: boolean;
    readonly bin: number;
    readonly levels: ReadonlyArray<OfLevel>;
    readonly buy: number;
    readonly sell: number;
    readonly delta: number;
    readonly poc: number;
    readonly maxLevel: number;
    readonly sig: number;
    imb: Int8Array;
    imbRatio: number;
    imbMin: number;
    txtLocale: string | null;
    sellTxt: string[] | null;
    buyTxt: string[] | null;
}
export interface XrayZone {
    readonly ci: number;
    readonly dir: 1 | -1;
    readonly lo: number;
    readonly hi: number;
    readonly n: number;
    readonly endCi: number;
}
export interface XrayBigTrade {
    readonly t: number;
    readonly price: number;
    readonly side: 'buy' | 'sell';
    readonly usd: number;
    readonly qty: number;
    readonly basis: 'book' | 'tape';
}
export interface XrayModel {
    readonly bin: number;
    readonly candles: ReadonlyArray<XrayCandle>;
    readonly byTime: ReadonlyMap<number, number>;
    readonly vmax: number;
    readonly vmid: number;
    readonly zones: ReadonlyArray<XrayZone>;
    readonly big: ReadonlyArray<XrayBigTrade>;
    readonly rev: number;
    readonly styleSig: number;
}
export interface XrayModelOptions {
    bin: number;
    imbalanceRatio: number;
    bigTradeUsd: number;
}
export const MAX_BIG = 2000;
export const STACK_MIN = 3;
const EMPTY_LEVELS: ReadonlyArray<OfLevel> = Object.freeze([]);
function sameBin(a: number, b: number): boolean {
    return Math.abs(a - b) <= Math.max(a, b) * 1e-9;
}
export function rebinLevels(levels: ReadonlyArray<OfLevel>, from: number, to: number): ReadonlyArray<OfLevel> {
    if (levels.length === 0)
        return EMPTY_LEVELS;
    if (!(to > from) || sameBin(from, to))
        return levels;
    const out: OfLevel[] = [];
    let cur: OfLevel | null = null;
    for (const l of levels) {
        const p = ofBinOf(l.p + from * 1e-6, to);
        if (cur && cur.p === p) {
            cur.sell += l.sell;
            cur.buy += l.buy;
        }
        else {
            cur = { p, sell: l.sell, buy: l.buy };
            out.push(cur);
        }
    }
    return out;
}
export function candleSignature(src: OfCandle): number {
    const levels = src.levels ?? EMPTY_LEVELS;
    let s = src.t / 1e9 + src.o * 1.1 + src.h * 1.3 + src.l * 1.7 + src.c * 1.9 + src.trades * 7 + (src.live ? 0.5 : 0) + src.bin * 13;
    for (let i = 0; i < levels.length; i++)
        s = s * 1.000001 + levels[i].sell * (i + 3) + levels[i].buy * (i + 5) + levels[i].p * 1e-3;
    return s;
}
export function buildXrayCandle(src: OfCandle, bin: number): XrayCandle {
    const native = src.bin > 0 ? src.bin : bin;
    const levels = rebinLevels(src.levels ?? EMPTY_LEVELS, native, Math.max(bin, native));
    let poc = levels.length > 0 ? levels[0].p : src.poc;
    let maxLevel = 0;
    let buy = 0;
    let sell = 0;
    for (const l of levels) {
        const v = l.sell + l.buy;
        if (v > maxLevel) {
            maxLevel = v;
            poc = l.p;
        }
        buy += l.buy;
        sell += l.sell;
    }
    return {
        src, t: src.t, tfMs: src.tfMs, o: src.o, h: src.h, l: src.l, c: src.c, live: src.live === true,
        bin: Math.max(bin, native), levels, buy, sell, delta: buy - sell, poc, maxLevel,
        sig: candleSignature(src),
        imb: new Int8Array(levels.length), imbRatio: NaN, imbMin: NaN,
        txtLocale: null, sellTxt: null, buyTxt: null,
    };
}
function pct(sorted: ReadonlyArray<number>, q: number): number {
    if (sorted.length === 0)
        return 0;
    return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * q)))];
}
function scaleStats(candles: ReadonlyArray<XrayCandle>): {
    vmax: number;
    vmid: number;
} {
    const all: number[] = [];
    for (const c of candles)
        for (const l of c.levels) {
            all.push(l.sell, l.buy);
        }
    all.sort((a, b) => a - b);
    return { vmax: pct(all, 0.975) || 1, vmid: pct(all, 0.62) || 0 };
}
function zonesOf(candles: ReadonlyArray<XrayCandle>): XrayZone[] {
    const out: XrayZone[] = [];
    for (let i = 0; i < candles.length; i++) {
        const c = candles[i];
        const lv = c.levels;
        let run = 0;
        let dir = 0;
        for (let j = 0; j <= lv.length; j++) {
            const d = j < lv.length ? c.imb[j] : 0;
            const contiguous = j > 0 && j < lv.length && lv[j].p - lv[j - 1].p <= c.bin * 1.5;
            if (d !== 0 && d === dir && contiguous)
                run++;
            else {
                if (dir !== 0 && run >= STACK_MIN) {
                    const lo = lv[j - run].p;
                    const hi = Math.round((lv[j - 1].p + c.bin) * 1e8) / 1e8;
                    let endCi = -1;
                    for (let k = i + 1; k < candles.length; k++) {
                        const n = candles[k];
                        if (dir > 0 ? n.l < lo : n.h > hi) {
                            endCi = k;
                            break;
                        }
                    }
                    out.push({ ci: i, dir: dir as 1 | -1, lo, hi, n: run, endCi });
                }
                dir = d;
                run = d !== 0 ? 1 : 0;
            }
        }
    }
    return out;
}
function bigTrades(events: ReadonlyArray<OfEvent>, minUsd: number, from: number, to: number): XrayBigTrade[] {
    const out: XrayBigTrade[] = [];
    for (const e of events) {
        if (e.kind !== 'big_trade' || !(e.usd >= minUsd) || !(e.t >= from && e.t < to))
            continue;
        if (e.side !== 'buy' && e.side !== 'sell')
            continue;
        out.push({ t: e.t, price: e.price, side: e.side, usd: e.usd, qty: e.qty, basis: e.basis });
    }
    out.sort((a, b) => b.usd - a.usd || a.t - b.t);
    if (out.length > MAX_BIG)
        out.length = MAX_BIG;
    return out;
}
let modelRevSeq = 0;
export function buildXrayModel(prev: XrayModel | null, src: ReadonlyArray<OfCandle>, events: ReadonlyArray<OfEvent>, opts: XrayModelOptions): XrayModel {
    const bin = opts.bin;
    const reuse = prev !== null && sameBin(prev.bin, bin);
    const prevIdx = reuse ? prev.byTime : null;
    const candles: XrayCandle[] = new Array(src.length);
    let changed = !reuse || prev.candles.length !== src.length;
    let closedChanged = changed;
    for (let i = 0; i < src.length; i++) {
        const s = src[i];
        const pi = prevIdx ? prevIdx.get(s.t) : undefined;
        const old = pi !== undefined ? prev!.candles[pi] : undefined;
        if (old && (old.src === s || old.sig === candleSignature(s))) {
            candles[i] = old;
            if (pi !== i)
                changed = true;
        }
        else {
            candles[i] = buildXrayCandle(s, bin);
            changed = true;
            if (!candles[i].live || (old && !old.live))
                closedChanged = true;
        }
    }
    const evFrom = src.length > 0 ? src[0].t : 0;
    const evTo = src.length > 0 ? src[src.length - 1].t + Math.max(1, src[src.length - 1].tfMs) : 0;
    const big = bigTrades(events, opts.bigTradeUsd, evFrom, evTo);
    const bigSame = reuse && prev.big.length === big.length && prev.big.every((b, i) => b.t === big[i].t && b.usd === big[i].usd && b.price === big[i].price);
    let vmax = reuse ? prev.vmax : 1;
    let vmid = reuse ? prev.vmid : 0;
    if (closedChanged || !reuse) {
        const st = scaleStats(candles);
        vmax = st.vmax;
        vmid = st.vmid;
    }
    let imbChanged = false;
    for (const c of candles) {
        if (c.imbRatio !== opts.imbalanceRatio || c.imbMin !== vmid) {
            c.imb = ofImbalances(c.levels, opts.imbalanceRatio, vmid);
            c.imbRatio = opts.imbalanceRatio;
            c.imbMin = vmid;
            imbChanged = true;
        }
    }
    if (!changed && !imbChanged && bigSame && prev !== null && prev.vmax === vmax && prev.vmid === vmid)
        return prev;
    let sameTimes = reuse && prev.candles.length === candles.length;
    for (let i = 0; sameTimes && i < candles.length; i++)
        if (prev!.candles[i].t !== candles[i].t)
            sameTimes = false;
    let byTime: ReadonlyMap<number, number>;
    if (sameTimes)
        byTime = prev!.byTime;
    else {
        const m = new Map<number, number>();
        for (let i = 0; i < candles.length; i++)
            m.set(candles[i].t, i);
        byTime = m;
    }
    return {
        bin, candles, byTime, vmax, vmid,
        zones: zonesOf(candles),
        big: bigSame ? prev!.big : big,
        rev: ++modelRevSeq,
        styleSig: vmax * 1.37 + vmid * 0.73 + bin * 11 + opts.imbalanceRatio * 101,
    };
}
export interface XrayView {
    first: number;
    last: number;
    modelRev: number;
    p0: number;
    bins: number;
    sell: Float64Array;
    buy: Float64Array;
    pmax: number;
    hasValue: boolean;
    pocMid: number;
    vaTop: number;
    vaBottom: number;
    cvd: Float64Array;
    cvdMin: number;
    cvdMax: number;
    dmax: number;
    totBuy: number;
    totSell: number;
    heaviest: number;
}
export const PROFILE_MAX_BINS = 20000;
export function createXrayView(): XrayView {
    return {
        first: 0, last: -1, modelRev: -1, p0: 0, bins: 0,
        sell: new Float64Array(256), buy: new Float64Array(256), pmax: 0, hasValue: false,
        pocMid: NaN, vaTop: NaN, vaBottom: NaN,
        cvd: new Float64Array(256), cvdMin: 0, cvdMax: 0, dmax: 0, totBuy: 0, totSell: 0, heaviest: -1,
    };
}
function grow(a: Float64Array, n: number): Float64Array {
    if (a.length >= n)
        return a;
    let cap = a.length;
    while (cap < n)
        cap *= 2;
    return new Float64Array(cap);
}
export function computeXrayView(model: XrayModel, first: number, last: number, v: XrayView): boolean {
    if (v.modelRev === model.rev && v.first === first && v.last === last)
        return false;
    v.modelRev = model.rev;
    v.first = first;
    v.last = last;
    v.hasValue = false;
    v.pmax = 0;
    v.bins = 0;
    v.totBuy = 0;
    v.totSell = 0;
    v.dmax = 0;
    v.heaviest = -1;
    v.cvdMin = 0;
    v.cvdMax = 0;
    if (first > last || first < 0 || last >= model.candles.length)
        return true;
    const bin = model.bin;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = first; i <= last; i++) {
        const lv = model.candles[i].levels;
        if (lv.length === 0)
            continue;
        if (lv[0].p < lo)
            lo = lv[0].p;
        if (lv[lv.length - 1].p > hi)
            hi = lv[lv.length - 1].p;
    }
    const n = last - first + 1;
    v.cvd = grow(v.cvd, n);
    let cvd = 0;
    for (let i = first; i <= last; i++) {
        const c = model.candles[i];
        cvd += c.delta;
        v.cvd[i - first] = cvd;
        if (cvd < v.cvdMin)
            v.cvdMin = cvd;
        if (cvd > v.cvdMax)
            v.cvdMax = cvd;
        const ad = Math.abs(c.delta);
        if (ad > v.dmax) {
            v.dmax = ad;
            v.heaviest = i;
        }
        v.totBuy += c.buy;
        v.totSell += c.sell;
    }
    if (!(hi >= lo))
        return true;
    const bins = Math.round((hi - lo) / bin) + 1;
    if (!(bins > 0) || bins > PROFILE_MAX_BINS)
        return true;
    v.p0 = lo;
    v.bins = bins;
    v.sell = grow(v.sell, bins);
    v.buy = grow(v.buy, bins);
    v.sell.fill(0, 0, bins);
    v.buy.fill(0, 0, bins);
    for (let i = first; i <= last; i++) {
        for (const l of model.candles[i].levels) {
            const k = Math.round((l.p - lo) / bin);
            if (k < 0 || k >= bins)
                continue;
            v.sell[k] += l.sell;
            v.buy[k] += l.buy;
        }
    }
    let tot = 0;
    let k = 0;
    for (let i = 0; i < bins; i++) {
        const t = v.sell[i] + v.buy[i];
        tot += t;
        if (t > v.sell[k] + v.buy[k])
            k = i;
    }
    v.pmax = v.sell[k] + v.buy[k];
    if (!(tot > 0))
        return true;
    let a = k;
    let b = k;
    let acc = v.pmax;
    while (acc < tot * 0.7 && (a > 0 || b < bins - 1)) {
        const up = b < bins - 1 ? v.sell[b + 1] + v.buy[b + 1] : -1;
        const dn = a > 0 ? v.sell[a - 1] + v.buy[a - 1] : -1;
        if (up >= dn) {
            b++;
            acc += up;
        }
        else {
            a--;
            acc += dn;
        }
    }
    v.hasValue = true;
    v.pocMid = lo + (k + 0.5) * bin;
    v.vaTop = Math.round((lo + (b + 1) * bin) * 1e8) / 1e8;
    v.vaBottom = Math.round((lo + a * bin) * 1e8) / 1e8;
    return true;
}
