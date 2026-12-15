import { create } from 'zustand';
interface WatchlistSheetV2State {
    on: boolean;
}
export const useWatchlistSheetV2Store = create<WatchlistSheetV2State>()(() => ({ on: false }));
export const selectWatchlistSheetV2On = (s: WatchlistSheetV2State): boolean => s.on;
export function parseWatchlistSheetV2(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        watchlistSheetV2?: unknown;
    }).watchlistSheetV2 === true;
}
export function applyWatchlistSheetV2Preview(body: unknown): boolean {
    const on = parseWatchlistSheetV2(body);
    if (useWatchlistSheetV2Store.getState().on !== on)
        useWatchlistSheetV2Store.setState({ on });
    return on;
}
export function _resetWatchlistSheetV2ForTests(): void {
    useWatchlistSheetV2Store.setState({ on: false });
}
