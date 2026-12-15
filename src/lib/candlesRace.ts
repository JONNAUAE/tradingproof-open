export interface RaceCandlesOptions<T> {
    primary: (signal: AbortSignal) => Promise<T>;
    hedge: (signal: AbortSignal) => Promise<T>;
    hedgeAfterMs: number;
    startedAt?: number;
    onLatePrimary?: (value: T) => void;
    signal?: AbortSignal;
    now?: () => number;
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (id: unknown) => void;
}
export interface RaceCandlesResult<T> {
    value: T;
    winner: 'primary' | 'hedge';
    hedged: boolean;
}
const defaultNow = (): number => {
    try {
        return performance.now();
    }
    catch {
        return Date.now();
    }
};
export function raceCandles<T>(o: RaceCandlesOptions<T>): Promise<RaceCandlesResult<T> | null> {
    const now = o.now ?? defaultNow;
    const setTimer = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
    const clearTimer = o.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
    const primaryAbort = new AbortController();
    const hedgeAbort = new AbortController();
    return new Promise<RaceCandlesResult<T> | null>((resolve) => {
        let settled = false;
        let hedged = false;
        let primaryDone = false;
        let hedgeDone = false;
        let timer: unknown = null;
        const finish = (r: RaceCandlesResult<T> | null) => {
            if (settled)
                return;
            settled = true;
            if (timer !== null)
                clearTimer(timer);
            resolve(r);
        };
        const onExternalAbort = () => {
            primaryAbort.abort();
            hedgeAbort.abort();
            finish(null);
        };
        if (o.signal) {
            if (o.signal.aborted) {
                onExternalAbort();
                return;
            }
            o.signal.addEventListener('abort', onExternalAbort, { once: true });
        }
        const startHedge = () => {
            if (hedged || settled)
                return;
            hedged = true;
            if (timer !== null) {
                clearTimer(timer);
                timer = null;
            }
            let p: Promise<T>;
            try {
                p = o.hedge(hedgeAbort.signal);
            }
            catch (e) {
                p = Promise.reject(e);
            }
            p.then((value) => {
                hedgeDone = true;
                if (settled)
                    return;
                if (!primaryDone && !o.onLatePrimary)
                    primaryAbort.abort();
                finish({ value, winner: 'hedge', hedged: true });
            }, () => {
                hedgeDone = true;
                if (primaryDone)
                    finish(null);
            });
        };
        let p: Promise<T>;
        try {
            p = o.primary(primaryAbort.signal);
        }
        catch (e) {
            p = Promise.reject(e);
        }
        p.then((value) => {
            primaryDone = true;
            if (!settled) {
                hedgeAbort.abort();
                finish({ value, winner: 'primary', hedged });
                return;
            }
            if (o.onLatePrimary && !o.signal?.aborted) {
                try {
                    o.onLatePrimary(value);
                }
                catch { }
            }
        }, () => {
            primaryDone = true;
            if (settled)
                return;
            if (!hedged)
                startHedge();
            else if (hedgeDone)
                finish(null);
        });
        const wait = Math.max(0, o.hedgeAfterMs - (now() - (o.startedAt ?? now())));
        timer = setTimer(() => { timer = null; startHedge(); }, wait);
    });
}
export function timeoutSignal(ms: number, ...signals: Array<AbortSignal | null | undefined>): {
    signal: AbortSignal;
    cancel: () => void;
} {
    const ctrl = new AbortController();
    const abort = () => ctrl.abort();
    const timer = setTimeout(abort, ms);
    for (const s of signals) {
        if (!s)
            continue;
        if (s.aborted) {
            ctrl.abort();
            break;
        }
        s.addEventListener('abort', abort, { once: true });
    }
    return { signal: ctrl.signal, cancel: () => clearTimeout(timer) };
}
