export const RATE_LIMIT_DEFAULT_WAIT_MS = 2000;
export const RATE_LIMIT_MAX_WAIT_MS = 30000;
export const RATE_LIMIT_JITTER_MS = 750;
export const RATE_LIMIT_MAX_ATTEMPTS = 3;
interface HeadersLike {
    get(name: string): string | null;
}
export function retryAfterMs(res: {
    headers?: HeadersLike | null;
} | null | undefined, nowMs: number = Date.now()): number | null {
    let raw: string | null = null;
    try {
        raw = res?.headers?.get('Retry-After') ?? null;
    }
    catch {
        raw = null;
    }
    if (raw == null)
        return null;
    const s = raw.trim();
    if (s === '')
        return null;
    if (/^\d+$/.test(s))
        return Number(s) * 1000;
    const at = Date.parse(s);
    if (!Number.isFinite(at))
        return null;
    return Math.max(0, at - nowMs);
}
export function rateLimitDelayMs(serverMs: number | null, attempt: number, random: () => number = Math.random): number {
    const base = serverMs != null && serverMs >= 0
        ? serverMs
        : RATE_LIMIT_DEFAULT_WAIT_MS * Math.pow(2, Math.max(0, Math.min(attempt, 6)));
    const jitter = Math.floor(Math.max(0, Math.min(1, random())) * RATE_LIMIT_JITTER_MS);
    return base + jitter;
}
export interface RateLimitRetryOptions {
    maxAttempts?: number;
    maxWaitMs?: number;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
    now?: () => number;
    onWait?: (ms: number, attempt: number) => void;
    shouldContinue?: () => boolean;
}
const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export async function fetchWithRateLimitRetry(doFetch: () => Promise<Response>, opts: RateLimitRetryOptions = {}): Promise<Response> {
    const maxAttempts = Math.max(1, opts.maxAttempts ?? RATE_LIMIT_MAX_ATTEMPTS);
    const maxWaitMs = opts.maxWaitMs ?? RATE_LIMIT_MAX_WAIT_MS;
    const sleep = opts.sleep ?? defaultSleep;
    const now = opts.now ?? (() => Date.now());
    const gone = () => opts.shouldContinue != null && !opts.shouldContinue();
    let res = await doFetch();
    for (let attempt = 0; res.status === 429 && attempt < maxAttempts - 1; attempt++) {
        const wait = rateLimitDelayMs(retryAfterMs(res, now()), attempt, opts.random);
        if (wait > maxWaitMs + RATE_LIMIT_JITTER_MS)
            return res;
        if (gone())
            return res;
        opts.onWait?.(wait, attempt);
        await sleep(wait);
        if (gone())
            return res;
        res = await doFetch();
    }
    return res;
}
