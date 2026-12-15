export const AGENT_COMMAND_EVENT = 'agent:command';
export const AGENT_CONTROL_EVENT = 'agent:control';
export type AgentMode = 'replay' | 'live';
export type AgentEndedBy = 'agent' | 'trader' | 'expired';
export interface AgentSessionView {
    active: boolean;
    mode: AgentMode | null;
    paused: boolean;
    takenOver: boolean;
    label: string | null;
    sessionId: string | null;
    startedAt: number | null;
    endedBy: AgentEndedBy | null;
}
export type AgentClickTarget = {
    layer: string;
} | {
    price: number;
    time?: number;
};
export type AgentCommand = {
    action: 'session';
    session: AgentSessionView;
} | {
    action: 'point';
    sessionId: string;
    time: number;
    price: number;
} | {
    action: 'click';
    sessionId: string;
    target: AgentClickTarget;
} | {
    action: 'say';
    sessionId: string;
    text: string;
    time?: number;
    price?: number;
};
export interface AgentViewState {
    session: AgentSessionView | null;
    cursor: {
        time: number;
        price: number;
    } | null;
    click: {
        seq: number;
        target: AgentClickTarget;
    } | null;
    say: {
        seq: number;
        text: string;
    } | null;
    seq: number;
}
export const EMPTY_AGENT_VIEW: AgentViewState = Object.freeze({ session: null, cursor: null, click: null, say: null, seq: 0 }) as AgentViewState;
export const AGENT_SAY_MAX = 120;
export const AGENT_LABEL_MAX = 40;
const SESSION_ID_RE = /^as_[a-z0-9]{1,40}$/;
const LAYER_RE = /^[a-z][a-z0-9_]{0,39}$/;
const TIME_MIN = Date.UTC(2009, 0, 1);
const TIME_MAX = Date.UTC(2100, 0, 1);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= TIME_MIN && v <= TIME_MAX;
const isPrice = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1e12;
const isSid = (v: unknown): v is string => typeof v === 'string' && SESSION_ID_RE.test(v);
function parseSession(raw: unknown): AgentSessionView | null {
    if (!isObj(raw))
        return null;
    if (typeof raw.active !== 'boolean' || typeof raw.paused !== 'boolean' || typeof raw.takenOver !== 'boolean')
        return null;
    const mode = raw.mode === 'replay' || raw.mode === 'live' ? raw.mode : raw.mode === null ? null : undefined;
    if (mode === undefined)
        return null;
    if (raw.active && mode === null)
        return null;
    const sessionId = raw.sessionId === null || raw.sessionId === undefined ? null : isSid(raw.sessionId) ? raw.sessionId : undefined;
    if (sessionId === undefined || (raw.active && sessionId === null))
        return null;
    const label = typeof raw.label === 'string' ? raw.label.slice(0, AGENT_LABEL_MAX) : null;
    const startedAt = typeof raw.startedAt === 'number' && Number.isFinite(raw.startedAt) ? raw.startedAt : null;
    const endedBy = raw.endedBy === 'agent' || raw.endedBy === 'trader' || raw.endedBy === 'expired' ? raw.endedBy : null;
    return { active: raw.active, mode, paused: raw.paused, takenOver: raw.takenOver, label, sessionId, startedAt, endedBy };
}
export function parseAgentCommand(raw: unknown): AgentCommand | null {
    if (!isObj(raw) || raw.v !== 1 || typeof raw.action !== 'string')
        return null;
    if (raw.action === 'session') {
        const session = parseSession(raw.session);
        return session ? { action: 'session', session } : null;
    }
    if (!isSid(raw.sessionId))
        return null;
    const sessionId = raw.sessionId;
    if (raw.action === 'point') {
        return isTime(raw.time) && isPrice(raw.price) ? { action: 'point', sessionId, time: raw.time, price: raw.price } : null;
    }
    if (raw.action === 'click') {
        const t = raw.target;
        if (!isObj(t))
            return null;
        if (typeof t.layer === 'string') {
            return LAYER_RE.test(t.layer) && t.price === undefined && t.time === undefined
                ? { action: 'click', sessionId, target: { layer: t.layer } } : null;
        }
        if (!isPrice(t.price) || t.layer !== undefined)
            return null;
        if (t.time !== undefined && !isTime(t.time))
            return null;
        return { action: 'click', sessionId, target: t.time !== undefined ? { price: t.price, time: t.time } : { price: t.price } };
    }
    if (raw.action === 'say') {
        if (typeof raw.text !== 'string')
            return null;
        const text = raw.text.replace(/\s+/g, ' ').trim().slice(0, AGENT_SAY_MAX);
        if (text.length === 0)
            return null;
        const anchored = raw.time !== undefined || raw.price !== undefined;
        if (anchored && !(isTime(raw.time) && isPrice(raw.price)))
            return null;
        return anchored ? { action: 'say', sessionId, text, time: raw.time as number, price: raw.price as number } : { action: 'say', sessionId, text };
    }
    return null;
}
export function reduceAgentView(prev: AgentViewState, cmd: AgentCommand): AgentViewState {
    if (cmd.action === 'session') {
        const s = cmd.session;
        if (!s.active)
            return { session: s, cursor: null, click: null, say: null, seq: prev.seq };
        const same = prev.session?.active === true && prev.session.sessionId === s.sessionId;
        return same ? { ...prev, session: s } : { session: s, cursor: null, click: null, say: null, seq: prev.seq };
    }
    const s = prev.session;
    if (!s || !s.active || s.paused || s.sessionId !== cmd.sessionId)
        return prev;
    if (cmd.action === 'point')
        return { ...prev, cursor: { time: cmd.time, price: cmd.price } };
    const seq = prev.seq + 1;
    if (cmd.action === 'click') {
        const t = cmd.target;
        const cursor = 'price' in t
            ? { time: t.time ?? prev.cursor?.time ?? 0, price: t.price }
            : prev.cursor;
        return { ...prev, seq, click: { seq, target: t }, cursor: cursor && cursor.time > 0 ? cursor : prev.cursor };
    }
    const cursor = cmd.time !== undefined && cmd.price !== undefined ? { time: cmd.time, price: cmd.price } : prev.cursor;
    return { ...prev, seq, say: { seq, text: cmd.text }, cursor };
}
export function optimisticControl(prev: AgentViewState, action: 'pause' | 'resume' | 'take_over'): AgentViewState {
    const s = prev.session;
    if (!s || !s.active)
        return prev;
    if (action === 'pause')
        return s.paused ? prev : { ...prev, session: { ...s, paused: true } };
    if (action === 'resume')
        return !s.paused ? prev : { ...prev, session: { ...s, paused: false } };
    return { session: { ...s, active: false, paused: false, takenOver: true, endedBy: 'trader' }, cursor: null, click: null, say: null, seq: prev.seq };
}
export function replaySpeedLabel(speedMs: number): string {
    if (!Number.isFinite(speedMs) || speedMs <= 0)
        return '';
    const x = Math.round((1000 / speedMs) * 10) / 10;
    return `${Number.isInteger(x) ? x.toFixed(0) : x.toFixed(1)}×`;
}
export function prefersReducedMotion(win: {
    matchMedia?: (q: string) => {
        matches: boolean;
    };
} | undefined): boolean {
    try {
        return !win?.matchMedia || win.matchMedia('(prefers-reduced-motion: reduce)').matches === true;
    }
    catch {
        return true;
    }
}
