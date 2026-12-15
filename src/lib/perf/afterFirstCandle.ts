import { getLastChartFrame, onChartFrame } from '@/lib/chartLayers/frameBus';
export interface AfterFirstCandleOptions {
    maxWaitMs?: number;
    idleTimeoutMs?: number;
}
export const AFTER_FIRST_CANDLE_DEFAULTS = { maxWaitMs: 8000, idleTimeoutMs: 1500 } as const;
type IdleWindow = Window & {
    requestIdleCallback?: (cb: () => void, opts?: {
        timeout: number;
    }) => number;
    cancelIdleCallback?: (id: number) => void;
};
export function afterFirstCandle(cb: () => void, opts: AfterFirstCandleOptions = {}): () => void {
    if (typeof window === 'undefined')
        return () => { };
    const maxWaitMs = opts.maxWaitMs ?? AFTER_FIRST_CANDLE_DEFAULTS.maxWaitMs;
    const idleTimeoutMs = opts.idleTimeoutMs ?? AFTER_FIRST_CANDLE_DEFAULTS.idleTimeoutMs;
    const w = window as IdleWindow;
    let done = false;
    let waitingIdle = false;
    let offFrame: (() => void) | null = null;
    let waitTimer: ReturnType<typeof setTimeout> | null = null;
    let idleId: number | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const cleanup = () => {
        if (offFrame) {
            offFrame();
            offFrame = null;
        }
        if (waitTimer !== null) {
            clearTimeout(waitTimer);
            waitTimer = null;
        }
        if (idleId !== null && typeof w.cancelIdleCallback === 'function') {
            w.cancelIdleCallback(idleId);
            idleId = null;
        }
        if (idleTimer !== null) {
            clearTimeout(idleTimer);
            idleTimer = null;
        }
    };
    const fire = () => {
        if (done)
            return;
        done = true;
        cleanup();
        cb();
    };
    const waitIdle = () => {
        if (done || waitingIdle)
            return;
        waitingIdle = true;
        if (offFrame) {
            offFrame();
            offFrame = null;
        }
        if (waitTimer !== null) {
            clearTimeout(waitTimer);
            waitTimer = null;
        }
        if (typeof w.requestIdleCallback === 'function') {
            idleId = w.requestIdleCallback(fire, { timeout: idleTimeoutMs });
        }
        else {
            idleTimer = setTimeout(fire, Math.min(200, idleTimeoutMs));
        }
    };
    if (getLastChartFrame()) {
        waitIdle();
    }
    else {
        offFrame = onChartFrame(waitIdle);
        waitTimer = setTimeout(waitIdle, maxWaitMs);
    }
    return () => {
        if (done)
            return;
        done = true;
        cleanup();
    };
}
