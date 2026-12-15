import { chartTfMs, type OfCandle, type OfEvent, type OfHeatColumn } from '@tp/types';
import type { OfBookSnapshot, OfSession, OfStatus } from './engine';
export interface OfReplayCursor {
    get(): number | null;
    subscribe(cb: () => void): () => void;
}
export function eventKnownBy(ev: OfEvent, horizon: number): boolean {
    const known = typeof ev.endT === 'number' && Number.isFinite(ev.endT) ? Math.max(ev.t, ev.endT) : ev.t;
    return known < horizon;
}
const DAY_MS = 86400000;
export { chartTfMs };
export function ofCandleEndMs(t: number, tfMs: number): number {
    if (tfMs >= 28 * DAY_MS) {
        const d = new Date(t);
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    }
    return t + tfMs;
}
export function clipCandles(cs: ReadonlyArray<OfCandle>, horizon: number, tfMs: number): ReadonlyArray<OfCandle> {
    const closed = (c: OfCandle) => ofCandleEndMs(c.t, tfMs) <= horizon;
    let n = cs.length;
    while (n > 0 && !closed(cs[n - 1]))
        n--;
    const head = n === cs.length ? cs : cs.slice(0, n);
    return head.every(closed) ? head : head.filter(closed);
}
export function createReplayOfSession(base: OfSession, cursor: OfReplayCursor): OfSession {
    let bumps = 0;
    let lastHorizon = cursor.get();
    const unsubs = new Set<() => void>();
    const horizon = (): number | null => {
        const h = cursor.get();
        return h === null || !Number.isFinite(h) ? null : h;
    };
    return {
        symbol: base.symbol,
        tfMs: base.tfMs,
        rev: () => {
            const h = cursor.get();
            if (h !== lastHorizon) {
                lastHorizon = h;
                bumps++;
            }
            return base.rev() + bumps;
        },
        status: (): OfStatus => {
            const s = base.status();
            return horizon() === null ? s : { ...s, detail: 'replay' };
        },
        candles: (from, to): ReadonlyArray<OfCandle> => {
            const h = horizon();
            if (h === null)
                return base.candles(from, to);
            if (from >= h)
                return [];
            return clipCandles(base.candles(from, Math.min(to, h - 1)), h, base.tfMs);
        },
        ensure: (from, to) => {
            const h = horizon();
            base.ensure(from, h === null ? to : Math.min(to, h));
        },
        book: (): OfBookSnapshot | null => (horizon() === null ? base.book() : null),
        heat: (from, to): ReadonlyArray<OfHeatColumn> => {
            const h = horizon();
            if (h === null)
                return base.heat(from, to);
            if (from >= h)
                return [];
            return base.heat(from, Math.min(to, h)).filter((col) => col.t < h && col.t + (Number.isFinite(col.dtMs) && col.dtMs > 0 ? col.dtMs : 0) <= h);
        },
        events: (from, to): ReadonlyArray<OfEvent> => {
            const h = horizon();
            if (h === null)
                return base.events(from, to);
            if (from >= h)
                return [];
            return base.events(from, Math.min(to, h)).filter((ev) => eventKnownBy(ev, h));
        },
        onChange: (cb) => {
            const offBase = base.onChange(cb);
            const offCursor = cursor.subscribe(cb);
            const off = () => { offBase(); offCursor(); unsubs.delete(off); };
            unsubs.add(off);
            return off;
        },
        close: () => {
            for (const off of [...unsubs])
                off();
            unsubs.clear();
        },
    };
}
