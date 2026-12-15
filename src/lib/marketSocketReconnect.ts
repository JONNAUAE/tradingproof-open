import { NY_GRID_ANCHORED_TIMEFRAMES, isOnNyGrid } from '@tp/types';
import { historyDecision, type HistoryResponseLike } from './historyRetry';
import { objectAlertBarOpenAt } from './objectAlertGeometry';
import { NY_DAY_GRID, type SeriesDayGrid } from './seriesDayGrid';
export const MARKET_SOCKET_RECONNECT = Object.freeze({
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    randomizationFactor: 0.5,
});
export const RECONNECT_REFETCH_MAX_JITTER_MS = 3000;
export function reconnectRefetchDelayMs(random: () => number = Math.random): number {
    const r = random();
    const x = Number.isFinite(r) ? Math.min(Math.max(r, 0), 1) : 0;
    return Math.min(Math.floor(x * RECONNECT_REFETCH_MAX_JITTER_MS), RECONNECT_REFETCH_MAX_JITTER_MS);
}
const NY_GRID_TFS = new Set<string>(NY_GRID_ANCHORED_TIMEFRAMES);
export function reconnectRefreshes(key: readonly unknown[], main: readonly unknown[] | null, isTd: (symbol: string) => boolean): boolean {
    if (key[0] !== 'candles' || typeof key[1] !== 'string' || typeof key[2] !== 'string')
        return false;
    if (key.length >= 2 && key[key.length - 2] === 'broker')
        return false;
    if (isMainKey(key, main))
        return true;
    return NY_GRID_TFS.has(key[2]) && isTd(key[1]);
}
function isMainKey(key: readonly unknown[], main: readonly unknown[] | null): boolean {
    return !!main && key.length === main.length && key.every((k, i) => k === main[i]);
}
export function reconnectInvalidates(key: readonly unknown[], main: readonly unknown[] | null, isTd: (symbol: string) => boolean): boolean {
    return reconnectRefreshes(key, main, isTd) && !isMainKey(key, main);
}
export function reconnectAddsPeriodDaily(periodDaily: readonly unknown[] | null | undefined, main: readonly unknown[] | null, isTd: (symbol: string) => boolean): boolean {
    if (!periodDaily || periodDaily[0] !== 'candles' || typeof periodDaily[1] !== 'string' || typeof periodDaily[2] !== 'string')
        return false;
    if (periodDaily.length >= 2 && periodDaily[periodDaily.length - 2] === 'broker')
        return false;
    return !reconnectRefreshes(periodDaily, main, isTd);
}
export function reconnectMtfApart(key: readonly unknown[], main: readonly unknown[] | null, isTd: (symbol: string) => boolean): boolean {
    return key.length === 4 && key[3] === 'mtf' && reconnectInvalidates(key, main, isTd);
}
export function reconnectGridSensitive(key: readonly unknown[], isTd: (symbol: string) => boolean): boolean {
    return key[0] === 'candles' && typeof key[1] === 'string' && typeof key[2] === 'string'
        && NY_GRID_TFS.has(key[2]) && isTd(key[1]);
}
export function reconnectGridInPlay(...grids: readonly unknown[]): boolean {
    return grids.some((g) => g === NY_DAY_GRID);
}
export function reconnectLiveGrid(liveTime: unknown, timeframe: string): SeriesDayGrid | null {
    const t = typeof liveTime === 'number' ? liveTime : NaN;
    if (!NY_GRID_TFS.has(timeframe) || !Number.isFinite(t))
        return null;
    const tdOpen = objectAlertBarOpenAt(timeframe, 'twelvedata', t);
    return Number.isFinite(tdOpen) && tdOpen !== t && isOnNyGrid(t, timeframe) ? NY_DAY_GRID : null;
}
export function reconnectPageDefinitive(page: HistoryResponseLike | null | undefined): boolean {
    if (!page || page.source === 'loading' || page.historyStatus !== 'unavailable')
        return false;
    const r = Number(page.retryAfterMs);
    return !(Number.isFinite(r) && r > 0);
}
export function reconnectPageUsable(page: {
    candles?: unknown;
    source?: unknown;
} | null | undefined): boolean {
    return !!page && Array.isArray(page.candles) && page.candles.length > 0 && page.source !== 'mock' && page.source !== 'loading';
}
export function reconnectPageFailed(page: ReconnectPage | null | undefined): boolean {
    return !reconnectPageUsable(page) && historyDecision(page ?? null, 0).status === null;
}
export function reconnectPageHeals(page: ReconnectPage | null | undefined): boolean {
    return reconnectPageDefinitive(page) && (page as {
        reason?: unknown;
    }).reason === 'not_served';
}
export type ReconnectGridState = 'changed' | 'inPlay' | 'unknown' | 'out';
export function reconnectGridState(page: ReconnectPage | null | undefined, onScreen: {
    candles?: unknown;
    dayGrid?: unknown;
} | null | undefined, tdGrid?: unknown, liveGrid?: unknown): ReconnectGridState {
    const screen = onScreen && Array.isArray(onScreen.candles) && onScreen.candles.length > 0
        ? (onScreen.dayGrid === NY_DAY_GRID ? NY_DAY_GRID : null)
        : undefined;
    if (!page || reconnectPageFailed(page))
        return reconnectGridInPlay(screen, tdGrid, liveGrid) ? 'inPlay' : 'unknown';
    const declared = page.dayGrid === NY_DAY_GRID || page.gridHint === NY_DAY_GRID ? NY_DAY_GRID : null;
    if (screen !== undefined && declared !== screen)
        return 'changed';
    return reconnectGridInPlay(screen, tdGrid, declared) ? 'inPlay' : 'out';
}
function asGridState(r: unknown): ReconnectGridState {
    if (r === true)
        return 'inPlay';
    return r === 'changed' || r === 'inPlay' || r === 'unknown' ? r : 'out';
}
export const RECONNECT_PAGE_FAILURE_RETRY_MS: readonly number[] = Object.freeze([5000, 15000]);
export const RECONNECT_PAGE_PERSIST_RETRY_MS: readonly number[] = Object.freeze([5000, 15000, 30000, 60000]);
export const RECONNECT_PAGE_UNKNOWN_GRID_MAX_FAILURES = 6;
export const RECONNECT_PAGE_CHANGED_MAX_FAILURES = 15;
export const RECONNECT_PAGE_BOUNDED_RETRY_MS: readonly number[] = Object.freeze([5000, 15000, 130000]);
type ReconnectPage = HistoryResponseLike & {
    candles?: unknown;
    dayGrid?: unknown;
    gridHint?: unknown;
    reason?: unknown;
};
export interface ReconnectPageTries {
    waits: number;
    failures: number;
}
export type ReconnectRetryMode = 'normal' | 'persistent' | 'changed' | 'bounded';
export function reconnectPageRetry(page: ReconnectPage | null | undefined, tries: ReconnectPageTries, mode: ReconnectRetryMode = 'normal'): {
    ms: number;
    kind: 'wait' | 'failure';
} | null {
    const d = historyDecision(page ?? null, tries.waits);
    if (d.retryInMs != null)
        return { ms: d.retryInMs, kind: 'wait' };
    const definitive = reconnectPageDefinitive(page);
    const insists = mode === 'persistent' || mode === 'changed';
    if (insists && (!definitive || (mode === 'changed' && reconnectPageHeals(page)))) {
        const sched = RECONNECT_PAGE_PERSIST_RETRY_MS;
        return { ms: sched[Math.min(tries.failures, sched.length - 1)], kind: 'failure' };
    }
    if (d.status !== null && !(definitive && mode !== 'normal'))
        return null;
    const sched = mode === 'normal' ? RECONNECT_PAGE_FAILURE_RETRY_MS : RECONNECT_PAGE_BOUNDED_RETRY_MS;
    const ms = sched[tries.failures];
    return ms === undefined ? null : { ms, kind: 'failure' };
}
export function refreshPageAfterReconnect<P extends ReconnectPage>(fetchPage: (signal: AbortSignal) => Promise<P>, apply: (page: P) => void, opts: {
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (handle: unknown) => void;
    onError?: (e: unknown) => void;
    persistent?: boolean | ((page: P | null) => boolean | ReconnectGridState);
    stillNeeded?: () => boolean;
} = {}): () => void {
    const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    const clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
    const tries: ReconnectPageTries = { waits: 0, failures: 0 };
    let known: 'none' | 'inPlay' | 'changed' = opts.persistent === true ? 'inPlay' : 'none';
    let bounded = false;
    const gridFor = (page: P | null): ReconnectGridState => {
        if (known === 'changed')
            return 'changed';
        if (known === 'inPlay' && !reconnectPageDefinitive(page))
            return 'inPlay';
        const p = opts.persistent;
        let s: ReconnectGridState = 'out';
        try {
            s = asGridState(typeof p === 'function' ? p(page) : p);
        }
        catch {
            s = 'out';
        }
        if (!reconnectPageFailed(page)) {
            if (s === 'changed')
                known = 'changed';
            else if (s === 'inPlay' && known === 'none')
                known = 'inPlay';
        }
        return known === 'inPlay' && s !== 'changed' ? 'inPlay' : s;
    };
    let cancelled = false;
    let timer: unknown = null;
    let inFlight: AbortController | null = null;
    const settle = (page: P | null) => {
        inFlight = null;
        if (cancelled)
            return;
        if (reconnectPageUsable(page)) {
            try {
                apply(page as P);
            }
            catch (e) {
                opts.onError?.(e);
            }
            return;
        }
        let mode: ReconnectRetryMode = 'bounded';
        if (!bounded) {
            const s = gridFor(page);
            mode = s === 'changed' ? 'changed'
                : s === 'inPlay' ? 'persistent'
                    : s === 'unknown' && tries.failures < RECONNECT_PAGE_UNKNOWN_GRID_MAX_FAILURES ? 'persistent'
                        : 'normal';
            const capped = s === 'changed' || (s === 'inPlay' && known === 'none');
            if (capped && tries.failures >= RECONNECT_PAGE_CHANGED_MAX_FAILURES) {
                bounded = true;
                mode = 'bounded';
            }
            else if (mode !== 'normal' && reconnectPageDefinitive(page) && !(mode === 'changed' && reconnectPageHeals(page))) {
                bounded = true;
                tries.failures = 0;
                mode = 'bounded';
            }
        }
        const next = reconnectPageRetry(page, tries, mode);
        if (!next)
            return;
        if (next.kind === 'wait')
            tries.waits++;
        else
            tries.failures++;
        timer = setTimer(() => { timer = null; if (stillWanted())
            run(); }, next.ms);
    };
    const stillWanted = () => {
        try {
            return !opts.stillNeeded || opts.stillNeeded();
        }
        catch {
            return false;
        }
    };
    const run = () => {
        if (cancelled)
            return;
        const ctrl = new AbortController();
        inFlight = ctrl;
        let p: Promise<P>;
        try {
            p = fetchPage(ctrl.signal);
        }
        catch (e) {
            p = Promise.reject(e);
        }
        p.then((page) => settle(page), () => settle(null));
    };
    run();
    return () => {
        if (cancelled)
            return;
        cancelled = true;
        if (timer !== null) {
            clearTimer(timer);
            timer = null;
        }
        inFlight?.abort();
        inFlight = null;
    };
}
export interface ReconnectRefetch {
    connected(): boolean;
    failed(): void;
    dropped(): void;
    dispose(): void;
}
export function createReconnectRefetch(onReconnect: () => void | (() => void), opts: {
    random?: () => number;
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (handle: unknown) => void;
} = {}): ReconnectRefetch {
    const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    const clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
    let seenBefore = false;
    let disposed = false;
    let timer: unknown = null;
    let stopRun: (() => void) | null = null;
    const cancel = () => {
        if (timer !== null) {
            clearTimer(timer);
            timer = null;
        }
        if (stopRun) {
            const stop = stopRun;
            stopRun = null;
            try {
                stop();
            }
            catch { }
        }
    };
    return {
        connected() {
            const again = seenBefore;
            seenBefore = true;
            if (!again || disposed)
                return false;
            cancel();
            timer = setTimer(() => {
                timer = null;
                if (disposed)
                    return;
                try {
                    const stop = onReconnect();
                    if (typeof stop === 'function')
                        stopRun = stop;
                }
                catch { }
            }, reconnectRefetchDelayMs(opts.random));
            return true;
        },
        failed() { seenBefore = true; },
        dropped() { seenBefore = true; cancel(); },
        dispose() { disposed = true; cancel(); },
    };
}
