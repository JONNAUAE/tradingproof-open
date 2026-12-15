import { rateLimitDelayMs } from './rateLimitRetry';
export const IDENTIFY_RATE_LIMIT_MAX_WAIT_MS = 60000;
export function identifyRateLimitWaitMs(payload: unknown, random: () => number = Math.random): number | null {
    const p = payload && typeof payload === 'object' ? (payload as {
        error?: unknown;
        retryAfterSec?: unknown;
    }) : null;
    if (p?.error !== 'rate_limited')
        return null;
    const sec = typeof p.retryAfterSec === 'number' && Number.isFinite(p.retryAfterSec) ? p.retryAfterSec : 1;
    const ms = Math.min(IDENTIFY_RATE_LIMIT_MAX_WAIT_MS, Math.max(1000, sec * 1000));
    return rateLimitDelayMs(ms, 0, random);
}
export interface IdentifiableSocket {
    connected: boolean;
    emit(event: string, payload: unknown): unknown;
    on(event: string, cb: (...args: any[]) => void): unknown;
    off(event: string, cb?: (...args: any[]) => void): unknown;
}
export interface IdentifyOptions {
    getToken: () => Promise<string | null>;
    attempts?: number;
    delayMs?: number;
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (t: unknown) => void;
    random?: () => number;
}
export function identifyPayload(token: string): {
    token: string;
    chartViewAck: true;
} {
    return { token, chartViewAck: true };
}
export const IDENTIFY_ATTEMPTS = 10;
export const IDENTIFY_DELAY_MS = 1000;
export function identifySocketWhenReady(sock: IdentifiableSocket, opts: IdentifyOptions): () => void {
    const attempts = opts.attempts ?? IDENTIFY_ATTEMPTS;
    const delayMs = opts.delayMs ?? IDENTIFY_DELAY_MS;
    const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    const clearTimer = opts.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
    const random = opts.random ?? Math.random;
    let done = false;
    let timer: unknown = null;
    let tries = 0;
    let gen = 0;
    const schedule = (ms: number) => {
        if (timer != null) {
            clearTimer(timer);
            timer = null;
        }
        const mine = gen;
        timer = setTimer(() => { if (mine === gen)
            void attempt(); }, ms);
    };
    const onOk = () => { done = true; if (timer != null) {
        clearTimer(timer);
        timer = null;
    } };
    sock.on('identify:ok', onOk);
    const onError = (payload?: unknown) => {
        if (done)
            return;
        const wait = identifyRateLimitWaitMs(payload, random);
        if (wait === null)
            return;
        gen++;
        if (tries < attempts)
            schedule(wait);
        else if (timer != null) {
            clearTimer(timer);
            timer = null;
        }
    };
    sock.on('identify:error', onError);
    const attempt = async () => {
        timer = null;
        if (done || !sock.connected)
            return;
        const mine = gen;
        tries++;
        let token: string | null = null;
        try {
            token = await opts.getToken();
        }
        catch {
            token = null;
        }
        if (done || !sock.connected || mine !== gen)
            return;
        if (token) {
            try {
                sock.emit('identify', identifyPayload(token));
            }
            catch { }
        }
        if (!done && mine === gen && tries < attempts)
            schedule(delayMs);
    };
    void attempt();
    return () => {
        done = true;
        if (timer != null) {
            clearTimer(timer);
            timer = null;
        }
        try {
            sock.off('identify:ok', onOk);
        }
        catch { }
        try {
            sock.off('identify:error', onError);
        }
        catch { }
    };
}
export const IDENTIFY_RATE_LIMIT_RETRIES = 3;
export interface RetryIdentifyOptions {
    getToken: () => Promise<string | null>;
    retries?: number;
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (t: unknown) => void;
    random?: () => number;
}
export function retryIdentifyOnRateLimit(sock: IdentifiableSocket, opts: RetryIdentifyOptions): () => void {
    const max = opts.retries ?? IDENTIFY_RATE_LIMIT_RETRIES;
    const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    const clearTimer = opts.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
    const random = opts.random ?? Math.random;
    let retries = 0;
    let identified = false;
    let timer: unknown = null;
    let conn = 0;
    let stopped = false;
    const cancelTimer = () => { if (timer != null) {
        clearTimer(timer);
        timer = null;
    } };
    const onConnect = () => { conn++; retries = 0; identified = false; cancelTimer(); };
    const onDisconnect = () => { conn++; identified = false; cancelTimer(); };
    const onOk = () => { identified = true; cancelTimer(); };
    const onError = (payload?: unknown) => {
        const wait = identifyRateLimitWaitMs(payload, random);
        if (wait === null) {
            identified = false;
            return;
        }
        if (stopped || identified || timer != null || retries >= max)
            return;
        retries++;
        const mine = conn;
        const live = () => !stopped && mine === conn && !identified && sock.connected;
        timer = setTimer(() => {
            timer = null;
            if (!live())
                return;
            opts.getToken().then((token) => { if (token && live())
                sock.emit('identify', identifyPayload(token)); }, () => { });
        }, wait);
    };
    sock.on('connect', onConnect);
    sock.on('disconnect', onDisconnect);
    sock.on('identify:ok', onOk);
    sock.on('identify:error', onError);
    return () => {
        stopped = true;
        cancelTimer();
        for (const [ev, cb] of [['connect', onConnect], ['disconnect', onDisconnect], ['identify:ok', onOk], ['identify:error', onError]] as const) {
            try {
                sock.off(ev, cb);
            }
            catch { }
        }
    };
}
