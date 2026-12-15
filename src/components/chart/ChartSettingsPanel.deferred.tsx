'use client';
import { deferredPanel } from '@/lib/perf/deferredPanel';
import { useChartStore } from '@/stores/chartStore';
const useChartSettingsWanted = () => useChartStore((s) => s.chartSettingsOpen);
export const ChartSettingsPanel = deferredPanel<Record<string, never>>({
    name: 'ChartSettingsPanel',
    load: () => import('./ChartSettingsPanel').then((m) => m.ChartSettingsPanel),
    useWanted: useChartSettingsWanted,
    idle: 'preload',
});
