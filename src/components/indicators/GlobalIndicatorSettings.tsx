'use client';
import React, { useEffect } from 'react';
import { useChartStore } from '@/stores/chartStore';
import { deferredPanel } from '@/lib/perf/deferredPanel';
import { afterFirstCandle } from '@/lib/perf/afterFirstCandle';
import type { IndicatorSettingsModalProps } from './IndicatorSettingsModal';
const always = () => true;
const IndicatorSettingsModal = deferredPanel<IndicatorSettingsModalProps>({
    name: 'IndicatorSettingsModal',
    load: () => import('./IndicatorSettingsModal').then((m) => m.IndicatorSettingsModal),
    useWanted: always,
    idle: 'preload',
});
export const GlobalIndicatorSettings: React.FC = () => {
    const settingsFor = useChartStore(s => s.indicatorSettingsFor);
    const setSettingsFor = useChartStore(s => s.setIndicatorSettingsFor);
    const activeIndicators = useChartStore(s => s.activeIndicators);
    const updateIndicator = useChartStore(s => s.updateIndicator);
    const removeIndicator = useChartStore(s => s.removeIndicatorWithDependents);
    const addIndicator = useChartStore(s => s.addIndicator);
    const toggleIndicator = useChartStore(s => s.toggleIndicator);
    useEffect(() => afterFirstCandle(() => { void IndicatorSettingsModal.preload(); }), []);
    const list = Array.isArray(activeIndicators) ? activeIndicators : [];
    const indicator = settingsFor ? list.find(i => i.instanceId === settingsFor) ?? null : null;
    if (!indicator)
        return null;
    return (<IndicatorSettingsModal indicator={indicator} onClose={() => setSettingsFor(null)} onUpdate={updateIndicator} onRemove={(id) => { removeIndicator(id); setSettingsFor(null); }} onDuplicate={(ind) => addIndicator(ind)} onToggle={toggleIndicator}/>);
};
