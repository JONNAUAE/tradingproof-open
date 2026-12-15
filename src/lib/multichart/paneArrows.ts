import { drawingTvRailOn, useDrawingStore } from '@/stores/drawingStore';
import { selectionOwnedByPane, usePaneSelectionStore } from '@/stores/paneSelectionStore';
import { activePaneNow } from './activePaneNow';
export interface PaneArrowHandler {
    canMove: () => boolean;
    nudge: (bars: number, dyPx: number) => void;
}
const handlers = new Map<number, PaneArrowHandler>();
export function registerPaneArrowHandler(paneIndex: number, h: PaneArrowHandler): () => void {
    handlers.set(paneIndex, h);
    return () => {
        if (handlers.get(paneIndex) === h)
            handlers.delete(paneIndex);
    };
}
export function paneArrowHandler(paneIndex: number): PaneArrowHandler | undefined {
    return handlers.get(paneIndex);
}
export function paneArrowsOwnerNow(mainCanMove: boolean): number | null {
    if (!drawingTvRailOn())
        return null;
    let st: ReturnType<typeof useDrawingStore.getState>;
    try {
        st = useDrawingStore.getState();
    }
    catch {
        return null;
    }
    if (!st.selectedDrawingId && st.multiSelectIds.length === 0)
        return null;
    const owner = usePaneSelectionStore.getState().owner;
    if (owner && selectionOwnedByPane(owner, st.selectedDrawingId, st.multiSelectIds)) {
        return handlers.get(owner.pane)?.canMove() ? owner.pane : null;
    }
    if (mainCanMove)
        return null;
    const a = activePaneNow();
    if (a === null)
        return null;
    return handlers.get(a)?.canMove() ? a : null;
}
export function _resetPaneArrowsForTests(): void {
    handlers.clear();
}
