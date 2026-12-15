import { create } from 'zustand';
import type { PaperSide } from '@/lib/replay/paperSim';
interface PaperTicketState {
    open: boolean;
    side: PaperSide;
    setOpen: (open: boolean) => void;
    setSide: (side: PaperSide) => void;
    openWith: (side: PaperSide) => void;
}
export const usePaperTicketStore = create<PaperTicketState>()((set) => ({
    open: false,
    side: 'buy',
    setOpen: (open) => set({ open }),
    setSide: (side) => set({ side }),
    openWith: (side) => set({ open: true, side }),
}));
