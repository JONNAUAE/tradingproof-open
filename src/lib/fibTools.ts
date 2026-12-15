export interface FibVisualCfg {
    bandAlpha?: number;
    singleColor?: string | null;
    gradient?: boolean;
}
export const FIB_BAND_ALPHA_DEFAULT = 0.05;
export const GOLDEN_POCKET = { from: 0.618, to: 0.65, color: '#F0B90B' } as const;
export function fibGradientColor(ratio: number): string {
    const t = Math.max(0, Math.min(1, ratio));
    const g = [63, 185, 80];
    const r = [248, 81, 73];
    const ch = (i: number) => Math.round(g[i] + (r[i] - g[i]) * t);
    return `rgb(${ch(0)},${ch(1)},${ch(2)})`;
}
export function fibLevelColor(level: {
    value: number;
    color: string;
}, cfg: FibVisualCfg): string {
    if (typeof cfg.singleColor === 'string' && cfg.singleColor)
        return cfg.singleColor;
    if (cfg.gradient)
        return fibGradientColor(level.value);
    return typeof level.color === 'string' ? level.color : '';
}
export function fibBandAlphaEff(cfg: FibVisualCfg): number {
    const a = cfg.bandAlpha ?? FIB_BAND_ALPHA_DEFAULT;
    return Math.max(0, Math.min(1, a));
}
export function fibLabelX(xLeft: number, xRight: number, align: 'left' | 'center' | 'right' | undefined): {
    x: number;
    textAlign: 'left' | 'center' | 'right';
} {
    if (align === 'center')
        return { x: (xLeft + xRight) / 2, textAlign: 'center' };
    if (align === 'right')
        return { x: xRight - 4, textAlign: 'right' };
    return { x: xLeft + 4, textAlign: 'left' };
}
export function fibLineBounds(xLeft: number, xRight: number, canvasW: number, extendLeft: boolean, extendRight: boolean): {
    x0: number;
    x1: number;
} {
    return {
        x0: extendLeft ? 0 : xLeft,
        x1: extendRight ? canvasW : xRight,
    };
}
