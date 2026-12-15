export const REPLAY_PANEL_POS_KEY = 'tradingproof_replay_panel_pos_v1';
export const REPLAY_PANEL_EDGE = 4;
export type ScreenOrientation = 'portrait' | 'landscape';
export interface Offset {
    dx: number;
    dy: number;
}
export type SavedOffsets = Partial<Record<ScreenOrientation, Offset>>;
export interface Rect {
    left: number;
    top: number;
    width: number;
    height: number;
}
export function orientationOf(vw: number, vh: number): ScreenOrientation {
    return vw > vh ? 'landscape' : 'portrait';
}
export function clampOffset(off: Offset, base: Rect, vw: number, vh: number, bottomInset = 0): Offset {
    const axis = (d: number, start: number, size: number, view: number, endInset = 0): number => {
        const min = REPLAY_PANEL_EDGE - start;
        const max = view - endInset - REPLAY_PANEL_EDGE - (start + size);
        if (max < min)
            return min;
        return Math.round(Math.min(max, Math.max(min, Number.isFinite(d) ? d : 0)));
    };
    const inset = Number.isFinite(bottomInset) && bottomInset > 0 ? bottomInset : 0;
    return { dx: axis(off.dx, base.left, base.width, vw), dy: axis(off.dy, base.top, base.height, vh, inset) };
}
function isOffset(v: unknown): v is Offset {
    if (!v || typeof v !== 'object')
        return false;
    const o = v as Record<string, unknown>;
    return typeof o.dx === 'number' && Number.isFinite(o.dx) && typeof o.dy === 'number' && Number.isFinite(o.dy);
}
export function parseSavedOffsets(raw: string | null): SavedOffsets {
    if (!raw)
        return {};
    try {
        const v = JSON.parse(raw) as Record<string, unknown>;
        const out: SavedOffsets = {};
        if (isOffset(v?.portrait))
            out.portrait = { dx: v.portrait.dx, dy: v.portrait.dy };
        if (isOffset(v?.landscape))
            out.landscape = { dx: v.landscape.dx, dy: v.landscape.dy };
        return out;
    }
    catch {
        return {};
    }
}
