import { create } from 'zustand';
import { composeChartSnapshot, downloadChartSnapshot } from '@/utils/chartSnapshot';
import { chartCameraBuildEnabled } from '@/lib/chartCamera/chartCameraFlag';
import type { ChartCameraConfig } from '@/lib/chartCamera/chartCameraApi';
export interface ChartCameraShot {
    id: string;
    symbol: string;
    timeframe: string;
    takenAt: string;
    canvas: HTMLCanvasElement;
}
export interface ChartCameraState {
    ready: ChartCameraConfig | null;
    shot: ChartCameraShot | null;
}
export const useChartCameraStore = create<ChartCameraState>()(() => ({ ready: null, shot: null }));
function newShotId(): string {
    const c = (globalThis as {
        crypto?: Crypto;
    }).crypto;
    const raw = c?.randomUUID ? c.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    return raw.replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
}
export function takeChartShot(symbol: string, timeframe: string): void {
    const ready = chartCameraBuildEnabled() ? useChartCameraStore.getState().ready : null;
    if (!ready) {
        void downloadChartSnapshot(symbol, timeframe);
        return;
    }
    const canvas = composeChartSnapshot({ symbol, timeframe });
    if (!canvas) {
        void downloadChartSnapshot(symbol, timeframe);
        return;
    }
    useChartCameraStore.setState({ shot: { id: newShotId(), symbol, timeframe, takenAt: new Date().toISOString(), canvas } });
}
export function closeChartShot(): void {
    if (useChartCameraStore.getState().shot)
        useChartCameraStore.setState({ shot: null });
}
export function resetChartCamera(): void {
    useChartCameraStore.setState({ ready: null, shot: null });
}
