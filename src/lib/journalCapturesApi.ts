export type CaptureMoment = 'entry' | 'exit' | 'mid';
export interface CaptureApi {
    id: string;
    trade_id: string | null;
    moment: CaptureMoment | null;
    symbol: string | null;
    tf: string | null;
    taken_at: string | null;
    source: 'user' | 'proof';
    mime: string;
    width: number | null;
    height: number | null;
    size: number;
    note: string | null;
    has_audio: boolean;
    audio_mime: string | null;
    audio_ms: number | null;
    transcript: string | null;
    transcript_source: 'browser' | 'user' | null;
    created_at: string;
    updated_at: string;
}
export interface CaptureLimits {
    image_max_bytes: number;
    audio_max_bytes: number;
    audio_max_ms: number;
    note_max: number;
    transcript_max: number;
}
export const DEFAULT_CAPTURE_LIMITS: CaptureLimits = Object.freeze({
    image_max_bytes: 512 * 1024,
    audio_max_bytes: 960 * 1024,
    audio_max_ms: 120000,
    note_max: 2000,
    transcript_max: 4000,
});
export type AuthFetch = (input: string, init?: RequestInit) => Promise<Response>;
const API = '/api/captures';
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const MOMENTS: readonly string[] = ['entry', 'exit', 'mid'];
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null);
export function parseCapture(raw: unknown): CaptureApi | null {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== 'string' || !UUID_RE.test(r.id))
        return null;
    if (typeof r.mime !== 'string' || !/^image\/(webp|png|jpeg)$/.test(r.mime))
        return null;
    return {
        id: r.id,
        trade_id: typeof r.trade_id === 'string' && UUID_RE.test(r.trade_id) ? r.trade_id : null,
        moment: typeof r.moment === 'string' && MOMENTS.includes(r.moment) ? (r.moment as CaptureMoment) : null,
        symbol: str(r.symbol),
        tf: str(r.tf),
        taken_at: str(r.taken_at),
        source: r.source === 'proof' ? 'proof' : 'user',
        mime: r.mime,
        width: int(r.width),
        height: int(r.height),
        size: typeof r.size === 'number' && Number.isFinite(r.size) ? r.size : 0,
        note: str(r.note),
        has_audio: r.has_audio === true,
        audio_mime: str(r.audio_mime),
        audio_ms: int(r.audio_ms),
        transcript: str(r.transcript),
        transcript_source: r.transcript_source === 'browser' || r.transcript_source === 'user' ? r.transcript_source : null,
        created_at: str(r.created_at) ?? '',
        updated_at: str(r.updated_at) ?? str(r.created_at) ?? '',
    };
}
export function parseCaptureList(raw: unknown): CaptureApi[] | null {
    if (!raw || typeof raw !== 'object' || !Array.isArray((raw as any).captures))
        return null;
    const out: CaptureApi[] = [];
    for (const c of (raw as any).captures) {
        const p = parseCapture(c);
        if (p)
            out.push(p);
    }
    return out;
}
export function parseLimits(raw: unknown): CaptureLimits {
    const l = raw && typeof raw === 'object' ? (raw as any).limits : null;
    if (!l || typeof l !== 'object')
        return DEFAULT_CAPTURE_LIMITS;
    const pick = (k: keyof CaptureLimits) => (typeof l[k] === 'number' && Number.isFinite(l[k]) && l[k] > 0 ? l[k] : DEFAULT_CAPTURE_LIMITS[k]);
    return {
        image_max_bytes: pick('image_max_bytes'),
        audio_max_bytes: pick('audio_max_bytes'),
        audio_max_ms: pick('audio_max_ms'),
        note_max: pick('note_max'),
        transcript_max: pick('transcript_max'),
    };
}
export function captureForTab(list: readonly CaptureApi[] | undefined, moment: CaptureMoment): CaptureApi | null {
    if (!list)
        return null;
    let best: CaptureApi | null = null;
    for (const c of list) {
        if (c.moment !== moment)
            continue;
        if (!best || c.created_at > best.created_at)
            best = c;
    }
    return best;
}
export function groupByTrade(list: readonly CaptureApi[]): Record<string, CaptureApi[]> {
    const out: Record<string, CaptureApi[]> = {};
    for (const c of list) {
        if (!c.trade_id)
            continue;
        (out[c.trade_id] ??= []).push(c);
    }
    return out;
}
export function formatDuration(ms: number | null): string {
    if (ms === null || !Number.isFinite(ms) || ms < 0)
        return '0:00';
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export type ApiResult<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    status: number;
    error: string | null;
};
async function json(res: Response): Promise<any> {
    try {
        return await res.json();
    }
    catch {
        return null;
    }
}
async function call<T>(p: Promise<Response>, parse: (b: any) => T | null): Promise<ApiResult<T>> {
    let res: Response;
    try {
        res = await p;
    }
    catch {
        return { ok: false, status: 0, error: 'network' };
    }
    const body = await json(res);
    if (!res.ok)
        return { ok: false, status: res.status, error: typeof body?.error === 'string' ? body.error : null };
    const v = parse(body);
    return v === null ? { ok: false, status: res.status, error: 'malformed' } : { ok: true, value: v };
}
const one = (b: any) => parseCapture(b?.capture);
export const journalCapturesApi = {
    async config(f: AuthFetch): Promise<CaptureLimits | null> {
        try {
            const res = await f(`${API}/config`);
            if (!res.ok)
                return null;
            const b = await json(res);
            return b?.enabled === true ? parseLimits(b) : null;
        }
        catch {
            return null;
        }
    },
    list(f: AuthFetch, tradeIds: readonly string[]): Promise<ApiResult<CaptureApi[]>> {
        const ids = tradeIds.filter((id) => UUID_RE.test(id)).slice(0, 50);
        return call(f(`${API}?trade_ids=${encodeURIComponent(ids.join(','))}`), parseCaptureList);
    },
    create(f: AuthFetch, input: {
        file: Blob;
        tradeId: string;
        moment: CaptureMoment;
        symbol?: string | null;
        takenAt?: string | null;
        actionId?: string | null;
    }): Promise<ApiResult<CaptureApi>> {
        const fd = new FormData();
        fd.append('file', input.file, 'capture');
        fd.append('trade_id', input.tradeId);
        fd.append('moment', input.moment);
        if (input.actionId && /^[A-Za-z0-9_-]{8,64}$/.test(input.actionId))
            fd.append('action_id', input.actionId);
        if (input.symbol && /^[A-Za-z0-9._:/-]{1,32}$/.test(input.symbol))
            fd.append('symbol', input.symbol);
        if (input.takenAt)
            fd.append('taken_at', input.takenAt);
        return call(f(API, { method: 'POST', body: fd }), one);
    },
    replaceImage(f: AuthFetch, id: string, file: Blob): Promise<ApiResult<CaptureApi>> {
        const fd = new FormData();
        fd.append('file', file, 'capture');
        return call(f(`${API}/${id}/image`, { method: 'PUT', body: fd }), one);
    },
    patch(f: AuthFetch, id: string, body: {
        note?: string | null;
        transcript?: string | null;
    }): Promise<ApiResult<CaptureApi>> {
        return call(f(`${API}/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), one);
    },
    setAudio(f: AuthFetch, id: string, audio: Blob, durationMs: number, transcript: string | null): Promise<ApiResult<CaptureApi>> {
        const fd = new FormData();
        fd.append('file', audio, 'voice-note');
        fd.append('duration_ms', String(Math.max(0, Math.round(durationMs))));
        if (transcript)
            fd.append('transcript', transcript);
        return call(f(`${API}/${id}/audio`, { method: 'PUT', body: fd }), one);
    },
    clearAudio(f: AuthFetch, id: string): Promise<ApiResult<CaptureApi>> {
        return call(f(`${API}/${id}/audio`, { method: 'DELETE' }), one);
    },
    async remove(f: AuthFetch, id: string): Promise<boolean> {
        try {
            const res = await f(`${API}/${id}`, { method: 'DELETE' });
            return res.ok || res.status === 404;
        }
        catch {
            return false;
        }
    },
    async blob(f: AuthFetch, id: string, kind: 'image' | 'audio'): Promise<Blob | null> {
        try {
            const res = await f(`${API}/${id}/${kind}`);
            if (!res.ok)
                return null;
            return await res.blob();
        }
        catch {
            return null;
        }
    },
};
export const CAPTURE_MAX_EDGE = 1920;
export const CAPTURE_MAX_PIXELS = 1920 * 1200;
export function fitCaptureSize(w: number, h: number, maxEdge = CAPTURE_MAX_EDGE, maxPixels = CAPTURE_MAX_PIXELS): {
    width: number;
    height: number;
} {
    if (!(w > 0) || !(h > 0))
        return { width: 0, height: 0 };
    let scale = Math.min(1, maxEdge / Math.max(w, h));
    if (w * h * scale * scale > maxPixels)
        scale = Math.sqrt(maxPixels / (w * h));
    return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}
const QUALITY_LADDER = [0.88, 0.8, 0.7, 0.6, 0.5] as const;
export type PreparedImage = {
    ok: true;
    blob: Blob;
} | {
    ok: false;
    reason: 'not_image' | 'too_large' | 'unsupported';
};
export async function prepareCaptureImage(file: Blob, maxBytes: number): Promise<PreparedImage> {
    if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type))
        return { ok: false, reason: 'not_image' };
    if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
        return file.size <= maxBytes && /^image\/(png|jpeg|webp)$/.test(file.type) ? { ok: true, blob: file } : { ok: false, reason: 'unsupported' };
    }
    let bmp: ImageBitmap;
    try {
        bmp = await createImageBitmap(file);
    }
    catch {
        return { ok: false, reason: 'not_image' };
    }
    try {
        for (const factor of [1, 0.75, 0.5]) {
            const { width, height } = fitCaptureSize(bmp.width * factor, bmp.height * factor);
            if (width === 0)
                return { ok: false, reason: 'not_image' };
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx)
                return { ok: false, reason: 'unsupported' };
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(bmp, 0, 0, width, height);
            for (const q of QUALITY_LADDER) {
                const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', q));
                if (blob && blob.size <= maxBytes && /^image\/(webp|png|jpeg)$/.test(blob.type))
                    return { ok: true, blob };
                if (blob && blob.type !== 'image/webp')
                    break;
            }
        }
        return { ok: false, reason: 'too_large' };
    }
    finally {
        try {
            bmp.close();
        }
        catch { }
    }
}
