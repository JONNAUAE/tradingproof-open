import { isWeeklyWindows, type WeeklyWindows } from '@/lib/marketHours';
import { useBrokerDataStore, type BrokerDataSource } from '@/stores/brokerDataStore';
const MAX_NOTED = 64;
export const BROKER_SESSIONS_TTL_MS = 12 * 60 * 60000;
const noted = new Map<string, {
    windows: WeeklyWindows;
    at: number;
}>();
const keyOf = (ownerId: string, connectionId: string, symbol: string): string => `${ownerId}|${connectionId}|${String(symbol).toUpperCase()}`;
export function noteBrokerSessions(source: BrokerDataSource, symbol: string, raw: unknown, nowMs: number = Date.now()): void {
    if (!symbol || !isWeeklyWindows(raw))
        return;
    if (noted.size >= MAX_NOTED)
        noted.clear();
    noted.set(keyOf(source.ownerId, source.connectionId, symbol), { windows: raw.map(([a, b]) => [a, b] as const), at: nowMs });
}
export function brokerSessionsFor(symbol: string, nowMs: number = Date.now()): WeeklyWindows | null {
    const s = useBrokerDataStore.getState();
    if (!s.connectionId || !s.ownerId || !symbol)
        return null;
    const hit = noted.get(keyOf(s.ownerId, s.connectionId, symbol));
    if (!hit || nowMs - hit.at > BROKER_SESSIONS_TTL_MS)
        return null;
    return hit.windows;
}
export function _resetBrokerSessionsForTests(): void {
    noted.clear();
}
