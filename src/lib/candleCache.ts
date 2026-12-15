import type { OHLCV } from '@tp/types';
import { TF_MS, isTimeframeId } from '@tp/types';
import { usesBinanceFallback } from '@/lib/marketDataRouting';
import { CHART_CACHE_ENABLED } from '@/lib/chartSpeedFlags';
import { candleCacheHinted, setCandleCacheHint } from '@/lib/candleCacheHint';
export const CANDLE_CACHE_DB = 'tradingproof_chart_cache';
export const CANDLE_CACHE_STORE = 'series';
export const CANDLE_CACHE_META = 'meta';
export const CANDLE_CACHE_VERSION = 1;
export const CANDLE_CACHE_MAX_SERIES = 24;
export const CANDLE_CACHE_MAX_CANDLES = 1500;
export const CANDLE_CACHE_MAX_AGE_MS = 7 * 86400000;
export const CANDLE_CACHE_MAX_BEHIND = 120;
const SAVE_MIN_INTERVAL_MS = 5000;
export interface CandleCacheRecord {
    k: string;
    v: 1;
    at: number;
    t: ArrayLike<number>;
    o: ArrayLike<number>;
    h: ArrayLike<number>;
    l: ArrayLike<number>;
    c: ArrayLike<number>;
    vol: ArrayLike<number>;
    src: string;
    more: boolean;
    oldest: number | null;
}
export interface CachedSeries {
    candles: OHLCV[];
    savedAt: number;
    source: string;
    hasMore: boolean;
    oldestAvailable: number | null;
}
export const candleCacheKey = (symbol: string, timeframe: string): string => `${String(symbol).toLowerCase()}:${timeframe}`;
export function candleCacheEligible(symbol: string, timeframe: string): boolean {
    return CHART_CACHE_ENABLED && typeof symbol === 'string' && symbol.length > 0 &&
        isTimeframeId(timeframe) && usesBinanceFallback(symbol);
}
const DAY_MS = 86400000;
export const CANDLE_CACHE_GAP_EVERY = 100;
export function seriesFitsTimeframe(times: ArrayLike<number>, timeframe: string): boolean {
    const tfMs = (TF_MS as Record<string, number>)[timeframe];
    const n = times.length;
    if (!(tfMs > 0) || n < 2)
        return false;
    const monthly = timeframe === '1M';
    const maxGaps = Math.floor((n - 1) / CANDLE_CACHE_GAP_EVERY);
    let gaps = 0;
    for (let i = 1; i < n; i++) {
        const d = times[i] - times[i - 1];
        if (monthly) {
            if (!(d >= 28 * DAY_MS))
                return false;
            if (d > 31 * DAY_MS && ++gaps > maxGaps)
                return false;
        }
        else {
            if (!(d >= tfMs) || d % tfMs !== 0)
                return false;
            if (d > tfMs && ++gaps > maxGaps)
                return false;
        }
    }
    return true;
}
export function encodeSeries(symbol: string, timeframe: string, candles: readonly OHLCV[], meta: {
    source: string;
    hasMore: boolean;
    oldestAvailable?: number | null;
}, now: number): CandleCacheRecord | null {
    const from = Math.max(0, candles.length - CANDLE_CACHE_MAX_CANDLES);
    const n = candles.length - from;
    if (n < 2)
        return null;
    const t = new Float64Array(n), o = new Float64Array(n), h = new Float64Array(n);
    const l = new Float64Array(n), c = new Float64Array(n), vol = new Float64Array(n);
    for (let i = 0; i < n; i++) {
        const x = candles[from + i];
        if (!x || !Number.isFinite(x.time) || !Number.isFinite(x.open) || !Number.isFinite(x.high) ||
            !Number.isFinite(x.low) || !Number.isFinite(x.close) || (i > 0 && !(x.time > t[i - 1])))
            return null;
        t[i] = x.time;
        o[i] = x.open;
        h[i] = x.high;
        l[i] = x.low;
        c[i] = x.close;
        vol[i] = Number.isFinite(x.volume) ? x.volume : 0;
    }
    if (!seriesFitsTimeframe(t, timeframe))
        return null;
    return {
        k: candleCacheKey(symbol, timeframe), v: 1, at: now, t, o, h, l, c, vol,
        src: meta.source, more: meta.hasMore !== false,
        oldest: from > 0 ? null : (meta.oldestAvailable ?? null),
    };
}
const arrayLike = (x: unknown): x is ArrayLike<number> => !!x && typeof x === 'object' && typeof (x as {
    length?: unknown;
}).length === 'number';
export function decodeSeries(raw: unknown): CachedSeries | null {
    try {
        const r = raw as Partial<CandleCacheRecord> | null;
        if (!r || typeof r !== 'object' || r.v !== 1 || typeof r.at !== 'number' || !Number.isFinite(r.at))
            return null;
        const { t, o, h, l, c, vol } = r;
        if (!arrayLike(t) || !arrayLike(o) || !arrayLike(h) || !arrayLike(l) || !arrayLike(c) || !arrayLike(vol))
            return null;
        const n = t.length;
        if (n < 2 || n > CANDLE_CACHE_MAX_CANDLES || o.length !== n || h.length !== n || l.length !== n || c.length !== n || vol.length !== n)
            return null;
        const candles: OHLCV[] = new Array(n);
        for (let i = 0; i < n; i++) {
            const time = t[i], open = o[i], high = h[i], low = l[i], close = c[i], volume = vol[i];
            if (!Number.isFinite(time) || !Number.isFinite(open) || !Number.isFinite(high) || !Number.isFinite(low) ||
                !Number.isFinite(close) || !Number.isFinite(volume) || (i > 0 && !(time > t[i - 1])))
                return null;
            candles[i] = { time, open, high, low, close, volume };
        }
        return {
            candles, savedAt: r.at, source: typeof r.src === 'string' ? r.src : 'backend',
            hasMore: r.more !== false, oldestAvailable: typeof r.oldest === 'number' ? r.oldest : null,
        };
    }
    catch {
        return null;
    }
}
export function cachedSeriesPaintable(series: CachedSeries, timeframe: string, now: number): boolean {
    const tfMs = (TF_MS as Record<string, number>)[timeframe];
    const n = series.candles.length;
    if (!(tfMs > 0) || n < 2)
        return false;
    const age = now - series.savedAt;
    if (age < -60000 || age > CANDLE_CACHE_MAX_AGE_MS)
        return false;
    const behind = (now - series.candles[n - 1].time) / tfMs;
    return behind >= -1 && behind <= CANDLE_CACHE_MAX_BEHIND + 1;
}
export interface CandleCacheStore {
    get(key: string): Promise<unknown | null>;
    put(record: CandleCacheRecord): Promise<void>;
    keysOldestFirst(): Promise<string[]>;
    delete(key: string): Promise<void>;
    clear(): Promise<void>;
    getMeta(key: string): Promise<string | null>;
    setMeta(key: string, value: string | null): Promise<void>;
}
const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
export function openIdbCandleStore(factory: IDBFactory | undefined = typeof indexedDB !== 'undefined' ? indexedDB : undefined): CandleCacheStore | null {
    if (!factory)
        return null;
    let dbp: Promise<IDBDatabase> | null = null;
    const db = (): Promise<IDBDatabase> => {
        if (dbp)
            return dbp;
        dbp = new Promise<IDBDatabase>((resolve, reject) => {
            const open = factory.open(CANDLE_CACHE_DB, CANDLE_CACHE_VERSION);
            open.onupgradeneeded = () => {
                const d = open.result;
                if (!d.objectStoreNames.contains(CANDLE_CACHE_STORE))
                    d.createObjectStore(CANDLE_CACHE_STORE, { keyPath: 'k' }).createIndex('at', 'at');
                if (!d.objectStoreNames.contains(CANDLE_CACHE_META))
                    d.createObjectStore(CANDLE_CACHE_META, { keyPath: 'k' });
            };
            open.onsuccess = () => {
                const d = open.result;
                d.onversionchange = () => { try {
                    d.close();
                }
                catch { } dbp = null; };
                resolve(d);
            };
            open.onerror = () => reject(open.error);
            open.onblocked = () => reject(new Error('blocked'));
        });
        dbp.catch(() => { dbp = null; });
        return dbp;
    };
    const tx = async (stores: string[], mode: IDBTransactionMode) => (await db()).transaction(stores, mode);
    return {
        async get(key) { return (await req((await tx([CANDLE_CACHE_STORE], 'readonly')).objectStore(CANDLE_CACHE_STORE).get(key))) ?? null; },
        async put(record) { await req((await tx([CANDLE_CACHE_STORE], 'readwrite')).objectStore(CANDLE_CACHE_STORE).put(record)); },
        async keysOldestFirst() {
            const t = await tx([CANDLE_CACHE_STORE], 'readonly');
            return (await req(t.objectStore(CANDLE_CACHE_STORE).index('at').getAllKeys())) as string[];
        },
        async delete(key) { await req((await tx([CANDLE_CACHE_STORE], 'readwrite')).objectStore(CANDLE_CACHE_STORE).delete(key)); },
        async clear() {
            const t = await tx([CANDLE_CACHE_STORE, CANDLE_CACHE_META], 'readwrite');
            await Promise.all([req(t.objectStore(CANDLE_CACHE_STORE).clear()), req(t.objectStore(CANDLE_CACHE_META).clear())]);
        },
        async getMeta(key) {
            const row = (await req((await tx([CANDLE_CACHE_META], 'readonly')).objectStore(CANDLE_CACHE_META).get(key))) as {
                v?: unknown;
            } | undefined;
            return typeof row?.v === 'string' ? row.v : null;
        },
        async setMeta(key, value) {
            const s = (await tx([CANDLE_CACHE_META], 'readwrite')).objectStore(CANDLE_CACHE_META);
            if (value === null)
                await req(s.delete(key));
            else
                await req(s.put({ k: key, v: value }));
        },
    };
}
let _store: CandleCacheStore | null | undefined;
const store = (): CandleCacheStore | null => {
    if (_store === undefined) {
        try {
            _store = openIdbCandleStore();
        }
        catch {
            _store = null;
        }
    }
    return _store;
};
export function _setCandleCacheStoreForTests(next: CandleCacheStore | null | undefined): void {
    _store = next;
    _lastSaved.clear();
    _owner = undefined;
    _generation++;
}
interface BootCacheLike {
    key?: unknown;
    cacheDone?: unknown;
    cache?: unknown;
    cached?: unknown;
}
const bootCache = (): BootCacheLike | null => {
    try {
        const b = typeof window !== 'undefined' ? (window as unknown as {
            __tradingproofChartBoot?: BootCacheLike;
        }).__tradingproofChartBoot : null;
        return b && typeof b === 'object' ? b : null;
    }
    catch {
        return null;
    }
};
const _lastSaved = new Map<string, {
    at: number;
    lastTime: number;
    lastClose: number;
    n: number;
}>();
let _generation = 0;
export async function loadCachedSeries(symbol: string, timeframe: string, now = Date.now()): Promise<CachedSeries | null> {
    if (!candleCacheEligible(symbol, timeframe))
        return null;
    const key = candleCacheKey(symbol, timeframe);
    try {
        let raw: unknown = null;
        const boot = bootCache();
        if (boot && boot.key === key && boot.cached && typeof (boot.cached as Promise<unknown>).then === 'function') {
            raw = boot.cacheDone === true ? boot.cache : await (boot.cached as Promise<unknown>);
            boot.cached = null;
            boot.cache = null;
        }
        else {
            raw = (await store()?.get(key)) ?? null;
        }
        const series = decodeSeries(raw);
        if (!series)
            return null;
        if (!seriesFitsTimeframe(series.candles.map((c) => c.time), timeframe)) {
            _lastSaved.delete(key);
            try {
                await store()?.delete(key);
            }
            catch { }
            return null;
        }
        return cachedSeriesPaintable(series, timeframe, now) ? series : null;
    }
    catch {
        return null;
    }
}
export async function saveCachedSeries(symbol: string, timeframe: string, candles: readonly OHLCV[], meta: {
    source: string;
    hasMore: boolean;
    oldestAvailable?: number | null;
}, opts: {
    now?: number;
    force?: boolean;
} = {}): Promise<boolean> {
    if (!candleCacheEligible(symbol, timeframe) || candles.length < 2)
        return false;
    const s = store();
    if (!s)
        return false;
    const now = opts.now ?? Date.now();
    const key = candleCacheKey(symbol, timeframe);
    const last = candles[candles.length - 1];
    const prev = _lastSaved.get(key);
    if (prev && prev.lastTime === last.time && prev.lastClose === last.close && prev.n === candles.length)
        return false;
    if (prev && !opts.force && now - prev.at < SAVE_MIN_INTERVAL_MS && prev.lastTime === last.time)
        return false;
    const record = encodeSeries(symbol, timeframe, candles, meta, now);
    if (!record)
        return false;
    const generation = _generation;
    _lastSaved.set(key, { at: now, lastTime: last.time, lastClose: last.close, n: candles.length });
    try {
        await s.put(record);
        if (generation !== _generation) {
            await s.delete(key);
            return false;
        }
        setCandleCacheHint(true);
        const keys = await s.keysOldestFirst();
        for (let i = 0; i < keys.length - CANDLE_CACHE_MAX_SERIES; i++) {
            if (keys[i] !== key) {
                await s.delete(keys[i]);
                _lastSaved.delete(keys[i]);
            }
        }
        return true;
    }
    catch {
        _lastSaved.delete(key);
        return false;
    }
}
export async function purgeCandleCache(): Promise<void> {
    _generation++;
    _lastSaved.clear();
    try {
        const boot = bootCache();
        if (boot) {
            boot.cache = null;
            boot.cached = null;
        }
    }
    catch { }
    try {
        await store()?.clear();
        setCandleCacheHint(false);
    }
    catch { }
}
const OWNER_META = 'owner';
export function ownerMark(userId: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < userId.length; i++) {
        h ^= userId.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
}
let _owner: string | null | undefined;
export async function claimCandleCacheOwner(userId: string | null): Promise<void> {
    const s = store();
    if (!s)
        return;
    const mark = userId ? ownerMark(userId) : null;
    if (_owner === mark)
        return;
    const before = _owner;
    _owner = mark;
    try {
        const held = await s.getMeta(OWNER_META);
        if (mark === null) {
            if (held !== null || (before !== undefined && before !== null))
                await purgeCandleCache();
            return;
        }
        if (held !== null && held !== mark)
            await purgeCandleCache();
        if (_owner === mark) {
            await s.setMeta(OWNER_META, mark);
            setCandleCacheHint(true);
        }
    }
    catch { }
}
let _sessionWatched = false;
function dropLeftoverCandleCache(): void {
    if (!candleCacheHinted())
        return;
    setCandleCacheHint(false);
    try {
        if (typeof indexedDB !== 'undefined')
            indexedDB.deleteDatabase(CANDLE_CACHE_DB);
    }
    catch { }
}
export function watchCandleCacheSession(): boolean {
    if (_sessionWatched)
        return true;
    if (!CHART_CACHE_ENABLED) {
        dropLeftoverCandleCache();
        return true;
    }
    try {
        const clerk = typeof window !== 'undefined'
            ? (window as unknown as {
                Clerk?: {
                    addListener?: (cb: (e: {
                        user?: {
                            id?: unknown;
                        } | null;
                    } | null | undefined) => void) => void;
                    loaded?: boolean;
                    user?: {
                        id?: unknown;
                    } | null;
                };
            }).Clerk
            : null;
        if (typeof clerk?.addListener !== 'function')
            return false;
        clerk.addListener((e) => {
            if (!e || e.user === undefined)
                return;
            const id = e.user?.id;
            void claimCandleCacheOwner(typeof id === 'string' && id ? id : null);
        });
        _sessionWatched = true;
        const id = clerk.user?.id;
        if (typeof id === 'string' && id)
            void claimCandleCacheOwner(id);
        else if (clerk.loaded === true && clerk.user === null)
            void claimCandleCacheOwner(null);
    }
    catch {
    }
    return _sessionWatched;
}
export function _resetCandleCacheSessionForTests(): void {
    _sessionWatched = false;
    _owner = undefined;
}
