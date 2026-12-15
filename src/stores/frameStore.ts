import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { entryLayout, isFirstFrameEntry } from '@/lib/frame/firstEntry';
export const FRAME_STORAGE_KEY = 'tradingproof_frame_v1';
export interface FrameState {
    sideOpen: boolean;
    watchlistOpen: boolean;
    detailsOpen: boolean;
    setSideOpen: (open: boolean) => void;
    setWatchlistOpen: (open: boolean) => void;
    toggleWatchlist: () => void;
    setDetailsOpen: (open: boolean) => void;
    toggleDetails: () => void;
}
function safeStorage(): Storage {
    const mem = new Map<string, string>();
    const memory: Storage = {
        getItem: (k) => (mem.has(k) ? mem.get(k)! : null),
        setItem: (k, v) => void mem.set(k, String(v)),
        removeItem: (k) => void mem.delete(k),
        clear: () => mem.clear(),
        key: () => null,
        get length() { return mem.size; },
    };
    try {
        if (typeof window === 'undefined' || !window.localStorage)
            return memory;
        const s = window.localStorage;
        const probe = '__tp_frame_probe__';
        s.setItem(probe, '1');
        s.removeItem(probe);
        return s;
    }
    catch {
        return memory;
    }
}
export const useFrameStore = create<FrameState>()(persist((set, get) => ({
    sideOpen: entryLayout(isFirstFrameEntry()).sideOpen,
    watchlistOpen: true,
    detailsOpen: false,
    setSideOpen: (sideOpen) => set({ sideOpen }),
    setWatchlistOpen: (watchlistOpen) => set({ watchlistOpen }),
    toggleWatchlist: () => set({ watchlistOpen: !get().watchlistOpen }),
    setDetailsOpen: (detailsOpen) => set({ detailsOpen }),
    toggleDetails: () => set({ detailsOpen: !get().detailsOpen }),
}), {
    name: FRAME_STORAGE_KEY,
    version: 1,
    storage: createJSONStorage(safeStorage),
    partialize: (s) => ({ sideOpen: s.sideOpen, detailsOpen: s.detailsOpen }),
    merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<FrameState>;
        return {
            ...current,
            sideOpen: typeof p.sideOpen === 'boolean' ? p.sideOpen : current.sideOpen,
            detailsOpen: typeof p.detailsOpen === 'boolean' ? p.detailsOpen : current.detailsOpen,
        };
    },
}));
if (isFirstFrameEntry())
    useFrameStore.setState({ sideOpen: entryLayout(true).sideOpen });
export type FrameSlot = 'bottomBar' | 'proof' | 'chartColumn' | 'toggles';
interface FrameSlotsState {
    bottomBar: HTMLElement | null;
    proof: HTMLElement | null;
    chartColumn: HTMLElement | null;
    toggles: HTMLElement | null;
    setSlot: (slot: FrameSlot, el: HTMLElement | null) => void;
}
export const useFrameSlots = create<FrameSlotsState>()((set, get) => ({
    bottomBar: null,
    proof: null,
    chartColumn: null,
    toggles: null,
    setSlot: (slot, el) => { if (get()[slot] !== el)
        set({ [slot]: el } as Pick<FrameSlotsState, FrameSlot>); },
}));
