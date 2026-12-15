import { create } from 'zustand';
export interface PaneSelectionOwner {
    pane: number;
    drawingId: string;
    multi?: true;
}
interface PaneSelectionState {
    owner: PaneSelectionOwner | null;
    claim: (pane: number, drawingId: string, multi?: boolean) => void;
    release: (pane?: number) => void;
}
export const usePaneSelectionStore = create<PaneSelectionState>()((set, get) => ({
    owner: null,
    claim: (pane, drawingId, multi = false) => {
        if (!Number.isInteger(pane) || pane < 0 || typeof drawingId !== 'string' || drawingId === '')
            return;
        const cur = get().owner;
        if (cur && cur.pane === pane && cur.drawingId === drawingId && (cur.multi === true) === (multi === true))
            return;
        set({ owner: multi === true ? { pane, drawingId, multi: true } : { pane, drawingId } });
    },
    release: (pane) => {
        const cur = get().owner;
        if (!cur)
            return;
        if (pane !== undefined && cur.pane !== pane)
            return;
        set({ owner: null });
    },
}));
export const selectPaneSelectionOwner = (s: PaneSelectionState): PaneSelectionOwner | null => s.owner;
function isMulti(multiIds: readonly string[] | null | undefined): boolean {
    return Array.isArray(multiIds) && multiIds.length > 1;
}
function ownerCoversCount(owner: PaneSelectionOwner, multiIds: readonly string[] | null | undefined): boolean {
    return !isMulti(multiIds) || owner.multi === true;
}
export function paneOwnsSelection(owner: PaneSelectionOwner | null | undefined, selectedId: string | null | undefined, pane: number, multiIds?: readonly string[] | null): boolean {
    return !!owner && !!selectedId && owner.pane === pane && owner.drawingId === selectedId && ownerCoversCount(owner, multiIds);
}
export function selectionOwnedByPane(owner: PaneSelectionOwner | null | undefined, selectedId: string | null | undefined, multiIds?: readonly string[] | null): boolean {
    return !!owner && !!selectedId && owner.drawingId === selectedId && ownerCoversCount(owner, multiIds);
}
