import { FRAME_LEGEND_CHIPS_TOP } from '@/lib/frame/layout';
export interface BarPos {
    x: number;
    y: number;
}
export type BarLayout = 'desktop' | 'mobile';
export const ACTION_BAR_EDGE = 4;
export const ACTION_BAR_NUDGE = 16;
export const FAV_BAR_ROW_H = 36;
export const ACTION_BAR_GAP = 6;
export const ACTION_BAR_TOP = FRAME_LEGEND_CHIPS_TOP + FAV_BAR_ROW_H + ACTION_BAR_GAP;
export const ACTION_BAR_BOTTOM_GAP = 8;
const MAX_ABS = 20000;
export interface BarBox {
    w: number;
    h: number;
    barW: number;
    barH: number;
    bottomInset?: number;
    top?: number;
}
const finite = (n: number, d = 0): number => (Number.isFinite(n) ? n : d);
export function clampActionBarPos(p: BarPos, box: BarBox): BarPos {
    const w = Math.max(0, finite(box.w)), h = Math.max(0, finite(box.h));
    const barW = Math.max(0, finite(box.barW)), barH = Math.max(0, finite(box.barH));
    const bottom = h - Math.max(0, finite(box.bottomInset ?? 0));
    const maxX = Math.max(ACTION_BAR_EDGE, w - barW - ACTION_BAR_EDGE);
    const maxY = Math.max(ACTION_BAR_EDGE, bottom - barH - ACTION_BAR_EDGE);
    return {
        x: Math.round(Math.min(Math.max(finite(p.x, ACTION_BAR_EDGE), ACTION_BAR_EDGE), maxX)),
        y: Math.round(Math.min(Math.max(finite(p.y, ACTION_BAR_EDGE), ACTION_BAR_EDGE), maxY)),
    };
}
export function defaultActionBarPos(layout: BarLayout, box: BarBox): BarPos {
    const x = finite(box.w) / 2 - finite(box.barW) / 2;
    const y = layout === 'mobile'
        ? finite(box.h) - Math.max(0, finite(box.bottomInset ?? 0)) - ACTION_BAR_BOTTOM_GAP - finite(box.barH)
        : (box.top !== undefined ? finite(box.top, ACTION_BAR_TOP) : ACTION_BAR_TOP);
    return clampActionBarPos({ x, y }, box);
}
export function resolveActionBarPos(saved: BarPos | null | undefined, layout: BarLayout, box: BarBox): BarPos {
    return saved ? clampActionBarPos(saved, box) : defaultActionBarPos(layout, box);
}
export function nudgeActionBarPos(p: BarPos, key: string, box: BarBox): BarPos | null {
    const d = key === 'ArrowLeft' ? [-ACTION_BAR_NUDGE, 0]
        : key === 'ArrowRight' ? [ACTION_BAR_NUDGE, 0]
            : key === 'ArrowUp' ? [0, -ACTION_BAR_NUDGE]
                : key === 'ArrowDown' ? [0, ACTION_BAR_NUDGE]
                    : null;
    if (!d)
        return null;
    return clampActionBarPos({ x: p.x + d[0], y: p.y + d[1] }, box);
}
export function sanitizeBarPos(raw: unknown): BarPos | null {
    if (!raw || typeof raw !== 'object')
        return null;
    const p = raw as {
        x?: unknown;
        y?: unknown;
    };
    if (typeof p.x !== 'number' || typeof p.y !== 'number')
        return null;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y))
        return null;
    if (Math.abs(p.x) > MAX_ABS || Math.abs(p.y) > MAX_ABS)
        return null;
    return { x: Math.round(p.x), y: Math.round(p.y) };
}
export function sameBarPos(a: BarPos | null | undefined, b: BarPos | null | undefined): boolean {
    if (!a || !b)
        return a == b;
    return a.x === b.x && a.y === b.y;
}
const wrap = (i: number, count: number): number => ((i % count) + count) % count;
export function actionBarKeyTarget(key: string, index: number, count: number): number | null {
    if (!Number.isInteger(count) || count <= 0)
        return null;
    const i = Number.isInteger(index) && index >= 0 && index < count ? index : 0;
    if (key === 'ArrowRight')
        return wrap(i + 1, count);
    if (key === 'ArrowLeft')
        return wrap(i - 1, count);
    if (key === 'Home')
        return 0;
    if (key === 'End')
        return count - 1;
    return null;
}
export function actionBarMenuKeyTarget(key: string, index: number, count: number): number | null {
    if (key === 'ArrowDown')
        return actionBarKeyTarget('ArrowRight', index, count);
    if (key === 'ArrowUp')
        return actionBarKeyTarget('ArrowLeft', index, count);
    return actionBarKeyTarget(key, index, count);
}
