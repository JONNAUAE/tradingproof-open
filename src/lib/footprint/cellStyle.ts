export const MAX_CELL_ALPHA = 0.35;
export interface CellTint {
    greenRGB: string;
    redRGB: string;
}
export interface PocPalette {
    accentOrange: string;
}
export function cellIntensity(total: number, maxCellVol: number): number {
    return maxCellVol > 0 ? total / maxCellVol : 0;
}
export function cellBuyRatio(volBuy: number, total: number): number {
    return total > 0 ? volBuy / total : 0.5;
}
export function cellFillAlpha(intensity: number, buyRatio: number): number {
    return Math.min(MAX_CELL_ALPHA, 0.05 + intensity * 0.45 * Math.abs(buyRatio - 0.5) * 2 + intensity * 0.08);
}
export function cellFill(tint: CellTint, intensity: number, buyRatio: number): string {
    const alpha = cellFillAlpha(intensity, buyRatio);
    return buyRatio >= 0.5
        ? `rgba(${tint.greenRGB},${alpha.toFixed(3)})`
        : `rgba(${tint.redRGB},${alpha.toFixed(3)})`;
}
export function pocStroke(p: PocPalette): string {
    return p.accentOrange;
}
export const POC_STROKE_WIDTH = 1;
