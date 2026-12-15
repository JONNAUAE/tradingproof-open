import type { N3Capabilities } from '@tp/types';
import { BACKEND_URL } from '@/lib/api';
import { parseN3Error, type N3ErrorBody } from '@/lib/n3Errors';
import { retryAfterMs } from '@/lib/rateLimitRetry';
export const N3_CAPABILITIES_PATH = '/api/n3/capabilities';
export interface N3ClientDeps {
    getToken: () => Promise<string | null>;
    fetchImpl?: typeof fetch;
    baseUrl?: string;
}
export type N3FailureReason = 'no_token' | 'off' | 'unauthorized' | 'client' | 'server' | 'network' | 'invalid';
export type N3FetchResult<T> = {
    ok: true;
    status: number;
    data: T;
} | {
    ok: false;
    status: number | null;
    reason: N3FailureReason;
    error: N3ErrorBody | null;
    retryAfterMs?: number | null;
};
export function isGenericRateLimit(res: {
    ok: boolean;
    status?: number | null;
    error?: N3ErrorBody | null;
}): boolean {
    return !res.ok && res.status === 429 && !res.error;
}
export interface N3RequestInit {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
}
async function readJson(res: Response): Promise<unknown> {
    try {
        const text = await res.text();
        return text ? JSON.parse(text) : null;
    }
    catch {
        return undefined;
    }
}
export async function n3Fetch<T>(path: string, init: N3RequestInit, deps: N3ClientDeps, parse: (body: unknown) => T | null): Promise<N3FetchResult<T>> {
    let token: string | null = null;
    try {
        token = await deps.getToken();
    }
    catch {
        token = null;
    }
    if (!token)
        return { ok: false, status: null, reason: 'no_token', error: null };
    const doFetch = deps.fetchImpl ?? fetch;
    const base = deps.baseUrl ?? BACKEND_URL;
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (init.body !== undefined)
        headers['Content-Type'] = 'application/json';
    let res: Response;
    try {
        res = await doFetch(`${base}${path}`, {
            method: init.method ?? 'GET',
            headers,
            body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
            cache: 'no-store',
        });
    }
    catch {
        return { ok: false, status: null, reason: 'network', error: null };
    }
    const body = await readJson(res);
    if (res.ok) {
        const data = body === undefined ? null : parse(body);
        if (data === null)
            return { ok: false, status: res.status, reason: 'invalid', error: null };
        return { ok: true, status: res.status, data };
    }
    const error = parseN3Error(body);
    let reason: N3FailureReason;
    if (res.status >= 500)
        reason = 'server';
    else if (error)
        reason = 'client';
    else if (res.status === 404)
        reason = 'off';
    else if (res.status === 401 || res.status === 403)
        reason = 'unauthorized';
    else
        reason = 'client';
    if (res.status === 429)
        return { ok: false, status: res.status, reason, error, retryAfterMs: retryAfterMs(res) };
    return { ok: false, status: res.status, reason, error };
}
export const N3_BOOLEAN_CAPABILITIES = [
    'openTiers',
    'mcpOpenTiers',
    'proofGa',
    'composites',
    'strategyTools',
    'liveCustoms',
    'liveArm',
    'directArm',
    'sandbox',
    'liveBar',
    'usage',
    'proofTokens',
    'alertCap',
    'paneLayout',
    'placementTools',
    'indexSymbols',
] as const satisfies ReadonlyArray<keyof N3Capabilities>;
export type N3BooleanCapability = (typeof N3_BOOLEAN_CAPABILITIES)[number];
export const N3_NUMERIC_CAPS = [
    'customIndicators',
    'composites',
    'alertsActive',
    'liveArmedMax',
    'pendingConfirmations',
    'importSharePerHour',
] as const satisfies ReadonlyArray<keyof N3Capabilities['caps']>;
export type N3NumericCap = (typeof N3_NUMERIC_CAPS)[number];
const HOST_FLAGS = [
    'openTiers',
    'proofGa',
    'strategyTools',
    'liveCustoms',
    'liveArm',
    'sandbox',
    'usage',
    'alertCap',
    'paneLayout',
    'placementTools',
    'indexSymbols',
] as const;
const TIERS: ReadonlySet<string> = new Set(['free', 'pro', 'quant']);
const LIVE_BAR_MARKETS_MAX = 64;
const LIVE_BAR_SYMBOL_RE = /^[a-z0-9]{2,20}$/;
const LIVE_BAR_TF_RE = /^\d{1,3}[mhdwM]$/;
export function liveBarTf(tf: unknown): string {
    const s = String(tf ?? '').trim();
    return s === '1M' ? s : s.toLowerCase();
}
export function liveBarSymbol(symbol: unknown): string {
    return String(symbol ?? '').replace('/', '').trim().toLowerCase();
}
function parseLiveBarMarkets(v: unknown): {
    symbols: string[];
    timeframes: string[];
} | null {
    if (!isObj(v) || !Array.isArray(v.symbols) || !Array.isArray(v.timeframes))
        return null;
    if (v.symbols.length === 0 || v.timeframes.length === 0)
        return null;
    if (v.symbols.length > LIVE_BAR_MARKETS_MAX || v.timeframes.length > LIVE_BAR_MARKETS_MAX)
        return null;
    const symbols: string[] = [];
    for (const x of v.symbols) {
        if (typeof x !== 'string')
            return null;
        const sym = liveBarSymbol(x);
        if (!LIVE_BAR_SYMBOL_RE.test(sym))
            return null;
        symbols.push(sym);
    }
    const timeframes: string[] = [];
    for (const x of v.timeframes) {
        if (typeof x !== 'string')
            return null;
        const tf = liveBarTf(x);
        if (!LIVE_BAR_TF_RE.test(tf))
            return null;
        timeframes.push(tf);
    }
    return { symbols, timeframes };
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCapValue = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0);
export function parseN3Capabilities(body: unknown): N3Capabilities | null {
    if (!isObj(body) || body.v !== 1)
        return null;
    if (body.composites !== true)
        return null;
    for (const k of HOST_FLAGS)
        if (typeof body[k] !== 'boolean')
            return null;
    if (typeof body.mcpOpenTiers !== 'boolean')
        return null;
    if (typeof body.tier !== 'string' || !TIERS.has(body.tier))
        return null;
    const caps = body.caps;
    if (!isObj(caps))
        return null;
    for (const k of N3_NUMERIC_CAPS)
        if (!isCapValue(caps[k]))
            return null;
    const liveBarMarkets = body.sandbox === true && body.liveBar === true ? parseLiveBarMarkets(body.liveBarMarkets) : null;
    return {
        v: 1,
        openTiers: body.openTiers as boolean,
        mcpOpenTiers: false,
        proofGa: body.proofGa as boolean,
        composites: true,
        strategyTools: body.strategyTools as boolean,
        liveCustoms: body.liveCustoms as boolean,
        liveArm: body.liveArm as boolean,
        directArm: body.liveArm === true && body.directArm === true,
        sandbox: body.sandbox as boolean,
        ...(liveBarMarkets ? { liveBar: true, liveBarMarkets } : {}),
        usage: body.usage as boolean,
        ...(body.usage === true && body.proofTokens === true ? { proofTokens: true } : {}),
        alertCap: body.alertCap as boolean,
        paneLayout: body.paneLayout as boolean,
        placementTools: body.placementTools as boolean,
        indexSymbols: body.indexSymbols as boolean,
        tier: body.tier as N3Capabilities['tier'],
        caps: {
            customIndicators: caps.customIndicators as number | null,
            composites: caps.composites as number | null,
            alertsActive: caps.alertsActive as number | null,
            liveArmedMax: caps.liveArmedMax as number | null,
            pendingConfirmations: caps.pendingConfirmations as number | null,
            importSharePerHour: caps.importSharePerHour as number | null,
        },
    };
}
export function fetchN3Capabilities(deps: N3ClientDeps): Promise<N3FetchResult<N3Capabilities>> {
    return n3Fetch(N3_CAPABILITIES_PATH, { method: 'GET' }, deps, parseN3Capabilities);
}
