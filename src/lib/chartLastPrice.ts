import { useChartStore } from '@/stores/chartStore';
export function chartLastPrice(): number | null {
    const cs = useChartStore.getState();
    if (cs.liveCandle && cs.liveCandle.close > 0)
        return cs.liveCandle.close;
    const last = cs.candles[cs.candles.length - 1]?.close;
    return typeof last === 'number' && last > 0 ? last : null;
}
