import type { OHLCV, ChartPattern, ChartPatternFamily, PatternLine, PatternPoint } from '@tp/types';
export interface Pivot {
    idx: number;
    time: number;
    price: number;
    kind: 'H' | 'L';
    confirmedAt: number;
}
export interface AutoPatternFamilies {
    hs?: boolean;
    invHs?: boolean;
    double?: boolean;
    triangle?: boolean;
    wedge?: boolean;
    rectangle?: boolean;
}
export interface AutoPatternOptions {
    mode?: 'atr' | 'percent';
    deviation?: number;
    pivotArm?: number;
    minAccuracy?: number;
    includeInProgress?: boolean;
    families?: AutoPatternFamilies;
    maxPatterns?: number;
}
const TOUCH_TOL = 0.12;
const CLEAN_NORM = 0.5;
const FLAT_TOL = 0.15;
const CONVERGE_TOL = 0.75;
const HS_SHOULDER_TOL = 0.5;
const DOUBLE_EXTREME_TOL = 0.25;
const DEFAULT_MAX_PATTERNS = 24;
function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}
function rollingTR(candles: OHLCV[], period: number): number[] {
    const n = candles.length;
    const out: number[] = new Array(n).fill(0);
    if (n === 0)
        return out;
    out[0] = candles[0].high - candles[0].low;
    let sum = 0;
    const trs: number[] = [out[0]];
    sum = out[0];
    for (let i = 1; i < n; i++) {
        const c = candles[i], p = candles[i - 1];
        const tr = Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
        trs.push(tr);
        sum += tr;
        if (trs.length > period)
            sum -= trs[trs.length - 1 - period];
        out[i] = sum / Math.min(trs.length, period);
    }
    return out;
}
export function zigzagPivots(candles: OHLCV[], opts: AutoPatternOptions = {}): Pivot[] {
    const n = candles.length;
    const arm = Math.max(1, Math.floor(opts.pivotArm ?? 3));
    const mode = opts.mode === 'percent' ? 'percent' : 'atr';
    const deviation = (opts.deviation ?? 2) > 0 ? (opts.deviation ?? 2) : 2;
    if (n < arm * 2 + 1)
        return [];
    const atr = mode === 'atr' ? rollingTR(candles, 14) : null;
    const candidates: Pivot[] = [];
    for (let i = arm; i < n - arm; i++) {
        const c = candles[i];
        let isH = true;
        let isL = true;
        for (let j = i - arm; j <= i + arm && (isH || isL); j++) {
            if (j === i)
                continue;
            const other = candles[j];
            if (j < i) {
                if (other.high > c.high)
                    isH = false;
                if (other.low < c.low)
                    isL = false;
            }
            else {
                if (other.high >= c.high)
                    isH = false;
                if (other.low <= c.low)
                    isL = false;
            }
        }
        if (isH)
            candidates.push({ idx: i, time: c.time, price: c.high, kind: 'H', confirmedAt: i + arm });
        if (isL)
            candidates.push({ idx: i, time: c.time, price: c.low, kind: 'L', confirmedAt: i + arm });
    }
    const pivots: Pivot[] = [];
    for (const cand of candidates) {
        const last = pivots[pivots.length - 1];
        if (!last) {
            pivots.push(cand);
            continue;
        }
        if (cand.kind === last.kind) {
            const moreExtreme = cand.kind === 'H' ? cand.price > last.price : cand.price < last.price;
            if (moreExtreme)
                pivots[pivots.length - 1] = cand;
            continue;
        }
        const threshold = mode === 'percent'
            ? last.price * (deviation / 100)
            : (atr as number[])[cand.idx] * deviation;
        if (Math.abs(cand.price - last.price) >= threshold)
            pivots.push(cand);
    }
    return pivots;
}
interface Line {
    slope: number;
    intercept: number;
}
function lineAt(l: Line, x: number): number {
    return l.slope * x + l.intercept;
}
function fitLine(points: Array<{
    idx: number;
    price: number;
}>): Line {
    const m = points.length;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const p of points) {
        sx += p.idx;
        sy += p.price;
        sxx += p.idx * p.idx;
        sxy += p.idx * p.price;
    }
    const denom = m * sxx - sx * sx;
    const slope = denom === 0 ? 0 : (m * sxy - sx * sy) / denom;
    const intercept = (sy - slope * sx) / m;
    return { slope, intercept };
}
function point(candles: OHLCV[], idx: number, price: number): PatternPoint {
    return { idx, time: candles[idx].time, price };
}
function mkLine(candles: OHLCV[], aIdx: number, aPrice: number, bIdx: number, bPrice: number, kind: PatternLine['kind'], dashed?: boolean): PatternLine {
    const l: PatternLine = { a: point(candles, aIdx, aPrice), b: point(candles, bIdx, bPrice), kind };
    if (dashed)
        l.dashed = true;
    return l;
}
function accuracyOf(sTouch: number, sSym: number, sClean: number): number {
    return Math.round(100 * (0.40 * clamp01(sTouch) + 0.30 * clamp01(sSym) + 0.30 * clamp01(sClean)));
}
const FAMILY_NAMES: Record<ChartPatternFamily, string> = {
    head_shoulders: 'H&S',
    inv_head_shoulders: 'Inv H&S',
    double_top: 'Double Top',
    double_bottom: 'Double Bottom',
    triangle_asc: 'Asc Triangle',
    triangle_desc: 'Desc Triangle',
    triangle_sym: 'Sym Triangle',
    wedge_rising: 'Rising Wedge',
    wedge_falling: 'Falling Wedge',
    rectangle: 'Rectangle',
};
function priorTrend(candles: OHLCV[], startIdx: number, endIdx: number): 'bull' | 'bear' {
    const ref = candles[Math.max(0, startIdx - (endIdx - startIdx))].close;
    return candles[startIdx].close >= ref ? 'bull' : 'bear';
}
export function detectHeadShoulders(pivots: Pivot[], candles: OHLCV[]): ChartPattern[] {
    const out: ChartPattern[] = [];
    const n = candles.length;
    for (let s = 0; s + 5 <= pivots.length;) {
        const w = pivots.slice(s, s + 5);
        const inverted = w[0].kind === 'L';
        const kinds = w.map(p => p.kind).join('');
        if (kinds !== (inverted ? 'LHLHL' : 'HLHLH')) {
            s += 1;
            continue;
        }
        const [s1, t1, head, t2, s2] = w;
        const sign = inverted ? -1 : 1;
        if (!(sign * head.price > sign * s1.price && sign * head.price > sign * s2.price)) {
            s += 1;
            continue;
        }
        const neck = fitLine([{ idx: t1.idx, price: t1.price }, { idx: t2.idx, price: t2.price }]);
        const height = sign * (head.price - lineAt(neck, head.idx));
        if (!(height > 0)) {
            s += 1;
            continue;
        }
        if (Math.abs(s1.price - s2.price) > HS_SHOULDER_TOL * height) {
            s += 1;
            continue;
        }
        if (!(sign * (s1.price - lineAt(neck, s1.idx)) > 0 && sign * (s2.price - lineAt(neck, s2.idx)) > 0)) {
            s += 1;
            continue;
        }
        let breakoutIdx: number | undefined;
        let invalidated = false;
        for (let b = Math.max(s2.idx + 1, s2.confirmedAt); b < n; b++) {
            const cl = candles[b].close;
            if (sign * (lineAt(neck, b) - cl) > 0) {
                breakoutIdx = b;
                break;
            }
            if (sign * (cl - head.price) > 0) {
                invalidated = true;
                break;
            }
        }
        if (invalidated) {
            s += 1;
            continue;
        }
        const shoulderMean = (s1.price + s2.price) / 2;
        let touches = 3;
        if (Math.abs(s1.price - shoulderMean) <= TOUCH_TOL * height)
            touches++;
        if (Math.abs(s2.price - shoulderMean) <= TOUCH_TOL * height)
            touches++;
        const sTouch = touches / 5;
        const d1 = head.idx - s1.idx, d2 = s2.idx - head.idx;
        const sSym = Math.min(d1, d2) / Math.max(d1, d2);
        let maxViol = 0;
        for (let b = s1.idx; b <= s2.idx; b++) {
            const viol = sign * (lineAt(neck, b) - candles[b].close);
            if (viol > maxViol)
                maxViol = viol;
        }
        const sClean = clamp01(1 - maxViol / (CLEAN_NORM * height));
        const status = breakoutIdx !== undefined ? 'confirmed' : 'in_progress';
        const levelIdx = breakoutIdx ?? n - 1;
        const breakoutLevel = lineAt(neck, levelIdx);
        const direction = inverted ? 'bull' : 'bear';
        const family: ChartPatternFamily = inverted ? 'inv_head_shoulders' : 'head_shoulders';
        const pat: ChartPattern = {
            id: `${family}:${s1.idx}-${s2.idx}`,
            family,
            name: FAMILY_NAMES[family],
            direction,
            status,
            points: w.map(p => point(candles, p.idx, p.price)),
            lines: [mkLine(candles, t1.idx, t1.price, t2.idx, t2.price, 'neckline')],
            neckline: mkLine(candles, t1.idx, t1.price, t2.idx, t2.price, 'neckline'),
            accuracy: accuracyOf(sTouch, sSym, sClean),
            height,
            target: direction === 'bull' ? breakoutLevel + height : breakoutLevel - height,
            breakoutLevel,
            startIdx: s1.idx,
            endIdx: s2.idx,
            pivotIdxs: w.map(p => p.idx),
        };
        if (breakoutIdx !== undefined)
            pat.breakoutIdx = breakoutIdx;
        out.push(pat);
        s += 4;
    }
    return out;
}
export function detectDoubles(pivots: Pivot[], candles: OHLCV[]): ChartPattern[] {
    const out: ChartPattern[] = [];
    const n = candles.length;
    for (let s = 0; s + 3 <= pivots.length;) {
        const w = pivots.slice(s, s + 3);
        const isTop = w[0].kind === 'H';
        const kinds = w.map(p => p.kind).join('');
        if (kinds !== (isTop ? 'HLH' : 'LHL')) {
            s += 1;
            continue;
        }
        const [e1, mid, e2] = w;
        const sign = isTop ? 1 : -1;
        const extremeMean = (e1.price + e2.price) / 2;
        const height = sign * (extremeMean - mid.price);
        if (!(height > 0)) {
            s += 1;
            continue;
        }
        if (Math.abs(e1.price - e2.price) > DOUBLE_EXTREME_TOL * height) {
            s += 1;
            continue;
        }
        const extremeLevel = isTop ? Math.max(e1.price, e2.price) : Math.min(e1.price, e2.price);
        let breakoutIdx: number | undefined;
        let invalidated = false;
        for (let b = Math.max(e2.idx + 1, e2.confirmedAt); b < n; b++) {
            const cl = candles[b].close;
            if (sign * (mid.price - cl) > 0) {
                breakoutIdx = b;
                break;
            }
            if (sign * (cl - extremeLevel) > 0) {
                invalidated = true;
                break;
            }
        }
        if (invalidated) {
            s += 1;
            continue;
        }
        let touches = 1;
        if (Math.abs(e1.price - extremeMean) <= TOUCH_TOL * height)
            touches++;
        if (Math.abs(e2.price - extremeMean) <= TOUCH_TOL * height)
            touches++;
        const sTouch = touches / 3;
        const d1 = mid.idx - e1.idx, d2 = e2.idx - mid.idx;
        const sSym = Math.min(d1, d2) / Math.max(d1, d2);
        let maxViol = 0;
        for (let b = e1.idx; b <= e2.idx; b++) {
            const cl = candles[b].close;
            const beyondExtreme = sign * (cl - extremeLevel);
            const beyondNeck = sign * (mid.price - cl);
            const viol = Math.max(beyondExtreme, beyondNeck);
            if (viol > maxViol)
                maxViol = viol;
        }
        const sClean = clamp01(1 - maxViol / (CLEAN_NORM * height));
        const status = breakoutIdx !== undefined ? 'confirmed' : 'in_progress';
        const breakoutLevel = mid.price;
        const direction = isTop ? 'bear' : 'bull';
        const family: ChartPatternFamily = isTop ? 'double_top' : 'double_bottom';
        const neckEndIdx = breakoutIdx ?? n - 1;
        const pat: ChartPattern = {
            id: `${family}:${e1.idx}-${e2.idx}`,
            family,
            name: FAMILY_NAMES[family],
            direction,
            status,
            points: w.map(p => point(candles, p.idx, p.price)),
            lines: [mkLine(candles, mid.idx, mid.price, neckEndIdx, mid.price, 'neckline')],
            neckline: mkLine(candles, mid.idx, mid.price, neckEndIdx, mid.price, 'neckline'),
            accuracy: accuracyOf(sTouch, sSym, sClean),
            height,
            target: direction === 'bull' ? breakoutLevel + height : breakoutLevel - height,
            breakoutLevel,
            startIdx: e1.idx,
            endIdx: e2.idx,
            pivotIdxs: w.map(p => p.idx),
        };
        if (breakoutIdx !== undefined)
            pat.breakoutIdx = breakoutIdx;
        out.push(pat);
        s += 2;
    }
    return out;
}
interface TrendlineClass {
    family: ChartPatternFamily;
    direction: 'bull' | 'bear' | 'either';
}
function classifyLines(relTop: number, relBottom: number, gapStart: number, gapEnd: number): TrendlineClass | null {
    const topFlat = Math.abs(relTop) < FLAT_TOL;
    const botFlat = Math.abs(relBottom) < FLAT_TOL;
    const converging = gapEnd < CONVERGE_TOL * gapStart;
    if (topFlat && botFlat)
        return { family: 'rectangle', direction: 'either' };
    if (topFlat && relBottom >= FLAT_TOL && converging)
        return { family: 'triangle_asc', direction: 'bull' };
    if (botFlat && relTop <= -FLAT_TOL && converging)
        return { family: 'triangle_desc', direction: 'bear' };
    if (relTop <= -FLAT_TOL && relBottom >= FLAT_TOL && converging)
        return { family: 'triangle_sym', direction: 'either' };
    if (relTop >= FLAT_TOL && relBottom >= FLAT_TOL && converging)
        return { family: 'wedge_rising', direction: 'bear' };
    if (relTop <= -FLAT_TOL && relBottom <= -FLAT_TOL && converging)
        return { family: 'wedge_falling', direction: 'bull' };
    return null;
}
export function detectTrendlinePatterns(pivots: Pivot[], candles: OHLCV[], families: Required<AutoPatternFamilies>): ChartPattern[] {
    const out: ChartPattern[] = [];
    const n = candles.length;
    let s = 0;
    while (s < pivots.length) {
        let made: ChartPattern | null = null;
        let usedK = 0;
        for (const K of [6, 5, 4]) {
            if (s + K > pivots.length)
                continue;
            const w = pivots.slice(s, s + K);
            const highsP = w.filter(p => p.kind === 'H');
            const lowsP = w.filter(p => p.kind === 'L');
            if (highsP.length < 2 || lowsP.length < 2)
                continue;
            const top = fitLine(highsP);
            const bottom = fitLine(lowsP);
            const startIdx = w[0].idx;
            const endIdxW = w[K - 1].idx;
            const gapStart = lineAt(top, startIdx) - lineAt(bottom, startIdx);
            const gapEnd = lineAt(top, endIdxW) - lineAt(bottom, endIdxW);
            if (!(gapStart > 0) || !(gapEnd > 0))
                continue;
            const relTop = (lineAt(top, endIdxW) - lineAt(top, startIdx)) / gapStart;
            const relBottom = (lineAt(bottom, endIdxW) - lineAt(bottom, startIdx)) / gapStart;
            const cls = classifyLines(relTop, relBottom, gapStart, gapEnd);
            if (!cls)
                continue;
            const famOn = (cls.family === 'rectangle' && families.rectangle) ||
                ((cls.family === 'triangle_asc' || cls.family === 'triangle_desc' || cls.family === 'triangle_sym') && families.triangle) ||
                ((cls.family === 'wedge_rising' || cls.family === 'wedge_falling') && families.wedge);
            if (!famOn)
                continue;
            const last = w[K - 1];
            let breakoutIdx: number | undefined;
            let confirmedDir: 'bull' | 'bear' | undefined;
            let invalidated = false;
            for (let b = Math.max(last.idx + 1, last.confirmedAt); b < n; b++) {
                const cl = candles[b].close;
                const aboveTop = cl > lineAt(top, b);
                const belowBottom = cl < lineAt(bottom, b);
                if (cls.direction === 'either') {
                    if (aboveTop) {
                        breakoutIdx = b;
                        confirmedDir = 'bull';
                        break;
                    }
                    if (belowBottom) {
                        breakoutIdx = b;
                        confirmedDir = 'bear';
                        break;
                    }
                }
                else if (cls.direction === 'bull') {
                    if (aboveTop) {
                        breakoutIdx = b;
                        confirmedDir = 'bull';
                        break;
                    }
                    if (belowBottom) {
                        invalidated = true;
                        break;
                    }
                }
                else {
                    if (belowBottom) {
                        breakoutIdx = b;
                        confirmedDir = 'bear';
                        break;
                    }
                    if (aboveTop) {
                        invalidated = true;
                        break;
                    }
                }
            }
            if (invalidated)
                continue;
            const direction: 'bull' | 'bear' = confirmedDir ?? (cls.direction === 'either' ? priorTrend(candles, startIdx, endIdxW) : cls.direction);
            const height = gapStart;
            let touches = 0;
            for (const p of w) {
                const line = p.kind === 'H' ? top : bottom;
                if (Math.abs(p.price - lineAt(line, p.idx)) <= TOUCH_TOL * height)
                    touches++;
            }
            const sTouch = touches / K;
            let minGap = Infinity, maxGap = 0;
            for (let i = 1; i < K; i++) {
                const g = w[i].idx - w[i - 1].idx;
                if (g < minGap)
                    minGap = g;
                if (g > maxGap)
                    maxGap = g;
            }
            const sSym = maxGap === 0 ? 1 : minGap / maxGap;
            let maxViol = 0;
            for (let b = startIdx; b <= endIdxW; b++) {
                const cl = candles[b].close;
                const viol = Math.max(cl - lineAt(top, b), lineAt(bottom, b) - cl);
                if (viol > maxViol)
                    maxViol = viol;
            }
            const sClean = clamp01(1 - maxViol / (CLEAN_NORM * height));
            const status = breakoutIdx !== undefined ? 'confirmed' : 'in_progress';
            const levelIdx = breakoutIdx ?? n - 1;
            const breakoutLevel = direction === 'bull' ? lineAt(top, levelIdx) : lineAt(bottom, levelIdx);
            const pat: ChartPattern = {
                id: `${cls.family}:${startIdx}-${endIdxW}`,
                family: cls.family,
                name: FAMILY_NAMES[cls.family],
                direction,
                status,
                points: w.map(p => point(candles, p.idx, p.price)),
                lines: [
                    mkLine(candles, startIdx, lineAt(top, startIdx), endIdxW, lineAt(top, endIdxW), 'upper'),
                    mkLine(candles, startIdx, lineAt(bottom, startIdx), endIdxW, lineAt(bottom, endIdxW), 'lower'),
                ],
                accuracy: accuracyOf(sTouch, sSym, sClean),
                height,
                target: direction === 'bull' ? breakoutLevel + height : breakoutLevel - height,
                breakoutLevel,
                startIdx,
                endIdx: endIdxW,
                pivotIdxs: w.map(p => p.idx),
            };
            if (breakoutIdx !== undefined)
                pat.breakoutIdx = breakoutIdx;
            made = pat;
            usedK = K;
            break;
        }
        if (made) {
            out.push(made);
            s += usedK - 1;
        }
        else
            s += 1;
    }
    return out;
}
export function detectChartPatterns(candles: OHLCV[], opts: AutoPatternOptions = {}): ChartPattern[] {
    if (!Array.isArray(candles) || candles.length === 0)
        return [];
    const fams: Required<AutoPatternFamilies> = {
        hs: opts.families?.hs !== false,
        invHs: opts.families?.invHs !== false,
        double: opts.families?.double !== false,
        triangle: opts.families?.triangle !== false,
        wedge: opts.families?.wedge !== false,
        rectangle: opts.families?.rectangle !== false,
    };
    const pivots = zigzagPivots(candles, opts);
    if (pivots.length < 3)
        return [];
    const accepted: ChartPattern[] = [];
    const claimed = new Set<number>();
    const overlaps = (idxs: number[]): boolean => {
        let shared = 0;
        for (const i of idxs)
            if (claimed.has(i))
                shared++;
        return shared >= 3;
    };
    const take = (pats: ChartPattern[]): void => {
        for (const p of pats) {
            if (overlaps(p.pivotIdxs))
                continue;
            accepted.push(p);
            for (const i of p.pivotIdxs)
                claimed.add(i);
        }
    };
    if (fams.hs || fams.invHs) {
        take(detectHeadShoulders(pivots, candles).filter(p => p.family === 'head_shoulders' ? fams.hs : fams.invHs));
    }
    if (fams.double)
        take(detectDoubles(pivots, candles));
    if (fams.triangle || fams.wedge || fams.rectangle)
        take(detectTrendlinePatterns(pivots, candles, fams));
    const minAcc = opts.minAccuracy ?? 0;
    const inProg = opts.includeInProgress !== false;
    let filtered = accepted.filter(p => p.accuracy >= minAcc && (inProg || p.status === 'confirmed'));
    filtered.sort((a, b) => a.startIdx - b.startIdx || a.endIdx - b.endIdx || (a.family < b.family ? -1 : a.family > b.family ? 1 : 0));
    const cap = Math.max(1, Math.floor(opts.maxPatterns ?? DEFAULT_MAX_PATTERNS));
    if (filtered.length > cap)
        filtered = filtered.slice(filtered.length - cap);
    return filtered;
}
export function causalPatternSignals(candles: OHLCV[], opts: AutoPatternOptions, windowBars: number, from = 0): Array<number | null> {
    const n = Array.isArray(candles) ? candles.length : 0;
    const signal: Array<number | null> = new Array(n).fill(null);
    const t0 = Math.max(0, from);
    if (t0 >= n)
        return signal;
    const arm = Math.max(1, Math.floor(opts.pivotArm ?? 3));
    const mode = opts.mode === 'percent' ? 'percent' : 'atr';
    const deviation = (opts.deviation ?? 2) > 0 ? (opts.deviation ?? 2) : 2;
    const fams: Required<AutoPatternFamilies> = {
        hs: opts.families?.hs !== false,
        invHs: opts.families?.invHs !== false,
        double: opts.families?.double !== false,
        triangle: opts.families?.triangle !== false,
        wedge: opts.families?.wedge !== false,
        rectangle: opts.families?.rectangle !== false,
    };
    const wantHs = fams.hs || fams.invHs;
    const wantTl = fams.triangle || fams.wedge || fams.rectangle;
    const minAcc = opts.minAccuracy ?? 0;
    const first = Math.max(0, t0 - windowBars + 1);
    const isH = new Uint8Array(n), isL = new Uint8Array(n);
    for (let i = Math.max(arm, first + arm); i < n - arm; i++) {
        const c = candles[i];
        let h = true;
        let l = true;
        for (let j = i - arm; j <= i + arm && (h || l); j++) {
            if (j === i)
                continue;
            const other = candles[j];
            if (j < i) {
                if (other.high > c.high)
                    h = false;
                if (other.low < c.low)
                    l = false;
            }
            else {
                if (other.high >= c.high)
                    h = false;
                if (other.low <= c.low)
                    l = false;
            }
        }
        isH[i] = h ? 1 : 0;
        isL[i] = l ? 1 : 0;
    }
    const trg = new Float64Array(n);
    if (mode === 'atr') {
        for (let i = first + 1; i < n; i++) {
            const c = candles[i], p = candles[i - 1];
            trg[i] = Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
        }
    }
    const W = Math.max(1, Math.min(windowBars, n));
    const st: CausalWindow = {
        arm, percent: mode === 'percent', deviation, fams, minAcc, isH, isL, trg,
        atr: new Float64Array(W), cl: new Float64Array(W),
        pIdx: new Int32Array(W), pPrice: new Float64Array(W), pKind: new Uint8Array(W),
        f2s: new Float64Array(W), f2i: new Float64Array(W), f3s: new Float64Array(W), f3i: new Float64Array(W),
    };
    for (let t = t0; t < n; t++) {
        const s = Math.max(0, t - windowBars + 1);
        const m = t - s + 1;
        if (m < arm * 2 + 1)
            continue;
        const P = windowPivots(st, candles, s, t);
        if (P < 3)
            continue;
        for (let i = 0; i < m; i++)
            st.cl[i] = candles[s + i].close;
        windowFits(st, P);
        const L = m - 1;
        const possible = (wantHs && hsCanBreakAt(st, P, L)) ||
            (fams.double && doubleCanBreakAt(st, P, L)) ||
            (wantTl && trendlineCanBreakAt(st, P, L));
        if (!possible)
            continue;
        for (const p of detectChartPatterns(candles.slice(s, t + 1), opts)) {
            if (p.status === 'confirmed' && p.breakoutIdx === t - s)
                signal[t] = p.direction === 'bull' ? 1 : -1;
        }
    }
    return signal;
}
interface CausalWindow {
    arm: number;
    percent: boolean;
    deviation: number;
    fams: Required<AutoPatternFamilies>;
    minAcc: number;
    isH: Uint8Array;
    isL: Uint8Array;
    trg: Float64Array;
    atr: Float64Array;
    cl: Float64Array;
    pIdx: Int32Array;
    pPrice: Float64Array;
    pKind: Uint8Array;
    f2s: Float64Array;
    f2i: Float64Array;
    f3s: Float64Array;
    f3i: Float64Array;
}
function windowPivots(st: CausalWindow, candles: OHLCV[], s: number, t: number): number {
    const { arm, isH, isL, trg, atr, pIdx, pPrice, pKind } = st;
    const lastCand = t - s - arm;
    if (!st.percent) {
        atr[0] = candles[s].high - candles[s].low;
        let sum = atr[0];
        for (let i = 1; i <= lastCand; i++) {
            sum += trg[s + i];
            if (i + 1 > 14)
                sum -= i - 14 === 0 ? atr[0] : trg[s + i - 14];
            atr[i] = sum / Math.min(i + 1, 14);
        }
    }
    let P = 0;
    for (let g = s + arm; g <= t - arm; g++) {
        for (let k = 0; k < 2; k++) {
            if (k === 0 ? isH[g] === 0 : isL[g] === 0)
                continue;
            const price = k === 0 ? candles[g].high : candles[g].low;
            if (P === 0) {
                pIdx[0] = g - s;
                pPrice[0] = price;
                pKind[0] = k;
                P = 1;
                continue;
            }
            const last = P - 1;
            if (k === pKind[last]) {
                const moreExtreme = k === 0 ? price > pPrice[last] : price < pPrice[last];
                if (moreExtreme) {
                    pIdx[last] = g - s;
                    pPrice[last] = price;
                }
                continue;
            }
            const threshold = st.percent ? pPrice[last] * (st.deviation / 100) : atr[g - s] * st.deviation;
            if (Math.abs(price - pPrice[last]) >= threshold) {
                pIdx[P] = g - s;
                pPrice[P] = price;
                pKind[P] = k;
                P++;
            }
        }
    }
    return P;
}
function windowFits(st: CausalWindow, P: number): void {
    const { pIdx, pPrice, f2s, f2i, f3s, f3i } = st;
    for (let a = 0; a + 2 < P; a++) {
        let sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (let q = a; q <= a + 4 && q < P; q += 2) {
            const x = pIdx[q], y = pPrice[q];
            sx += x;
            sy += y;
            sxx += x * x;
            sxy += x * y;
            const mm = (q - a) / 2 + 1;
            if (mm < 2)
                continue;
            const denom = mm * sxx - sx * sx;
            const slope = denom === 0 ? 0 : (mm * sxy - sx * sy) / denom;
            const intercept = (sy - slope * sx) / mm;
            if (mm === 2) {
                f2s[a] = slope;
                f2i[a] = intercept;
            }
            else {
                f3s[a] = slope;
                f3i[a] = intercept;
            }
        }
    }
}
function hsCanBreakAt(st: CausalWindow, P: number, L: number): boolean {
    const { arm, fams, minAcc, cl, pIdx, pPrice, pKind, f2s, f2i } = st;
    const clL = cl[L];
    for (let a = 0; a + 5 <= P; a++) {
        const inverted = pKind[a] === 1;
        if (inverted ? !fams.invHs : !fams.hs)
            continue;
        const sign = inverted ? -1 : 1;
        const hp = pPrice[a + 2], s1p = pPrice[a], s2p = pPrice[a + 4];
        if (!(sign * hp > sign * s1p && sign * hp > sign * s2p))
            continue;
        const ns = f2s[a + 1], ni = f2i[a + 1];
        if (!(sign * ((ns * L + ni) - clL) > 0))
            continue;
        const height = sign * (hp - (ns * pIdx[a + 2] + ni));
        if (!(height > 0))
            continue;
        if (Math.abs(s1p - s2p) > HS_SHOULDER_TOL * height)
            continue;
        if (!(sign * (s1p - (ns * pIdx[a] + ni)) > 0 && sign * (s2p - (ns * pIdx[a + 4] + ni)) > 0))
            continue;
        let clean = true;
        for (let b = Math.max(pIdx[a + 4] + 1, pIdx[a + 4] + arm); b < L; b++) {
            const c = cl[b];
            if (sign * ((ns * b + ni) - c) > 0 || sign * (c - hp) > 0) {
                clean = false;
                break;
            }
        }
        if (!clean)
            continue;
        const shoulderMean = (s1p + s2p) / 2;
        let touches = 3;
        if (Math.abs(s1p - shoulderMean) <= TOUCH_TOL * height)
            touches++;
        if (Math.abs(s2p - shoulderMean) <= TOUCH_TOL * height)
            touches++;
        const d1 = pIdx[a + 2] - pIdx[a], d2 = pIdx[a + 4] - pIdx[a + 2];
        let maxViol = 0;
        for (let b = pIdx[a]; b <= pIdx[a + 4]; b++) {
            const viol = sign * ((ns * b + ni) - cl[b]);
            if (viol > maxViol)
                maxViol = viol;
        }
        const sClean = clamp01(1 - maxViol / (CLEAN_NORM * height));
        if (accuracyOf(touches / 5, Math.min(d1, d2) / Math.max(d1, d2), sClean) >= minAcc)
            return true;
    }
    return false;
}
function doubleCanBreakAt(st: CausalWindow, P: number, L: number): boolean {
    const { arm, minAcc, cl, pIdx, pPrice, pKind } = st;
    const clL = cl[L];
    for (let a = 0; a + 3 <= P; a++) {
        const isTop = pKind[a] === 0;
        const sign = isTop ? 1 : -1;
        const e1 = pPrice[a], mid = pPrice[a + 1], e2 = pPrice[a + 2];
        if (!(sign * (mid - clL) > 0))
            continue;
        const extremeMean = (e1 + e2) / 2;
        const height = sign * (extremeMean - mid);
        if (!(height > 0))
            continue;
        if (Math.abs(e1 - e2) > DOUBLE_EXTREME_TOL * height)
            continue;
        const extremeLevel = isTop ? Math.max(e1, e2) : Math.min(e1, e2);
        let clean = true;
        for (let b = Math.max(pIdx[a + 2] + 1, pIdx[a + 2] + arm); b < L; b++) {
            const c = cl[b];
            if (sign * (mid - c) > 0 || sign * (c - extremeLevel) > 0) {
                clean = false;
                break;
            }
        }
        if (!clean)
            continue;
        let touches = 1;
        if (Math.abs(e1 - extremeMean) <= TOUCH_TOL * height)
            touches++;
        if (Math.abs(e2 - extremeMean) <= TOUCH_TOL * height)
            touches++;
        const d1 = pIdx[a + 1] - pIdx[a], d2 = pIdx[a + 2] - pIdx[a + 1];
        let maxViol = 0;
        for (let b = pIdx[a]; b <= pIdx[a + 2]; b++) {
            const c = cl[b];
            const viol = Math.max(sign * (c - extremeLevel), sign * (mid - c));
            if (viol > maxViol)
                maxViol = viol;
        }
        const sClean = clamp01(1 - maxViol / (CLEAN_NORM * height));
        if (accuracyOf(touches / 3, Math.min(d1, d2) / Math.max(d1, d2), sClean) >= minAcc)
            return true;
    }
    return false;
}
function trendlineCanBreakAt(st: CausalWindow, P: number, L: number): boolean {
    const { arm, fams, minAcc, cl, pIdx, pPrice, pKind, f2s, f2i, f3s, f3i } = st;
    const clL = cl[L];
    for (let a = 0; a + 4 <= P; a++) {
        for (let K = 6; K >= 4; K--) {
            if (a + K > P)
                continue;
            const hFirst = pKind[a] === 0;
            const own3 = K >= 5, next3 = K === 6;
            const ts = hFirst ? (own3 ? f3s[a] : f2s[a]) : (next3 ? f3s[a + 1] : f2s[a + 1]);
            const ti = hFirst ? (own3 ? f3i[a] : f2i[a]) : (next3 ? f3i[a + 1] : f2i[a + 1]);
            const bs = hFirst ? (next3 ? f3s[a + 1] : f2s[a + 1]) : (own3 ? f3s[a] : f2s[a]);
            const bi = hFirst ? (next3 ? f3i[a + 1] : f2i[a + 1]) : (own3 ? f3i[a] : f2i[a]);
            const aboveL = clL > ts * L + ti;
            const belowL = clL < bs * L + bi;
            if (!aboveL && !belowL)
                continue;
            const startIdx = pIdx[a], endIdxW = pIdx[a + K - 1];
            const gapStart = (ts * startIdx + ti) - (bs * startIdx + bi);
            const gapEnd = (ts * endIdxW + ti) - (bs * endIdxW + bi);
            if (!(gapStart > 0) || !(gapEnd > 0))
                continue;
            const relTop = ((ts * endIdxW + ti) - (ts * startIdx + ti)) / gapStart;
            const relBottom = ((bs * endIdxW + bi) - (bs * startIdx + bi)) / gapStart;
            const cls = classifyLines(relTop, relBottom, gapStart, gapEnd);
            if (!cls)
                continue;
            const famOn = (cls.family === 'rectangle' && fams.rectangle) ||
                ((cls.family === 'triangle_asc' || cls.family === 'triangle_desc' || cls.family === 'triangle_sym') && fams.triangle) ||
                ((cls.family === 'wedge_rising' || cls.family === 'wedge_falling') && fams.wedge);
            if (!famOn)
                continue;
            if (cls.direction === 'bull' ? !aboveL : cls.direction === 'bear' ? !belowL : false)
                continue;
            let clean = true;
            for (let b = Math.max(pIdx[a + K - 1] + 1, pIdx[a + K - 1] + arm); b < L; b++) {
                const c = cl[b];
                if (c > ts * b + ti || c < bs * b + bi) {
                    clean = false;
                    break;
                }
            }
            if (!clean)
                continue;
            let touches = 0;
            for (let q = a; q < a + K; q++) {
                const lv = pKind[q] === 0 ? ts * pIdx[q] + ti : bs * pIdx[q] + bi;
                if (Math.abs(pPrice[q] - lv) <= TOUCH_TOL * gapStart)
                    touches++;
            }
            let minGap = Infinity, maxGap = 0;
            for (let q = a + 1; q < a + K; q++) {
                const g = pIdx[q] - pIdx[q - 1];
                if (g < minGap)
                    minGap = g;
                if (g > maxGap)
                    maxGap = g;
            }
            const sSym = maxGap === 0 ? 1 : minGap / maxGap;
            let maxViol = 0;
            for (let b = startIdx; b <= endIdxW; b++) {
                const c = cl[b];
                const viol = Math.max(c - (ts * b + ti), (bs * b + bi) - c);
                if (viol > maxViol)
                    maxViol = viol;
            }
            const sClean = clamp01(1 - maxViol / (CLEAN_NORM * gapStart));
            if (accuracyOf(touches / K, sSym, sClean) >= minAcc)
                return true;
        }
    }
    return false;
}
