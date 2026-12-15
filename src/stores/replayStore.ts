import { create } from 'zustand';
import { devtools, subscribeWithSelector } from 'zustand/middleware';
import { clampSpeedMs, SPEED_DEFAULT_MS } from '@/lib/replayEngine';
export interface ReplayState {
    active: boolean;
    cursorIdx: number;
    playing: boolean;
    speedMs: number;
    startTs: number | null;
    selectingStart: boolean;
    enter: (cursorIdx: number, startTs?: number | null) => void;
    exit: () => void;
    play: () => void;
    pause: () => void;
    stepFwd: (totalCandles: number) => void;
    stepBack: () => void;
    setSpeed: (ms: number) => void;
    jumpTo: (cursorIdx: number, startTs?: number | null) => void;
    reanchor: (cursorIdx: number) => void;
    setSelectingStart: (on: boolean) => void;
}
const INITIAL = {
    active: false,
    cursorIdx: 0,
    playing: false,
    speedMs: SPEED_DEFAULT_MS,
    startTs: null as number | null,
    selectingStart: false,
};
export const useReplayStore = create<ReplayState>()(devtools(subscribeWithSelector((set, get) => ({
    ...INITIAL,
    enter: (cursorIdx, startTs = null) => set({
        active: true,
        playing: false,
        cursorIdx: Math.max(0, Math.floor(cursorIdx)),
        startTs,
    }),
    exit: () => set({ active: false, playing: false, cursorIdx: 0, startTs: null, selectingStart: false }),
    play: () => {
        if (!get().active)
            return;
        set({ playing: true });
    },
    pause: () => set({ playing: false }),
    stepFwd: (totalCandles) => {
        const s = get();
        if (!s.active)
            return;
        if (totalCandles <= 0) {
            set({ playing: false });
            return;
        }
        const last = totalCandles - 1;
        const next = Math.min(s.cursorIdx + 1, last);
        set(next >= last ? { cursorIdx: next, playing: false } : { cursorIdx: next });
    },
    stepBack: () => {
        const s = get();
        if (!s.active)
            return;
        set({ cursorIdx: Math.max(0, s.cursorIdx - 1) });
    },
    setSpeed: (ms) => set({ speedMs: clampSpeedMs(ms) }),
    jumpTo: (cursorIdx, startTs) => {
        if (!get().active)
            return;
        set({
            cursorIdx: Math.max(0, Math.floor(cursorIdx)),
            playing: false,
            selectingStart: false,
            ...(startTs !== undefined ? { startTs } : {}),
        });
    },
    reanchor: (cursorIdx) => {
        if (!get().active)
            return;
        set({ cursorIdx: Math.max(0, Math.floor(cursorIdx)) });
    },
    setSelectingStart: (on) => {
        const s = get();
        if (!s.active)
            return;
        set(on && s.playing ? { selectingStart: on, playing: false } : { selectingStart: on });
    },
})), { name: 'TradingProofReplayStore' }));
