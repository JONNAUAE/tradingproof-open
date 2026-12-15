import { spacing } from '@/lib/designTokens';
export const FRAME_LEGEND_H = 22;
export const FRAME_LEGEND_INSET = 8;
export const FRAME_LEGEND_CHIPS_TOP = 24 + FRAME_LEGEND_H;
export const OHLC_END_VAR = '--nx-ohlc-end';
export const OF2_PHONE_LEGEND_VAR = '--nx-of2-legend-h';
export const OHLC_PILL_GAP = 10;
export function ohlcPillTop(desktop: boolean): number {
    return desktop ? 18 + FRAME_LEGEND_H - 13 : 18 - 12;
}
export const FRAME_LEGEND_CLEAR_TOP = FRAME_LEGEND_CHIPS_TOP + spacing.xl + spacing.xs;
