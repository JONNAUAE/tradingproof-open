import { create } from 'zustand';
import { __unregisterCoinGeckoPairsForTests, registerCoinGeckoPairs } from '@tp/types';
interface CgPairsPreviewState {
    on: boolean;
    phoenixBook: boolean;
}
export const useCgPairsPreviewStore = create<CgPairsPreviewState>()(() => ({ on: true, phoenixBook: false }));
export function parsePhoenixBook(body: unknown): boolean {
    return parseCgPairs(body) && (body as {
        phoenixBook?: unknown;
    }).phoenixBook === true;
}
export const selectCgPairsOn = (s: CgPairsPreviewState): boolean => s.on;
export function parseCgPairs(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        cgPairs?: unknown;
    }).cgPairs === true;
}
export function applyCgPairsPreview(body: unknown): boolean {
    void body;
    const on = true;
    registerCoinGeckoPairs();
    const phoenixBook = false;
    const cur = useCgPairsPreviewStore.getState();
    if (cur.on !== on || cur.phoenixBook !== phoenixBook)
        useCgPairsPreviewStore.setState({ on, phoenixBook });
    return on;
}
export function _resetCgPairsPreviewForTests(): void {
    __unregisterCoinGeckoPairsForTests();
    useCgPairsPreviewStore.setState({ on: false, phoenixBook: false });
}
