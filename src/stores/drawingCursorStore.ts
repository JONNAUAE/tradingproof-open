'use client';
import { create } from 'zustand';
import { useDrawingStore } from '@/stores/drawingStore';
export type RailCursorKind = 'cross' | 'dot' | 'arrow' | 'eraser';
export const RAIL_CURSOR_KINDS: readonly RailCursorKind[] = ['cross', 'dot', 'arrow', 'eraser'];
interface DrawingCursorState {
    dot: boolean;
    eraser: boolean;
    zoomArea: boolean;
    setDot: (dot: boolean) => void;
    setEraser: (eraser: boolean) => void;
    setZoomArea: (zoomArea: boolean) => void;
}
export const useDrawingCursorStore = create<DrawingCursorState>()((set) => ({
    dot: false,
    eraser: false,
    zoomArea: false,
    setDot: (dot) => set((s) => (s.dot === (dot === true) ? s : { dot: dot === true })),
    setEraser: (eraser) => set((s) => {
        const on = eraser === true;
        if (s.eraser === on && !(on && s.zoomArea))
            return s;
        return on ? { eraser: true, zoomArea: false } : { eraser: false };
    }),
    setZoomArea: (zoomArea) => set((s) => {
        const on = zoomArea === true;
        if (s.zoomArea === on && !(on && s.eraser))
            return s;
        return on ? { zoomArea: true, eraser: false } : { zoomArea: false };
    }),
}));
export const selectCursorDot = (s: DrawingCursorState): boolean => s.dot;
export const selectEraser = (s: DrawingCursorState): boolean => s.eraser;
export const selectZoomArea = (s: DrawingCursorState): boolean => s.zoomArea;
export function armZoomArea(deps: Pick<RailCursorDeps, 'setActiveTool'>): void {
    deps.setActiveTool('none');
    useDrawingCursorStore.getState().setZoomArea(true);
}
export function railCursorKind(crosshair: boolean, dot: boolean, eraser: boolean): RailCursorKind {
    if (eraser)
        return 'eraser';
    if (!crosshair)
        return 'arrow';
    return dot ? 'dot' : 'cross';
}
export interface RailCursorDeps {
    setCrosshairMode: (on: boolean) => void;
    setActiveTool: (tool: 'none') => void;
}
export function chooseRailCursor(kind: RailCursorKind, deps: RailCursorDeps): void {
    const cur = useDrawingCursorStore.getState();
    if (kind === 'eraser') {
        deps.setActiveTool('none');
        cur.setEraser(true);
        return;
    }
    cur.setEraser(false);
    cur.setZoomArea(false);
    cur.setDot(kind === 'dot');
    deps.setCrosshairMode(kind !== 'arrow');
}
useDrawingStore.subscribe((s) => s.activeTool, (tool) => {
    if (tool === 'none')
        return;
    const cur = useDrawingCursorStore.getState();
    cur.setEraser(false);
    cur.setZoomArea(false);
});
export function _resetDrawingCursorForTests(): void {
    useDrawingCursorStore.setState({ dot: false, eraser: false, zoomArea: false });
}
