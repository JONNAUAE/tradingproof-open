import type { ChartLayer, HoverRow, LayerCtx, LayerSlot } from './types';
const layers = new Map<string, ChartLayer>();
const changeListeners = new Set<() => void>();
const invalidateListeners = new Set<() => void>();
const EMPTY: ReadonlyArray<ChartLayer> = Object.freeze([]);
const cache: Record<LayerSlot, ReadonlyArray<ChartLayer> | null> = { under: null, over: null };
let invalidateSeq = 0;
let lastLayerCtx: LayerCtx | null = null;
function safeCall(cb: () => void): void {
    try {
        cb();
    }
    catch {
    }
}
function notifyChange(): void {
    cache.under = null;
    cache.over = null;
    for (const cb of Array.from(changeListeners))
        safeCall(cb);
}
export function registerChartLayer(layer: ChartLayer): () => void {
    const prev = layers.get(layer.id);
    if (prev !== layer) {
        layers.set(layer.id, layer);
        notifyChange();
    }
    return () => {
        if (layers.get(layer.id) === layer) {
            layers.delete(layer.id);
            notifyChange();
        }
    };
}
export function unregisterChartLayer(id: string): boolean {
    const had = layers.delete(id);
    if (had)
        notifyChange();
    return had;
}
export function getChartLayer(id: string): ChartLayer | undefined {
    return layers.get(id);
}
export function listChartLayers(slot: LayerSlot): ReadonlyArray<ChartLayer> {
    const hit = cache[slot];
    if (hit)
        return hit;
    const list: ChartLayer[] = [];
    for (const l of layers.values())
        if (l.slot === slot)
            list.push(l);
    list.sort((a, b) => a.z - b.z);
    const frozen: ReadonlyArray<ChartLayer> = list.length ? Object.freeze(list) : EMPTY;
    cache[slot] = frozen;
    return frozen;
}
export function chartLayerCount(): number {
    return layers.size;
}
export function onLayersChange(cb: () => void): () => void {
    changeListeners.add(cb);
    return () => {
        changeListeners.delete(cb);
    };
}
export function invalidateChartLayers(): void {
    invalidateSeq++;
    for (const cb of Array.from(invalidateListeners))
        safeCall(cb);
}
export function onInvalidateChartLayers(cb: () => void): () => void {
    invalidateListeners.add(cb);
    return () => {
        invalidateListeners.delete(cb);
    };
}
export function getInvalidateSeq(): number {
    return invalidateSeq;
}
export function setLastLayerCtx(lc: LayerCtx | null): void {
    lastLayerCtx = lc;
}
export function getLastLayerCtx(): LayerCtx | null {
    return lastLayerCtx;
}
export function collectLayerHoverRows(absCi: number, lc: LayerCtx | null = lastLayerCtx): HoverRow[] {
    if (!lc)
        return [];
    const out: HoverRow[] = [];
    const slots: LayerSlot[] = ['under', 'over'];
    for (const slot of slots) {
        for (const layer of listChartLayers(slot)) {
            if (!layer.hoverRows)
                continue;
            try {
                if (layer.isActive && !layer.isActive(lc))
                    continue;
                const rows = layer.hoverRows(absCi, lc);
                for (const r of rows)
                    out.push(r);
            }
            catch {
            }
        }
    }
    return out;
}
export function _resetChartLayerRegistry(): void {
    layers.clear();
    changeListeners.clear();
    invalidateListeners.clear();
    cache.under = null;
    cache.over = null;
    invalidateSeq = 0;
    lastLayerCtx = null;
}
