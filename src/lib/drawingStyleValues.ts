const DRAWING_COLOR = /^(#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|rgba?\([0-9.,\s%]{5,40}\))$/i;
export function isDrawingColor(c: unknown): c is string {
    return typeof c === 'string' && c.length <= 48 && DRAWING_COLOR.test(c);
}
export const DRAWING_OPACITY_MIN = 0.1;
export function clampDrawingOpacity(v: unknown): number {
    if (typeof v !== 'number' || !Number.isFinite(v))
        return 1;
    return Math.min(1, Math.max(DRAWING_OPACITY_MIN, Math.round(v * 100) / 100));
}
