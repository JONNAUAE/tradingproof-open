export type ChartViewAnchor = 'right' | 'center' | {
    absIdx: number;
};
export interface ChartViewRequest {
    spacingPx: number;
    anchor?: ChartViewAnchor;
    source?: string;
}
type ViewRequestListener = (req: ChartViewRequest) => void;
const listeners = new Set<ViewRequestListener>();
let pending: ChartViewRequest | null = null;
let seq = 0;
export function isValidChartViewRequest(req: unknown): req is ChartViewRequest {
    if (!req || typeof req !== 'object')
        return false;
    const r = req as Record<string, unknown>;
    if (typeof r.spacingPx !== 'number' || !Number.isFinite(r.spacingPx) || r.spacingPx <= 0)
        return false;
    const a = r.anchor;
    if (a === undefined || a === 'right' || a === 'center')
        return true;
    if (a && typeof a === 'object') {
        const idx = (a as Record<string, unknown>).absIdx;
        return typeof idx === 'number' && Number.isFinite(idx);
    }
    return false;
}
export function requestChartView(req: ChartViewRequest): boolean {
    if (!isValidChartViewRequest(req))
        return false;
    seq++;
    const copy: ChartViewRequest = {
        spacingPx: req.spacingPx,
        anchor: req.anchor ?? 'right',
        ...(req.source ? { source: req.source } : {}),
    };
    if (listeners.size === 0) {
        pending = copy;
        return true;
    }
    pending = null;
    for (const cb of Array.from(listeners)) {
        try {
            cb(copy);
        }
        catch {
        }
    }
    return true;
}
export function onChartViewRequest(cb: ViewRequestListener): () => void {
    listeners.add(cb);
    if (pending) {
        const p = pending;
        pending = null;
        try {
            cb(p);
        }
        catch {
        }
    }
    return () => {
        listeners.delete(cb);
    };
}
export function peekPendingChartViewRequest(): ChartViewRequest | null {
    return pending;
}
export function getChartViewRequestSeq(): number {
    return seq;
}
export function _resetChartViewRequestBus(): void {
    listeners.clear();
    pending = null;
    seq = 0;
}
