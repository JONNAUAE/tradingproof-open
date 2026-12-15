import { create } from 'zustand';
export interface MarketsV2State {
    on: boolean;
    setOn: (on: boolean) => void;
}
export const useMarketsV2Store = create<MarketsV2State>()((set) => ({
    on: false,
    setOn: (on) => set({ on: on === true }),
}));
export const selectMarketsV2On = (s: MarketsV2State): boolean => s.on;
export function marketsV2OnNow(): boolean {
    return useMarketsV2Store.getState().on === true;
}
