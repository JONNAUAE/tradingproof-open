export const CANDLE_CACHE_HINT_KEY = 'tradingproof_chart_cache';
export function candleCacheHinted(): boolean {
    try {
        return typeof localStorage !== 'undefined' && localStorage.getItem(CANDLE_CACHE_HINT_KEY) === '1';
    }
    catch {
        return false;
    }
}
export function setCandleCacheHint(on: boolean): void {
    try {
        if (typeof localStorage === 'undefined')
            return;
        if (on)
            localStorage.setItem(CANDLE_CACHE_HINT_KEY, '1');
        else
            localStorage.removeItem(CANDLE_CACHE_HINT_KEY);
    }
    catch {
    }
}
export const HINT_WATCH_MAX_TRIES = 60;
export interface HintWatchDeps {
    load: () => Promise<{
        watchCandleCacheSession: () => boolean;
    }>;
    hinted?: () => boolean;
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (id: unknown) => void;
}
export function watchCandleCacheSessionWhenHinted(deps: HintWatchDeps): () => void {
    const hinted = deps.hinted ?? candleCacheHinted;
    if (!hinted())
        return () => { };
    const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setInterval(fn, ms));
    const clearTimer = deps.clearTimer ?? ((id: unknown) => clearInterval(id as ReturnType<typeof setInterval>));
    let stopped = false;
    let timer: unknown = null;
    const stop = () => {
        stopped = true;
        if (timer !== null) {
            clearTimer(timer);
            timer = null;
        }
    };
    void deps.load().then((m) => {
        if (stopped)
            return;
        if (m.watchCandleCacheSession())
            return;
        let tries = 0;
        timer = setTimer(() => {
            tries++;
            let ok = false;
            try {
                ok = m.watchCandleCacheSession();
            }
            catch {
                ok = false;
            }
            if (ok || tries >= HINT_WATCH_MAX_TRIES)
                stop();
        }, 1000);
    }).catch(() => { });
    return stop;
}
