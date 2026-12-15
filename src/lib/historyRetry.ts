export const MAX_HISTORY_RETRIES = 30;
export const HISTORY_RETRY_MIN_MS = 1000;
export const HISTORY_RETRY_MAX_MS = 15000;
export function nextHistoryRetryMs(suggestedMs: number | undefined, attempt: number): number {
    const base = Number.isFinite(suggestedMs) && (suggestedMs as number) > 0 ? (suggestedMs as number) : 2000;
    const backoff = base * (1 + Math.min(attempt, 10) * 0.1);
    return Math.round(Math.min(HISTORY_RETRY_MAX_MS, Math.max(HISTORY_RETRY_MIN_MS, backoff)));
}
export type HistoryStatusValue = 'loading' | 'unavailable';
export interface HistoryResponseLike {
    source?: string;
    historyStatus?: string | null;
    retryAfterMs?: number | null;
}
export function historyDecision(res: HistoryResponseLike | null | undefined, attempt: number): {
    status: HistoryStatusValue | null;
    retryInMs: number | null;
} {
    if (!res)
        return { status: null, retryInMs: null };
    if (res.source === 'loading' || res.historyStatus === 'loading') {
        if (attempt >= MAX_HISTORY_RETRIES)
            return { status: 'unavailable', retryInMs: null };
        return { status: 'loading', retryInMs: nextHistoryRetryMs(res.retryAfterMs ?? undefined, attempt) };
    }
    if (res.historyStatus === 'unavailable') {
        const canRetry = Number.isFinite(res.retryAfterMs) && (res.retryAfterMs as number) > 0 && attempt < MAX_HISTORY_RETRIES;
        return { status: 'unavailable', retryInMs: canRetry ? nextHistoryRetryMs(res.retryAfterMs as number, attempt) : null };
    }
    return { status: null, retryInMs: null };
}
export function isLoadingHistoryResponse(data: unknown): data is {
    retryAfterMs?: number;
} {
    if (!data || typeof data !== 'object' || Array.isArray(data))
        return false;
    const d = data as {
        source?: unknown;
        historyStatus?: unknown;
        candles?: unknown;
    };
    const empty = !Array.isArray(d.candles) || d.candles.length === 0;
    return empty && (d.historyStatus === 'loading' || d.source === 'loading');
}
