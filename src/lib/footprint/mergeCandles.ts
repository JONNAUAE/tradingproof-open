export interface MergeFpLevel {
    price: number;
    volBuy: number;
    volSell: number;
}
export interface MergeFpCandle {
    openTime: number;
    intervalMs: number;
    binSize: number;
    levels: MergeFpLevel[];
    volBuy: number;
    volSell: number;
    delta: number;
    totalVolume: number;
    trades: number;
    poc: number;
}
export function mergeBinIdx(price: number, binSize: number): number {
    return Math.floor(Number((price / binSize).toPrecision(12)));
}
export function mergeFootprintCandles(group: ReadonlyArray<MergeFpCandle>, openTime: number, intervalMs: number): MergeFpCandle | null {
    if (group.length === 0)
        return null;
    const binSize = group[0].binSize;
    const byBin = new Map<number, {
        volBuy: number;
        volSell: number;
    }>();
    let volBuy = 0;
    let volSell = 0;
    let trades = 0;
    for (const c of group) {
        for (const lv of c.levels) {
            const idx = mergeBinIdx(lv.price, binSize);
            let agg = byBin.get(idx);
            if (!agg) {
                agg = { volBuy: 0, volSell: 0 };
                byBin.set(idx, agg);
            }
            agg.volBuy += lv.volBuy;
            agg.volSell += lv.volSell;
        }
        volBuy += c.volBuy;
        volSell += c.volSell;
        trades += c.trades;
    }
    const idxs = [...byBin.keys()].sort((a, b) => a - b);
    const px = (idx: number) => Number((idx * binSize).toPrecision(12));
    let pocIdx = idxs[0] ?? 0;
    let pocVol = -1;
    const levels: MergeFpLevel[] = idxs.map((idx) => {
        const l = byBin.get(idx)!;
        const total = l.volBuy + l.volSell;
        if (total > pocVol) {
            pocVol = total;
            pocIdx = idx;
        }
        return { price: px(idx), volBuy: l.volBuy, volSell: l.volSell };
    });
    return {
        openTime,
        intervalMs,
        binSize,
        levels,
        volBuy,
        volSell,
        delta: volBuy - volSell,
        totalVolume: volBuy + volSell,
        trades,
        poc: px(pocIdx),
    };
}
export function bucketAlignedMerge(minuteCandles: ReadonlyArray<MergeFpCandle>, factor: number): MergeFpCandle[] {
    const f = Math.max(1, Math.floor(factor));
    if (f === 1)
        return minuteCandles.map((c) => c);
    const destMs = f * 60000;
    const buckets = new Map<number, MergeFpCandle[]>();
    const order: number[] = [];
    for (const c of minuteCandles) {
        const start = Math.floor(c.openTime / destMs) * destMs;
        let arr = buckets.get(start);
        if (!arr) {
            arr = [];
            buckets.set(start, arr);
            order.push(start);
        }
        arr.push(c);
    }
    order.sort((a, b) => a - b);
    const out: MergeFpCandle[] = [];
    for (const start of order) {
        const merged = mergeFootprintCandles(buckets.get(start)!, start, destMs);
        if (merged)
            out.push(merged);
    }
    return out;
}
export const FOOTPRINT_TF_FACTORS = [1, 5, 15, 60] as const;
export type FootprintTfFactor = (typeof FOOTPRINT_TF_FACTORS)[number];
export function isFootprintTfFactor(factor: number): factor is FootprintTfFactor {
    return (FOOTPRINT_TF_FACTORS as readonly number[]).includes(factor);
}
