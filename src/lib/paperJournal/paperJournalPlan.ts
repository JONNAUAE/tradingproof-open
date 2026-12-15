import type { BrokerPosition, BrokerTrade } from '@tp/types';
export type PaperJournalMoment = 'open' | 'close';
export interface PaperJournalObservation {
    sessionKey: string | null;
    positions: readonly BrokerPosition[];
    history: readonly BrokerTrade[];
}
export interface PaperJournalEvent {
    moment: PaperJournalMoment;
    positionId: string;
    symbol: string;
    direction: 'long' | 'short';
    entry: number;
    size: number;
    openedAtMs: number;
    exit?: number;
    closedAtMs?: number;
    pnl?: number;
}
interface Tracked {
    key: string;
    positionId: string;
    symbol: string;
    direction: 'long' | 'short';
    entry: number;
    size: number;
    openedAtMs: number;
    lastUnrealized: number;
    knownFills: Set<string> | null;
}
const SAFE_SYM = /[^A-Za-z0-9]/g;
export function paperOperationId(symbol: string, openedAtMs: number | null): string | null {
    if (typeof symbol !== 'string' || typeof openedAtMs !== 'number' || !Number.isFinite(openedAtMs) || openedAtMs <= 0)
        return null;
    const sym = symbol.toUpperCase().replace(SAFE_SYM, '').slice(0, 24);
    if (!sym)
        return null;
    return `${sym}-${Math.trunc(openedAtMs)}`;
}
const posKey = (p: BrokerPosition) => `${p.id}|${p.openedAt ?? ''}|${p.side}`;
const okNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
export interface PaperJournalTracker {
    observe(obs: PaperJournalObservation, nowMs: number): PaperJournalEvent[];
    reset(): void;
}
export function createPaperJournalTracker(): PaperJournalTracker {
    let session: string | null = null;
    let prev = new Map<string, Tracked>();
    const emitted = new Set<string>();
    const toTracked = (p: BrokerPosition, knownFills: Set<string> | null): Tracked | null => {
        const positionId = paperOperationId(p.symbol, p.openedAt);
        if (!positionId)
            return null;
        if (!okNum(p.avgEntry) || p.avgEntry <= 0 || !okNum(p.qty) || p.qty <= 0)
            return null;
        return {
            key: posKey(p),
            positionId,
            symbol: p.symbol.toUpperCase(),
            direction: p.side === 'short' ? 'short' : 'long',
            entry: p.avgEntry,
            size: p.qty,
            openedAtMs: p.openedAt as number,
            lastUnrealized: okNum(p.unrealizedPnl) ? p.unrealizedPnl : 0,
            knownFills,
        };
    };
    const closeOf = (t: Tracked, history: readonly BrokerTrade[], nowMs: number): PaperJournalEvent => {
        const sym = t.symbol;
        let qty = 0;
        let notional = 0;
        let realized = 0;
        let lastTime = 0;
        for (const f of history) {
            if (!f || typeof f.symbol !== 'string' || f.symbol.toUpperCase() !== sym)
                continue;
            const fresh = t.knownFills ? !t.knownFills.has(f.id) : okNum(f.time) && f.time > t.openedAtMs;
            if (!fresh)
                continue;
            if (!okNum(f.realizedPnl) || !okNum(f.qty) || !okNum(f.price) || f.qty <= 0)
                continue;
            qty += f.qty;
            notional += f.qty * f.price;
            realized += f.realizedPnl;
            if (okNum(f.time))
                lastTime = Math.max(lastTime, f.time);
        }
        let exit: number;
        let pnl: number;
        if (qty > 0) {
            exit = notional / qty;
            pnl = realized;
        }
        else {
            const sign = t.direction === 'long' ? 1 : -1;
            exit = t.entry + (t.lastUnrealized / t.size) * sign;
            pnl = t.lastUnrealized;
            if (!(exit > 0))
                exit = t.entry;
        }
        const closedAtMs = Math.max(t.openedAtMs, nowMs, lastTime);
        return {
            moment: 'close', positionId: t.positionId, symbol: t.symbol, direction: t.direction, entry: t.entry, size: t.size,
            openedAtMs: t.openedAtMs, exit, closedAtMs, pnl: Math.round(pnl * 1e8) / 1e8,
        };
    };
    return {
        observe(obs, nowMs) {
            const fillIds = () => new Set(obs.history.map((f) => f?.id).filter((id): id is string => typeof id === 'string'));
            if (obs.sessionKey === null) {
                session = null;
                prev = new Map();
                return [];
            }
            const next = new Map<string, BrokerPosition>();
            for (const p of obs.positions)
                if (p && typeof p.id === 'string')
                    next.set(posKey(p), p);
            if (obs.sessionKey !== session) {
                session = obs.sessionKey;
                prev = new Map();
                for (const [k, p] of next) {
                    const t = toTracked(p, null);
                    if (t)
                        prev.set(k, t);
                }
                return [];
            }
            const out: PaperJournalEvent[] = [];
            for (const [k, t] of prev) {
                if (next.has(k))
                    continue;
                const id = `close:${t.positionId}`;
                if (!emitted.has(id)) {
                    emitted.add(id);
                    out.push(closeOf(t, obs.history, nowMs));
                }
                prev.delete(k);
            }
            let known: Set<string> | null = null;
            for (const [k, p] of next) {
                const cur = prev.get(k);
                if (cur) {
                    if (okNum(p.qty) && p.qty > 0)
                        cur.size = p.qty;
                    if (okNum(p.avgEntry) && p.avgEntry > 0)
                        cur.entry = p.avgEntry;
                    if (okNum(p.unrealizedPnl))
                        cur.lastUnrealized = p.unrealizedPnl;
                    continue;
                }
                known = known ?? fillIds();
                const t = toTracked(p, known);
                if (!t)
                    continue;
                prev.set(k, t);
                const id = `open:${t.positionId}`;
                if (emitted.has(id))
                    continue;
                emitted.add(id);
                out.push({ moment: 'open', positionId: t.positionId, symbol: t.symbol, direction: t.direction, entry: t.entry, size: t.size, openedAtMs: t.openedAtMs });
            }
            return out;
        },
        reset() {
            session = null;
            prev = new Map();
            emitted.clear();
        },
    };
}
