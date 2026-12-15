import type { OHLCV } from '@tp/types';
export const VP_ANCHOR_MODES = ['fixed', 'anchored', 'auto'] as const;
export type VpAnchorMode = (typeof VP_ANCHOR_MODES)[number];
export const VP_AUTO_RULES = [
    'auto', 'session', 'week', 'month', 'quarter', 'year', 'decade', 'century',
    'highest_high', 'lowest_low', 'highest_volume',
] as const;
export type VpAutoAnchorRule = (typeof VP_AUTO_RULES)[number];
export function vpAnchoredUiEnabled(): boolean {
    return process.env.NEXT_PUBLIC_VP_ANCHORED_ENABLED === 'true';
}
export const VP_CREATION_TOOLS = ['vp_anchored', 'vp_auto_anchored'] as const;
export function isVpCreationTool(tool: string): boolean {
    return (VP_CREATION_TOOLS as readonly string[]).includes(tool);
}
export const VP_ROWS_MODES = ['rows', 'ticks'] as const;
export type VpRowsMode = (typeof VP_ROWS_MODES)[number];
export interface VolumeProfileToolParams {
    rows: number;
    valueArea: number;
    composition: 'total' | 'up_down';
    placement: 'right' | 'left';
    opacity: number;
    anchor?: VpAnchorMode;
    autoRule?: VpAutoAnchorRule;
    autoLength?: number;
    rowsMode?: VpRowsMode;
    ticksPerRow?: number;
    devPoc?: boolean;
    devVa?: boolean;
    showValues?: boolean;
}
export const DEFAULT_VP_TOOL_PARAMS: VolumeProfileToolParams = {
    rows: 24, valueArea: 70, composition: 'total', placement: 'right', opacity: 0.55,
};
export function sliceCandlesByTime(candles: OHLCV[], ta: number, tb: number): OHLCV[] {
    const lo = Math.min(ta, tb), hi = Math.max(ta, tb);
    return candles.filter(c => c.time >= lo && c.time <= hi);
}
export type VpEdge = 'start' | 'end' | null;
export function hitTestVpEdge(xStart: number, xEnd: number, px: number, tol = 6): VpEdge {
    const dStart = Math.abs(px - xStart), dEnd = Math.abs(px - xEnd);
    if (dStart <= tol && dStart <= dEnd)
        return 'start';
    if (dEnd <= tol)
        return 'end';
    return null;
}
export function isInsideVpRange(xStart: number, xEnd: number, px: number): boolean {
    return px >= Math.min(xStart, xEnd) && px <= Math.max(xStart, xEnd);
}
export function vpRangeBounds(timeA: number, timeB: number): {
    t0: number;
    t1: number;
} {
    return { t0: Math.min(timeA, timeB), t1: Math.max(timeA, timeB) };
}
