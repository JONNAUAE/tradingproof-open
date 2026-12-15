'use client';
import { create } from 'zustand';
import type { IndicatorDefaultStyle } from '@/lib/toolPresetsSync';
interface ToolPresetsState {
    indicatorDefaults: Readonly<Record<string, IndicatorDefaultStyle>>;
    setIndicatorDefaults: (next: Record<string, IndicatorDefaultStyle>) => void;
}
export const useToolPresetsStore = create<ToolPresetsState>()((set) => ({
    indicatorDefaults: {},
    setIndicatorDefaults: (next) => set((s) => (JSON.stringify(s.indicatorDefaults) === JSON.stringify(next) ? s : { indicatorDefaults: next })),
}));
export function _resetToolPresetsStoreForTests(): void {
    useToolPresetsStore.setState({ indicatorDefaults: {} });
}
