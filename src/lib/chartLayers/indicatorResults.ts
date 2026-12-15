import type { IndicatorResult } from '@tp/types';
type ResultListener = (instanceId: string, result: IndicatorResult | null) => void;
const results = new Map<string, IndicatorResult>();
const listeners = new Set<ResultListener>();
let version = 0;
function notify(instanceId: string, r: IndicatorResult | null): void {
    version++;
    if (listeners.size === 0)
        return;
    for (const cb of Array.from(listeners)) {
        try {
            cb(instanceId, r);
        }
        catch {
        }
    }
}
export function publishIndicatorResult(instanceId: string, r: IndicatorResult): void {
    if (results.get(instanceId) === r)
        return;
    results.set(instanceId, r);
    notify(instanceId, r);
}
export function getIndicatorResult(instanceId: string): IndicatorResult | undefined {
    return results.get(instanceId);
}
export function clearIndicatorResult(instanceId: string): boolean {
    const had = results.delete(instanceId);
    if (had)
        notify(instanceId, null);
    return had;
}
export function retainIndicatorResults(instanceIds: Iterable<string>): void {
    const keep = new Set(instanceIds);
    for (const id of Array.from(results.keys())) {
        if (!keep.has(id))
            clearIndicatorResult(id);
    }
}
export function syncIndicatorResultsWith(activeIndicators: unknown): void {
    const ids: string[] = [];
    if (Array.isArray(activeIndicators)) {
        for (const ind of activeIndicators) {
            const id = (ind as {
                instanceId?: unknown;
            } | null)?.instanceId;
            if (typeof id === 'string')
                ids.push(id);
        }
    }
    retainIndicatorResults(ids);
}
export function listIndicatorResultIds(): string[] {
    return Array.from(results.keys());
}
export function onIndicatorResult(cb: ResultListener): () => void {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}
export function getIndicatorResultsVersion(): number {
    return version;
}
export function _resetIndicatorResults(): void {
    results.clear();
    listeners.clear();
    version = 0;
}
