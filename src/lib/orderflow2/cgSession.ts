import type { OfCandle, OfEvent, OfHeatColumn } from '@tp/types';
import type { OfBookSnapshot, OfSession, OfStatus } from './engine';
import { mergeTapeCandles } from './cgTape';
export const CG_TAPE_POLL_MS = 5000;
export const CG_TAPE_TAIL_MS = 3 * 60000;
export const CG_TAPE_MAX_WINDOW_MS = 24 * 60 * 60000;
export const CG_TAPE_HISTORY_MS = 72 * 60 * 60000;
const MINUTE = 60000;
export interface CgTapeBody {
    candles?: unknown;
    events?: unknown;
    freshness?: {
        lagMs?: unknown;
        stale?: unknown;
    };
}
export const CG_BOOK_POLL_MS = 2000;
export const CG_BOOK_HEAT_TAIL_MS = 90000;
export const CG_BOOK_HEAT_KEEP_MS = 15 * 60000;
export interface CgBookBody {
    book?: {
        t?: unknown;
        bids?: unknown;
        asks?: unknown;
    } | null;
    events?: unknown;
    status?: {
        connected?: unknown;
    };
}
export interface CgSessionDeps {
    fetchSeries(symbol: string, from: number, to: number): Promise<CgTapeBody | null>;
    phoenix?: () => boolean;
    fetchBook?(symbol: string, from: number, to: number): Promise<CgBookBody | null>;
    fetchHeat?(symbol: string, from: number, to: number): Promise<OfHeatColumn[]>;
    now(): number;
    setInterval(fn: () => void, ms: number): unknown;
    clearInterval(h: unknown): void;
    visible(): boolean;
}
const isCandle = (c: unknown): c is OfCandle => !!c && typeof c === 'object' && Number.isFinite((c as OfCandle).t) && Array.isArray((c as OfCandle).levels);
const isEvent = (e: unknown): e is OfEvent => !!e && typeof e === 'object' && Number.isFinite((e as OfEvent).t) && Number.isFinite((e as OfEvent).price);
const isLevel = (l: unknown): l is readonly [
    number,
    number
] => Array.isArray(l) && l.length >= 2 && Number.isFinite(l[0]) && Number.isFinite(l[1]) && l[0] > 0 && l[1] > 0;
export function cgBookSnapshot(raw: CgBookBody['book']): OfBookSnapshot | null {
    if (!raw || typeof raw !== 'object' || !Number.isFinite(raw.t as number))
        return null;
    const bids = Array.isArray(raw.bids) ? raw.bids.filter(isLevel).map((l) => [l[0], l[1]] as const) : [];
    const asks = Array.isArray(raw.asks) ? raw.asks.filter(isLevel).map((l) => [l[0], l[1]] as const) : [];
    if (bids.length === 0 && asks.length === 0)
        return null;
    return { t: raw.t as number, bids, asks };
}
export function createCgTapeSession(symbolRaw: string, tfMs: number, deps: CgSessionDeps): OfSession {
    const symbol = String(symbolRaw).toUpperCase();
    const minutes = new Map<number, OfCandle>();
    const events = new Map<string, OfEvent>();
    const subs = new Set<() => void>();
    let rev = 0;
    let closed = false;
    let loadedFrom = Infinity;
    let inflight = 0;
    let lastOkAt: number | null = null;
    let lagMs: number | null = null;
    let merged: {
        rev: number;
        list: OfCandle[];
    } | null = null;
    const phoenixOn = (): boolean => { try {
        return deps.phoenix?.() === true && !!deps.fetchBook;
    }
    catch {
        return false;
    } };
    let book: OfBookSnapshot | null = null;
    let bookOkAt: number | null = null;
    const bookEvents = new Map<string, OfEvent>();
    const heatCols = new Map<number, OfHeatColumn>();
    let heatSorted: OfHeatColumn[] | null = null;
    const bump = () => { rev++; merged = null; for (const cb of [...subs]) {
        try {
            cb();
        }
        catch { }
    } };
    const load = async (from: number, to: number): Promise<void> => {
        if (closed || !(to > from))
            return;
        inflight++;
        try {
            const body = await deps.fetchSeries(symbol, Math.floor(from), Math.floor(to));
            if (closed || !body)
                return;
            lastOkAt = deps.now();
            const lag = body.freshness?.lagMs;
            lagMs = typeof lag === 'number' && Number.isFinite(lag) ? lag : null;
            if (Array.isArray(body.candles))
                for (const c of body.candles)
                    if (isCandle(c))
                        minutes.set(c.t, c);
            if (Array.isArray(body.events))
                for (const e of body.events)
                    if (isEvent(e))
                        events.set(`${e.t}:${e.price}:${e.qty}:${e.side}`, e);
            bump();
        }
        catch { }
        finally {
            inflight--;
        }
    };
    const loadBook = async (from: number, to: number): Promise<void> => {
        if (closed || !phoenixOn() || !(to > from))
            return;
        try {
            const body = await deps.fetchBook!(symbol, Math.floor(from), Math.floor(to));
            if (closed || !body)
                return;
            const snap = cgBookSnapshot(body.book ?? null);
            if (snap) {
                book = snap;
                bookOkAt = deps.now();
            }
            if (Array.isArray(body.events))
                for (const e of body.events)
                    if (isEvent(e))
                        bookEvents.set(`${e.kind}:${e.t}:${e.side}:${e.price}`, e);
            bump();
        }
        catch { }
    };
    const loadHeat = async (from: number, to: number): Promise<void> => {
        if (closed || !phoenixOn() || !deps.fetchHeat || !(to > from))
            return;
        try {
            const cols = await deps.fetchHeat(symbol, Math.floor(from), Math.floor(to));
            if (closed || cols.length === 0)
                return;
            for (const c of cols)
                heatCols.set(c.t, c);
            const cut = deps.now() - CG_BOOK_HEAT_KEEP_MS;
            for (const t of heatCols.keys())
                if (t < cut)
                    heatCols.delete(t);
            heatSorted = null;
            bump();
        }
        catch { }
    };
    const ensure = (from: number, to: number): void => {
        const now = deps.now();
        const hi = Math.min(to, now);
        const lo = Math.max(from, now - CG_TAPE_HISTORY_MS);
        if (!(hi > lo) || lo >= loadedFrom)
            return;
        const end = Math.min(loadedFrom, hi);
        for (let b = end; b > lo; b -= CG_TAPE_MAX_WINDOW_MS) {
            void load(Math.max(lo, b - CG_TAPE_MAX_WINDOW_MS), b);
            void loadBook(Math.max(lo, b - CG_TAPE_MAX_WINDOW_MS), b);
        }
        loadedFrom = lo;
    };
    const tick = () => {
        if (closed || !deps.visible())
            return;
        const now = deps.now();
        void load(now - CG_TAPE_TAIL_MS, now);
    };
    const timer = deps.setInterval(tick, CG_TAPE_POLL_MS);
    const bookTick = () => {
        if (closed || !deps.visible() || !phoenixOn())
            return;
        const now = deps.now();
        void loadBook(now - CG_TAPE_TAIL_MS, now);
        void loadHeat(now - CG_BOOK_HEAT_TAIL_MS, now);
    };
    const bookTimer = deps.phoenix ? deps.setInterval(bookTick, CG_BOOK_POLL_MS) : null;
    if (phoenixOn())
        void loadHeat(deps.now() - CG_BOOK_HEAT_KEEP_MS, deps.now());
    ensure(deps.now() - 6 * 60 * MINUTE, deps.now());
    return {
        symbol,
        tfMs,
        rev: () => rev,
        status(): OfStatus {
            const now = deps.now();
            return {
                mode: 'relay',
                connected: lastOkAt !== null && now - lastOkAt < 3 * CG_TAPE_POLL_MS,
                latencyMs: null,
                lastTradeAgoMs: lagMs,
                book: phoenixOn() ? (bookOkAt !== null && now - bookOkAt < 5 * CG_BOOK_POLL_MS ? 'synced' : 'syncing') : 'unavailable',
                history: lastOkAt === null ? (inflight > 0 ? 'loading' : 'none') : 'ready',
                detail: phoenixOn() ? 'coingecko-tape+phoenix-book' : 'coingecko-tape',
            };
        },
        candles(from: number, to: number): ReadonlyArray<OfCandle> {
            if (!merged || merged.rev !== rev) {
                const asc = [...minutes.values()].sort((a, b) => a.t - b.t);
                merged = { rev, list: mergeTapeCandles(asc, tfMs) };
            }
            return merged.list.filter((c) => c.t + c.tfMs > from && c.t <= to);
        },
        ensure,
        book: (): OfBookSnapshot | null => (phoenixOn() && book && deps.now() - book.t < 30000 ? book : null),
        heat(from: number, to: number): ReadonlyArray<OfHeatColumn> {
            if (!phoenixOn() || heatCols.size === 0)
                return [];
            if (!heatSorted)
                heatSorted = [...heatCols.values()].sort((a, b) => a.t - b.t);
            return heatSorted.filter((c) => c.t + c.dtMs > from && c.t <= to);
        },
        events(from: number, to: number): ReadonlyArray<OfEvent> {
            const out: OfEvent[] = [];
            for (const e of events.values())
                if (e.t >= from && e.t <= to)
                    out.push(e);
            if (phoenixOn())
                for (const e of bookEvents.values())
                    if (e.t >= from && e.t <= to)
                        out.push(e);
            return out.sort((a, b) => a.t - b.t);
        },
        onChange(cb: () => void) { subs.add(cb); return () => { subs.delete(cb); }; },
        close() {
            if (closed)
                return;
            closed = true;
            deps.clearInterval(timer);
            if (bookTimer !== null)
                deps.clearInterval(bookTimer);
            subs.clear();
        },
    };
}
