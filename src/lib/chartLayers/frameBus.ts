import type { ChartFrame } from './types';
type FrameListener = (frame: ChartFrame) => void;
const listeners = new Set<FrameListener>();
let lastFrame: ChartFrame | null = null;
let frameSeq = 0;
export function publishChartFrame(frame: ChartFrame): void {
    lastFrame = frame;
    frameSeq++;
    if (listeners.size === 0)
        return;
    for (const cb of Array.from(listeners)) {
        try {
            cb(frame);
        }
        catch {
        }
    }
}
export function onChartFrame(cb: FrameListener): () => void {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}
export function getLastChartFrame(): ChartFrame | null {
    return lastFrame;
}
export function dropLastChartFrame(): void {
    lastFrame = null;
}
export function getChartFrameSeq(): number {
    return frameSeq;
}
export function chartFrameListenerCount(): number {
    return listeners.size;
}
export function _resetChartFrameBus(): void {
    listeners.clear();
    lastFrame = null;
    frameSeq = 0;
}
