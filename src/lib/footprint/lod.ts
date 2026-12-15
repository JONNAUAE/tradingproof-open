export const LOD_SAMPLE_TEXT = '0.00 × 00.0';
export const LOD_SAMPLE_PX = 14;
export const LOD_CELL_FONT_MIN = 10;
export const LOD_CELL_FONT_MAX = 14;
export const LOD_MIN_FIT_PX = 9;
export const LOD_MIN_CELL_H = 10;
export const LOD_MIN_BAR_W_GLYPH = 10;
export interface CellLodInput {
    barW: number;
    cellH: number;
    sampleW: number;
}
export interface CellLod {
    fitPx: number;
    cellFontPx: number;
    showNums: boolean;
    showGlyphs: boolean;
}
export function computeCellLod({ barW, cellH, sampleW }: CellLodInput): CellLod {
    const fitPx = sampleW > 0 ? Math.floor(LOD_SAMPLE_PX * (barW - 10) / sampleW) : 0;
    const cellFontPx = Math.min(LOD_CELL_FONT_MAX, Math.max(Math.floor(cellH * 0.5), LOD_CELL_FONT_MIN), fitPx);
    return {
        fitPx,
        cellFontPx,
        showNums: fitPx >= LOD_MIN_FIT_PX && cellH >= LOD_MIN_CELL_H,
        showGlyphs: barW >= LOD_MIN_BAR_W_GLYPH,
    };
}
export function cellFont(px: number, mono: string, weight: 500 | 700 = 500): string {
    return `${weight} ${px}px ${mono}`;
}
export const FOOTPRINT_THRESHOLD_PX_DEFAULT = 25;
export const FOOTPRINT_THRESHOLD_PX_MIN = 18;
export const FOOTPRINT_THRESHOLD_PX_MAX = 40;
export type FootprintTier = 'candles' | 'blocks' | 'cells';
export interface FootprintTierInput {
    spacing: number;
    thresholdPx: number;
    wantNumbers: boolean;
    numbersFit: boolean;
    autoTransform: boolean;
}
export function resolveFootprintTier(i: FootprintTierInput): FootprintTier {
    if (i.autoTransform && i.spacing < i.thresholdPx)
        return 'candles';
    if (i.wantNumbers && i.numbersFit)
        return 'cells';
    return 'blocks';
}
export function clampFootprintThresholdPx(px: number): number {
    if (!Number.isFinite(px))
        return FOOTPRINT_THRESHOLD_PX_DEFAULT;
    return Math.min(FOOTPRINT_THRESHOLD_PX_MAX, Math.max(FOOTPRINT_THRESHOLD_PX_MIN, Math.round(px)));
}
