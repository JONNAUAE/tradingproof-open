export interface AxisLabelReq {
    key: string;
    y: number;
    h: number;
    fixed?: boolean;
    mergeKey?: string;
    anchor?: number;
    notPrice?: boolean;
}
const orderY = (r: AxisLabelReq): number => (r.anchor !== undefined && Number.isFinite(r.anchor) ? r.anchor : r.y);
export interface AxisLabelPlaced {
    y: number;
    hidden: boolean;
}
export interface AxisLabelBounds {
    top: number;
    bottom: number;
    gap?: number;
}
interface Interval {
    top: number;
    bottom: number;
}
function insertSorted(list: Interval[], iv: Interval): void {
    let i = 0;
    while (i < list.length && list[i].top <= iv.top)
        i++;
    list.splice(i, 0, iv);
}
function nearestFree(want: number, h: number, occupied: Interval[], top: number, bottom: number, gap: number, minTop: number = Number.NEGATIVE_INFINITY, maxBottom: number = Number.POSITIVE_INFINITY): number | null {
    const half = h / 2;
    let best: number | null = null;
    let bestD = Infinity;
    let gapTop = top;
    const consider = (gTop: number, gBottom: number) => {
        const lo = Math.max(gTop, minTop) + half;
        const hi = Math.min(gBottom, maxBottom) - half;
        if (hi < lo - 1e-9)
            return;
        const c = Math.min(hi, Math.max(lo, want));
        const d = Math.abs(c - want);
        if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && best !== null && c > best)) {
            best = c;
            bestD = d;
        }
    };
    for (const iv of occupied) {
        consider(gapTop, iv.top - gap);
        gapTop = Math.max(gapTop, iv.bottom + gap);
    }
    consider(gapTop, bottom);
    return best;
}
export function resolveAxisLabels(reqs: readonly AxisLabelReq[], bounds: AxisLabelBounds): Map<string, AxisLabelPlaced> {
    const out = new Map<string, AxisLabelPlaced>();
    const gap = bounds.gap ?? 1;
    const top = bounds.top;
    const bottom = bounds.bottom;
    const valid = reqs.filter((r) => Number.isFinite(r.y) && Number.isFinite(r.h) && r.h > 0);
    for (const r of reqs)
        if (!valid.includes(r))
            out.set(r.key, { y: r.y, hidden: true });
    const occupied: Interval[] = [];
    for (const r of valid) {
        if (!r.fixed)
            continue;
        out.set(r.key, { y: r.y, hidden: false });
        insertSorted(occupied, { top: r.y - r.h / 2, bottom: r.y + r.h / 2 });
    }
    const pricedFixed = valid.filter((r) => r.fixed && !r.notPrice);
    const movable = valid
        .filter((r) => !r.fixed)
        .sort((a, b) => (orderY(a) - orderY(b)) || (a.y - b.y) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const shownByMerge: AxisLabelReq[] = [];
    const mergedAway = (r: AxisLabelReq): boolean => {
        if (r.mergeKey === undefined)
            return false;
        const twin = shownByMerge.find((s) => s.mergeKey === r.mergeKey && Math.abs(s.y - r.y) < 1);
        if (!twin)
            return false;
        const placed = out.get(twin.key);
        out.set(r.key, { y: placed ? placed.y : r.y, hidden: true });
        return true;
    };
    const put = (r: AxisLabelReq, c: number | null): c is number => {
        if (c === null) {
            out.set(r.key, { y: r.y, hidden: true });
            return false;
        }
        out.set(r.key, { y: c, hidden: false });
        insertSorted(occupied, { top: c - r.h / 2, bottom: c + r.h / 2 });
        shownByMerge.push(r);
        return true;
    };
    const firstPriced = pricedFixed.length ? pricedFixed.reduce((a, b) => (orderY(b) < orderY(a) ? b : a)) : null;
    const above = firstPriced ? movable.filter((r) => orderY(r) < orderY(firstPriced)) : [];
    const rest = above.length ? movable.filter((r) => !above.includes(r)) : movable;
    let ceil = firstPriced ? firstPriced.y - firstPriced.h / 2 - gap : Number.POSITIVE_INFINITY;
    for (let i = above.length - 1; i >= 0; i--) {
        const r = above[i];
        if (mergedAway(r))
            continue;
        const c = nearestFree(r.y, r.h, occupied, top, bottom, gap, Number.NEGATIVE_INFINITY, ceil)
            ?? nearestFree(r.y, r.h, occupied, top, bottom, gap);
        if (put(r, c))
            ceil = Math.min(ceil, c - r.h / 2 - gap);
    }
    let floor = Number.NEGATIVE_INFINITY;
    for (const r of rest) {
        if (mergedAway(r))
            continue;
        let minTop = floor;
        let maxBottom = Number.POSITIVE_INFINITY;
        for (const f of pricedFixed) {
            if (orderY(r) > orderY(f))
                minTop = Math.max(minTop, f.y + f.h / 2 + gap);
            else if (orderY(r) < orderY(f))
                maxBottom = Math.min(maxBottom, f.y - f.h / 2 - gap);
        }
        const c = nearestFree(r.y, r.h, occupied, top, bottom, gap, minTop, maxBottom)
            ?? nearestFree(r.y, r.h, occupied, top, bottom, gap, floor)
            ?? nearestFree(r.y, r.h, occupied, top, bottom, gap);
        if (put(r, c))
            floor = Math.max(floor, c + r.h / 2 + gap);
    }
    reorderTouchingRuns(shownByMerge, out, gap);
    return out;
}
function reorderTouchingRuns(shown: readonly AxisLabelReq[], out: Map<string, AxisLabelPlaced>, gap: number): void {
    const boxes = shown
        .map((r) => ({ r, y: out.get(r.key)?.y ?? r.y }))
        .sort((a, b) => a.y - b.y);
    let i = 0;
    while (i < boxes.length) {
        let j = i;
        while (j + 1 < boxes.length &&
            (boxes[j + 1].y - boxes[j + 1].r.h / 2) - (boxes[j].y + boxes[j].r.h / 2) <= gap + 0.5)
            j++;
        if (j > i) {
            const run = boxes.slice(i, j + 1);
            let cursor = run[0].y - run[0].r.h / 2;
            const byPrice = run.slice().sort((a, b) => (orderY(a.r) - orderY(b.r)) || (a.r.y - b.r.y) || (a.r.key < b.r.key ? -1 : a.r.key > b.r.key ? 1 : 0));
            for (const b of byPrice) {
                out.set(b.r.key, { y: cursor + b.r.h / 2, hidden: false });
                cursor += b.r.h + gap;
            }
        }
        i = j + 1;
    }
}
export interface QueuedAxisLabel {
    key: string;
    y: number;
    h: number;
    paint: () => void;
}
export function mainAxisReqs(fixed: ReadonlyArray<{
    key: string;
    y: number;
    h: number;
    fixed?: boolean;
    notPrice?: boolean;
}>, queued: ReadonlyArray<QueuedAxisLabel>): AxisLabelReq[] {
    const out: AxisLabelReq[] = fixed.map((r) => ({ key: r.key, y: r.y, h: r.h, fixed: r.fixed !== false, ...(r.notPrice ? { notPrice: true } : null) }));
    for (const q of queued)
        out.push({ key: q.key, y: q.y, h: q.h });
    return out;
}
export function placeQueued<T extends QueuedAxisLabel>(queued: readonly T[], placed: (key: string) => AxisLabelPlaced | undefined): Array<T & {
    dy: number;
    hidden: boolean;
}> {
    return queued.map((q) => {
        const p = placed(q.key);
        if (!p)
            return { ...q, dy: 0, hidden: false };
        if (p.hidden)
            return { ...q, dy: 0, hidden: true };
        const dy = p.y - q.y;
        return { ...q, dy: Math.abs(dy) > 0.01 ? dy : 0, hidden: false };
    });
}
export interface AxisLabelRegistry {
    publish(layer: string, reqs: readonly AxisLabelReq[], bounds: AxisLabelBounds): void;
    placed(key: string): AxisLabelPlaced | undefined;
    subscribe(fn: () => void): () => void;
    clear(layer: string): void;
    snapshot(): Array<AxisLabelReq & {
        layer: string;
        placedY: number;
        hidden: boolean;
    }>;
}
const sameReqs = (a: readonly AxisLabelReq[], b: readonly AxisLabelReq[]): boolean => {
    if (a.length !== b.length)
        return false;
    for (let i = 0; i < a.length; i++) {
        const x = a[i], y = b[i];
        if (x.key !== y.key || x.h !== y.h || !!x.fixed !== !!y.fixed || !!x.notPrice !== !!y.notPrice || x.mergeKey !== y.mergeKey)
            return false;
        if (Math.abs(x.y - y.y) > 0.5)
            return false;
        if (Math.abs(orderY(x) - orderY(y)) > 0.5)
            return false;
    }
    return true;
};
export function createAxisLabelRegistry(schedule: (cb: () => void) => void = defaultSchedule): AxisLabelRegistry {
    const layers = new Map<string, readonly AxisLabelReq[]>();
    let bounds: AxisLabelBounds = { top: 0, bottom: 0 };
    let cache: Map<string, AxisLabelPlaced> | null = null;
    const listeners = new Set<() => void>();
    let pending = false;
    const notify = () => {
        if (pending)
            return;
        pending = true;
        schedule(() => {
            pending = false;
            for (const fn of Array.from(listeners))
                fn();
        });
    };
    const all = (): AxisLabelReq[] => {
        const list: AxisLabelReq[] = [];
        for (const reqs of Array.from(layers.values()))
            list.push(...reqs);
        return list;
    };
    return {
        publish(layer, reqs, b) {
            const prev = layers.get(layer);
            const sameBounds = b.top === bounds.top && b.bottom === bounds.bottom && (b.gap ?? 1) === (bounds.gap ?? 1);
            if (prev && sameBounds && sameReqs(prev, reqs))
                return;
            if (!prev && reqs.length === 0 && sameBounds)
                return;
            layers.set(layer, reqs.slice());
            bounds = { ...b };
            cache = null;
            notify();
        },
        placed(key) {
            if (!cache)
                cache = resolveAxisLabels(all(), bounds);
            return cache.get(key);
        },
        subscribe(fn) {
            listeners.add(fn);
            return () => { listeners.delete(fn); };
        },
        clear(layer) {
            if (!layers.has(layer))
                return;
            layers.delete(layer);
            cache = null;
            notify();
        },
        snapshot() {
            if (!cache)
                cache = resolveAxisLabels(all(), bounds);
            const out: Array<AxisLabelReq & {
                layer: string;
                placedY: number;
                hidden: boolean;
            }> = [];
            for (const [layer, reqs] of Array.from(layers.entries())) {
                for (const r of reqs) {
                    const p = cache.get(r.key);
                    out.push({ ...r, layer, placedY: p ? p.y : r.y, hidden: p ? p.hidden : false });
                }
            }
            return out;
        },
    };
}
function defaultSchedule(cb: () => void): void {
    if (typeof requestAnimationFrame === 'function')
        requestAnimationFrame(() => cb());
    else
        queueMicrotask(cb);
}
