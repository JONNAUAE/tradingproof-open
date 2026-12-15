export const TOUCH_TARGET_PX = 44;
export const TAP_SLOP_PX = 10;
export const TAP_MAX_MS = 350;
export const DOUBLE_TAP_MS = 350;
export const DOUBLE_TAP_SLOP_PX = 30;
export interface TouchTarget {
    x: number;
    y: number;
    w: number;
    h: number;
    snapX: number;
    snapY: number;
}
export function touchRect(t: Pick<TouchTarget, 'x' | 'y' | 'w' | 'h'>, min = TOUCH_TARGET_PX): {
    x: number;
    y: number;
    w: number;
    h: number;
} {
    const w = Math.max(t.w, min);
    const h = Math.max(t.h, min);
    return { x: t.x - (w - t.w) / 2, y: t.y - (h - t.h) / 2, w, h };
}
export function touchSnapPoint(targets: readonly TouchTarget[], px: number, py: number): {
    x: number;
    y: number;
} | null {
    if (!Number.isFinite(px) || !Number.isFinite(py))
        return null;
    let best: TouchTarget | null = null;
    let bestD = Infinity;
    for (const t of targets) {
        const r = touchRect(t);
        if (px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h)
            continue;
        const d = Math.hypot(px - (t.x + t.w / 2), py - (t.y + t.h / 2));
        if (d < bestD) {
            best = t;
            bestD = d;
        }
    }
    return best ? { x: best.snapX, y: best.snapY } : null;
}
export type TouchRegion = 'priceAxis' | 'timeAxis' | 'plot';
export function touchRegion(i: {
    cx: number;
    cy: number;
    width: number;
    priceW: number;
    timeY: number;
}): TouchRegion {
    if (i.cx >= i.width - i.priceW)
        return 'priceAxis';
    if (i.cy >= i.timeY)
        return 'timeAxis';
    return 'plot';
}
export const PRICE_AXIS_DRAG_K = 0.006;
export const PRICE_SCALE_MIN = 0.25;
export const PRICE_SCALE_MAX = 8.0;
export function priceAxisDragScale(scale0: number | null | undefined, dy: number): number {
    const s0 = typeof scale0 === 'number' && Number.isFinite(scale0) && scale0 > 0 ? scale0 : 1;
    const d = Number.isFinite(dy) ? dy : 0;
    return Math.max(PRICE_SCALE_MIN, Math.min(PRICE_SCALE_MAX, s0 * Math.exp(d * PRICE_AXIS_DRAG_K)));
}
export function touchPanMovesY(priceScale: number, priceOffset: number): boolean {
    return priceScale !== 1 || priceOffset !== 0;
}
export interface TapInfo {
    x: number;
    y: number;
    at: number;
}
export function isTap(down: TapInfo, up: TapInfo, maxTravel = 0): boolean {
    const travel = Math.max(maxTravel, Math.hypot(up.x - down.x, up.y - down.y));
    const dt = up.at - down.at;
    return Number.isFinite(travel) && travel <= TAP_SLOP_PX && dt >= 0 && dt <= TAP_MAX_MS;
}
export function isDoubleTap(prev: TapInfo | null, now: TapInfo): boolean {
    if (!prev)
        return false;
    const dt = now.at - prev.at;
    return dt > 0 && dt <= DOUBLE_TAP_MS && Math.hypot(now.x - prev.x, now.y - prev.y) <= DOUBLE_TAP_SLOP_PX;
}
export function touchGestureStep(i: {
    type: string;
    touches: number;
    trackedDown: boolean;
    trackedChanged: boolean;
}): 'follow' | 'release' | 'cancel' | 'ignore' {
    switch (i.type) {
        case 'touchstart':
            return 'cancel';
        case 'touchmove':
            if (i.touches > 1)
                return 'cancel';
            return i.trackedDown ? 'follow' : 'ignore';
        case 'touchend':
            return i.trackedChanged ? 'release' : 'ignore';
        case 'touchcancel':
            return 'cancel';
        default:
            return 'ignore';
    }
}
export function touchGrabOffset(fingerClientY: number, snapClientY: number): number {
    const d = fingerClientY - snapClientY;
    return Number.isFinite(d) ? d : 0;
}
export const TOUCH_CANCEL_CONFIRM_MS = 3000;
export interface ArmedCancel {
    orderId: string;
    at: number;
}
export function touchCancelStep(armed: ArmedCancel | null, orderId: string, now: number, windowMs = TOUCH_CANCEL_CONFIRM_MS): 'arm' | 'confirm' {
    if (!armed || armed.orderId !== orderId)
        return 'arm';
    const dt = now - armed.at;
    return Number.isFinite(dt) && dt >= 0 && dt <= windowMs ? 'confirm' : 'arm';
}
export function pinchAnchoredStart(i: {
    start: number;
    range: number;
    newRange: number;
    prevMid: number;
    mid: number;
    candleAreaW: number;
}): number {
    const sp0 = i.candleAreaW / Math.max(1e-9, i.range);
    const sp1 = i.candleAreaW / Math.max(1e-9, i.newRange);
    const anchor = i.start + i.prevMid / sp0 - 0.5;
    return anchor - i.mid / sp1 + 0.5;
}
export function pinchZoomOutStart(i: {
    want: number;
    start: number;
    range: number;
    newRange: number;
    total: number;
    pan?: number;
}): number {
    if (!(i.newRange > i.range))
        return i.want;
    const pan = Number.isFinite(i.pan) ? (i.pan as number) : 0;
    const rightCap = Math.max(i.start + i.range, i.total);
    return Math.min(i.want - pan, rightCap - i.newRange) + pan;
}
