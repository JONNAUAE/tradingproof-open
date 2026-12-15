import type { IndicatorRenderMeta } from '@tp/indicators';
export type RegistrySeriesStyle = NonNullable<IndicatorRenderMeta['series']>[string];
export interface SubPaneLineStyle {
    stroke: string;
    width: number;
    dash: number[] | undefined;
}
export function subPaneDefaultWidth(ki: number): number {
    return ki === 0 ? 1.5 : 1;
}
function hexToRgba(hex: string, a: number): string {
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${a})`;
}
export function subPaneLineStyle(args: {
    st: RegistrySeriesStyle | undefined;
    ki: number;
    baseColor: string;
    lineWidth: number | undefined;
    opacity: number | undefined;
}): SubPaneLineStyle {
    const { st, ki, baseColor, lineWidth, opacity } = args;
    const userScale = (lineWidth ?? 1.5) / 1.5;
    const width = (st?.width ?? subPaneDefaultWidth(ki)) * userScale;
    const stroke = opacity === undefined && st?.alpha != null && baseColor.startsWith('#')
        ? hexToRgba(baseColor, st.alpha)
        : baseColor;
    return { stroke, width, dash: st?.dash };
}
