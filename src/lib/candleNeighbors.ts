import { TIMEFRAME_IDS, type TimeframeId } from '@tp/types';
export const NEIGHBOR_PREFETCH_MAX = 3;
export const NEIGHBOR_PREFETCH_SKIP: readonly string[] = ['1m'];
export const NEIGHBOR_PREFETCH_DELAY_MS = 2500;
const BUDGET_PER_MINUTE = 9;
export function pickNeighborTimeframes(current: string, favorites: readonly string[], max: number = NEIGHBOR_PREFETCH_MAX, skip: readonly string[] = NEIGHBOR_PREFETCH_SKIP): TimeframeId[] {
    const at = TIMEFRAME_IDS.indexOf(current as TimeframeId);
    if (at < 0 || max <= 0)
        return [];
    const byDistance = (ids: readonly string[]): TimeframeId[] => ids
        .map((id) => ({ id: id as TimeframeId, i: TIMEFRAME_IDS.indexOf(id as TimeframeId) }))
        .filter((x) => x.i >= 0 && x.i !== at && !skip.includes(x.id))
        .sort((a, b) => Math.abs(a.i - at) - Math.abs(b.i - at) || b.i - a.i)
        .map((x) => x.id);
    const out: TimeframeId[] = [];
    for (const id of [...byDistance(favorites), ...byDistance(TIMEFRAME_IDS)]) {
        if (out.length >= max)
            break;
        if (!out.includes(id))
            out.push(id);
    }
    return out;
}
interface ConnectionLike {
    saveData?: boolean;
    metered?: boolean;
    type?: string;
    effectiveType?: string;
}
interface NavigatorLike {
    connection?: ConnectionLike;
    mozConnection?: ConnectionLike;
    webkitConnection?: ConnectionLike;
}
type MatchMediaLike = (q: string) => {
    matches: boolean;
};
export function connectionAllowsPrefetch(nav: NavigatorLike | null | undefined, matchMedia?: MatchMediaLike | null): boolean {
    const c = nav?.connection ?? nav?.mozConnection ?? nav?.webkitConnection;
    if (c && typeof c === 'object') {
        if (c.saveData === true || c.metered === true || c.type === 'cellular')
            return false;
        if (c.effectiveType === 'slow-2g' || c.effectiveType === '2g' || c.effectiveType === '3g')
            return false;
        return true;
    }
    try {
        return typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches === true && matchMedia('(hover: none)').matches !== true;
    }
    catch {
        return false;
    }
}
export function canPrefetchNow(): boolean {
    try {
        if (typeof window === 'undefined' || typeof navigator === 'undefined')
            return false;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden')
            return false;
        return connectionAllowsPrefetch(navigator as NavigatorLike, typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null);
    }
    catch {
        return false;
    }
}
let _spent: number[] = [];
function takeBudget(now: number): boolean {
    _spent = _spent.filter((t) => now - t < 60000);
    if (_spent.length >= BUDGET_PER_MINUTE)
        return false;
    _spent.push(now);
    return true;
}
export function _resetNeighborBudgetForTests(): void {
    _spent = [];
}
export interface NeighborPrefetchOptions {
    timeframes: readonly string[];
    has: (timeframe: string) => boolean;
    run: (timeframe: string, signal: AbortSignal) => Promise<void>;
    delayMs?: number;
    allowed?: () => boolean;
    now?: () => number;
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (id: unknown) => void;
    whenIdle?: (fn: () => void) => () => void;
}
const defaultWhenIdle = (fn: () => void): (() => void) => {
    const w = typeof window !== 'undefined' ? (window as unknown as {
        requestIdleCallback?: (cb: () => void, o?: {
            timeout: number;
        }) => number;
        cancelIdleCallback?: (id: number) => void;
    }) : null;
    if (w && typeof w.requestIdleCallback === 'function') {
        const id = w.requestIdleCallback(fn, { timeout: 4000 });
        return () => { try {
            w.cancelIdleCallback?.(id);
        }
        catch { } };
    }
    const id = setTimeout(fn, 300);
    return () => clearTimeout(id);
};
export function scheduleNeighborPrefetch(o: NeighborPrefetchOptions): () => void {
    const setTimer = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
    const clearTimer = o.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
    const whenIdle = o.whenIdle ?? defaultWhenIdle;
    const allowed = o.allowed ?? canPrefetchNow;
    const now = o.now ?? (() => Date.now());
    const queue = o.timeframes.slice(0, NEIGHBOR_PREFETCH_MAX);
    const abort = new AbortController();
    let cancelIdle: (() => void) | null = null;
    let cancelled = false;
    const step = () => {
        cancelIdle = null;
        if (cancelled)
            return;
        let tf: string | undefined;
        while ((tf = queue.shift()) !== undefined && o.has(tf)) { }
        if (tf === undefined)
            return;
        if (!allowed() || !takeBudget(now()))
            return;
        const current = tf;
        let p: Promise<void>;
        try {
            p = o.run(current, abort.signal);
        }
        catch (e) {
            p = Promise.reject(e);
        }
        p.catch(() => { }).then(() => {
            if (!cancelled && queue.length > 0)
                cancelIdle = whenIdle(step);
        });
    };
    const timer = queue.length > 0 ? setTimer(() => { if (!cancelled)
        cancelIdle = whenIdle(step); }, o.delayMs ?? NEIGHBOR_PREFETCH_DELAY_MS) : null;
    return () => {
        if (cancelled)
            return;
        cancelled = true;
        if (timer !== null)
            clearTimer(timer);
        cancelIdle?.();
        abort.abort();
    };
}
