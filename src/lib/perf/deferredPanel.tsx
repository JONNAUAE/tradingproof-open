'use client';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { afterFirstCandle } from './afterFirstCandle';
import { DEFER_PANELS } from './deferFlag';
export { DEFER_PANELS };
export type DeferredIdleMode = 'mount' | 'preload';
export interface DeferredPanelOptions<P> {
    name: string;
    load: () => Promise<ComponentType<P>>;
    useWanted?: () => boolean;
    idle: DeferredIdleMode;
    replayEvents?: ReadonlyArray<string>;
}
export type DeferredPanelComponent<P> = ComponentType<P> & {
    preload: () => Promise<void>;
};
const RETRY_DELAY_MS = 1500;
export const RETRY_BACKOFF_MS: ReadonlyArray<number> = [4000, 8000, 16000, 32000, 60000];
let anyWrapperMounted = false;
type Listenable = {
    addEventListener: (type: string, cb: () => void) => void;
    removeEventListener: (type: string, cb: () => void) => void;
};
export interface RetryEnv {
    win: Listenable;
    doc: Listenable & {
        visibilityState?: string;
    };
    isOnline: () => boolean;
    setTimeout: (cb: () => void, ms: number) => unknown;
    clearTimeout: (id: unknown) => void;
}
function browserRetryEnv(): RetryEnv | null {
    if (typeof window === 'undefined' || typeof document === 'undefined')
        return null;
    return {
        win: window,
        doc: document,
        isOnline: () => typeof navigator === 'undefined' || navigator.onLine !== false,
        setTimeout: (cb, ms) => setTimeout(cb, ms),
        clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
    };
}
export function waitForRetryOpportunity(retry: () => void, failures: number, env: RetryEnv | null = browserRetryEnv()): () => void {
    if (!env)
        return () => { };
    let done = false;
    let timer: unknown = null;
    const onOnline = () => fire();
    const onVisibility = () => { if (env.doc.visibilityState === 'visible')
        fire(); };
    const stop = () => {
        env.win.removeEventListener('online', onOnline);
        env.doc.removeEventListener('visibilitychange', onVisibility);
        if (timer !== null) {
            env.clearTimeout(timer);
            timer = null;
        }
    };
    function fire() {
        if (done)
            return;
        done = true;
        stop();
        retry();
    }
    env.win.addEventListener('online', onOnline);
    env.doc.addEventListener('visibilitychange', onVisibility);
    const delay = RETRY_BACKOFF_MS[failures - 1];
    if (delay !== undefined) {
        timer = env.setTimeout(() => {
            timer = null;
            if (env.isOnline() && env.doc.visibilityState !== 'hidden')
                fire();
        }, delay);
    }
    return () => {
        if (done)
            return;
        done = true;
        stop();
    };
}
export interface PanelLoader<T> {
    load: () => Promise<T | null>;
    peek: () => T | null;
    whenLoaded: (cb: (panel: T) => void) => () => void;
}
export function createPanelLoader<T>(name: string, importer: () => Promise<T>, retryDelayMs: number = RETRY_DELAY_MS, retryEnv: RetryEnv | null = browserRetryEnv()): PanelLoader<T> {
    let resolved: T | null = null;
    let pending: Promise<T | null> | null = null;
    let failures = 0;
    const waiters = new Set<(panel: T) => void>();
    let cancelWait: (() => void) | null = null;
    const disarm = () => {
        if (cancelWait) {
            cancelWait();
            cancelWait = null;
        }
    };
    const arm = () => {
        disarm();
        if (resolved !== null || waiters.size === 0)
            return;
        cancelWait = waitForRetryOpportunity(() => { cancelWait = null; void load(); }, failures, retryEnv);
    };
    const attempt = (): Promise<T | null> => {
        let download: Promise<T>;
        try {
            download = importer();
        }
        catch (err) {
            download = Promise.reject(err);
        }
        return download.then((v) => { resolved = v; return v; }, (err: unknown) => {
            console.error(`[TradingProof] no se pudo cargar el panel diferido "${name}"`, err);
            return null;
        });
    };
    const settle = (v: T | null): T | null => {
        if (v === null) {
            pending = null;
            failures++;
            arm();
            return null;
        }
        failures = 0;
        disarm();
        const queue = [...waiters];
        waiters.clear();
        for (const cb of queue)
            cb(v);
        return v;
    };
    function load(): Promise<T | null> {
        if (resolved !== null)
            return Promise.resolve(resolved);
        if (!pending) {
            disarm();
            pending = attempt()
                .then((first) => {
                if (first !== null)
                    return first;
                return new Promise<T | null>((res) => {
                    setTimeout(() => { void attempt().then(res); }, retryDelayMs);
                });
            })
                .then(settle);
        }
        return pending;
    }
    const whenLoaded = (cb: (panel: T) => void): (() => void) => {
        if (resolved !== null) {
            cb(resolved);
            return () => { };
        }
        waiters.add(cb);
        void load();
        return () => {
            waiters.delete(cb);
            if (waiters.size === 0)
                disarm();
        };
    };
    return { load, peek: () => resolved, whenLoaded };
}
export function deferredPanel<P extends object>(opts: DeferredPanelOptions<P>): DeferredPanelComponent<P> {
    const loader = createPanelLoader<ComponentType<P>>(opts.name, opts.load);
    const loadOnce = loader.load;
    function Deferred(props: P) {
        const wanted = opts.useWanted ? opts.useWanted() : false;
        const [forced, setForced] = useState(!DEFER_PANELS);
        const shouldMount = forced || wanted;
        const [Body, setBody] = useState<ComponentType<P> | null>(() => (anyWrapperMounted ? loader.peek() : null));
        const buffered = useRef<Event[]>([]);
        useEffect(() => { anyWrapperMounted = true; }, []);
        useEffect(() => {
            if (wanted && !forced)
                setForced(true);
        }, [wanted, forced]);
        useEffect(() => {
            if (Body)
                return;
            if (shouldMount)
                return loader.whenLoaded((C) => setBody(() => C));
            return afterFirstCandle(() => {
                if (opts.idle === 'mount')
                    setForced(true);
                else
                    void loadOnce();
            });
        }, [shouldMount, Body]);
        useEffect(() => {
            if (wanted && !Body)
                void loadOnce();
        }, [wanted, Body]);
        const Ready = Body ?? (shouldMount && anyWrapperMounted ? loader.peek() : null);
        const bodyMounted = shouldMount && Ready !== null;
        useEffect(() => {
            const names = opts.replayEvents;
            if (!names || names.length === 0 || bodyMounted)
                return;
            const onEvent = (e: Event) => { buffered.current.push(e); setForced(true); };
            for (const n of names)
                window.addEventListener(n, onEvent);
            return () => { for (const n of names)
                window.removeEventListener(n, onEvent); };
        }, [bodyMounted]);
        useEffect(() => {
            if (!bodyMounted || buffered.current.length === 0)
                return;
            const queue = buffered.current;
            buffered.current = [];
            for (const e of queue) {
                const detail = (e as CustomEvent<unknown>).detail;
                window.dispatchEvent(new CustomEvent(e.type, { detail }));
            }
        }, [bodyMounted]);
        if (!bodyMounted || !Ready)
            return null;
        const Panel = Ready as unknown as ComponentType<Record<string, unknown>>;
        return <Panel {...(props as Record<string, unknown>)}/>;
    }
    Deferred.displayName = `Deferred(${opts.name})`;
    const out = Deferred as unknown as DeferredPanelComponent<P>;
    out.preload = () => loadOnce().then(() => undefined);
    return out;
}
export function preloadAfterFirstCandle(...panels: ReadonlyArray<{
    preload: () => Promise<void>;
}>): () => void {
    const run = () => { for (const p of panels)
        void p.preload(); };
    if (!DEFER_PANELS) {
        run();
        return () => { };
    }
    return afterFirstCandle(run);
}
export function usePreloadAfterFirstCandle(...panels: ReadonlyArray<{
    preload: () => Promise<void>;
}>): void {
    useEffect(() => preloadAfterFirstCandle(...panels), []);
}
export function _resetDeferredPanelsForTests(): void {
    anyWrapperMounted = false;
}
export function _markDeferredPanelsMountedForTests(): void {
    anyWrapperMounted = true;
}
