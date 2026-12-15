import { useChartStore } from '@/stores/chartStore';
import { useReplayStore } from '@/stores/replayStore';
import { acquireOfSession, type OfSessionLease } from './pool';
import { chartTfMs, createReplayOfSession, ofCandleEndMs, type OfReplayCursor } from './replay';
import { OF_MAGNET_DEPS, installOfMagnet } from './snap';
export function readReplayHorizonMs(): number | null {
    const r = useReplayStore.getState();
    if (!r.active)
        return null;
    const { candles, timeframe } = useChartStore.getState();
    const cur = candles[r.cursorIdx];
    if (!cur || !Number.isFinite(cur.time))
        return 0;
    const next = candles[r.cursorIdx + 1];
    const nextOpen = next && Number.isFinite(next.time) && next.time > cur.time ? next.time : null;
    const tf = chartTfMs(timeframe);
    if (tf > 0) {
        const end = ofCandleEndMs(cur.time, tf);
        return nextOpen !== null ? Math.min(nextOpen, end) : end;
    }
    return cur.time;
}
export function replayCursorFromStores(): OfReplayCursor {
    return {
        get: readReplayHorizonMs,
        subscribe: (cb) => {
            const offReplay = useReplayStore.subscribe((s) => (s.active ? s.cursorIdx : -1), () => cb());
            return () => { offReplay(); };
        },
    };
}
function replayAware(lease: OfSessionLease): OfSessionLease {
    installOfMagnet({ ...OF_MAGNET_DEPS, horizon: readReplayHorizonMs });
    const wrapped = createReplayOfSession(lease.session, replayCursorFromStores());
    let released = false;
    return {
        session: wrapped,
        release: () => {
            if (released)
                return;
            released = true;
            wrapped.close();
            lease.release();
        },
    };
}
export function acquireChartOfSession(symbol: string, tfMs: number): OfSessionLease | null {
    const lease = acquireOfSession(symbol, tfMs);
    return lease ? replayAware(lease) : null;
}
export function acquirePaneOfSession(symbol: string, tfMs: number): OfSessionLease | null {
    const lease = acquireOfSession(symbol, tfMs);
    return lease ? replayAware(lease) : null;
}
