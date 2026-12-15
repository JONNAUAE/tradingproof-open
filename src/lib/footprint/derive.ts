export interface FpLevel {
    price: number;
    volBuy: number;
    volSell: number;
}
export interface FpCandleLike {
    openTime: number;
    intervalMs: number;
    binSize: number;
    levels: FpLevel[];
    volBuy: number;
    volSell: number;
    delta: number;
    totalVolume: number;
    trades: number;
    poc: number;
}
export type ImbalanceSide = 'buy' | 'sell' | null;
export interface LevelImbalances {
    side: ImbalanceSide[];
    stackedBuy: Set<number>;
    stackedSell: Set<number>;
}
export interface ImbalanceOpts {
    ratio?: number;
    minVol?: number;
    minStack?: number;
}
export function computeImbalances(c: FpCandleLike, opts: ImbalanceOpts = {}): LevelImbalances {
    const ratio = opts.ratio ?? 3;
    const minVol = opts.minVol ?? 0;
    const minStack = opts.minStack ?? 3;
    const n = c.levels.length;
    const side: ImbalanceSide[] = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
        const l = c.levels[i];
        const below = i > 0 ? c.levels[i - 1] : null;
        const above = i < n - 1 ? c.levels[i + 1] : null;
        const belowAdj = below && Math.abs(l.price - below.price - c.binSize) < c.binSize * 1e-6 ? below : null;
        const aboveAdj = above && Math.abs(above.price - l.price - c.binSize) < c.binSize * 1e-6 ? above : null;
        const buyImb = belowAdj !== null && l.volBuy >= minVol && l.volBuy >= ratio * belowAdj.volSell
            && (belowAdj.volSell > 0 || l.volBuy > 0);
        const sellImb = aboveAdj !== null && l.volSell >= minVol && l.volSell >= ratio * aboveAdj.volBuy
            && (aboveAdj.volBuy > 0 || l.volSell > 0);
        side[i] = buyImb && sellImb ? (l.volBuy >= l.volSell ? 'buy' : 'sell') : buyImb ? 'buy' : sellImb ? 'sell' : null;
    }
    const stackedBuy = new Set<number>();
    const stackedSell = new Set<number>();
    for (const [target, want] of [[stackedBuy, 'buy'], [stackedSell, 'sell']] as const) {
        let run: number[] = [];
        for (let i = 0; i <= n; i++) {
            if (i < n && side[i] === want)
                run.push(i);
            else {
                if (run.length >= minStack)
                    for (const idx of run)
                        target.add(idx);
                run = [];
            }
        }
    }
    return { side, stackedBuy, stackedSell };
}
export function computeCVD(candles: FpCandleLike[]): number[] {
    const out = new Array<number>(candles.length);
    let acc = 0;
    for (let i = 0; i < candles.length; i++) {
        acc += candles[i].delta;
        out[i] = acc;
    }
    return out;
}
export interface AbsorptionSignal {
    side: 'buy' | 'sell';
    price: number;
}
export function detectAbsorption(c: FpCandleLike, factor = 2.5): AbsorptionSignal | null {
    const n = c.levels.length;
    if (n < 3 || c.totalVolume <= 0)
        return null;
    const avg = c.totalVolume / n;
    const lowL = c.levels[0];
    const highL = c.levels[n - 1];
    const lowVol = lowL.volBuy + lowL.volSell;
    const highVol = highL.volBuy + highL.volSell;
    if (lowVol >= factor * avg && lowL.volSell > lowL.volBuy && c.delta > 0) {
        return { side: 'buy', price: lowL.price };
    }
    if (highVol >= factor * avg && highL.volBuy > highL.volSell && c.delta < 0) {
        return { side: 'sell', price: highL.price };
    }
    return null;
}
export function mergeTimeframe(candles: FpCandleLike[], n: number): FpCandleLike[] {
    if (n <= 1 || candles.length === 0)
        return candles;
    const srcInterval = candles[0].intervalMs;
    const outInterval = srcInterval * n;
    const groups = new Map<number, FpCandleLike[]>();
    for (const c of candles) {
        const bucket = Math.floor(c.openTime / outInterval) * outInterval;
        const g = groups.get(bucket);
        if (g)
            g.push(c);
        else
            groups.set(bucket, [c]);
    }
    const out: FpCandleLike[] = [];
    for (const bucket of [...groups.keys()].sort((a, b) => a - b)) {
        const group = groups.get(bucket)!;
        const levelMap = new Map<number, {
            volBuy: number;
            volSell: number;
        }>();
        let volBuy = 0, volSell = 0, trades = 0;
        const binSize = group[0].binSize;
        for (const c of group) {
            volBuy += c.volBuy;
            volSell += c.volSell;
            trades += c.trades;
            for (const l of c.levels) {
                const key = Math.round(l.price / binSize);
                const e = levelMap.get(key);
                if (e) {
                    e.volBuy += l.volBuy;
                    e.volSell += l.volSell;
                }
                else
                    levelMap.set(key, { volBuy: l.volBuy, volSell: l.volSell });
            }
        }
        const keys = [...levelMap.keys()].sort((a, b) => a - b);
        let pocKey = keys[0] ?? 0, pocVol = -1;
        const levels: FpLevel[] = keys.map(k => {
            const e = levelMap.get(k)!;
            const tot = e.volBuy + e.volSell;
            if (tot > pocVol) {
                pocVol = tot;
                pocKey = k;
            }
            return { price: Number((k * binSize).toPrecision(12)), volBuy: e.volBuy, volSell: e.volSell };
        });
        out.push({
            openTime: bucket, intervalMs: outInterval, binSize, levels,
            volBuy, volSell, delta: volBuy - volSell, totalVolume: volBuy + volSell,
            trades, poc: Number((pocKey * binSize).toPrecision(12)),
        });
    }
    return out;
}
