import { create } from 'zustand';
export interface OrderFlow2HelpState {
    open: boolean;
    setOpen: (open: boolean) => void;
}
export const useOrderFlow2HelpStore = create<OrderFlow2HelpState>()((set) => ({
    open: false,
    setOpen: (open) => set({ open: open === true }),
}));
export const selectOrderFlow2HelpOpen = (s: OrderFlow2HelpState): boolean => s.open;
export function openOrderFlow2Help(): void { useOrderFlow2HelpStore.getState().setOpen(true); }
export function closeOrderFlow2Help(): void { useOrderFlow2HelpStore.getState().setOpen(false); }
