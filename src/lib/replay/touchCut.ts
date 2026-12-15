export const REPLAY_LINE_GRAB_PX = 24;
export const REPLAY_HOLD_MS = 350;
export const REPLAY_HOLD_SLOP_PX = 10;
export function clampReplayLineX(x: number, candleAreaW: number): number {
    const w = Math.max(0, candleAreaW);
    if (!Number.isFinite(x))
        return w / 2;
    return Math.min(w, Math.max(0, x));
}
export function replayTouchLineX(stored: number | null, candleAreaW: number): number {
    return clampReplayLineX(stored ?? candleAreaW / 2, candleAreaW);
}
export function replayTouchStartMode(cx: number, lineX: number, grabPx: number = REPLAY_LINE_GRAB_PX): 'drag' | 'pending' {
    return Math.abs(cx - lineX) <= grabPx ? 'drag' : 'pending';
}
export function candleIdxAtX(x: number, view: {
    start: number;
    end: number;
}, candleAreaW: number): number {
    const n = view.end - view.start;
    if (candleAreaW <= 0 || n <= 0)
        return Math.floor(view.start);
    const ci = view.start + (x / candleAreaW) * n;
    return Math.max(Math.floor(view.start), Math.min(Math.ceil(view.end) - 1, Math.round(ci)));
}
