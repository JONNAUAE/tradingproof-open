export interface HistoryGapInfo {
    from: number;
    to: number;
    status: 'filling' | 'pending';
    retryAt: number | null;
    origin?: 'island' | 'hole';
}
export type HistoryGapState = 'filling' | 'stalled';
export function historyGapState(gap: HistoryGapInfo | null): HistoryGapState | null {
    if (!gap)
        return null;
    return gap.status === 'pending' && gap.retryAt == null ? 'stalled' : 'filling';
}
export function parseHistoryGap(data: unknown): HistoryGapInfo | null {
    if (!data || typeof data !== 'object' || Array.isArray(data))
        return null;
    const g = (data as {
        historyGap?: unknown;
    }).historyGap as {
        from?: unknown;
        to?: unknown;
        status?: unknown;
        retryAt?: unknown;
        origin?: unknown;
    } | undefined;
    if (!g || typeof g !== 'object')
        return null;
    const from = Number(g.from);
    const to = Number(g.to);
    if (!Number.isFinite(from) || !Number.isFinite(to) || !(to > from))
        return null;
    const status = g.status === 'filling' ? 'filling' : 'pending';
    const retry = g.retryAt == null ? NaN : Number(g.retryAt);
    const base: HistoryGapInfo = { from, to, status, retryAt: Number.isFinite(retry) ? retry : null };
    return g.origin === 'hole' || g.origin === 'island' ? { ...base, origin: g.origin } : base;
}
export function clipToHistoryGap<T extends {
    time: number;
}>(candles: T[], gap: Pick<HistoryGapInfo, 'from' | 'origin'> | null): T[] {
    if (!gap || gap.origin === 'hole')
        return candles;
    return candles.filter(c => c.time > gap.from);
}
export const GAP_REFETCH_FILLING_MS = 5000;
export const GAP_REFETCH_MIN_MS = 2000;
export const GAP_REFETCH_MAX_MS = 60000;
export const MAX_GAP_REFETCHES = 40;
export function gapRefetchDelayMs(gap: HistoryGapInfo | null, nowMs: number, attempt: number): number | null {
    if (!gap || attempt >= MAX_GAP_REFETCHES)
        return null;
    const raw = gap.status === 'filling' ? GAP_REFETCH_FILLING_MS : gap.retryAt == null ? null : gap.retryAt - nowMs + 1000;
    if (raw == null)
        return null;
    return Math.min(GAP_REFETCH_MAX_MS, Math.max(GAP_REFETCH_MIN_MS, raw));
}
