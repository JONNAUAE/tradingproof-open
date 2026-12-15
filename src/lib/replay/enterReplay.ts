import { useChartStore } from '@/stores/chartStore';
import { useReplayStore } from '@/stores/replayStore';
export function enterReplayAtLastCandle(): void {
    const { candles } = useChartStore.getState();
    const last = candles.length - 1;
    const s = useReplayStore.getState();
    s.enter(Math.max(0, last), last >= 0 ? candles[last].time : null);
    s.setSelectingStart(true);
}
