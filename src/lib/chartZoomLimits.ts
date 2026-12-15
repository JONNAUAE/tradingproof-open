export const CHART_MIN_SLOT = 5;
export const CHART_MAX_SLOT = 180;
export const CHART_MIN_VISIBLE = 5;
export const TOUCH_MIN_SLOT = 2;
export const PHONE_VIEWPORT_QUERY = '(max-width: 767.98px), (max-height: 500px) and (pointer: coarse)';
export const OF_PHONE_MIN_VISIBLE = 1.5;
export function touchMinVisible(ofPhone: boolean, currentRange: number): number {
    if (ofPhone)
        return OF_PHONE_MIN_VISIBLE;
    if (!(currentRange < CHART_MIN_VISIBLE))
        return CHART_MIN_VISIBLE;
    return Math.max(OF_PHONE_MIN_VISIBLE, currentRange);
}
export function zoomRangeBounds(candleAreaW: number, minSlot: number = CHART_MIN_SLOT, minVisible: number = CHART_MIN_VISIBLE): {
    minRange: number;
    maxRange: number;
} {
    return {
        maxRange: candleAreaW / minSlot,
        minRange: Math.max(minVisible, candleAreaW / CHART_MAX_SLOT),
    };
}
export function clampZoomRange(range: number, candleAreaW: number, minSlot: number = CHART_MIN_SLOT, minVisible: number = CHART_MIN_VISIBLE): number {
    const { minRange, maxRange } = zoomRangeBounds(candleAreaW, minSlot, minVisible);
    return Math.max(minRange, Math.min(maxRange, range));
}
export function touchClampZoomRange(range: number, candleAreaW: number, minSlot: number, minVisible: number, currentRange: number, phone: boolean): number {
    const { minRange, maxRange } = zoomRangeBounds(candleAreaW, minSlot, minVisible);
    const floor = phone && currentRange > 0 && currentRange < minRange ? Math.max(minVisible, currentRange) : minRange;
    return Math.max(floor, Math.min(maxRange, range));
}
export const CHART_MIN_REAL_VISIBLE = 5;
export function chartFuturePad(range: number): number {
    return range < CHART_MIN_VISIBLE ? Math.min(Math.floor(CHART_MIN_VISIBLE * 0.5), range * 0.5) : Math.floor(range * 0.5);
}
export function touchMinRealVisible(phone: boolean, range: number): number {
    if (!phone || !(range > 0))
        return CHART_MIN_REAL_VISIBLE;
    return Math.min(CHART_MIN_REAL_VISIBLE, range * 0.5);
}
export function chartLiveSnapZone(range: number): number {
    if (!(range < CHART_MIN_VISIBLE))
        return 2;
    return Math.max(0, range) * 0.4;
}
export function chartMaxViewStart(range: number, total: number, minReal: number = CHART_MIN_REAL_VISIBLE): number {
    return Math.min(total - minReal, total - range + chartFuturePad(range));
}
export function wheelMinSlot(candleAreaW: number, range: number, touchZoomUsed: boolean): number {
    if (!touchZoomUsed || !(range > 0) || !(candleAreaW > 0))
        return CHART_MIN_SLOT;
    return Math.min(CHART_MIN_SLOT, Math.max(TOUCH_MIN_SLOT, candleAreaW / range));
}
