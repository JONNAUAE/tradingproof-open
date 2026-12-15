'use client';
import { useEffect, useRef } from 'react';
import { useUser } from '@clerk/nextjs';
import { useTranslations } from 'next-intl';
import { tfIntervalMsAt, parseDrawObjectsWire, parseDrawMetaWire, type DrawObjectWire, type DrawMetaWire } from '@tp/types';
import { INDICATOR_BY_ID, getCustomCodeStoredParams, mergeCodeParams } from '@tp/indicators';
import { useChartStore } from '@/stores/chartStore';
import { liveBarMarketAllowed, useN3Capability } from '@/stores/n3CapabilitiesStore';
import { getClerkToken } from '@/lib/layoutsClient';
import { n3Fetch, isGenericRateLimit, type N3ClientDeps } from '@/lib/n3Client';
import { onCustomIndicatorChange } from '@/lib/customIndicatorsBus';
import { codeSeriesFailureText, type CodeSeriesFailure } from '@/lib/codeIndicatorChart';
import { buildDrawObjectIndex, type DrawObjectIndex } from '@/lib/chartLayers/drawObjects';
import { invalidateChartLayers } from '@/lib/chartLayers/registry';
import { isCodeLiveEligible } from '@/lib/indicatorOutputStyle';
import { hasOrderFlow, isBrokerSecondsTimeframe } from '@tp/types';
export type CodeSeriesValues = Record<string, (number | null)[]>;
export interface CodeSeriesCandle {
    time: number;
    volume?: number;
}
export type CodeSeriesProvider = (fullId: string, candles: ReadonlyArray<CodeSeriesCandle>, params?: Readonly<Record<string, unknown>> | null) => CodeSeriesValues | null;
export interface CodeSeriesContext {
    symbol: string;
    timeframe: string;
}
export interface CodeSeriesPayload {
    time: number[];
    outputs: CodeSeriesValues;
    objects?: DrawObjectWire[];
    drawMeta?: DrawMetaWire;
}
export interface CodeSeriesRequest {
    id: string;
    symbol: string;
    timeframe: string;
    bars: number;
    params?: Record<string, number | boolean | string>;
}
export type { CodeSeriesFailure } from '@/lib/codeIndicatorChart';
export type CodeSeriesFetchResult = {
    ok: true;
    data: CodeSeriesPayload;
} | {
    ok: false;
    retryAfterMs: number | null;
    failure?: CodeSeriesFailure;
    quiet?: true;
};
export type CodeSeriesFetcher = (req: CodeSeriesRequest) => Promise<CodeSeriesFetchResult>;
export interface CodeLiveMark {
    time: number;
    partial: true;
    asOf: number;
    orderflow: boolean;
}
export type CodeLivePayload = {
    series: CodeSeriesPayload;
    live: CodeLiveMark;
} | {
    series: null;
    live: null;
    reason: string;
};
export type CodeLiveFetchResult = {
    ok: true;
    data: CodeLivePayload;
} | {
    ok: false;
    retryAfterMs: number | null;
    stop?: boolean;
    backoff?: boolean;
    paused?: boolean;
};
export type CodeLiveStatus = 'live' | 'paused' | null;
export type CodeLiveFetcher = (req: CodeSeriesRequest) => Promise<CodeLiveFetchResult>;
export const CODE_SERIES_PREFIX = 'custom:';
export const CODE_SERIES_BARS = 1500;
export const CODE_SERIES_MAX_CARRY = 2;
export const CODE_SERIES_MAX_ENTRIES = 32;
export const CODE_SERIES_RETRY_MS = 30000;
export const CODE_SERIES_CLOSE_DEBOUNCE_MS = 1500;
export const CODE_SERIES_IDLE_MS = 10 * 60000;
export const CODE_LIVE_POLL_MS = 3000;
export const CODE_LIVE_RETRY_MS = 15000;
export const CODE_LIVE_RETRY_MAX_MS = 120000;
export const CODE_LIVE_MAX_AGE_MS = 30000;
export const CODE_LIVE_IDLE_MS = 60000;
export const CODE_LIVE_MAX_PER_POLL = 4;
export const CODE_LIVE_IDLE_RETRY_MS = 30000;
export const CODE_LIVE_PAUSE_MAX_MS = 15 * 60000;
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const OUTPUT_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/;
const MAX_OUTPUTS = 16;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export function parseCodeSeriesPayload(body: unknown): CodeSeriesPayload | null {
    if (!isObj(body) || !Array.isArray(body.time) || !isObj(body.outputs))
        return null;
    const time: number[] = [];
    let prev = -Infinity;
    for (const t of body.time) {
        if (typeof t !== 'number' || !Number.isFinite(t) || t <= prev)
            return null;
        time.push(t);
        prev = t;
    }
    const names = Object.keys(body.outputs);
    if (names.length === 0 || names.length > MAX_OUTPUTS)
        return null;
    const outputs: CodeSeriesValues = Object.create(null);
    for (const name of names) {
        if (!OUTPUT_NAME_RE.test(name) || name === '__proto__')
            return null;
        const raw = (body.outputs as Record<string, unknown>)[name];
        if (!Array.isArray(raw) || raw.length !== time.length)
            return null;
        const vals: (number | null)[] = new Array(raw.length);
        for (let i = 0; i < raw.length; i++) {
            const v = raw[i];
            if (v === null)
                vals[i] = null;
            else if (typeof v === 'number' && Number.isFinite(v))
                vals[i] = v;
            else
                return null;
        }
        outputs[name] = vals;
    }
    const payload: CodeSeriesPayload = { time, outputs };
    if (Object.prototype.hasOwnProperty.call(body, 'objects') && body.objects !== undefined) {
        const r = parseDrawObjectsWire(body.objects, { times: new Set(time) });
        payload.objects = r.ok ? r.objects : [];
    }
    if (isObj(body.meta) && body.meta.draw !== undefined) {
        const m = parseDrawMetaWire(body.meta.draw);
        if (m)
            payload.drawMeta = m;
    }
    return payload;
}
export function parseCodeLivePayload(body: unknown): CodeLivePayload | null {
    if (!isObj(body))
        return null;
    if (body.live === null) {
        return { series: null, live: null, reason: typeof body.reason === 'string' ? body.reason.slice(0, 32) : 'unknown' };
    }
    const l = body.live;
    if (!isObj(l) || l.partial !== true || typeof l.time !== 'number' || !Number.isFinite(l.time))
        return null;
    const series = parseCodeSeriesPayload(body);
    if (!series || series.time.length === 0 || series.time[series.time.length - 1] !== l.time)
        return null;
    return {
        series,
        live: {
            time: l.time,
            partial: true,
            asOf: typeof l.asOf === 'number' && Number.isFinite(l.asOf) ? l.asOf : 0,
            orderflow: l.orderflow === true,
        },
    };
}
export function overlayLivePoint(values: CodeSeriesValues, candles: ReadonlyArray<CodeSeriesCandle>, live: {
    time: number;
    values: Readonly<Record<string, number | null>>;
}, maxCarry: number = CODE_SERIES_MAX_CARRY): void {
    let idx = -1;
    for (let i = candles.length - 1; i >= 0 && i >= candles.length - 1 - maxCarry; i--) {
        if (candles[i]?.time === live.time) {
            idx = i;
            break;
        }
    }
    if (idx < 0)
        return;
    for (const name of Object.keys(values)) {
        if (!Object.prototype.hasOwnProperty.call(live.values, name))
            continue;
        const v = live.values[name];
        for (let i = idx; i < candles.length; i++)
            values[name][i] = v;
    }
}
export function codeSeriesUuid(fullId: string): string | null {
    if (typeof fullId !== 'string')
        return null;
    const raw = fullId.startsWith(CODE_SERIES_PREFIX) ? fullId.slice(CODE_SERIES_PREFIX.length) : fullId;
    return UUID_RE.test(raw) ? raw.toLowerCase() : null;
}
export function normalizeCodeParams(params: Readonly<Record<string, unknown>> | null | undefined): Record<string, number | boolean | string> | undefined {
    if (!params || typeof params !== 'object')
        return undefined;
    const out: Record<string, number | boolean | string> = {};
    for (const k of Object.keys(params).sort()) {
        if (!OUTPUT_NAME_RE.test(k))
            continue;
        const v = params[k];
        if (typeof v === 'number' && Number.isFinite(v))
            out[k] = v;
        else if (typeof v === 'boolean')
            out[k] = v;
        else if (typeof v === 'string' && v.length <= 1024)
            out[k] = v;
    }
    return Object.keys(out).length > 0 ? out : undefined;
}
export function codeSeriesKey(uuid: string, ctx: CodeSeriesContext, params: Record<string, number | boolean | string> | undefined): string {
    return `${uuid}|${ctx.symbol.toLowerCase()}|${ctx.timeframe}|${params ? JSON.stringify(params) : ''}`;
}
export interface AlignedSource {
    times: readonly number[];
    outputs: CodeSeriesValues;
    index: ReadonlyMap<number, number>;
}
export function alignCodeSeries(src: AlignedSource, candles: ReadonlyArray<CodeSeriesCandle>, maxCarry: number = CODE_SERIES_MAX_CARRY): CodeSeriesValues {
    const n = Array.isArray(candles) ? candles.length : 0;
    const names = Object.keys(src.outputs);
    const out: CodeSeriesValues = Object.create(null);
    for (const name of names)
        out[name] = new Array<number | null>(n).fill(null);
    if (n === 0 || src.times.length === 0)
        return out;
    for (let i = 0; i < n; i++) {
        const idx = src.index.get(candles[i]?.time);
        if (idx === undefined)
            continue;
        for (const name of names)
            out[name][i] = src.outputs[name][idx];
    }
    const lastIdx = src.times.length - 1;
    const lastTime = src.times[lastIdx];
    let tail = 0;
    for (let i = n - 1; i >= 0 && candles[i]?.time > lastTime; i--)
        tail++;
    if (tail > 0 && tail <= maxCarry) {
        for (let i = n - tail; i < n; i++) {
            for (const name of names)
                out[name][i] = src.outputs[name][lastIdx];
        }
    }
    return out;
}
export function dropUnclosedPoints(payload: CodeSeriesPayload, timeframe: string, fetchedAt: number): CodeSeriesPayload {
    let keep = payload.time.length;
    while (keep > 0) {
        const t = payload.time[keep - 1];
        const dur = tfIntervalMsAt(timeframe, t);
        if (dur > 0 && t + dur > fetchedAt)
            keep--;
        else
            break;
    }
    if (keep === payload.time.length)
        return payload;
    const outputs: CodeSeriesValues = Object.create(null);
    for (const name of Object.keys(payload.outputs))
        outputs[name] = payload.outputs[name].slice(0, keep);
    const out: CodeSeriesPayload = { time: payload.time.slice(0, keep), outputs };
    if (payload.objects) {
        const last = keep > 0 ? payload.time[keep - 1] : -Infinity;
        out.objects = payload.objects.filter((o) => o.born <= last && o.upd <= last && o.t <= last
            && ((o.k !== 'line' && o.k !== 'box') || o.t2 === undefined || o.t2 <= last));
    }
    if (payload.drawMeta)
        out.drawMeta = payload.drawMeta;
    return out;
}
interface Entry {
    key: string;
    fullId: string;
    req: CodeSeriesRequest;
    ctx: CodeSeriesContext;
    status: 'loading' | 'ready' | 'error';
    src: AlignedSource | null;
    fingerprint: Map<number, number>;
    version: number;
    retryAt: number | null;
    inflight: boolean;
    lastUsedAt: number;
    memo: {
        sig: string;
        values: CodeSeriesValues;
    } | null;
    notified: boolean;
    objects: DrawObjectIndex | null;
    drawMeta: DrawMetaWire | null;
    live: LiveState | null;
    liveInflight: boolean;
    liveRetryAt: number;
    liveStopped: boolean;
    liveVersion: number;
    liveRunAt: number;
    liveFails: number;
    livePaused: boolean;
}
interface LiveState {
    time: number;
    values: Record<string, number | null>;
    objects: DrawObjectIndex | null;
    drawMeta: DrawMetaWire | null;
    receivedAt: number;
    orderflow: boolean;
}
export interface CodeSeriesCacheDeps {
    fetcher: CodeSeriesFetcher;
    now?: () => number;
    schedule?: (fn: () => void) => void;
    onUpdate?: (fullId: string) => void;
    onError?: (fullId: string, failure: CodeSeriesFailure) => void;
    getPrimaryCandles?: () => ReadonlyArray<CodeSeriesCandle>;
    storedParams?: (fullId: string) => Readonly<Record<string, unknown>> | undefined;
    maxEntries?: number;
    retryMs?: number;
    bars?: number;
    liveFetcher?: CodeLiveFetcher;
    liveEligible?: (fullId: string) => boolean;
    isActive?: (fullId: string) => boolean;
    liveMarket?: (symbol: string, timeframe: string) => boolean;
    liveMaxPerPoll?: number;
    onLiveUpdate?: (fullId: string) => void;
}
export interface CodeSeriesCache {
    get: CodeSeriesProvider;
    getObjects: (fullId: string, params?: Readonly<Record<string, unknown>> | null) => DrawObjectIndex | null;
    getDrawMeta: (fullId: string, params?: Readonly<Record<string, unknown>> | null) => DrawMetaWire | null;
    isLive: (fullId: string, params?: Readonly<Record<string, unknown>> | null) => boolean;
    liveStatus: (fullId: string, params?: Readonly<Record<string, unknown>> | null) => CodeLiveStatus;
    pollLive: () => void;
    setEnabled: (enabled: boolean) => void;
    isEnabled: () => boolean;
    setContext: (ctx: CodeSeriesContext | null) => void;
    onBarClose: () => void;
    invalidate: (fullId: string) => number;
    clear: () => void;
    size: () => number;
}
const FINGERPRINT_POINTS = 64;
const FINGERPRINT_CHECKS = 5;
function buildFingerprint(candles: ReadonlyArray<CodeSeriesCandle> | undefined): Map<number, number> {
    const fp = new Map<number, number>();
    if (!Array.isArray(candles))
        return fp;
    const last = candles.length - 1;
    const from = Math.max(0, last - FINGERPRINT_POINTS);
    for (let i = from; i < last; i++) {
        const c = candles[i];
        if (c && typeof c.time === 'number' && typeof c.volume === 'number' && Number.isFinite(c.volume)) {
            fp.set(c.time, c.volume);
        }
    }
    return fp;
}
function sameMarket(entry: Entry, candles: ReadonlyArray<CodeSeriesCandle>): boolean {
    if (entry.fingerprint.size === 0)
        return true;
    let checked = 0;
    for (let i = candles.length - 2; i >= 0 && checked < FINGERPRINT_CHECKS; i--) {
        const c = candles[i];
        if (!c || typeof c.volume !== 'number' || !Number.isFinite(c.volume))
            continue;
        const ref = entry.fingerprint.get(c.time);
        if (ref === undefined)
            continue;
        if (ref === 0 && c.volume === 0)
            continue;
        checked++;
        const tol = Math.max(1e-9, Math.abs(ref) * 1e-6);
        if (Math.abs(ref - c.volume) > tol)
            return false;
    }
    return true;
}
function liveBackoffMs(fails: number): number {
    return Math.min(CODE_LIVE_RETRY_MAX_MS, CODE_LIVE_RETRY_MS * 2 ** Math.min(16, Math.max(0, fails - 1)));
}
export function createCodeSeriesCache(deps: CodeSeriesCacheDeps): CodeSeriesCache {
    const now = deps.now ?? (() => Date.now());
    const schedule = deps.schedule ?? ((fn: () => void) => { setTimeout(fn, 0); });
    const maxEntries = deps.maxEntries ?? CODE_SERIES_MAX_ENTRIES;
    const retryMs = deps.retryMs ?? CODE_SERIES_RETRY_MS;
    const bars = deps.bars ?? CODE_SERIES_BARS;
    const entries = new Map<string, Entry>();
    let enabled = false;
    let ctx: CodeSeriesContext | null = null;
    let epoch = 0;
    const touch = (e: Entry) => {
        e.lastUsedAt = now();
        entries.delete(e.key);
        entries.set(e.key, e);
    };
    const evict = () => {
        while (entries.size > maxEntries) {
            const oldest = entries.keys().next().value;
            if (oldest === undefined)
                break;
            entries.delete(oldest);
        }
    };
    const run = (e: Entry) => {
        if (e.inflight || !enabled)
            return;
        e.inflight = true;
        const myEpoch = epoch;
        const key = e.key;
        schedule(() => {
            void (async () => {
                let res: CodeSeriesFetchResult;
                try {
                    res = await deps.fetcher(e.req);
                }
                catch {
                    res = { ok: false, retryAfterMs: retryMs, failure: { code: null, error: null, reason: 'exception' } };
                }
                const cur = entries.get(key);
                e.inflight = false;
                if (myEpoch !== epoch || cur !== e || !enabled)
                    return;
                if (!res.ok) {
                    e.status = e.src ? 'ready' : 'error';
                    e.retryAt = res.retryAfterMs === null ? Infinity : now() + res.retryAfterMs;
                    if (!e.notified && res.quiet !== true) {
                        e.notified = true;
                        const failure: CodeSeriesFailure = res.failure ?? { code: null, error: null, reason: 'exception' };
                        try {
                            deps.onError?.(e.fullId, failure);
                        }
                        catch { }
                    }
                    return;
                }
                e.notified = false;
                const closed = dropUnclosedPoints(res.data, e.ctx.timeframe, now());
                const index = new Map<number, number>();
                closed.time.forEach((t, i) => index.set(t, i));
                e.src = { times: closed.time, outputs: closed.outputs, index };
                e.objects = closed.objects && closed.objects.length > 0 ? buildDrawObjectIndex(closed.objects) : null;
                e.drawMeta = closed.drawMeta ?? null;
                if (e.live && closed.time.length > 0 && e.live.time <= closed.time[closed.time.length - 1]) {
                    e.live = null;
                    e.liveVersion++;
                }
                e.status = 'ready';
                e.retryAt = null;
                e.version++;
                e.memo = null;
                try {
                    deps.onUpdate?.(e.fullId);
                }
                catch { }
            })();
        });
    };
    let liveSeq = 0;
    const liveActive = (e: Entry): boolean => {
        const l = e.live;
        if (!l || !e.src || now() - l.receivedAt > CODE_LIVE_MAX_AGE_MS)
            return false;
        const t = e.src.times;
        return t.length === 0 || l.time > t[t.length - 1];
    };
    const liveStatusOf = (e: Entry | null): CodeLiveStatus => {
        if (!e || e.liveStopped)
            return null;
        if (e.livePaused)
            return 'paused';
        return liveActive(e) && e.live!.orderflow === true ? 'live' : null;
    };
    const notifyLive = (e: Entry) => {
        try {
            deps.onLiveUpdate?.(e.fullId);
        }
        catch { }
    };
    const runLive = (e: Entry) => {
        const fetcher = deps.liveFetcher;
        if (!fetcher || e.liveInflight || !enabled)
            return;
        e.liveInflight = true;
        e.liveRunAt = ++liveSeq;
        const myEpoch = epoch;
        const key = e.key;
        void (async () => {
            let res: CodeLiveFetchResult;
            try {
                res = await fetcher(e.req);
            }
            catch {
                res = { ok: false, retryAfterMs: null, backoff: true };
            }
            e.liveInflight = false;
            if (myEpoch !== epoch || entries.get(key) !== e || !enabled)
                return;
            if (!res.ok) {
                if (res.stop) {
                    e.liveStopped = true;
                    const had = !!e.live || e.livePaused;
                    e.livePaused = false;
                    if (e.live) {
                        e.live = null;
                        e.liveVersion++;
                        e.memo = null;
                    }
                    if (had)
                        notifyLive(e);
                    return;
                }
                if (res.backoff) {
                    e.liveFails++;
                    e.liveRetryAt = now() + liveBackoffMs(e.liveFails);
                }
                else if (res.paused) {
                    e.liveRetryAt = now() + Math.max(res.retryAfterMs ?? CODE_LIVE_RETRY_MS, e.liveFails > 0 ? liveBackoffMs(e.liveFails) : 0);
                }
                else {
                    e.liveRetryAt = now() + (res.retryAfterMs ?? CODE_LIVE_RETRY_MS);
                }
                if (res.paused && !e.livePaused) {
                    e.livePaused = true;
                    e.memo = null;
                    notifyLive(e);
                }
                return;
            }
            e.liveFails = 0;
            const d = res.data;
            if (d.live === null && 'reason' in d && d.reason === 'no_orderflow') {
                e.liveStopped = true;
                if (e.live) {
                    e.live = null;
                    e.liveVersion++;
                    e.memo = null;
                    notifyLive(e);
                }
                return;
            }
            if (d.live === null || !d.series) {
                e.liveRetryAt = now() + ('reason' in d && d.reason === 'no_live_candle' ? CODE_LIVE_IDLE_RETRY_MS : CODE_LIVE_RETRY_MS);
                return;
            }
            const lastClosed = e.src && e.src.times.length > 0 ? e.src.times[e.src.times.length - 1] : -Infinity;
            if (d.live.time <= lastClosed)
                return;
            const lastIdx = d.series.time.length - 1;
            const values: Record<string, number | null> = Object.create(null);
            for (const name of Object.keys(d.series.outputs))
                values[name] = d.series.outputs[name][lastIdx] ?? null;
            e.live = {
                time: d.live.time,
                values,
                objects: d.series.objects && d.series.objects.length > 0 ? buildDrawObjectIndex(d.series.objects) : null,
                drawMeta: d.series.drawMeta ?? null,
                receivedAt: now(),
                orderflow: d.live.orderflow,
            };
            e.livePaused = false;
            e.liveVersion++;
            e.memo = null;
            notifyLive(e);
        })();
    };
    const get: CodeSeriesProvider = (fullId, candles, params) => {
        if (!enabled || !ctx)
            return null;
        const uuid = codeSeriesUuid(fullId);
        if (!uuid)
            return null;
        const p = normalizeCodeParams(params ?? undefined);
        const key = codeSeriesKey(uuid, ctx, p);
        let e = entries.get(key);
        if (!e) {
            e = {
                key,
                fullId: fullId.startsWith(CODE_SERIES_PREFIX) ? fullId : `${CODE_SERIES_PREFIX}${fullId}`,
                req: { id: uuid, symbol: ctx.symbol.toLowerCase(), timeframe: ctx.timeframe, bars, ...(p ? { params: p } : {}) },
                ctx: { symbol: ctx.symbol.toLowerCase(), timeframe: ctx.timeframe },
                status: 'loading',
                src: null,
                fingerprint: buildFingerprint(deps.getPrimaryCandles?.()),
                version: 0,
                retryAt: null,
                inflight: false,
                lastUsedAt: now(),
                memo: null,
                notified: false,
                objects: null,
                drawMeta: null,
                live: null,
                liveInflight: false,
                liveRetryAt: 0,
                liveStopped: false,
                liveVersion: 0,
                liveRunAt: 0,
                liveFails: 0,
                livePaused: false,
            };
            entries.set(key, e);
            evict();
            run(e);
            return null;
        }
        touch(e);
        if (e.status === 'error' && e.retryAt !== null && now() >= e.retryAt) {
            e.status = 'loading';
            run(e);
        }
        if (!e.src || !Array.isArray(candles) || candles.length === 0)
            return null;
        if (!sameMarket(e, candles))
            return null;
        const n = candles.length;
        const live = liveActive(e) ? e.live : null;
        const sig = `${e.version}|${n}|${candles[0]?.time}|${candles[n - 1]?.time}|${live ? e.liveVersion : -1}`;
        if (e.memo && e.memo.sig === sig)
            return e.memo.values;
        const values = alignCodeSeries(e.src, candles);
        if (live)
            overlayLivePoint(values, candles, live);
        e.memo = { sig, values };
        return values;
    };
    interface KeyMemo {
        fullId: string;
        ctx: CodeSeriesContext;
        stored: Readonly<Record<string, unknown>> | undefined;
        key: string | null;
    }
    const keyByParams = new WeakMap<object, KeyMemo>();
    const keyById = new Map<string, KeyMemo>();
    const keyFor = (fullId: string, params: Readonly<Record<string, unknown>> | null | undefined): string | null => {
        if (!ctx)
            return null;
        const stored = deps.storedParams ? deps.storedParams(fullId) : undefined;
        const byRef = params !== null && typeof params === 'object';
        const m = byRef ? keyByParams.get(params) : keyById.get(fullId);
        if (m && m.fullId === fullId && m.ctx === ctx && m.stored === stored)
            return m.key;
        const uuid = codeSeriesUuid(fullId);
        const effective = deps.storedParams ? mergeCodeParams(stored, params) : params;
        const key = uuid ? codeSeriesKey(uuid, ctx, normalizeCodeParams(effective ?? undefined)) : null;
        const memo: KeyMemo = { fullId, ctx, stored, key };
        if (byRef)
            keyByParams.set(params, memo);
        else {
            if (keyById.size > maxEntries * 4)
                keyById.clear();
            keyById.set(fullId, memo);
        }
        return key;
    };
    const readyEntry = (fullId: string, params: Readonly<Record<string, unknown>> | null | undefined): Entry | null => {
        if (!enabled || !ctx)
            return null;
        const key = keyFor(fullId, params);
        if (!key)
            return null;
        const e = entries.get(key);
        return e && e.src ? e : null;
    };
    return {
        get,
        getObjects: (fullId, params) => {
            const e = readyEntry(fullId, params);
            if (!e)
                return null;
            return liveActive(e) ? e.live!.objects : e.objects;
        },
        getDrawMeta: (fullId, params) => {
            const e = readyEntry(fullId, params);
            if (!e)
                return null;
            return liveActive(e) ? e.live!.drawMeta : e.drawMeta;
        },
        isLive: (fullId, params) => liveStatusOf(readyEntry(fullId, params)) === 'live',
        liveStatus: (fullId, params) => liveStatusOf(readyEntry(fullId, params)),
        pollLive() {
            if (!enabled || !ctx || !deps.liveFetcher)
                return;
            if (!(deps.liveMarket?.(ctx.symbol, ctx.timeframe) ?? true))
                return;
            const t = now();
            const due: Entry[] = [];
            for (const e of Array.from(entries.values())) {
                if (e.ctx.symbol !== ctx.symbol || e.ctx.timeframe !== ctx.timeframe)
                    continue;
                if (!e.src || e.liveStopped || e.liveInflight || t < e.liveRetryAt)
                    continue;
                if (!(deps.liveEligible?.(e.fullId) ?? false))
                    continue;
                const active = deps.isActive ? deps.isActive(e.fullId) : t - e.lastUsedAt <= CODE_LIVE_IDLE_MS;
                if (!active)
                    continue;
                due.push(e);
            }
            due.sort((a, b) => a.liveRunAt - b.liveRunAt);
            const max = Math.max(1, Math.floor(deps.liveMaxPerPoll ?? CODE_LIVE_MAX_PER_POLL));
            for (const e of due.slice(0, max))
                runLive(e);
        },
        setEnabled(v) {
            if (enabled === v)
                return;
            enabled = v;
            if (!v) {
                epoch++;
                entries.clear();
            }
        },
        isEnabled: () => enabled,
        setContext(next) {
            const same = !!ctx && !!next
                && ctx.symbol.toLowerCase() === next.symbol.toLowerCase()
                && ctx.timeframe === next.timeframe;
            if (same)
                return;
            ctx = next ? { symbol: next.symbol.toLowerCase(), timeframe: next.timeframe } : null;
        },
        onBarClose() {
            if (!enabled || !ctx)
                return;
            const t = now();
            for (const e of Array.from(entries.values())) {
                if (e.ctx.symbol !== ctx.symbol || e.ctx.timeframe !== ctx.timeframe)
                    continue;
                if (t - e.lastUsedAt > CODE_SERIES_IDLE_MS) {
                    entries.delete(e.key);
                    continue;
                }
                e.fingerprint = buildFingerprint(deps.getPrimaryCandles?.());
                e.retryAt = null;
                run(e);
            }
        },
        invalidate(fullId) {
            const uuid = codeSeriesUuid(fullId);
            if (!uuid)
                return 0;
            let removed = 0;
            for (const e of Array.from(entries.values())) {
                if (e.req.id === uuid) {
                    entries.delete(e.key);
                    removed++;
                }
            }
            return removed;
        },
        clear() {
            epoch++;
            entries.clear();
        },
        size: () => entries.size,
    };
}
export const CODE_SERIES_PATH = (uuid: string) => `/api/custom_indicators/${uuid}/series`;
export function genericRetryMs(retryAfterMs: number | null | undefined, fallbackMs: number): number {
    if (typeof retryAfterMs !== 'number' || !Number.isFinite(retryAfterMs) || retryAfterMs <= 0)
        return fallbackMs;
    return Math.min(Math.max(retryAfterMs, 1000), 5 * 60000);
}
export function createCodeSeriesFetcher(deps: N3ClientDeps): CodeSeriesFetcher {
    return async (req) => {
        const res = await n3Fetch(CODE_SERIES_PATH(req.id), {
            method: 'POST',
            body: {
                symbol: req.symbol,
                timeframe: req.timeframe,
                bars: req.bars,
                ...(req.params ? { params: req.params } : {}),
            },
        }, deps, parseCodeSeriesPayload);
        if (res.ok)
            return { ok: true, data: res.data };
        if (isGenericRateLimit(res)) {
            return { ok: false, retryAfterMs: genericRetryMs(res.retryAfterMs, CODE_SERIES_RETRY_MS), quiet: true };
        }
        const code = res.error?.code;
        const failure: CodeSeriesFailure = {
            code: code ?? (res.status === 422 && !res.error ? 'no_candles' : null),
            error: res.error ?? null,
            reason: res.reason,
        };
        if (code === 'custom_indicator_missing' || code === 'feature_disabled' || code === 'sandbox_error'
            || code === 'custom_indicator_invalid' || res.reason === 'off' || res.reason === 'unauthorized') {
            return { ok: false, retryAfterMs: null, failure };
        }
        if (code === 'rate_limited') {
            const sec = Number(res.error?.details?.retryAfterSec);
            return { ok: false, retryAfterMs: Number.isFinite(sec) && sec > 0 ? Math.min(sec, 3600) * 1000 : CODE_SERIES_RETRY_MS, failure };
        }
        return { ok: false, retryAfterMs: CODE_SERIES_RETRY_MS, failure };
    };
}
export const CODE_LIVE_PATH = (uuid: string) => `/api/custom_indicators/${uuid}/series/live`;
export function createCodeLiveFetcher(deps: N3ClientDeps): CodeLiveFetcher {
    return async (req) => {
        const res = await n3Fetch(CODE_LIVE_PATH(req.id), {
            method: 'POST',
            body: {
                symbol: req.symbol,
                timeframe: req.timeframe,
                bars: req.bars,
                ...(req.params ? { params: req.params } : {}),
            },
        }, deps, parseCodeLivePayload);
        if (res.ok)
            return { ok: true, data: res.data };
        if (isGenericRateLimit(res)) {
            return { ok: false, retryAfterMs: genericRetryMs(res.retryAfterMs, CODE_LIVE_RETRY_MS) };
        }
        const code = res.error?.code;
        if (code === 'rate_limited') {
            const sec = Number(res.error?.details?.retryAfterSec);
            if (res.error?.details?.reason === 'live_timeout') {
                return { ok: false, retryAfterMs: Number.isFinite(sec) && sec > 0 ? Math.min(sec * 1000, CODE_LIVE_PAUSE_MAX_MS) : CODE_LIVE_RETRY_MS, paused: true };
            }
            return { ok: false, retryAfterMs: Number.isFinite(sec) && sec > 0 ? Math.min(sec, 60) * 1000 : CODE_LIVE_RETRY_MS };
        }
        const sandboxCode = res.error?.details?.sandboxCode;
        if (code === 'custom_indicator_missing' || code === 'feature_disabled' || code === 'custom_indicator_invalid'
            || code === 'tier_required' || (code === 'sandbox_error' && sandboxCode !== 'E_TIMEOUT') || res.reason === 'off') {
            return { ok: false, retryAfterMs: null, stop: true };
        }
        if (code === 'sandbox_error' && sandboxCode === 'E_TIMEOUT')
            return { ok: false, retryAfterMs: null, backoff: true, paused: true };
        return { ok: false, retryAfterMs: null, backoff: true };
    };
}
let fetcherImpl: CodeSeriesFetcher = async () => ({ ok: false, retryAfterMs: null });
let liveFetcherImpl: CodeLiveFetcher = async () => ({ ok: false, retryAfterMs: null, stop: true });
let codeLiveVersion = 0;
const codeLiveListeners = new Set<() => void>();
function bumpCodeLive(): void {
    codeLiveVersion++;
    for (const cb of Array.from(codeLiveListeners)) {
        try {
            cb();
        }
        catch { }
    }
}
export function getCodeLiveVersion(): number {
    return codeLiveVersion;
}
export function onCodeLiveChange(cb: () => void): () => void {
    codeLiveListeners.add(cb);
    return () => { codeLiveListeners.delete(cb); };
}
function isActiveInChart(fullId: string): boolean {
    const st = useChartStore.getState();
    const active = Array.isArray(st.activeIndicators) ? st.activeIndicators : [];
    return active.some((a) => a?.id === fullId && a.visible !== false);
}
function resetActiveIfUsing(fullId: string): void {
    const st = useChartStore.getState();
    const active = Array.isArray(st.activeIndicators) ? st.activeIndicators : [];
    if (!active.some((a) => a?.id === fullId))
        return;
    useChartStore.setState({ activeIndicators: [...active] });
}
type CodeSeriesErrorListener = (fullId: string, failure: CodeSeriesFailure) => void;
const errorListeners = new Set<CodeSeriesErrorListener>();
function notifyErrorIfUsing(fullId: string, failure: CodeSeriesFailure): void {
    const st = useChartStore.getState();
    const active = Array.isArray(st.activeIndicators) ? st.activeIndicators : [];
    if (!active.some((a) => a?.id === fullId))
        return;
    for (const l of Array.from(errorListeners)) {
        try {
            l(fullId, failure);
        }
        catch { }
    }
}
export function onCodeSeriesError(listener: CodeSeriesErrorListener): () => void {
    errorListeners.add(listener);
    return () => { errorListeners.delete(listener); };
}
const browserCache = createCodeSeriesCache({
    fetcher: (req) => fetcherImpl(req),
    onUpdate: (fullId) => {
        resetActiveIfUsing(fullId);
        invalidateChartLayers();
    },
    onError: notifyErrorIfUsing,
    getPrimaryCandles: () => {
        const c = useChartStore.getState().candles;
        return Array.isArray(c) ? c : [];
    },
    storedParams: getCustomCodeStoredParams,
    liveFetcher: (req) => liveFetcherImpl(req),
    liveEligible: isCodeLiveEligible,
    isActive: isActiveInChart,
    liveMarket: (symbol, timeframe) => hasOrderFlow(String(symbol ?? '').replace('/', '').toLowerCase()) && liveBarMarketAllowed(symbol, timeframe),
    onLiveUpdate: () => {
        invalidateChartLayers();
        bumpCodeLive();
    },
});
export const getCodeSeries: CodeSeriesProvider = (fullId, candles, params) => browserCache.get(fullId, candles, params);
export const getCodeObjects = (fullId: string, params?: Readonly<Record<string, unknown>> | null): DrawObjectIndex | null => browserCache.getObjects(fullId, params);
export const isCodeLive = (fullId: string, params?: Readonly<Record<string, unknown>> | null): boolean => browserCache.isLive(fullId, params);
export const getCodeLiveStatus = (fullId: string, params?: Readonly<Record<string, unknown>> | null): CodeLiveStatus => browserCache.liveStatus(fullId, params);
export const getCodeDrawMeta = (fullId: string, params?: Readonly<Record<string, unknown>> | null): DrawMetaWire | null => browserCache.getDrawMeta(fullId, params);
export function invalidateCodeSeries(id: string): void {
    const uuid = codeSeriesUuid(id);
    if (!uuid)
        return;
    if (browserCache.invalidate(uuid) === 0)
        return;
    const st = useChartStore.getState();
    const active = Array.isArray(st.activeIndicators) ? st.activeIndicators : [];
    const using = active.some((a) => typeof a?.id === 'string' && a.id.startsWith(CODE_SERIES_PREFIX) && codeSeriesUuid(a.id) === uuid);
    if (!using)
        return;
    useChartStore.setState({ activeIndicators: [...active] });
}
export function _codeSeriesCacheForTests(): CodeSeriesCache {
    return browserCache;
}
export function _setCodeSeriesFetcherForTests(f: CodeSeriesFetcher): void {
    fetcherImpl = f;
}
export function _setCodeLiveFetcherForTests(f: CodeLiveFetcher): void {
    liveFetcherImpl = f;
}
export interface CodeLivePollerDoc {
    readonly visibilityState: string;
    addEventListener(type: 'visibilitychange', cb: () => void): void;
    removeEventListener(type: 'visibilitychange', cb: () => void): void;
}
export interface CodeLivePollerOpts {
    intervalMs?: number;
    doc?: CodeLivePollerDoc | null;
    now?: () => number;
    setInterval?: (fn: () => void, ms: number) => unknown;
    clearInterval?: (id: unknown) => void;
}
const CODE_LIVE_POLL_SLACK_MS = 250;
export function startCodeLivePoller(poll: () => void, opts: CodeLivePollerOpts = {}): () => void {
    const intervalMs = opts.intervalMs ?? CODE_LIVE_POLL_MS;
    const doc = opts.doc !== undefined ? opts.doc : (typeof document === 'undefined' ? null : document);
    const now = opts.now ?? (() => Date.now());
    const setI = opts.setInterval ?? ((fn: () => void, ms: number) => setInterval(fn, ms));
    const clearI = opts.clearInterval ?? ((id: unknown) => clearInterval(id as ReturnType<typeof setInterval>));
    const visible = () => !doc || doc.visibilityState === 'visible';
    let lastAt = -Infinity;
    let timer: unknown = null;
    const due = () => now() - lastAt >= intervalMs - CODE_LIVE_POLL_SLACK_MS;
    const run = () => { lastAt = now(); poll(); };
    const tick = () => { if (visible() && due())
        run(); };
    const start = () => { if (timer === null)
        timer = setI(tick, intervalMs); };
    const stop = () => { if (timer !== null) {
        clearI(timer);
        timer = null;
    } };
    const onVis = () => {
        stop();
        if (!visible())
            return;
        if (due())
            run();
        start();
    };
    if (visible())
        start();
    doc?.addEventListener('visibilitychange', onVis);
    return () => {
        stop();
        doc?.removeEventListener('visibilitychange', onVis);
    };
}
export function codeSeriesContext(symbol: string, timeframe: string): CodeSeriesContext | null {
    return isBrokerSecondsTimeframe(timeframe) ? null : { symbol, timeframe };
}
const lastCandleTime = (s: {
    candles: ReadonlyArray<{
        time: number;
    }>;
}): number | null => {
    const c = s.candles;
    return Array.isArray(c) && c.length > 0 ? (c[c.length - 1]?.time ?? null) : null;
};
export function watchCodeSeriesBarClose(onClose: () => void, debounceMs: number = CODE_SERIES_CLOSE_DEBOUNCE_MS): () => void {
    let closeTimer: ReturnType<typeof setTimeout> | null = null;
    const st = useChartStore.getState();
    let prevCtx = `${st.symbol}|${st.timeframe}`;
    let prevLast = lastCandleTime(st);
    const off = useChartStore.subscribe(lastCandleTime, (last) => {
        const s = useChartStore.getState();
        const cur = `${s.symbol}|${s.timeframe}`;
        const changed = cur === prevCtx && prevLast !== null && last !== null && last !== prevLast;
        prevCtx = cur;
        prevLast = last;
        if (!changed)
            return;
        if (closeTimer)
            clearTimeout(closeTimer);
        closeTimer = setTimeout(() => { closeTimer = null; onClose(); }, debounceMs);
    });
    return () => {
        off();
        if (closeTimer) {
            clearTimeout(closeTimer);
            closeTimer = null;
        }
    };
}
export function useCodeIndicatorSeries(): CodeSeriesProvider {
    const sandbox = useN3Capability('sandbox');
    const liveBar = useN3Capability('liveBar');
    const { isLoaded, isSignedIn, user } = useUser();
    const userRef = useRef<typeof user>(user);
    userRef.current = user;
    const t = useTranslations('common');
    const tRef = useRef(t);
    tRef.current = t;
    useEffect(() => {
        fetcherImpl = createCodeSeriesFetcher({ getToken: () => getClerkToken(userRef.current) });
        liveFetcherImpl = createCodeLiveFetcher({ getToken: () => getClerkToken(userRef.current) });
    }, []);
    const on = sandbox && isLoaded === true && isSignedIn === true;
    const livePoll = on && liveBar;
    useEffect(() => {
        if (!livePoll)
            return;
        const stop = startCodeLivePoller(() => {
            browserCache.pollLive();
            bumpCodeLive();
        });
        return () => {
            stop();
            bumpCodeLive();
        };
    }, [livePoll]);
    useEffect(() => {
        browserCache.setEnabled(on);
        if (!on)
            return;
        const st = useChartStore.getState();
        browserCache.setContext(codeSeriesContext(st.symbol, st.timeframe));
        {
            const act = Array.isArray(st.activeIndicators) ? st.activeIndicators : [];
            if (act.some((a) => typeof a?.id === 'string' && codeSeriesUuid(a.id) !== null && a.id.startsWith(CODE_SERIES_PREFIX))) {
                useChartStore.setState({ activeIndicators: [...act] });
            }
        }
        const offCtx = useChartStore.subscribe((s) => `${s.symbol}|${s.timeframe}`, () => {
            const s = useChartStore.getState();
            browserCache.setContext(codeSeriesContext(s.symbol, s.timeframe));
        });
        const offClose = watchCodeSeriesBarClose(() => browserCache.onBarClose());
        const offBus = onCustomIndicatorChange((ev) => {
            const id = ev?.row?.id;
            if (typeof id === 'string')
                invalidateCodeSeries(id);
        });
        const offErr = onCodeSeriesError((fullId, failure) => {
            const name = INDICATOR_BY_ID[fullId]?.name ?? fullId;
            useChartStore.getState().showHotkeyToast(codeSeriesFailureText(tRef.current, name, failure));
        });
        return () => {
            offCtx();
            offClose();
            offBus();
            offErr();
        };
    }, [on]);
    return getCodeSeries;
}
export default useCodeIndicatorSeries;
