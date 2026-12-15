export interface VisiblePollerDoc {
    readonly visibilityState: string;
    addEventListener(type: 'visibilitychange', cb: () => void): void;
    removeEventListener(type: 'visibilitychange', cb: () => void): void;
}
export interface VisiblePollerOpts {
    intervalMs: number;
    doc?: VisiblePollerDoc | null;
    now?: () => number;
    setInterval?: (fn: () => void, ms: number) => unknown;
    clearInterval?: (id: unknown) => void;
    runAtStart?: boolean;
    resumeAfterMs?: number;
}
const SLACK_MS = 250;
export function startVisiblePoller(poll: () => void, opts: VisiblePollerOpts): () => void {
    const intervalMs = opts.intervalMs;
    const doc = opts.doc !== undefined ? opts.doc : (typeof document === 'undefined' ? null : document);
    const now = opts.now ?? (() => Date.now());
    const setI = opts.setInterval ?? ((fn: () => void, ms: number) => setInterval(fn, ms));
    const clearI = opts.clearInterval ?? ((id: unknown) => clearInterval(id as ReturnType<typeof setInterval>));
    const visible = () => !doc || doc.visibilityState === 'visible';
    const resumeAfterMs = opts.resumeAfterMs ?? intervalMs;
    let lastAt = opts.runAtStart === false ? now() : -Infinity;
    let timer: unknown = null;
    const due = (gap: number = intervalMs) => now() - lastAt >= gap - SLACK_MS;
    const run = () => { lastAt = now(); try {
        poll();
    }
    catch { } };
    const tick = () => { if (visible() && due())
        run(); };
    const start = () => { if (timer === null)
        timer = setI(tick, intervalMs); };
    const stop = () => { if (timer !== null) {
        clearI(timer);
        timer = null;
    } };
    const onVis = () => {
        stop();
        if (!visible())
            return;
        if (due(resumeAfterMs))
            run();
        start();
    };
    if (visible()) {
        if (opts.runAtStart !== false)
            run();
        start();
    }
    doc?.addEventListener('visibilitychange', onVis);
    return () => {
        stop();
        doc?.removeEventListener('visibilitychange', onVis);
    };
}
