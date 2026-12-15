export interface PaneExtentOut {
    min: number;
    max: number;
}
export type PaneExtentProvider = (tL: number, tR: number, candles: ReadonlyArray<{
    time: number;
    high: number;
    low: number;
}>, out: PaneExtentOut) => boolean;
const providers = new Map<string, PaneExtentProvider>();
export function createPaneExtentOut(): PaneExtentOut {
    return { min: Infinity, max: -Infinity };
}
export function registerPaneExtent(instanceId: string, provider: PaneExtentProvider): () => void {
    providers.set(instanceId, provider);
    return () => {
        if (providers.get(instanceId) === provider)
            providers.delete(instanceId);
    };
}
export function readPaneExtent(instanceId: string, tL: number, tR: number, candles: ReadonlyArray<{
    time: number;
    high: number;
    low: number;
}>, out: PaneExtentOut): boolean {
    out.min = Infinity;
    out.max = -Infinity;
    const p = providers.get(instanceId);
    if (!p)
        return false;
    try {
        if (!p(tL, tR, candles, out))
            return false;
    }
    catch {
        out.min = Infinity;
        out.max = -Infinity;
        return false;
    }
    return Number.isFinite(out.min) && Number.isFinite(out.max) && out.max >= out.min;
}
export function paneExtentProviderCount(): number {
    return providers.size;
}
export function _resetPaneExtents(): void {
    providers.clear();
}
