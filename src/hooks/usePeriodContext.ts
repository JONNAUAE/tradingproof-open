import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useStore } from 'zustand';
import { useQueryClient } from '@tanstack/react-query';
import type { OHLCV } from '@tp/types';
import type { CalcContext } from '@tp/indicators';
import { useChartStore } from '@/stores/chartStore';
import { useReplayStore } from '@/stores/replayStore';
import { useBrokerDataStore } from '@/stores/brokerDataStore';
import { brokerSeriesSource, brokerUnservedVersion, selectBrokerIdentity, subscribeBrokerUnserved } from '@/lib/brokerDataFeed';
import { seriesDayGridStore, symbolDayGridWith } from '@/lib/seriesDayGrid';
import { PERIOD_DAILY_TF, buildPeriodContext, chartPeriodContextEnabled, periodChartDay, periodDailyBehind, periodDailyStoreKey, periodDayGridOf, periodHourOf, periodLastCandleTime, periodTimeframeIntraday, startPeriodRefetch, type PeriodDayGrid, } from '@/lib/periodContext';
const noSubscribe = () => () => { };
const noVersion = () => 0;
function useChartDailyFromBroker(on: boolean, symbol: string | null | undefined, timeframe: string | null | undefined): boolean {
    const identity = useBrokerDataStore((s) => (on ? selectBrokerIdentity(s) : ''));
    const unserved = useSyncExternalStore(on ? subscribeBrokerUnserved : noSubscribe, on ? brokerUnservedVersion : noVersion, on ? brokerUnservedVersion : noVersion);
    return useMemo(() => on && identity !== '' && brokerSeriesSource(symbol, timeframe) !== null && brokerSeriesSource(symbol, PERIOD_DAILY_TF) !== null, [on, identity, unserved, symbol, timeframe]);
}
function queryKeyFromBroker(queryKey: readonly unknown[] | null): boolean {
    return queryKey !== null && queryKey.length >= 2 && queryKey[queryKey.length - 2] === 'broker';
}
export function usePeriodDayGrid(symbol: string | null | undefined): PeriodDayGrid {
    const td = useStore(seriesDayGridStore, (s) => (symbol ? s.tdGrid : null));
    return periodDayGridOf(symbolDayGridWith(td, symbol));
}
function useChartDay(lastTime: number | null, grid: PeriodDayGrid): number | null {
    const hour = periodHourOf(lastTime);
    return useMemo(() => periodChartDay(hour, grid), [hour, grid]);
}
export function usePeriodContext(symbol: string | null | undefined, timeframe: string | null | undefined, candles: readonly OHLCV[] | null | undefined): CalcContext | undefined {
    const on = chartPeriodContextEnabled() && typeof symbol === 'string' && symbol.length > 0;
    const replay = useReplayStore((s) => on && s.active);
    const grid = usePeriodDayGrid(on ? symbol : null);
    const wantsDaily = on && !replay && periodTimeframeIntraday(timeframe);
    const daily = useChartStore((s) => (wantsDaily ? s.mtfCandles[periodDailyStoreKey(symbol as string)] : undefined));
    const lastTime = on && Array.isArray(candles) && candles.length > 0 ? candles[candles.length - 1]?.time ?? null : null;
    const chartDay = useChartDay(on ? lastTime : null, grid);
    const fromBroker = useChartDailyFromBroker(wantsDaily, symbol, timeframe);
    return useMemo(() => (on ? buildPeriodContext(wantsDaily ? daily : undefined, grid, chartDay, symbol, fromBroker) : undefined), [on, wantsDaily, daily, grid, chartDay, symbol, fromBroker]);
}
export function usePeriodDailyRefetch(queryKey: readonly unknown[] | null, daily: readonly OHLCV[] | null | undefined, grid: PeriodDayGrid, chartDay: number | null): void {
    const queryClient = useQueryClient();
    const behind = queryKey !== null && periodDailyBehind(daily, grid, chartDay, queryKeyFromBroker(queryKey));
    const keyHash = queryKey === null ? '' : JSON.stringify(queryKey);
    const keyRef = useRef(queryKey);
    keyRef.current = queryKey;
    useEffect(() => {
        if (!behind)
            return;
        return startPeriodRefetch(() => {
            const key = keyRef.current;
            if (key)
                queryClient.refetchQueries({ queryKey: key, exact: true }).catch(() => { });
        });
    }, [behind, keyHash, chartDay, queryClient]);
}
export function useChartPeriodDailyRefetch(queryKey: readonly unknown[] | null, symbol: string): void {
    const on = queryKey !== null;
    const grid = usePeriodDayGrid(on ? symbol : null);
    const daily = useChartStore((s) => (on ? s.mtfCandles[periodDailyStoreKey(symbol)] : undefined));
    const hour = useChartStore((s) => (on ? periodHourOf(periodLastCandleTime(s.candles, s.liveCandle)) : null));
    const chartDay = useMemo(() => periodChartDay(hour, grid), [hour, grid]);
    usePeriodDailyRefetch(queryKey, daily, grid, chartDay);
}
