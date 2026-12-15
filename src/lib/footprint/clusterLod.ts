import { cellIntensity, cellBuyRatio } from './cellStyle';
import { fmtVol, fmtPrice, signed } from './format';
import { computeImbalances, type ImbalanceSide, type FpCandleLike } from './derive';
export interface ClusterLevel {
    price: number;
    volBuy: number;
    volSell: number;
}
export const CLUSTER_RADII = [1, 3, 5] as const;
export type ClusterRadius = (typeof CLUSTER_RADII)[number];
export function candlesEachSideForRadius(r: ClusterRadius): number {
    return (r - 1) / 2;
}
export type ClusterMode = 'bidask' | 'delta' | 'volume';
export const LENS_RADIUS_MIN = 96;
export const LENS_RADIUS_MAX = 160;
export function pickGroupFactor(levelCount: number, maxRows: number): number {
    if (!Number.isFinite(levelCount) || levelCount <= 0)
        return 1;
    const rows = Math.max(1, Math.floor(maxRows));
    if (levelCount <= rows)
        return 1;
    return Math.ceil(levelCount / rows);
}
export function groupLevels(levels: ReadonlyArray<ClusterLevel>, k: number): ClusterLevel[] {
    const f = Math.max(1, Math.floor(k));
    const asc = [...levels].sort((a, b) => a.price - b.price);
    if (f === 1)
        return asc.map((l) => ({ price: l.price, volBuy: l.volBuy, volSell: l.volSell }));
    const out: ClusterLevel[] = [];
    for (let i = 0; i < asc.length; i += f) {
        let volBuy = 0, volSell = 0;
        const price = asc[i].price;
        for (let j = i; j < Math.min(i + f, asc.length); j++) {
            volBuy += asc[j].volBuy;
            volSell += asc[j].volSell;
        }
        out.push({ price, volBuy, volSell });
    }
    return out;
}
export interface LensGeometry {
    candlesEachSide: number;
    radiusPx: number;
}
export function lensGeometry(radius: ClusterRadius, spacing: number): LensGeometry {
    const each = candlesEachSideForRadius(radius);
    const raw = spacing * (each + 0.5);
    const radiusPx = Math.min(LENS_RADIUS_MAX, Math.max(LENS_RADIUS_MIN, Number.isFinite(raw) ? raw : LENS_RADIUS_MIN));
    return { candlesEachSide: each, radiusPx };
}
export function candleIndicesInLens(hoverAbs: number, candlesEachSide: number, S: number, N: number): number[] {
    const out: number[] = [];
    const lo = Math.max(S, hoverAbs - candlesEachSide);
    const hi = Math.min(S + N - 1, hoverAbs + candlesEachSide);
    for (let i = lo; i <= hi; i++)
        out.push(i);
    return out;
}
export interface LensRow {
    price: number;
    priceStr: string;
    bidStr: string;
    askStr: string;
    deltaStr: string;
    total: number;
    buyRatio: number;
    intensity: number;
    isPoc: boolean;
    imbalance: ImbalanceSide;
}
export interface LensModel {
    openTime: number;
    mode: ClusterMode;
    binSize: number;
    groupFactor: number;
    poc: number;
    deltaStr: string;
    totalStr: string;
    rows: LensRow[];
}
export interface ClusterCandleInput {
    openTime: number;
    binSize: number;
    levels: ClusterLevel[];
    delta: number;
    totalVolume: number;
    poc: number;
}
export interface LensModelConfig {
    mode: ClusterMode;
    groupFactor: number;
    imbalanceRatio?: number;
}
export function buildLensModel(candle: ClusterCandleInput, cfg: LensModelConfig): LensModel {
    const k = Math.max(1, Math.floor(cfg.groupFactor));
    const groupedBinSize = candle.binSize * k;
    const grouped = groupLevels(candle.levels, k);
    let poc = grouped[0]?.price ?? candle.poc;
    let pocVol = -1;
    let maxCellVol = 0;
    for (const l of grouped) {
        const total = l.volBuy + l.volSell;
        if (total > pocVol) {
            pocVol = total;
            poc = l.price;
        }
        if (total > maxCellVol)
            maxCellVol = total;
    }
    const imbCandle: FpCandleLike = {
        openTime: candle.openTime, intervalMs: 0, binSize: groupedBinSize,
        levels: grouped, volBuy: 0, volSell: 0, delta: 0, totalVolume: 0, trades: 0, poc,
    };
    const imb = computeImbalances(imbCandle, { ratio: cfg.imbalanceRatio ?? 3 });
    const rows: LensRow[] = grouped.map((l, i) => {
        const total = l.volBuy + l.volSell;
        return {
            price: l.price,
            priceStr: fmtPrice(l.price, groupedBinSize),
            bidStr: fmtVol(l.volSell),
            askStr: fmtVol(l.volBuy),
            deltaStr: signed(l.volBuy - l.volSell),
            total,
            buyRatio: cellBuyRatio(l.volBuy, total),
            intensity: cellIntensity(total, maxCellVol),
            isPoc: l.price === poc,
            imbalance: imb.side[i],
        };
    });
    rows.reverse();
    return {
        openTime: candle.openTime,
        mode: cfg.mode,
        binSize: groupedBinSize,
        groupFactor: k,
        poc,
        deltaStr: signed(candle.delta),
        totalStr: fmtVol(candle.totalVolume),
        rows,
    };
}
