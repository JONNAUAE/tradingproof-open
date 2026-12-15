import type { CustomIndicatorChangedEvent } from './customIndicatorLive';
type ChangeListener = (event: CustomIndicatorChangedEvent) => void;
const listeners = new Set<ChangeListener>();
export function publishCustomIndicatorChange(event: CustomIndicatorChangedEvent): void {
    if (listeners.size === 0)
        return;
    for (const cb of Array.from(listeners)) {
        try {
            cb(event);
        }
        catch {
        }
    }
}
export function onCustomIndicatorChange(cb: ChangeListener): () => void {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}
export function __resetCustomIndicatorsBusForTests(): void {
    listeners.clear();
}
export function getCustomIndicatorsBusListenerCount(): number {
    return listeners.size;
}
