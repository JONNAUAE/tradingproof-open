import type { MagnetMode } from './magnetSnap';
export interface GestureKeys {
    shiftKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
}
export interface Px {
    x: number;
    y: number;
}
export function hasModKey(e: GestureKeys | null | undefined): boolean {
    return !!e && (e.ctrlKey === true || e.metaKey === true);
}
export function isMacContextPress(e: GestureKeys | null | undefined, platform: string): boolean {
    return platform === 'mac' && !!e && e.ctrlKey === true && e.metaKey !== true;
}
export function pointSnapMode(base: MagnetMode, e: GestureKeys | null | undefined): MagnetMode {
    if (hasModKey(e))
        return 'strong';
    if (e?.shiftKey === true)
        return base === 'off' ? 'weak' : base;
    return base;
}
export function axisLockDelta(dx: number, dy: number): {
    dx: number;
    dy: number;
} {
    return Math.abs(dx) >= Math.abs(dy) ? { dx, dy: 0 } : { dx: 0, dy };
}
export const SQUARE_SHIFT_TOOLS: ReadonlySet<string> = new Set(['rectangle', 'ellipse']);
export function squareCorner(anchor: Px, cursor: Px): Px {
    const dx = cursor.x - anchor.x;
    const dy = cursor.y - anchor.y;
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    return { x: anchor.x + (dx < 0 ? -side : side), y: anchor.y + (dy < 0 ? -side : side) };
}
export const CLONE_DRAG_THRESHOLD_PX = 3;
export function beyondClickSlop(dx: number, dy: number, slop: number = CLONE_DRAG_THRESHOLD_PX): boolean {
    return Number.isFinite(dx) && Number.isFinite(dy) && Math.hypot(dx, dy) >= slop;
}
export type ModDragPlan = 'clone' | 'point' | 'none';
export function modDragPlan(zone: 'body' | 'point', locked: boolean, draggable: boolean = true): ModDragPlan {
    if (locked || !draggable)
        return 'none';
    return zone === 'body' ? 'clone' : 'point';
}
export const ARROW_NUDGE_BIG = 10;
export function arrowNudge(key: string, shift: boolean): {
    bars: number;
    px: number;
} | null {
    const k = shift ? ARROW_NUDGE_BIG : 1;
    switch (key) {
        case 'ArrowLeft': return { bars: -k, px: 0 };
        case 'ArrowRight': return { bars: k, px: 0 };
        case 'ArrowUp': return { bars: 0, px: -k };
        case 'ArrowDown': return { bars: 0, px: k };
        default: return null;
    }
}
export interface ArrowOwnerInput {
    railOn: boolean;
    hasSelection: boolean;
    hideAll: boolean;
    editing: boolean;
    menuScoped: boolean;
    altKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
}
export function arrowsMoveDrawing(s: ArrowOwnerInput): boolean {
    if (!s.railOn || !s.hasSelection || s.hideAll)
        return false;
    if (s.editing || s.menuScoped)
        return false;
    if (s.altKey === true || s.ctrlKey === true || s.metaKey === true)
        return false;
    return true;
}
export const ZOOM_AREA_MIN_PX = 6;
export function zoomAreaViewRequest(u0: number, u1: number, view: {
    start: number;
    end: number;
}, candleAreaW: number): {
    spacingPx: number;
    anchor: {
        absIdx: number;
    };
} | null {
    if (![u0, u1, view.start, view.end, candleAreaW].every(Number.isFinite) || !(candleAreaW > 0))
        return null;
    const lo = Math.min(u0, u1);
    const hi = Math.max(u0, u1);
    const R = hi - lo;
    const s = view.start;
    const r = Math.max(1, view.end - view.start);
    if (!(R > 0) || R >= r - 1e-9)
        return null;
    const pivot = (lo * r - s * R) / (r - R);
    if (!Number.isFinite(pivot))
        return null;
    return { spacingPx: candleAreaW / R, anchor: { absIdx: pivot } };
}
