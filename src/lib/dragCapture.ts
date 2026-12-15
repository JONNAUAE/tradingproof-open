import { isFreehandDrawingTool } from './drawingTools/v3Types';
export type DrawingGestureMode = 'idle' | 'drawing' | 'moving' | 'resizing';
export interface DragCaptureState {
    active: boolean;
    needsButton: boolean;
}
export function drawingGestureState(mode: DrawingGestureMode, draftTool: string | null | undefined): DragCaptureState {
    if (mode === 'idle')
        return { active: false, needsButton: false };
    if (mode === 'moving' || mode === 'resizing')
        return { active: true, needsButton: true };
    return { active: true, needsButton: isFreehandDrawingTool(draftTool) };
}
export type DragCaptureEventKind = 'move' | 'up' | 'blur';
export type DragCaptureAction = 'ignore' | 'move' | 'end';
export interface DragCaptureEvent {
    button?: number;
    buttons?: number;
    pressed?: boolean;
    onSurface?: boolean;
}
export function decideDragCapture(kind: DragCaptureEventKind, state: DragCaptureState, ev: DragCaptureEvent = {}): DragCaptureAction {
    if (!state.active)
        return 'ignore';
    const held = state.needsButton || ev.pressed === true;
    if (kind === 'up') {
        if (ev.button !== undefined && ev.button !== 0)
            return 'ignore';
        return held ? 'end' : 'ignore';
    }
    if (kind === 'blur')
        return state.needsButton ? 'end' : 'ignore';
    if (state.needsButton && ev.buttons === 0)
        return 'end';
    if (!held && ev.onSurface === false)
        return 'ignore';
    return 'move';
}
export interface DragCaptureTarget {
    addEventListener(type: string, fn: (e: any) => void, capture?: boolean): void;
    removeEventListener(type: string, fn: (e: any) => void, capture?: boolean): void;
}
export interface DragCaptureHandlers<E = MouseEvent> {
    getState: () => DragCaptureState;
    isSurface?: (eventTarget: unknown) => boolean;
    onMove: (e: E) => void;
    onEnd: (e: E | null) => void;
}
export function attachDragCapture<E extends {
    button?: number;
    buttons?: number;
    target?: unknown;
} = MouseEvent>(target: DragCaptureTarget, handlers: () => DragCaptureHandlers<E>): () => void {
    let pressed = false;
    const isMainButton = (e: E) => e.button === undefined || e.button === 0;
    const run = (kind: DragCaptureEventKind, e: E | null) => {
        const h = handlers();
        const action = decideDragCapture(kind, h.getState(), {
            button: e?.button,
            buttons: e?.buttons,
            pressed,
            onSurface: e && h.isSurface ? h.isSurface(e.target) : undefined,
        });
        if (action === 'move' && e)
            h.onMove(e);
        else if (action === 'end')
            h.onEnd(e);
    };
    const onDown = (e: E) => { if (isMainButton(e))
        pressed = !handlers().getState().active; };
    const onMove = (e: E) => {
        if (e.buttons === 0)
            pressed = false;
        run('move', e);
    };
    const onUp = (e: E) => {
        run('up', e);
        if (isMainButton(e))
            pressed = false;
    };
    const onBlur = () => run('blur', null);
    target.addEventListener('mousedown', onDown, true);
    target.addEventListener('mousemove', onMove, true);
    target.addEventListener('mouseup', onUp, true);
    target.addEventListener('blur', onBlur);
    return () => {
        target.removeEventListener('mousedown', onDown, true);
        target.removeEventListener('mousemove', onMove, true);
        target.removeEventListener('mouseup', onUp, true);
        target.removeEventListener('blur', onBlur);
    };
}
