import { DESKTOP_QUERY } from '@/hooks/useIsDesktop';
export const FRAME_ENTRY_KEYS = [
    'tradingproof_frame_v1',
    'tpopen_trading_panel',
    'tpopen_deriv_panes',
    'tpopen_agent_panel',
    'tpopen_drawtoolbar_pos_v2',
    'tpopen_drawtoolbar_pos_v1',
    'tradingproof_drawing_favorites_v1',
] as const;
type StorageReader = Pick<Storage, 'getItem'>;
export function isFirstEntry(storage: StorageReader | null | undefined): boolean {
    if (!storage)
        return false;
    try {
        return FRAME_ENTRY_KEYS.every((k) => storage.getItem(k) === null);
    }
    catch {
        return false;
    }
}
export interface EntryLayout {
    sideOpen: boolean;
    tradingPanelCollapsed: boolean;
    derivativesCollapsed: boolean;
    proofPanel: 'closed';
}
export function entryLayout(first: boolean): EntryLayout {
    return first
        ? { sideOpen: false, tradingPanelCollapsed: true, derivativesCollapsed: true, proofPanel: 'closed' }
        : { sideOpen: true, tradingPanelCollapsed: true, derivativesCollapsed: true, proofPanel: 'closed' };
}
function readSnapshot(): boolean {
    if (typeof window === 'undefined')
        return false;
    let desktop = false;
    try {
        desktop = typeof window.matchMedia === 'function' && window.matchMedia(DESKTOP_QUERY).matches;
    }
    catch {
        desktop = false;
    }
    if (!desktop)
        return false;
    let storage: Storage | null = null;
    try {
        storage = window.localStorage;
    }
    catch {
        storage = null;
    }
    return isFirstEntry(storage);
}
const SNAPSHOT = readSnapshot();
export function isFirstFrameEntry(): boolean {
    return SNAPSHOT;
}
