'use client';
import { useEffect, type DependencyList } from 'react';
import { invalidateChartLayers, registerChartLayer } from './registry';
import type { ChartLayer } from './types';
export function useChartLayer(factory: () => ChartLayer, deps: DependencyList): void {
    useEffect(() => {
        const layer = factory();
        const unregister = registerChartLayer(layer);
        invalidateChartLayers();
        return () => {
            unregister();
            try {
                layer.onUnmount?.();
            }
            catch {
            }
            invalidateChartLayers();
        };
    }, deps);
}
