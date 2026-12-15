import { useChartStore } from '@/stores/chartStore';
export type RailPanel = 'alerts' | 'orderBook' | 'ai';
export const RAIL_PANELS: readonly RailPanel[] = ['alerts', 'orderBook', 'ai'];
export interface RailPanelsState {
    alertsPanelOpen: boolean;
    orderBookOpen: boolean;
    aiEnabled: boolean;
}
const FIELD: Record<RailPanel, keyof RailPanelsState> = {
    alerts: 'alertsPanelOpen',
    orderBook: 'orderBookOpen',
    ai: 'aiEnabled',
};
export function isRailPanelOpen(state: RailPanelsState, which: RailPanel): boolean {
    return state[FIELD[which]];
}
export function railPanelsAfter(state: RailPanelsState, which: RailPanel, mode: 'open' | 'toggle'): RailPanelsState {
    if (mode === 'toggle' && isRailPanelOpen(state, which)) {
        return { ...state, [FIELD[which]]: false };
    }
    return {
        alertsPanelOpen: which === 'alerts',
        orderBookOpen: which === 'orderBook',
        aiEnabled: which === 'ai',
    };
}
function apply(next: RailPanelsState): void {
    const s = useChartStore.getState();
    const setters: Record<keyof RailPanelsState, (v: boolean) => void> = {
        alertsPanelOpen: s.setAlertsPanelOpen,
        orderBookOpen: s.setOrderBookOpen,
        aiEnabled: s.setAIEnabled,
    };
    const fields = Object.keys(setters) as Array<keyof RailPanelsState>;
    for (const f of fields)
        if (!next[f] && s[f])
            setters[f](false);
    for (const f of fields)
        if (next[f] && !s[f])
            setters[f](true);
}
export function openRailPanel(which: RailPanel): void {
    apply(railPanelsAfter(useChartStore.getState(), which, 'open'));
}
export function toggleRailPanel(which: RailPanel): void {
    apply(railPanelsAfter(useChartStore.getState(), which, 'toggle'));
}
