export interface AxisReserve {
    left: number;
    right: number;
}
export const NO_AXIS_RESERVE: AxisReserve = { left: 0, right: 0 };
export const AXIS_RESERVE_GAP = 4;
export function axisLabelFits(x: number, labelW: number, chartW: number, r: AxisReserve): boolean {
    const half = labelW / 2;
    if (r.left > 0 && x - half < r.left + AXIS_RESERVE_GAP)
        return false;
    if (r.right > 0 && x + half > chartW - r.right - AXIS_RESERVE_GAP)
        return false;
    return true;
}
export function axisReserveFrom(leftEdge: number | null, rightStart: number | null, chartW: number): AxisReserve {
    const left = leftEdge === null ? 0 : Math.max(0, Math.ceil(leftEdge));
    const right = rightStart === null ? 0 : Math.max(0, Math.ceil(chartW - rightStart));
    return { left, right };
}
