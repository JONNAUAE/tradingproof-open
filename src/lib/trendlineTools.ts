import { TIMEFRAME_IDS, isBrokerSecondsTimeframe, toCatalogTimeframe, type TimeframeId } from '@tp/types';
import { toZonedDatetimeLocal, parseZonedDatetimeLocal } from './chartTimezone';
export const SERVED_TIMEFRAMES: readonly TimeframeId[] = TIMEFRAME_IDS;
export type ServedTimeframe = TimeframeId;
export function drawingTimeframe(tf: string): string {
    return isBrokerSecondsTimeframe(tf) ? toCatalogTimeframe(tf) : tf;
}
export interface LineEndpoints {
    ax: number;
    ay: number;
    bx: number;
    by: number;
}
export function lineEndpointsWithExtend(x0: number, y0: number, x1: number, y1: number, canvasW: number, extendLeft: boolean, extendRight: boolean): LineEndpoints {
    let lx: number, ly: number, rx: number, ry: number;
    if (x0 <= x1) {
        lx = x0;
        ly = y0;
        rx = x1;
        ry = y1;
    }
    else {
        lx = x1;
        ly = y1;
        rx = x0;
        ry = y0;
    }
    const dx = rx - lx;
    if (Math.abs(dx) < 1e-6) {
        return { ax: lx, ay: ly, bx: rx, by: ry };
    }
    const m = (ry - ly) / dx;
    let ax = lx, ay = ly, bx = rx, by = ry;
    if (extendLeft) {
        ax = 0;
        ay = ly - lx * m;
    }
    if (extendRight) {
        bx = canvasW;
        by = ly + (canvasW - lx) * m;
    }
    return { ax, ay, bx, by };
}
export interface LineStatsInput {
    frac0: number;
    frac1: number;
    price0: number;
    price1: number;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}
export interface LineStats {
    bars: number;
    priceChange: number;
    pricePct: number;
    angleDeg: number;
}
export function computeLineStats(inp: LineStatsInput): LineStats {
    const bars = Math.round(inp.frac1 - inp.frac0);
    const priceChange = inp.price1 - inp.price0;
    const pricePct = inp.price0 !== 0 ? (priceChange / Math.abs(inp.price0)) * 100 : 0;
    const angleDeg = Math.atan2(-(inp.y1 - inp.y0), inp.x1 - inp.x0) * (180 / Math.PI);
    return { bars, priceChange, pricePct, angleDeg };
}
export type TextHAlign = 'left' | 'center' | 'right';
export type TextVAlign = 'top' | 'center' | 'bottom';
export interface TextAnchor {
    x: number;
    y: number;
    textAlign: TextHAlign;
}
export function lineTextAnchor(x0: number, y0: number, x1: number, y1: number, hAlign: TextHAlign, vAlign: TextVAlign, fontSize: number): TextAnchor {
    let lx: number, ly: number, rx: number, ry: number;
    if (x0 <= x1) {
        lx = x0;
        ly = y0;
        rx = x1;
        ry = y1;
    }
    else {
        lx = x1;
        ly = y1;
        rx = x0;
        ry = y0;
    }
    const t = hAlign === 'left' ? 0 : hAlign === 'right' ? 1 : 0.5;
    const x = lx + (rx - lx) * t;
    const yOn = ly + (ry - ly) * t;
    const gap = fontSize * 0.6 + 4;
    const y = vAlign === 'top' ? yOn - gap : vAlign === 'bottom' ? yOn + gap : yOn;
    return { x, y, textAlign: hAlign };
}
export function isTfVisible(visibleTFs: string[] | undefined, tf: string): boolean {
    if (typeof visibleTFs === 'string')
        return visibleTFs === tf;
    return !Array.isArray(visibleTFs) || visibleTFs.includes(tf);
}
export function toggleTfVisibility(current: string[] | undefined, tf: string, allTfs: readonly string[] = SERVED_TIMEFRAMES): string[] | undefined {
    const cur = current ?? [...allTfs];
    const next = cur.includes(tf) ? cur.filter(t => t !== tf) : [...cur, tf];
    const full = allTfs.every(t => next.includes(t));
    if (full)
        return undefined;
    return allTfs.filter(t => next.includes(t));
}
export function nearestCandleTime(timeMs: number, times: number[]): number {
    const n = times.length;
    if (n === 0)
        return timeMs;
    if (timeMs <= times[0])
        return times[0];
    if (timeMs >= times[n - 1])
        return times[n - 1];
    let lo = 0, hi = n - 1;
    while (lo < hi - 1) {
        const mid = (lo + hi) >> 1;
        if (times[mid] <= timeMs)
            lo = mid;
        else
            hi = mid;
    }
    return (timeMs - times[lo]) <= (times[hi] - timeMs) ? times[lo] : times[hi];
}
export function toDatetimeLocal(ms: number, zone?: string): string {
    return toZonedDatetimeLocal(ms, zone);
}
export function parseDatetimeLocal(value: string, zone?: string): number | null {
    return parseZonedDatetimeLocal(value, zone);
}
export const TEXT_FONT_MIN = 8;
export const TEXT_FONT_MAX = 24;
export function clampTextFontSize(v: number): number {
    if (!Number.isFinite(v))
        return 12;
    return Math.max(TEXT_FONT_MIN, Math.min(TEXT_FONT_MAX, Math.round(v)));
}
