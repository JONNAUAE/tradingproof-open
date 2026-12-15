import type { ChartViewRequest } from './viewRequestBus';
import { CHART_MIN_SLOT, CHART_MAX_SLOT, clampZoomRange } from '../chartZoomLimits';
export const VIEW_MIN_SLOT = CHART_MIN_SLOT;
export const VIEW_MAX_SLOT = CHART_MAX_SLOT;
export interface ViewRequestEnv {
    candleAreaW: number;
    total: number;
    view: {
        start: number;
        end: number;
    };
    clampStart: (desiredStart: number, range: number, total: number) => number;
}
export function resolveViewRequest(req: Pick<ChartViewRequest, 'spacingPx' | 'anchor'>, env: ViewRequestEnv): {
    start: number;
    end: number;
} | null {
    const caw = env.candleAreaW;
    const total = env.total;
    if (!(caw > 0) || !(total >= 2))
        return null;
    const spacing = req.spacingPx;
    if (!(spacing > 0) || !Number.isFinite(spacing))
        return null;
    const newRange = clampZoomRange(caw / spacing, caw);
    const tv = env.view;
    const range = Math.max(1, tv.end - tv.start);
    const anchor = req.anchor ?? 'right';
    const pivot = anchor === 'center'
        ? tv.start + range / 2
        : (typeof anchor === 'object' ? anchor.absIdx : tv.end);
    const newStart = env.clampStart(pivot - ((pivot - tv.start) / range) * newRange, newRange, total);
    return { start: newStart, end: newStart + newRange };
}
