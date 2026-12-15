import { groupByTrade, journalCapturesApi, parseCapture, parseLimits, type AuthFetch, type CaptureApi, type CaptureLimits, type CaptureMoment, } from '@/lib/journalCapturesApi';
import { mergeCameraNote, parseCameraTargets, type CameraSlots, type CameraTargetsApi } from './chartCameraTarget';
const API = '/api/captures';
const SYMBOL_RE = /^[A-Za-z0-9._:/-]{1,32}$/;
const TF_RE = /^[0-9]{1,4}[smhdwMy]?$|^[0-9]{0,3}[A-Za-z]{1,3}$/;
export interface ChartCameraConfig {
    limits: CaptureLimits;
    auto: boolean;
}
export async function probeChartCamera(f: AuthFetch): Promise<ChartCameraConfig | null> {
    try {
        const res = await f(`${API}/config`);
        if (!res.ok)
            return null;
        const b = await res.json().catch(() => null);
        return b?.enabled === true && b?.camera === true ? { limits: parseLimits(b), auto: b?.auto === true } : null;
    }
    catch {
        return null;
    }
}
export interface CameraTargetsLoad {
    targets: CameraTargetsApi | null;
    slots: CameraSlots;
}
export async function loadCameraTargets(f: AuthFetch, symbol: string): Promise<CameraTargetsLoad> {
    let targets: CameraTargetsApi | null = null;
    try {
        const res = await f(`${API}/targets?symbol=${encodeURIComponent(symbol)}`);
        if (res.ok)
            targets = parseCameraTargets(await res.json().catch(() => null));
    }
    catch {
        targets = null;
    }
    if (!targets)
        return { targets: null, slots: {} };
    const ids = [...targets.open, ...targets.closed].map((t) => t.id);
    if (ids.length === 0)
        return { targets, slots: {} };
    const r = await journalCapturesApi.list(f, ids);
    return { targets, slots: r.ok ? groupByTrade(r.value) : {} };
}
export interface CameraSendInput {
    file: Blob;
    tradeId: string | null;
    moment: CaptureMoment | null;
    actionId: string;
    fallbackActionId?: string | null;
    replace: CaptureApi | null;
    openedAt?: string | null;
    symbol: string;
    tf: string;
    takenAt: string;
    note: string;
    limits: CaptureLimits;
}
export type CameraSendError = 'cap_reached' | 'too_large' | 'not_found' | 'upload';
export type CameraSendResult = {
    ok: true;
    capture: CaptureApi;
    replaced: boolean;
    actionId?: string;
} | {
    ok: false;
    error: CameraSendError;
} | {
    ok: false;
    error: 'occupied';
    capture: CaptureApi;
};
const errorOf = (e: string | null, status: number): CameraSendError => e === 'cap_reached' ? 'cap_reached'
    : e === 'image_too_large' || e === 'payload_too_large' || status === 413 ? 'too_large'
        : e === 'trade_not_found' ? 'not_found'
            : 'upload';
const symKey = (s: string | null | undefined) => (typeof s === 'string' ? s.toUpperCase().replace(/[^A-Z0-9]/g, '') : '');
export function cameraDuplicateIsSameSlot(cap: CaptureApi, input: Pick<CameraSendInput, 'tradeId' | 'moment' | 'symbol' | 'openedAt'>): boolean {
    const sameTrade = cap.trade_id === null || (input.tradeId !== null && cap.trade_id === input.tradeId);
    const sameMoment = cap.moment === input.moment;
    const sameSymbol = !cap.symbol || symKey(cap.symbol) === symKey(input.symbol);
    if (!(sameTrade && sameMoment && sameSymbol))
        return false;
    if (cap.trade_id === null && input.openedAt && cap.taken_at) {
        const opened = Date.parse(input.openedAt);
        const taken = Date.parse(cap.taken_at);
        if (Number.isFinite(opened) && Number.isFinite(taken)) {
            if (cap.moment === 'entry' && Math.abs(taken - opened) > DAY_MS)
                return false;
            if (cap.moment === 'exit' && taken < opened - DAY_MS)
                return false;
        }
    }
    return true;
}
const DAY_MS = 24 * 60 * 60000;
async function currentCapture(f: AuthFetch, id: string): Promise<CaptureApi | null | 'error'> {
    try {
        const res = await f(`${API}/${id}`);
        if (res.status === 404)
            return null;
        if (!res.ok)
            return 'error';
        const b = await res.json().catch(() => null);
        return parseCapture(b?.capture);
    }
    catch {
        return 'error';
    }
}
async function replaceInto(f: AuthFetch, prev: CaptureApi, input: CameraSendInput): Promise<CameraSendResult | 'gone'> {
    if (prev.trade_id === null) {
        const now = await currentCapture(f, prev.id);
        if (now === 'error')
            return { ok: false, error: 'upload' };
        if (now === null || !cameraDuplicateIsSameSlot(now, input))
            return 'gone';
    }
    const img = await journalCapturesApi.replaceImage(f, prev.id, input.file);
    if (!img.ok && img.status === 404)
        return 'gone';
    if (!img.ok)
        return { ok: false, error: errorOf(img.error, img.status) };
    const patch: {
        note?: string;
        trade_id?: string;
        moment?: CaptureMoment;
    } = {};
    const note = mergeCameraNote(img.value.note, input.note, input.limits.note_max);
    if (note !== null)
        patch.note = note;
    const link = !!input.tradeId && img.value.trade_id !== input.tradeId;
    if (link)
        patch.trade_id = input.tradeId as string;
    if (input.moment && img.value.moment !== input.moment)
        patch.moment = input.moment;
    if (Object.keys(patch).length === 0)
        return { ok: true, capture: img.value, replaced: true };
    const r = await journalCapturesApi.patch(f, prev.id, patch as {
        note?: string | null;
    });
    if (!r.ok && link)
        return { ok: false, error: errorOf(r.error, r.status) };
    return { ok: true, capture: r.ok ? r.value : img.value, replaced: true };
}
async function post(f: AuthFetch, input: CameraSendInput, actionId: string): Promise<{
    res: Response | null;
    body: any;
}> {
    const fd = new FormData();
    fd.append('file', input.file, 'capture');
    if (input.tradeId)
        fd.append('trade_id', input.tradeId);
    if (input.moment)
        fd.append('moment', input.moment);
    fd.append('action_id', actionId);
    if (SYMBOL_RE.test(input.symbol))
        fd.append('symbol', input.symbol);
    if (input.tf && input.tf.length <= 8 && TF_RE.test(input.tf))
        fd.append('tf', input.tf);
    fd.append('taken_at', input.takenAt);
    const note = input.note.trim();
    if (note)
        fd.append('note', [...note].slice(0, input.limits.note_max).join(''));
    try {
        const res = await f(API, { method: 'POST', body: fd });
        return { res, body: await res.json().catch(() => null) };
    }
    catch {
        return { res: null, body: null };
    }
}
export async function sendCameraCapture(f: AuthFetch, input: CameraSendInput): Promise<CameraSendResult> {
    try {
        if (input.file.size === 0 || input.file.size > input.limits.image_max_bytes)
            return { ok: false, error: 'too_large' };
        if (input.replace) {
            const r = await replaceInto(f, input.replace, input);
            if (r !== 'gone')
                return r.ok ? { ...r, actionId: input.actionId } : r;
        }
        const keys = [input.actionId, input.fallbackActionId].filter((k, i, a): k is string => typeof k === 'string' && k !== '' && a.indexOf(k) === i);
        for (const key of keys) {
            const { res, body } = await post(f, input, key);
            if (!res)
                return { ok: false, error: 'upload' };
            if (!res.ok)
                return { ok: false, error: errorOf(typeof body?.error === 'string' ? body.error : null, res.status) };
            const cap = parseCapture(body?.capture);
            if (!cap)
                return { ok: false, error: 'upload' };
            if (body?.duplicate !== true)
                return { ok: true, capture: cap, replaced: false, actionId: key };
            if (cap.taken_at === input.takenAt && cameraDuplicateIsSameSlot(cap, input)) {
                const note = mergeCameraNote(cap.note, input.note, input.limits.note_max);
                if (note !== null) {
                    const r = await journalCapturesApi.patch(f, cap.id, { note });
                    return { ok: true, capture: r.ok ? r.value : cap, replaced: false, actionId: key };
                }
                return { ok: true, capture: cap, replaced: false, actionId: key };
            }
            if (cameraDuplicateIsSameSlot(cap, input))
                return { ok: false, error: 'occupied', capture: cap };
        }
        return { ok: false, error: 'upload' };
    }
    catch {
        return { ok: false, error: 'upload' };
    }
}
