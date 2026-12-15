import type { CaptureApi, CaptureMoment } from '@/lib/journalCapturesApi';
import { autoCaptureActionId } from '@/lib/autoCapture/autoCapturePlan';
import { paperOperationId } from '@/lib/paperJournal/paperJournalPlan';
export function paperCameraActionId(moment: 'entry' | 'exit', operationId: string): string | null {
    const id = `tppaper-${moment === 'entry' ? 'e' : 'x'}-${operationId}`;
    return /^[A-Za-z0-9_-]{8,64}$/.test(id) ? id : null;
}
export interface CameraTargetApi {
    id: string;
    symbol: string;
    direction: 'long' | 'short' | null;
    opened_at: string | null;
    closed_at: string | null;
    source: string;
    position_id: string | null;
    first_leg: boolean;
    incomplete: boolean;
}
export interface CameraTargetsApi {
    symbol: string;
    open: CameraTargetApi[];
    closed: CameraTargetApi[];
}
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const POS_RE = /^[A-Za-z0-9_-]{1,48}$/;
const ISO_OK = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));
function parseTarget(raw: unknown, wantOpen: boolean): CameraTargetApi | null {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== 'string' || !UUID_RE.test(r.id))
        return null;
    if (typeof r.symbol !== 'string' || r.symbol.trim() === '')
        return null;
    const closed = ISO_OK(r.closed_at) ? r.closed_at : null;
    if (wantOpen ? closed !== null : closed === null)
        return null;
    const dir = r.direction === 'long' || r.direction === 'short' ? r.direction : null;
    const pos = r.source === 'broker' && typeof r.position_id === 'string' && POS_RE.test(r.position_id) ? r.position_id : null;
    return {
        id: r.id.toLowerCase(),
        symbol: r.symbol,
        direction: dir,
        opened_at: ISO_OK(r.opened_at) ? r.opened_at : null,
        closed_at: closed,
        source: typeof r.source === 'string' ? r.source : 'manual',
        position_id: pos,
        first_leg: pos !== null && r.first_leg === true,
        incomplete: r.source === 'broker' && r.incomplete === true,
    };
}
export function parseCameraTargets(raw: unknown): CameraTargetsApi | null {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw as Record<string, unknown>;
    if (!Array.isArray(r.open) || !Array.isArray(r.closed) || typeof r.symbol !== 'string')
        return null;
    const open: CameraTargetApi[] = [];
    for (const x of r.open) {
        const t = parseTarget(x, true);
        if (t && (t.source === 'broker' || t.source === 'paper'))
            open.push(t);
    }
    const closed: CameraTargetApi[] = [];
    for (const x of r.closed) {
        const t = parseTarget(x, false);
        if (t)
            closed.push(t);
    }
    return { symbol: r.symbol, open, closed };
}
export function cameraSymbolKey(s: string | null | undefined): string {
    return typeof s === 'string' ? s.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
}
export interface CameraLivePosition {
    id: string;
    symbol: string;
    side: 'long' | 'short';
    openedAt: number | null;
}
export interface CameraLiveSession {
    kind: 'metaapi' | 'paper' | null;
    positions: readonly CameraLivePosition[];
    closes?: readonly {
        symbol: string;
        time: number;
    }[];
}
export type CameraOrigin = 'metatrader' | 'paper' | 'journal';
export interface CameraOption {
    key: string;
    kind: 'trade' | 'live' | 'none';
    tradeId: string | null;
    origin: CameraOrigin | null;
    symbol: string | null;
    direction: 'long' | 'short' | null;
    state: 'open' | 'closed' | null;
    openedAt: string | null;
    closedAt: string | null;
    moments: readonly CaptureMoment[];
    defaultMoment: CaptureMoment | null;
    positionId: string | null;
    firstLeg: boolean;
    paperOpId: string | null;
    linksLater: boolean;
    notLive: boolean;
}
export interface CameraChoice {
    selected: CameraOption;
    options: CameraOption[];
}
export const CAMERA_NONE: CameraOption = Object.freeze({
    key: 'none', kind: 'none', tradeId: null, origin: null, symbol: null, direction: null, state: null,
    openedAt: null, closedAt: null, moments: Object.freeze([]) as readonly CaptureMoment[], defaultMoment: null,
    positionId: null, firstLeg: false, paperOpId: null, linksLater: false, notLive: false,
}) as CameraOption;
export const CAMERA_LINK_WINDOW_MS = 24 * 60 * 60000;
const ALL_MOMENTS: readonly CaptureMoment[] = Object.freeze(['entry', 'mid', 'exit']);
const ENTRY_ONLY: readonly CaptureMoment[] = Object.freeze(['entry']);
const ms = (iso: string | null): number | null => {
    if (!iso)
        return null;
    const t = Date.parse(iso);
    return Number.isFinite(t) ? t : null;
};
const originOf = (source: string): CameraOrigin => (source === 'broker' ? 'metatrader' : source === 'paper' ? 'paper' : 'journal');
export type CameraSlots = Readonly<Record<string, readonly CaptureApi[]>>;
const hasMoment = (slots: CameraSlots | null | undefined, tradeId: string, m: CaptureMoment): boolean => !!slots?.[tradeId]?.some((c) => c.moment === m);
function tradeOption(t: CameraTargetApi, state: 'open' | 'closed', slots: CameraSlots | null | undefined, notLive = false): CameraOption {
    const opened = ms(t.opened_at);
    const paperOp = t.source === 'paper' ? paperOperationId(t.symbol, opened) : null;
    return {
        key: `trade:${t.id}`,
        kind: 'trade',
        tradeId: t.id,
        origin: originOf(t.source),
        symbol: t.symbol,
        direction: t.direction,
        state,
        openedAt: t.opened_at,
        closedAt: t.closed_at,
        moments: ALL_MOMENTS,
        defaultMoment: state === 'closed' || notLive ? 'exit' : hasMoment(slots, t.id, 'entry') ? 'mid' : 'entry',
        positionId: t.position_id,
        firstLeg: t.first_leg,
        paperOpId: paperOp,
        linksLater: false,
        notLive,
    };
}
function liveOption(kind: 'metaapi' | 'paper', p: CameraLivePosition, autoLink: boolean, nowMs: number): CameraOption {
    const paperOp = kind === 'paper' ? paperOperationId(p.symbol, p.openedAt) : null;
    const posId = kind === 'metaapi' && POS_RE.test(p.id) ? p.id : null;
    const inWindow = p.openedAt === null || Math.abs(nowMs - p.openedAt) <= CAMERA_LINK_WINDOW_MS;
    return {
        key: kind === 'metaapi' ? `live:metaapi:${p.id}` : `live:paper:${paperOp ?? p.id}`,
        kind: 'live',
        tradeId: null,
        origin: kind === 'metaapi' ? 'metatrader' : 'paper',
        symbol: p.symbol,
        direction: p.side,
        state: 'open',
        openedAt: p.openedAt !== null && Number.isFinite(p.openedAt) ? new Date(p.openedAt).toISOString() : null,
        closedAt: null,
        moments: ENTRY_ONLY,
        defaultMoment: 'entry',
        positionId: posId,
        firstLeg: false,
        paperOpId: paperOp,
        linksLater: posId !== null && autoLink && inWindow,
        notLive: false,
    };
}
const byOpenedDesc = (a: CameraOption, b: CameraOption) => (ms(b.openedAt) ?? -Infinity) - (ms(a.openedAt) ?? -Infinity);
export interface CameraChoiceInput {
    chartSymbol: string;
    targets: CameraTargetsApi | null;
    live: CameraLiveSession;
    autoLink: boolean;
    slots?: CameraSlots | null;
    nowMs?: number;
}
export function chooseCameraTarget(input: CameraChoiceInput): CameraChoice {
    const key = cameraSymbolKey(input.chartSymbol);
    if (!key)
        return { selected: CAMERA_NONE, options: [CAMERA_NONE] };
    const same = (s: string) => cameraSymbolKey(s) === key;
    const open = (input.targets?.open ?? []).filter((t) => same(t.symbol));
    const closed = (input.targets?.closed ?? []).filter((t) => same(t.symbol));
    const livePositions = input.live.kind ? input.live.positions.filter((p) => p && typeof p.id === 'string' && same(p.symbol)) : [];
    const nowMs = typeof input.nowMs === 'number' && Number.isFinite(input.nowMs) ? input.nowMs : Date.now();
    const matchedTrades = new Set<string>();
    const tier1: CameraOption[] = [];
    const tier2: CameraOption[] = [];
    for (const p of livePositions) {
        let row: CameraTargetApi | undefined;
        if (input.live.kind === 'metaapi') {
            row = open.find((t) => t.source === 'broker' && t.position_id === p.id && !matchedTrades.has(t.id));
        }
        else if (input.live.kind === 'paper' && p.openedAt !== null) {
            row = open.find((t) => t.source === 'paper' && !matchedTrades.has(t.id) && ms(t.opened_at) !== null && Math.abs((ms(t.opened_at) as number) - (p.openedAt as number)) < 1000);
        }
        if (row) {
            matchedTrades.add(row.id);
            tier1.push(tradeOption(row, 'open', input.slots));
        }
        else {
            tier2.push(liveOption(input.live.kind as 'metaapi' | 'paper', p, input.autoLink, nowMs));
        }
    }
    const closes = input.live.kind ? (input.live.closes ?? []) : [];
    const justClosed = (t: CameraTargetApi): boolean => {
        const sameOrigin = (t.source === 'broker' && input.live.kind === 'metaapi') || (t.source === 'paper' && input.live.kind === 'paper');
        const opened = ms(t.opened_at);
        if (!sameOrigin || opened === null)
            return false;
        return closes.some((c) => c && same(c.symbol) && typeof c.time === 'number' && c.time >= opened);
    };
    const tier3 = open.filter((t) => !matchedTrades.has(t.id) && !t.incomplete).map((t) => tradeOption(t, 'open', input.slots, justClosed(t)));
    const tier4 = closed.map((t) => tradeOption(t, 'closed', input.slots));
    const options: CameraOption[] = [];
    const seen = new Set<string>();
    for (const o of [...tier1.sort(byOpenedDesc), ...tier2.sort(byOpenedDesc), ...tier3.sort(byOpenedDesc), ...tier4]) {
        if (seen.has(o.key))
            continue;
        seen.add(o.key);
        options.push(o);
    }
    options.push(CAMERA_NONE);
    return { selected: options[0], options };
}
export function cameraMomentFor(option: CameraOption, wanted: CaptureMoment | null): CaptureMoment | null {
    if (option.kind === 'none')
        return null;
    return wanted && option.moments.includes(wanted) ? wanted : option.defaultMoment;
}
const MOMENT_LETTER: Readonly<Record<CaptureMoment, string>> = { entry: 'e', mid: 'm', exit: 'x' };
export function cameraActionId(option: CameraOption, moment: CaptureMoment | null, shotId: string): string | null {
    const ok = (id: string | null): string | null => (id && /^[A-Za-z0-9_-]{8,64}$/.test(id) ? id : null);
    const loose = ok(`tpcam-n-${shotId}`);
    if (option.kind === 'none' || !moment)
        return loose;
    if (option.kind === 'live') {
        return moment === 'entry' && option.linksLater && option.positionId ? ok(autoCaptureActionId('entry', option.positionId)) : loose;
    }
    const autoSlot = (moment === 'entry' && option.state === 'open' && !option.notLive) || (moment === 'exit' && option.state === 'closed');
    if (autoSlot && (moment === 'entry' || moment === 'exit')) {
        if (option.origin === 'metatrader' && option.positionId && option.firstLeg)
            return ok(autoCaptureActionId(moment, option.positionId));
        if (option.origin === 'paper' && option.paperOpId)
            return ok(paperCameraActionId(moment, option.paperOpId));
    }
    return option.tradeId ? ok(`tpcam-${MOMENT_LETTER[moment]}-${option.tradeId}`) : loose;
}
export function cameraFallbackActionId(option: CameraOption, moment: CaptureMoment | null, shotId: string): string | null {
    const ok = (id: string | null): string | null => (id && /^[A-Za-z0-9_-]{8,64}$/.test(id) ? id : null);
    if (option.kind === 'trade' && option.tradeId && moment)
        return ok(`tpcam-${MOMENT_LETTER[moment]}-${option.tradeId}`);
    return ok(`tpcam-n-${shotId}`);
}
export function cameraSlotCapture(slots: CameraSlots | null | undefined, option: CameraOption, moment: CaptureMoment | null): CaptureApi | null {
    if (option.kind !== 'trade' || !option.tradeId || !moment)
        return null;
    let best: CaptureApi | null = null;
    for (const c of slots?.[option.tradeId] ?? []) {
        if (c.moment !== moment)
            continue;
        if (!best || c.created_at > best.created_at)
            best = c;
    }
    return best;
}
export function mergeCameraNote(existing: string | null, added: string, max: number): string | null {
    const add = added.trim();
    if (add === '')
        return null;
    const prev = (existing ?? '').trim();
    if (prev === '')
        return [...add].slice(0, max).join('');
    if (prev.includes(add))
        return null;
    const merged = `${prev}\n\n${add}`;
    return [...merged].length > max ? [...merged].slice(0, max).join('') : merged;
}
