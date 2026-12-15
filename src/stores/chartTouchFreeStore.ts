import { create } from 'zustand';
export interface ChartTouchFreeState {
    on: boolean;
    setOn: (on: boolean) => void;
}
export const useChartTouchFreeStore = create<ChartTouchFreeState>()((set) => ({
    on: false,
    setOn: (on) => set({ on: on === true }),
}));
export const selectChartTouchFreeOn = (s: ChartTouchFreeState): boolean => s.on;
export function touchFreeGestureOn(mobileV2On: boolean, touchFreeOn: boolean, isDesktop: boolean): boolean {
    return (mobileV2On === true || touchFreeOn === true) && isDesktop !== true;
}
