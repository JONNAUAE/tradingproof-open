import { create } from 'zustand';
export const MOBILE_V2_HTML_ATTR = 'data-nx-m2';
export const M2_DRAWING_SEL_ATTR = 'data-nx-m2-drawing-sel';
export const M2_SPACE_ATTR = 'data-nx-m2-space';
export interface MobileV2State {
    on: boolean;
    setOn: (on: boolean) => void;
}
export const useMobileV2Store = create<MobileV2State>()((set) => ({
    on: false,
    setOn: (on) => set({ on: on === true }),
}));
export const selectMobileV2On = (s: MobileV2State): boolean => s.on;
export function mobileV2OnNow(): boolean {
    return useMobileV2Store.getState().on === true;
}
