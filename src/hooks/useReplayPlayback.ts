'use client';
import { useEffect } from 'react';
import { useReplayStore } from '@/stores/replayStore';
import { useChartStore } from '@/stores/chartStore';
export interface UseReplayPlaybackOptions {
    pauseOnHidden?: boolean;
}
export function useReplayPlayback(opts: UseReplayPlaybackOptions = {}): void {
    const { pauseOnHidden = true } = opts;
    const active = useReplayStore((s) => s.active);
    const playing = useReplayStore((s) => s.playing);
    const speedMs = useReplayStore((s) => s.speedMs);
    useEffect(() => {
        if (!active || !playing)
            return;
        const id = setInterval(() => {
            const total = useChartStore.getState().candles.length;
            useReplayStore.getState().stepFwd(total);
        }, speedMs);
        return () => clearInterval(id);
    }, [active, playing, speedMs]);
    useEffect(() => {
        if (!pauseOnHidden)
            return;
        const onVisibility = () => {
            if (document.hidden && useReplayStore.getState().playing) {
                useReplayStore.getState().pause();
            }
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => document.removeEventListener('visibilitychange', onVisibility);
    }, [pauseOnHidden]);
}
