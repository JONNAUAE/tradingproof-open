export type AutoCaptureMoment = 'entry' | 'exit';
export interface AutoCapturePosition {
    id: string;
    symbol: string;
}
export interface AutoCaptureObservation {
    sessionKey: string | null;
    positions: readonly AutoCapturePosition[];
    chartSymbol: string | null;
    nowMs: number;
}
export interface AutoCaptureEvent {
    moment: AutoCaptureMoment;
    positionId: string;
    symbol: string;
    chartSymbol: string;
    actionId: string;
    sessionKey: string;
}
export interface AutoCaptureKV {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
interface TrackedOp {
    s: string;
    p: string;
    sym: string;
    cs: string;
    t: number;
    r?: string;
}
interface ArmedOrder {
    orderId: string;
    symbol: string;
    chartSymbol: string;
    sessionKey: string;
    atMs: number;
}
export const AUTO_CAPTURE_OPS_KEY = 'tradingproof_auto_capture_ops';
export const ARM_SYMBOL_WINDOW_MS = 120000;
export const ARM_TTL_MS = 24 * 60 * 60000;
export const TRACKED_TTL_MS = 45 * 24 * 60 * 60000;
export const TRACKED_MAX = 50;
const ARMED_MAX = 20;
const RECENT_MAX = 20;
const POSITION_ID_RE = /^[A-Za-z0-9_-]{1,48}$/;
export function autoCaptureActionId(moment: AutoCaptureMoment, positionId: string): string | null {
    if (!POSITION_ID_RE.test(positionId))
        return null;
    return `tpauto-${moment === 'entry' ? 'e' : 'x'}-${positionId}`;
}
const up = (s: string | null | undefined): string => (typeof s === 'string' ? s.trim().toUpperCase() : '');
function readOps(kv: AutoCaptureKV | null): TrackedOp[] {
    if (!kv)
        return [];
    try {
        const raw = kv.getItem(AUTO_CAPTURE_OPS_KEY);
        if (!raw)
            return [];
        const v = JSON.parse(raw);
        if (!v || v.v !== 1 || !Array.isArray(v.ops))
            return [];
        return v.ops.filter((o: any) => o && typeof o.s === 'string' && typeof o.p === 'string' && typeof o.sym === 'string'
            && typeof o.cs === 'string' && typeof o.t === 'number' && (o.r === undefined || typeof o.r === 'string'));
    }
    catch {
        return [];
    }
}
function writeOps(kv: AutoCaptureKV | null, ops: readonly TrackedOp[]): void {
    if (!kv)
        return;
    try {
        kv.setItem(AUTO_CAPTURE_OPS_KEY, JSON.stringify({ v: 1, ops }));
    }
    catch { }
}
export interface AutoCaptureTracker {
    armOrder(order: {
        id: string;
        symbol: string;
    }, chartSymbol: string | null, sessionKey: string | null, nowMs: number): AutoCaptureEvent[];
    observe(obs: AutoCaptureObservation): AutoCaptureEvent[];
    reset(): void;
}
export type AutoCaptureRefOf = (sessionKey: string, positionId: string, orderId: string) => string | null | undefined;
export function createAutoCaptureTracker(opts: {
    storage?: AutoCaptureKV | null;
    refOf?: AutoCaptureRefOf;
} = {}): AutoCaptureTracker {
    const kv = opts.storage ?? null;
    const refOf: AutoCaptureRefOf = opts.refOf ?? (() => undefined);
    let sessionKey: string | null = null;
    let prev = new Map<string, AutoCapturePosition>();
    let armed: ArmedOrder[] = [];
    let recentNew: Array<{
        id: string;
        symbol: string;
        sessionKey: string;
        atMs: number;
    }> = [];
    const emitted = new Set<string>();
    const ops = (): TrackedOp[] => readOps(kv);
    const saveOps = (list: TrackedOp[], nowMs: number) => {
        const fresh = list.filter((o) => nowMs - o.t <= TRACKED_TTL_MS);
        writeOps(kv, fresh.slice(-TRACKED_MAX));
    };
    const memOps: TrackedOp[] = [];
    const allOps = (): TrackedOp[] => (kv ? ops() : memOps);
    const putOps = (list: TrackedOp[], nowMs: number) => {
        if (kv)
            saveOps(list, nowMs);
        else {
            memOps.length = 0;
            memOps.push(...list.filter((o) => nowMs - o.t <= TRACKED_TTL_MS).slice(-TRACKED_MAX));
        }
    };
    const event = (moment: AutoCaptureMoment, op: TrackedOp, chartSymbol: string | null): AutoCaptureEvent | null => {
        const actionId = autoCaptureActionId(moment, op.r ?? op.p);
        if (!actionId || emitted.has(actionId))
            return null;
        emitted.add(actionId);
        if (up(chartSymbol) !== op.cs)
            return null;
        return { moment, positionId: op.p, symbol: op.sym, chartSymbol: op.cs, actionId, sessionKey: op.s };
    };
    const track = (positionId: string, orderId: string, symbol: string, chartSymbol: string, key: string, nowMs: number, currentChart: string | null): AutoCaptureEvent[] => {
        const ref = refOf(key, positionId, orderId);
        if (ref === null)
            return [];
        let list = allOps();
        const same = list.find((o) => o.s === key && o.p === positionId);
        if (same) {
            if (ref === undefined || same.r === ref)
                return [];
            list = list.filter((o) => o !== same);
        }
        const op: TrackedOp = { s: key, p: positionId, sym: up(symbol), cs: up(chartSymbol), t: nowMs, ...(ref !== undefined ? { r: ref } : {}) };
        putOps([...list, op], nowMs);
        const e = event('entry', op, currentChart);
        return e ? [e] : [];
    };
    const pruneArmed = (nowMs: number) => {
        armed = armed.filter((a) => nowMs - a.atMs <= ARM_TTL_MS).slice(-ARMED_MAX);
        recentNew = recentNew.filter((r) => nowMs - r.atMs <= ARM_SYMBOL_WINDOW_MS).slice(-RECENT_MAX);
    };
    return {
        armOrder(order, chartSymbol, key, nowMs) {
            if (!order || typeof order.id !== 'string' || order.id === '' || !key || !up(chartSymbol))
                return [];
            pruneArmed(nowMs);
            const symbol = up(order.symbol);
            if (key === sessionKey) {
                const same = prev.get(order.id);
                const hit = same
                    ? { id: same.id, symbol: same.symbol }
                    : recentNew.find((r) => r.sessionKey === key && up(r.symbol) === symbol && nowMs - r.atMs <= ARM_SYMBOL_WINDOW_MS) ?? null;
                if (hit && prev.has(hit.id)) {
                    recentNew = recentNew.filter((r) => r.id !== hit.id);
                    return track(hit.id, order.id, hit.symbol, up(chartSymbol), key, nowMs, chartSymbol);
                }
            }
            armed.push({ orderId: order.id, symbol, chartSymbol: up(chartSymbol), sessionKey: key, atMs: nowMs });
            return [];
        },
        observe(obs) {
            pruneArmed(obs.nowMs);
            const next = new Map<string, AutoCapturePosition>();
            for (const p of obs.positions)
                if (p && typeof p.id === 'string' && p.id !== '')
                    next.set(p.id, p);
            if (obs.sessionKey === null) {
                sessionKey = null;
                prev = new Map();
                return [];
            }
            if (obs.sessionKey !== sessionKey) {
                sessionKey = obs.sessionKey;
                prev = next;
                return [];
            }
            const out: AutoCaptureEvent[] = [];
            for (const [id, p] of next) {
                if (prev.has(id))
                    continue;
                const sym = up(p.symbol);
                const byId = armed.find((a) => a.sessionKey === sessionKey && a.orderId === id);
                const bySymbol = byId ?? armed.find((a) => a.sessionKey === sessionKey && a.symbol === sym && obs.nowMs - a.atMs <= ARM_SYMBOL_WINDOW_MS);
                if (bySymbol) {
                    armed = armed.filter((a) => a !== bySymbol);
                    out.push(...track(id, bySymbol.orderId, p.symbol, bySymbol.chartSymbol, sessionKey, obs.nowMs, obs.chartSymbol));
                }
                else {
                    recentNew.push({ id, symbol: p.symbol, sessionKey, atMs: obs.nowMs });
                    const list = allOps();
                    const keep = list.filter((o) => !(o.s === sessionKey && o.p === id && o.r !== undefined));
                    if (keep.length !== list.length)
                        putOps(keep, obs.nowMs);
                }
            }
            const gone = [...prev.keys()].filter((id) => !next.has(id));
            if (gone.length > 0) {
                const list = allOps();
                const keep: TrackedOp[] = [];
                for (const op of list) {
                    if (op.s === sessionKey && gone.includes(op.p)) {
                        const e = event('exit', op, obs.chartSymbol);
                        if (e)
                            out.push(e);
                    }
                    else
                        keep.push(op);
                }
                if (keep.length !== list.length)
                    putOps(keep, obs.nowMs);
                recentNew = recentNew.filter((r) => !gone.includes(r.id));
            }
            prev = next;
            return out;
        },
        reset() {
            sessionKey = null;
            prev = new Map();
            armed = [];
            recentNew = [];
            emitted.clear();
        },
    };
}
