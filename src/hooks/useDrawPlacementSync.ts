'use client';
import { useEffect } from 'react';
import { useChartStore } from '@/stores/chartStore';
import { onDrawStylesChange, snapshotDrawPlacements, type DrawPlacement } from '@/lib/indicatorOutputStyle';
import { planPaneTransitions } from '@/lib/customIndicatorLive';
export function useDrawPlacementSync(): void {
    useEffect(() => {
        let prev: Map<string, DrawPlacement> = snapshotDrawPlacements();
        return onDrawStylesChange(() => {
            const next = snapshotDrawPlacements();
            const st = useChartStore.getState();
            const active = Array.isArray(st.activeIndicators) ? st.activeIndicators : [];
            const moves = planPaneTransitions(prev, next, active);
            prev = next;
            for (const m of moves)
                st.updateIndicator(m.instanceId, { pane: m.pane });
        });
    }, []);
}
