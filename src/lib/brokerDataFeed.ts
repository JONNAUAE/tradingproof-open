import { isBrokerSecondsTimeframe, type BrokerPriceTick, type OHLCV } from '@tp/types';
import { BACKEND_URL } from '@/lib/api';
import { getClerkToken } from '@/lib/layoutsClient';
import { brokerDataFor, brokerPriceBasis, connectionCoversSeries, useBrokerDataStore, type BrokerDataSource, type BrokerDataState, } from '@/stores/brokerDataStore';
import { noteBrokerSessions } from '@/lib/brokerSessions';
import { EMPTY_BROKER_LIVE, foldTick, foldTickAligned, mergeOfficialCandles, reconcileOfficialTail, seedLive, seedLiveAligned, type BrokerLiveState, type PriceBasis, } from '@/lib/brokerLiveCandle';
import { noteTdDayGrid } from '@/lib/seriesDayGrid';
export function brokerSourceKey(source: BrokerDataSource | null | undefined): string {
    return source ? `${source.ownerId}:${source.connectionId}` : '';
}
export function selectBrokerIdentity(s: Pick<BrokerDataState, 'status' | 'connectionId' | 'ownerId'>): string {
    return s.status === 'ready' && s.connectionId && s.ownerId ? `${s.ownerId}:${s.connectionId}` : '';
}
export function markBrokerDegraded(source: BrokerDataSource): void {
    const s = useBrokerDataStore.getState();
    if (s.connectionId === source.connectionId && s.ownerId === source.ownerId)
        s.setDegraded(true);
}
const priceBasisBySource = new Map<string, PriceBasis>();
function notePriceBasis(source: BrokerDataSource, basis: PriceBasis): void {
    const key = brokerSourceKey(source);
    priceBasisBySource.set(key, basis);
    if (priceBasisBySource.size === 1)
        return;
    const s = useBrokerDataStore.getState();
    const current = s.connectionId && s.ownerId ? `${s.ownerId}:${s.connectionId}` : null;
    for (const k of [...priceBasisBySource.keys()])
        if (k !== key && k !== current)
            priceBasisBySource.delete(k);
}
export function brokerSourcePriceBasis(source: BrokerDataSource | null | undefined): PriceBasis {
    if (!source)
        return 'mid';
    const said = priceBasisBySource.get(brokerSourceKey(source));
    if (said)
        return said;
    const s = useBrokerDataStore.getState();
    return s.connectionId === source.connectionId && s.ownerId === source.ownerId ? brokerPriceBasis(s.broker) : 'mid';
}
export type BrokerFeedTimer = (fn: () => void, ms: number) => () => void;
const realTimer: BrokerFeedTimer = (fn, ms) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
};
let startTimer: BrokerFeedTimer = realTimer;
let nowMs: () => number = () => Date.now();
export const BROKER_DEGRADE_MIN_FAILURES = 3;
export const BROKER_DEGRADE_SILENCE_MS = 60000;
export const BROKER_FIRST_LOAD_MIN_FAILURES = 2;
export const BROKER_FIRST_LOAD_PATIENCE_MS = 5000;
export const BROKER_FIRST_LOAD_RETRY_MS = 1500;
export const BROKER_FIRST_LOAD_SAME_ATTEMPT_MS = 1000;
export const BROKER_FIRST_LOAD_STREAK_MS = 30000;
export const BROKER_HOLD_RETRY_DELAYS_MS: readonly number[] = [5000, 10000, 20000, 30000];
let holdRetryDelays: readonly number[] = BROKER_HOLD_RETRY_DELAYS_MS;
let firstLoadSameAttemptMs = BROKER_FIRST_LOAD_SAME_ATTEMPT_MS;
const holdRetryDelayAt = (step: number): number => holdRetryDelays[Math.min(Math.max(Math.floor(step), 0), holdRetryDelays.length - 1)];
export const BROKER_HOLD_TICK_FRESH_MS = 10000;
interface SourceHealth {
    key: string;
    failures: number;
    firstLoads: Map<string, {
        n: number;
        at: number;
    }>;
    lastAliveAt: number;
    lastTickAt: number;
    streakStartedAt: number;
    lastCountedAt: number;
    last: {
        symbol: string;
        timeframe: string;
    } | null;
    cancelRetry: (() => void) | null;
    retries: number;
}
let health: SourceHealth | null = null;
function healthOf(source: BrokerDataSource): SourceHealth {
    const key = brokerSourceKey(source);
    if (health?.key !== key) {
        health?.cancelRetry?.();
        health = {
            key, failures: 0, firstLoads: new Map(), lastAliveAt: -Infinity, lastTickAt: -Infinity,
            streakStartedAt: -Infinity, lastCountedAt: -Infinity,
            last: null, cancelRetry: null, retries: 0,
        };
    }
    return health;
}
function sourceIsReady(source: BrokerDataSource): boolean {
    const s = useBrokerDataStore.getState();
    return s.status === 'ready' && s.connectionId === source.connectionId && s.ownerId === source.ownerId;
}
const healthSeries = (symbol: string, timeframe: string): string => `${String(symbol).toUpperCase()}|${timeframe}`;
function noteBrokerAlive(source: BrokerDataSource, kind: 'read' | 'tick', series?: string): void {
    const s = useBrokerDataStore.getState();
    if (s.connectionId !== source.connectionId || s.ownerId !== source.ownerId)
        return;
    const h = healthOf(source);
    const now = nowMs();
    h.lastAliveAt = now;
    if (kind === 'tick') {
        h.lastTickAt = now;
        return;
    }
    endFailureStreak(h);
    h.last = null;
    if (series)
        h.firstLoads.delete(series);
    h.cancelRetry?.();
    h.cancelRetry = null;
}
function endFailureStreak(h: SourceHealth): void {
    h.failures = 0;
    h.retries = 0;
    h.streakStartedAt = -Infinity;
    h.lastCountedAt = -Infinity;
}
export function brokerFailureDegrades(input: {
    firstLoad: boolean;
    failures: number;
    silenceMs: number;
    tookMs: number;
}): boolean {
    if (input.firstLoad) {
        return input.failures >= BROKER_FIRST_LOAD_MIN_FAILURES || input.tookMs >= BROKER_FIRST_LOAD_PATIENCE_MS;
    }
    return input.failures >= BROKER_DEGRADE_MIN_FAILURES && input.silenceMs >= BROKER_DEGRADE_SILENCE_MS;
}
export function brokerFailureOverlaps(startedAt: number, lastCountedAt: number): boolean {
    return startedAt < lastCountedAt;
}
export function brokerStreakSilenceMs(now: number, lastAliveAt: number, streakStartedAt: number): number {
    return now - Math.max(lastAliveAt, streakStartedAt);
}
function noteBrokerReadFailure(source: BrokerDataSource, symbol: string, timeframe: string, ctx: {
    firstLoad: boolean;
    startedAt: number;
}): boolean {
    if (!sourceIsReady(source))
        return false;
    const h = healthOf(source);
    const now = nowMs();
    if (h.failures === 0 || !brokerFailureOverlaps(ctx.startedAt, h.lastCountedAt)) {
        h.failures += 1;
        if (h.failures === 1)
            h.streakStartedAt = now;
        h.lastCountedAt = now;
    }
    h.last = { symbol: String(symbol).toUpperCase(), timeframe };
    const series = healthSeries(symbol, timeframe);
    let firstLoads = 0;
    if (ctx.firstLoad) {
        const prev = h.firstLoads.get(series);
        const streak = prev && now - prev.at <= BROKER_FIRST_LOAD_STREAK_MS ? prev : null;
        if (streak && (brokerFailureOverlaps(ctx.startedAt, streak.at) || ctx.startedAt - streak.at < firstLoadSameAttemptMs)) {
            firstLoads = streak.n;
        }
        else {
            firstLoads = (streak ? streak.n : 0) + 1;
            h.firstLoads.set(series, { n: firstLoads, at: now });
        }
    }
    const degrade = brokerFailureDegrades({
        firstLoad: ctx.firstLoad,
        failures: ctx.firstLoad ? firstLoads : h.failures,
        silenceMs: brokerStreakSilenceMs(now, h.lastAliveAt, h.streakStartedAt),
        tookMs: now - ctx.startedAt,
    });
    if (degrade) {
        h.cancelRetry?.();
        h.cancelRetry = null;
        endFailureStreak(h);
        h.firstLoads.clear();
        return true;
    }
    if (!ctx.firstLoad)
        scheduleHoldRetry(source, h);
    return false;
}
function scheduleHoldRetry(source: BrokerDataSource, h: SourceHealth): void {
    if (h.cancelRetry)
        return;
    const delay = holdRetryDelayAt(h.retries);
    h.cancelRetry = startTimer(() => {
        h.cancelRetry = null;
        if (health !== h || h.failures === 0 || !h.last || !sourceIsReady(source))
            return;
        const { symbol, timeframe } = h.last;
        if (brokerSeriesUnserved(source, symbol, timeframe)) {
            endFailureStreak(h);
            return;
        }
        if (pageHidden() || nowMs() - h.lastTickAt < BROKER_HOLD_TICK_FRESH_MS) {
            scheduleHoldRetry(source, h);
            return;
        }
        h.retries += 1;
        void fetchBrokerCandles(source, symbol, timeframe, { limit: 2, quiet: true }).then(() => {
            if (health === h && h.failures > 0 && sourceIsReady(source))
                scheduleHoldRetry(source, h);
        });
    }, delay);
}
export function brokerSeriesHeld(source: BrokerDataSource | null | undefined, symbol: string, timeframe: string): boolean {
    if (!source)
        return false;
    const now = brokerSeriesSource(symbol, timeframe);
    return !!now && now.connectionId === source.connectionId && now.ownerId === source.ownerId;
}
export function brokerHoldRetryMs(source: BrokerDataSource | null | undefined, firstLoad = false): number {
    if (firstLoad)
        return BROKER_FIRST_LOAD_RETRY_MS;
    const failures = source && health?.key === brokerSourceKey(source) ? health.failures : 1;
    return holdRetryDelayAt(Math.max(failures, 1) - 1);
}
export function brokerHeldQueryRetryMs(source: BrokerDataSource | null | undefined, attempt: number): number {
    return Math.max(brokerHoldRetryMs(source), holdRetryDelayAt(Number.isFinite(attempt) ? attempt : 0));
}
const unserved = new Set<string>();
const unservedListeners = new Set<() => void>();
let unservedVersion = 0;
let unservedStoreUnsub: (() => void) | null = null;
const seriesId = (source: BrokerDataSource, symbol: string, timeframe: string): string => `${brokerSourceKey(source)}|${String(symbol).toUpperCase()}|${timeframe}`;
function notifyUnserved(): void {
    unservedVersion += 1;
    for (const l of [...unservedListeners]) {
        try {
            l();
        }
        catch (e) {
            console.error('[TradingProof] broker unserved listener error:', e);
        }
    }
}
function pruneUnserved(): void {
    const s = useBrokerDataStore.getState();
    const keep = s.status !== 'off' && s.connectionId && s.ownerId ? `${s.ownerId}:${s.connectionId}|` : null;
    let changed = false;
    for (const id of [...unserved]) {
        if (keep && id.startsWith(keep))
            continue;
        unserved.delete(id);
        changed = true;
    }
    if (unserved.size === 0) {
        unservedStoreUnsub?.();
        unservedStoreUnsub = null;
    }
    if (changed)
        notifyUnserved();
}
export function brokerSeriesUnserved(source: BrokerDataSource | null | undefined, symbol: string, timeframe: string): boolean {
    return !!source && unserved.size > 0 && unserved.has(seriesId(source, symbol, timeframe));
}
export function markBrokerSeriesUnserved(source: BrokerDataSource, symbol: string, timeframe: string): void {
    const s = useBrokerDataStore.getState();
    if (s.status === 'off' || s.connectionId !== source.connectionId || s.ownerId !== source.ownerId)
        return;
    const id = seriesId(source, symbol, timeframe);
    if (unserved.has(id))
        return;
    unserved.add(id);
    if (!unservedStoreUnsub)
        unservedStoreUnsub = useBrokerDataStore.subscribe(pruneUnserved);
    notifyUnserved();
}
export function subscribeBrokerUnserved(cb: () => void): () => void {
    unservedListeners.add(cb);
    return () => { unservedListeners.delete(cb); };
}
export function brokerUnservedVersion(): number {
    return unservedVersion;
}
export function brokerSeriesSource(symbol: string | null | undefined, timeframe: string | null | undefined): BrokerDataSource | null {
    const source = brokerDataFor(symbol, timeframe);
    return source && brokerSeriesUnserved(source, symbol ?? '', timeframe ?? '') ? null : source;
}
export function accountSeriesUnserved(symbol: string | null | undefined, timeframe: string | null | undefined): boolean {
    if (unserved.size === 0)
        return false;
    const s = useBrokerDataStore.getState();
    if (!s.connectionId || !s.ownerId)
        return false;
    return unserved.has(seriesId({ connectionId: s.connectionId, ownerId: s.ownerId }, symbol ?? '', timeframe ?? ''));
}
export interface BrokerCandlesPage {
    candles: OHLCV[];
    live: OHLCV | null;
    liveEndsAt: number | null;
    hasMore: boolean;
    price?: Exclude<PriceBasis, 'mid'>;
}
export interface BrokerCandlesOptions {
    before?: number;
    limit?: number;
    timeoutMs?: number;
    quiet?: boolean;
    firstLoad?: boolean;
    getToken?: () => Promise<string | null>;
}
export const BROKER_CANDLES_TIMEOUT_MS = 8000;
export const BROKER_METAAPI_CANDLES_TIMEOUT_MS = 12000;
export function brokerCandlesTimeoutMs(broker: string | null | undefined): number {
    return broker === 'metaapi' ? BROKER_METAAPI_CANDLES_TIMEOUT_MS : BROKER_CANDLES_TIMEOUT_MS;
}
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function asCandle(raw: unknown): OHLCV | null {
    const c = raw as Partial<OHLCV> | null;
    if (!c || !isNum(c.time) || !isNum(c.open) || !isNum(c.high) || !isNum(c.low) || !isNum(c.close))
        return null;
    return { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: isNum(c.volume) ? c.volume : 0 };
}
export function brokerRejectedSeries(httpStatus: number): boolean {
    return httpStatus === 400;
}
const CONNECTION_REJECTED_CODES: ReadonlySet<string> = new Set([
    'auth_failed', 'api_not_enabled', 'token_expired', 'revoked', 'forbidden', 'not_found',
]);
export function brokerConnectionRejected(code: unknown): boolean {
    return typeof code === 'string' && CONNECTION_REJECTED_CODES.has(code);
}
export const BROKER_ACCOUNT_WAKING_CODE = 'account_waking';
export function brokerAccountWaking(code: unknown): boolean {
    return code === BROKER_ACCOUNT_WAKING_CODE;
}
function noteBrokerWaking(source: BrokerDataSource, waking: boolean): void {
    const s = useBrokerDataStore.getState();
    if (s.connectionId === source.connectionId && s.ownerId === source.ownerId)
        s.setWaking(waking);
}
export const BROKER_ACCOUNT_SYNCHRONIZING_CODE = 'account_synchronizing';
export function brokerAccountSynchronizing(code: unknown): boolean {
    return code === BROKER_ACCOUNT_SYNCHRONIZING_CODE;
}
function noteBrokerSynchronizing(source: BrokerDataSource, synchronizing: boolean): void {
    const s = useBrokerDataStore.getState();
    if (s.connectionId === source.connectionId && s.ownerId === source.ownerId)
        s.setSynchronizing(synchronizing);
}
async function errorOf(res: Response): Promise<{
    code: string | null;
    detail: string | null;
}> {
    try {
        const body = (await res.json()) as {
            error?: unknown;
            detail?: unknown;
        } | null;
        return {
            code: typeof body?.error === 'string' ? body.error : null,
            detail: typeof body?.detail === 'string' ? body.detail : null,
        };
    }
    catch {
        return { code: null, detail: null };
    }
}
let lastFailed: {
    connectionId: string;
    symbol: string;
    timeframe: string;
} | null = null;
export async function fetchBrokerCandles(source: BrokerDataSource, symbol: string, timeframe: string, opts: BrokerCandlesOptions = {}): Promise<BrokerCandlesPage | null> {
    if (brokerSeriesUnserved(source, symbol, timeframe))
        return null;
    const before = isNum(opts.before) ? opts.before : null;
    let seriesOnly = false;
    let rejected = false;
    let waking = false;
    let synchronizing = false;
    let answered = false;
    const startedAt = nowMs();
    try {
        const token = await (opts.getToken ?? (() => getClerkToken(null)))();
        if (!token)
            throw new Error('sin sesión');
        const url = `${BACKEND_URL}/api/broker/${encodeURIComponent(source.connectionId)}/candles` +
            `?symbol=${encodeURIComponent(String(symbol).toUpperCase())}&tf=${encodeURIComponent(timeframe)}` +
            (isNum(opts.limit) ? `&limit=${opts.limit}` : '') +
            (before !== null ? `&before=${before}` : '');
        const stored = useBrokerDataStore.getState();
        const broker = stored.connectionId === source.connectionId ? stored.broker : null;
        const res = await fetch(url, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(opts.timeoutMs ?? brokerCandlesTimeoutMs(broker)),
        });
        answered = true;
        if (!res.ok) {
            seriesOnly = brokerRejectedSeries(res.status);
            const { code, detail } = seriesOnly ? { code: null, detail: null } : await errorOf(res);
            rejected = brokerConnectionRejected(code);
            waking = brokerAccountWaking(code);
            synchronizing = brokerAccountSynchronizing(code) || brokerAccountSynchronizing(detail);
            throw new Error(`HTTP ${res.status}${code ? ` ${code}` : ''}`);
        }
        const data = await res.json();
        if (!data || !Array.isArray(data.candles))
            throw new Error('respuesta inválida');
        const candles: OHLCV[] = [];
        for (const raw of data.candles) {
            const c = asCandle(raw);
            if (c)
                candles.push(c);
        }
        candles.sort((a, b) => a.time - b.time);
        let live = before === null ? asCandle(data.live) : null;
        if (live && candles.length > 0 && live.time <= candles[candles.length - 1].time)
            live = null;
        if (candles.length === 0 && !live && before === null && !isBrokerSecondsTimeframe(timeframe)) {
            seriesOnly = true;
            throw new Error('sin velas');
        }
        const price: PriceBasis | null = data.price === 'bid' ? 'bid' : data.price === 'mid' ? 'mid' : null;
        if (price)
            notePriceBasis(source, price);
        noteTdDayGrid(symbol, { dayGrid: data.tdDayGrid, candles });
        if (before === null && data.sessions !== undefined)
            noteBrokerSessions(source, symbol, data.sessions, nowMs());
        noteBrokerAlive(source, 'read', healthSeries(symbol, timeframe));
        return {
            candles,
            live,
            liveEndsAt: live && isNum(data.liveEndsAt) && data.liveEndsAt > live.time ? data.liveEndsAt : null,
            hasMore: typeof data.hasMore === 'boolean' ? data.hasMore : isNum(opts.limit) && candles.length >= opts.limit,
            ...(price === 'bid' ? { price } : {}),
        };
    }
    catch (err) {
        if (seriesOnly) {
            noteBrokerAlive(source, 'read', healthSeries(symbol, timeframe));
            if (before !== null)
                return { candles: [], live: null, liveEndsAt: null, hasMore: false };
            console.info('[TradingProof] La cuenta no sirve esta serie, sigue con la fuente de siempre:', String(symbol).toUpperCase(), timeframe, (err as Error)?.message);
            markBrokerSeriesUnserved(source, symbol, timeframe);
            return null;
        }
        const failed = { connectionId: source.connectionId, symbol: String(symbol).toUpperCase(), timeframe };
        if (waking || synchronizing) {
            noteBrokerWaking(source, waking);
            noteBrokerSynchronizing(source, synchronizing);
            if (!opts.quiet || sourceIsReady(source)) {
                if (!opts.quiet) {
                    console.info(waking
                        ? '[TradingProof] La cuenta se está despertando; mientras tanto se sigue con la fuente de siempre.'
                        : '[TradingProof] La cuenta todavía se sincroniza; mientras tanto se sigue con la fuente de siempre.');
                }
                lastFailed = failed;
                markBrokerDegraded(source);
            }
            return null;
        }
        noteBrokerWaking(source, false);
        if (answered)
            noteBrokerSynchronizing(source, false);
        if (rejected) {
            if (!opts.quiet || sourceIsReady(source)) {
                if (!opts.quiet)
                    console.warn('[TradingProof] Datos de la cuenta no disponibles, se sigue con la fuente de siempre:', (err as Error)?.message);
                lastFailed = failed;
                markBrokerDegraded(source);
            }
            connectionRejected(source);
            return null;
        }
        const degrade = noteBrokerReadFailure(source, symbol, timeframe, { firstLoad: opts.firstLoad === true, startedAt });
        if (degrade) {
            console.warn('[TradingProof] Datos de la cuenta no disponibles, se sigue con la fuente de siempre:', (err as Error)?.message);
            lastFailed = failed;
            markBrokerDegraded(source);
        }
        else if (!opts.quiet && sourceIsReady(source)) {
            console.info('[TradingProof] Una lectura de la cuenta falló; se conserva lo cargado y se reintenta:', (err as Error)?.message);
        }
        return null;
    }
}
let connectionResync: (() => Promise<boolean> | boolean) | null = null;
export function onBrokerConnectionRejected(resync: (() => Promise<boolean> | boolean) | null): void {
    connectionResync = resync;
}
function connectionRejected(source: BrokerDataSource): void {
    authHalted.add(source.connectionId);
    evalRecovery();
    const resync = connectionResync;
    if (!resync)
        return;
    void Promise.resolve()
        .then(() => resync())
        .then((read) => {
        const s = useBrokerDataStore.getState();
        if (read !== true || s.connectionId !== source.connectionId || s.ownerId !== source.ownerId)
            return;
        authHalted.delete(source.connectionId);
        evalRecovery();
    })
        .catch(() => { });
}
export interface BrokerFeedSocket {
    connected: boolean;
    emit(event: string, payload?: unknown): unknown;
    on(event: string, cb: (...args: any[]) => void): unknown;
    off(event: string, cb?: (...args: any[]) => void): unknown;
}
export type BrokerFeedTick = BrokerPriceTick & {
    basis?: PriceBasis;
};
export type BrokerTickListener = (tick: BrokerFeedTick) => void;
export const BROKER_IDENTIFY_NUDGE_MS = 3000;
export const BROKER_STREAM_RETRY_DELAYS_MS: readonly number[] = [2000, 5000, 15000];
export const BROKER_STREAM_CALM_MS = 120000;
interface ConnEntry {
    source: BrokerDataSource;
    listeners: Map<string, Set<BrokerTickListener>>;
    sent: string | null;
    halted: boolean;
    retries: number;
    lastDeniedAt: number;
    cancelRetry: (() => void) | null;
    reidentified: boolean;
    onTick: (tick: BrokerPriceTick) => void;
}
let socket: BrokerFeedSocket | null = null;
let identified = false;
let reidentify: (() => void) | null = null;
const conns = new Map<string, ConnEntry>();
let syncQueued = false;
const authHalted = new Set<string>();
let cancelNudge: (() => void) | null = null;
let nudged = false;
const tickEvent = (connectionId: string): string => `broker:tick:${connectionId}`;
function emit(event: string, payload: unknown): void {
    try {
        socket?.emit(event, payload);
    }
    catch (e) {
        console.warn('[TradingProof WS] broker emit falló:', (e as Error)?.message);
    }
}
function dropEntry(entry: ConnEntry): void {
    entry.cancelRetry?.();
    entry.cancelRetry = null;
    try {
        socket?.off(tickEvent(entry.source.connectionId), entry.onTick);
    }
    catch { }
    if (conns.get(entry.source.connectionId) === entry)
        conns.delete(entry.source.connectionId);
}
function syncEntry(entry: ConnEntry): void {
    const symbols = [...entry.listeners.keys()].sort();
    const want = symbols.length > 0 && !entry.halted ? symbols.join(',') : null;
    const ready = !!socket && socket.connected && identified && (entry.cancelRetry === null || want === null);
    if (ready && want !== entry.sent) {
        const connectionId = entry.source.connectionId;
        if (entry.sent !== null)
            emit('broker:unsubscribe', { connectionId });
        if (want !== null)
            emit('broker:subscribe', { connectionId, symbols });
        entry.sent = want;
    }
    if (symbols.length === 0)
        dropEntry(entry);
}
function syncAll(): void {
    for (const entry of [...conns.values()])
        syncEntry(entry);
    nudgeIdentify();
}
function clearNudge(): void {
    cancelNudge?.();
    cancelNudge = null;
}
function nudgeIdentify(): void {
    if (identified || nudged || cancelNudge || !reidentify || !socket?.connected)
        return;
    if (![...conns.values()].some((e) => e.listeners.size > 0 && !e.halted))
        return;
    cancelNudge = startTimer(() => {
        cancelNudge = null;
        if (identified || nudged || !reidentify || !socket?.connected)
            return;
        nudged = true;
        try {
            reidentify();
        }
        catch { }
    }, BROKER_IDENTIFY_NUDGE_MS);
}
function scheduleSync(): void {
    if (syncQueued)
        return;
    syncQueued = true;
    queueMicrotask(() => {
        syncQueued = false;
        syncAll();
    });
}
function forgetSubscriptions(): void {
    for (const entry of conns.values())
        entry.sent = null;
}
function halt(entry: ConnEntry): void {
    entry.halted = true;
    entry.cancelRetry?.();
    entry.cancelRetry = null;
    markBrokerDegraded(entry.source);
}
function handleDenied(entry: ConnEntry, error: string): void {
    entry.sent = null;
    if (error === 'unauthenticated' || error === 'forbidden') {
        if (!entry.reidentified && reidentify) {
            entry.reidentified = true;
            identified = false;
            forgetSubscriptions();
            try {
                reidentify();
            }
            catch { }
            return;
        }
        halt(entry);
        return;
    }
    if (error === 'stream_unavailable' || error === 'unavailable') {
        const now = nowMs();
        if (now - entry.lastDeniedAt > BROKER_STREAM_CALM_MS)
            entry.retries = 0;
        entry.lastDeniedAt = now;
        if (entry.retries >= BROKER_STREAM_RETRY_DELAYS_MS.length) {
            halt(entry);
            return;
        }
        const delay = BROKER_STREAM_RETRY_DELAYS_MS[entry.retries++];
        entry.cancelRetry?.();
        entry.cancelRetry = startTimer(() => {
            entry.cancelRetry = null;
            if (conns.get(entry.source.connectionId) === entry)
                syncEntry(entry);
        }, delay);
        return;
    }
    if (error === BROKER_ACCOUNT_WAKING_CODE)
        noteBrokerWaking(entry.source, true);
    halt(entry);
    if (error === 'auth_failed')
        connectionRejected(entry.source);
}
function onDenied(payload: {
    error?: unknown;
    connectionId?: unknown;
} | null | undefined): void {
    const error = typeof payload?.error === 'string' ? payload.error : '';
    const id = typeof payload?.connectionId === 'string' ? payload.connectionId : null;
    if (id) {
        const entry = conns.get(id);
        if (entry)
            handleDenied(entry, error);
        return;
    }
    for (const entry of [...conns.values()])
        if (entry.sent !== null)
            handleDenied(entry, error);
}
function onIdentified(): void {
    identified = true;
    clearNudge();
    forgetSubscriptions();
    syncAll();
}
function onDisconnect(): void {
    identified = false;
    nudged = false;
    clearNudge();
    forgetSubscriptions();
}
export function attachBrokerSocket(sock: BrokerFeedSocket, opts: {
    reidentify?: () => void;
} = {}): void {
    if (socket === sock) {
        reidentify = opts.reidentify ?? null;
        return;
    }
    if (socket)
        detachBrokerSocket(socket);
    socket = sock;
    identified = false;
    nudged = false;
    reidentify = opts.reidentify ?? null;
    sock.on('identify:ok', onIdentified);
    sock.on('disconnect', onDisconnect);
    sock.on('broker:denied', onDenied);
    for (const entry of conns.values()) {
        entry.sent = null;
        sock.on(tickEvent(entry.source.connectionId), entry.onTick);
    }
}
export function detachBrokerSocket(sock: BrokerFeedSocket): void {
    if (socket !== sock)
        return;
    try {
        sock.off('identify:ok', onIdentified);
        sock.off('disconnect', onDisconnect);
        sock.off('broker:denied', onDenied);
        for (const entry of conns.values())
            sock.off(tickEvent(entry.source.connectionId), entry.onTick);
    }
    catch { }
    forgetSubscriptions();
    clearNudge();
    nudged = false;
    socket = null;
    identified = false;
    reidentify = null;
}
export function subscribeBrokerTicks(source: BrokerDataSource, symbol: string, listener: BrokerTickListener): () => void {
    const sym = String(symbol).toUpperCase();
    const id = source.connectionId;
    let entry = conns.get(id);
    if (!entry) {
        const created: ConnEntry = {
            source: { connectionId: id, ownerId: source.ownerId },
            listeners: new Map(),
            sent: null,
            halted: false,
            retries: 0,
            lastDeniedAt: -Infinity,
            cancelRetry: null,
            reidentified: false,
            onTick: (tick) => {
                if (!tick || typeof tick.symbol !== 'string')
                    return;
                created.retries = 0;
                created.reidentified = false;
                noteBrokerAlive(created.source, 'tick');
                const set = created.listeners.get(tick.symbol.toUpperCase());
                if (!set)
                    return;
                const basis = brokerSourcePriceBasis(created.source);
                const out: BrokerFeedTick = basis === 'mid' ? tick : { ...tick, basis };
                for (const l of [...set]) {
                    try {
                        l(out);
                    }
                    catch (e) {
                        console.error('[TradingProof WS] broker tick listener error:', e);
                    }
                }
            },
        };
        entry = created;
        conns.set(id, entry);
        authHalted.delete(id);
        try {
            socket?.on(tickEvent(id), entry.onTick);
        }
        catch { }
    }
    let set = entry.listeners.get(sym);
    if (!set)
        entry.listeners.set(sym, (set = new Set()));
    set.add(listener);
    scheduleSync();
    let released = false;
    return () => {
        if (released)
            return;
        released = true;
        const current = conns.get(id);
        const listeners = current?.listeners.get(sym);
        if (!current || !listeners)
            return;
        listeners.delete(listener);
        if (listeners.size === 0)
            current.listeners.delete(sym);
        scheduleSync();
    };
}
export const BROKER_REFETCH_MIN_MS = 2000;
export const BROKER_RESEED_MIN_MS = 5000;
export const BROKER_ALIGNED_RECONCILE_MS = 15000;
export const BROKER_ALIGNED_FIRST_RECONCILE_MS = 1500;
export const BROKER_ALIGNED_TAIL_MIN = 10;
export const BROKER_ALIGNED_TAIL_MAX = 500;
export const BROKER_ALIGNED_QUIET_FAILURES = 2;
export const BROKER_ALIGNED_IDLE_CYCLES = 4;
export function alignedTailLimit(officialThrough: number | null | undefined, latestMs: number | null | undefined, bucketMs: number): number | null {
    if (!isNum(officialThrough) || !(bucketMs > 0))
        return null;
    if (!isNum(latestMs) || latestMs <= officialThrough)
        return BROKER_ALIGNED_TAIL_MIN;
    const need = Math.ceil((latestMs - officialThrough) / bucketMs) + 3;
    if (need > BROKER_ALIGNED_TAIL_MAX)
        return null;
    return Math.max(BROKER_ALIGNED_TAIL_MIN, need);
}
export interface BrokerAlignedOptions {
    reconcile: (limit: number, failures: number) => boolean | void | Promise<boolean | void>;
}
export type BrokerTailOutcome = 'ok' | 'failed' | 'gap';
export interface BrokerTailOptions {
    reconcile: (limit: number, officialThrough: number | null) => BrokerTailOutcome | Promise<BrokerTailOutcome>;
}
export const BROKER_TAIL_MIN = 3;
export const BROKER_TAIL_MAX = 300;
export const BROKER_RESEED_MAX_MS = 30000;
export function seriesTailLimit(officialThrough: number | null | undefined, latestMs: number | null | undefined, bucketMs: number): number | null {
    if (!isNum(officialThrough) || !(bucketMs > 0))
        return null;
    if (!isNum(latestMs) || latestMs <= officialThrough)
        return BROKER_TAIL_MIN;
    const need = Math.floor((latestMs - officialThrough) / bucketMs) + 1;
    if (need > BROKER_TAIL_MAX)
        return null;
    return Math.max(BROKER_TAIL_MIN, need);
}
export interface BrokerLiveOptions {
    subscribe: (listener: BrokerTickListener) => () => void;
    bucketMs: number;
    onLive: (candle: OHLCV | null) => void;
    onClosed: (candle: OHLCV) => void;
    refetch: () => void;
    tail?: BrokerTailOptions;
    aligned?: BrokerAlignedOptions;
}
export interface BrokerLiveSeries {
    seed(live: OHLCV | null | undefined, liveEndsAt: number | null | undefined, closedThrough?: number | null): void;
    stop(): void;
}
export function createBrokerLive(opts: BrokerLiveOptions): BrokerLiveSeries {
    if (opts.aligned)
        return createAlignedBrokerLive(opts, opts.aligned);
    let state: BrokerLiveState = EMPTY_BROKER_LIVE;
    let stopped = false;
    let lastAskAt = -Infinity;
    let cancelAsk: (() => void) | null = null;
    let officialThrough: number | null = null;
    let tailFailures = 0;
    let tailInFlight = false;
    let fullAsked = false;
    let fullMisses = 0;
    const refetchAll = () => {
        if (opts.tail) {
            if (fullAsked)
                fullMisses += 1;
            fullAsked = true;
        }
        try {
            opts.refetch();
        }
        catch (e) {
            console.warn('[TradingProof WS] broker refetch falló:', (e as Error)?.message);
        }
    };
    const fire = () => {
        cancelAsk = null;
        if (stopped)
            return;
        lastAskAt = nowMs();
        const tail = opts.tail;
        const limit = tail
            ? seriesTailLimit(officialThrough, Math.max(state.lastTickAt, state.candle ? state.candle.time : -Infinity), opts.bucketMs)
            : null;
        if (!tail || limit === null) {
            refetchAll();
            return;
        }
        tailInFlight = true;
        const done = (outcome: BrokerTailOutcome) => {
            tailInFlight = false;
            if (stopped)
                return;
            if (outcome === 'failed')
                tailFailures += 1;
            else
                tailFailures = 0;
            if (outcome === 'gap')
                refetchAll();
        };
        try {
            void Promise.resolve(tail.reconcile(limit, officialThrough)).then(done, () => done('failed'));
        }
        catch {
            done('failed');
        }
    };
    const ask = (minGapMs: number) => {
        if (cancelAsk || tailInFlight)
            return;
        const fails = tailFailures + fullMisses;
        const gap = fails > 0
            ? Math.min(BROKER_RESEED_MIN_MS * 2 ** Math.min(fails, 8), BROKER_RESEED_MAX_MS)
            : minGapMs;
        const wait = lastAskAt + gap - nowMs();
        if (wait <= 0)
            fire();
        else
            cancelAsk = startTimer(fire, wait);
    };
    const show = (prev: BrokerLiveState) => {
        if (state.candle === prev.candle)
            return;
        try {
            opts.onLive(state.candle);
        }
        catch (e) {
            console.error('[TradingProof WS] broker onLive error:', e);
        }
    };
    const release = opts.subscribe((tick) => {
        if (stopped)
            return;
        const prev = state;
        const r = foldTick(prev, tick, opts.bucketMs);
        state = r.state;
        if (r.closed) {
            try {
                opts.onClosed(r.closed);
            }
            catch (e) {
                console.error('[TradingProof WS] broker onClosed error:', e);
            }
        }
        show(prev);
        if (r.rolled)
            ask(BROKER_REFETCH_MIN_MS);
        else if (r.needsSeed)
            ask(BROKER_RESEED_MIN_MS);
    });
    return {
        seed(live, liveEndsAt, closedThrough) {
            if (stopped)
                return;
            fullAsked = false;
            fullMisses = 0;
            if (isNum(closedThrough) && (officialThrough === null || closedThrough > officialThrough))
                officialThrough = closedThrough;
            const prev = state;
            state = seedLive(prev, live, liveEndsAt, opts.bucketMs);
            show(prev);
            if (cancelAsk && state.candle !== null && !state.provisional) {
                cancelAsk();
                cancelAsk = null;
            }
        },
        stop() {
            if (stopped)
                return;
            stopped = true;
            cancelAsk?.();
            cancelAsk = null;
            try {
                release();
            }
            catch { }
        },
    };
}
export interface SeriesTailInput {
    source: BrokerDataSource;
    symbol: string;
    timeframe: string;
    limit: number;
    officialThrough: number | null;
    isCurrent: () => boolean;
    getCandles: () => readonly OHLCV[];
    setCandles: (candles: OHLCV[]) => void;
    seed: (live: OHLCV | null, liveEndsAt: number | null, closedThrough: number | null) => void;
    fetchPage?: typeof fetchBrokerCandles;
}
export async function reconcileSeriesTail(input: SeriesTailInput): Promise<BrokerTailOutcome> {
    const page = await (input.fetchPage ?? fetchBrokerCandles)(input.source, input.symbol, input.timeframe, {
        limit: input.limit,
        quiet: true,
    });
    if (!input.isCurrent())
        return 'ok';
    if (!page)
        return 'failed';
    const existing = input.getCandles() as OHLCV[];
    if (existing.length === 0)
        return 'gap';
    const reach = isNum(input.officialThrough) ? input.officialThrough : existing[existing.length - 1].time;
    if (page.candles.length === 0 || page.candles[0].time > reach)
        return 'gap';
    const merged = mergeOfficialCandles(existing, page.candles);
    if (merged !== existing)
        input.setCandles(merged);
    input.seed(page.live, page.liveEndsAt, page.candles[page.candles.length - 1].time);
    return 'ok';
}
function createAlignedBrokerLive(opts: BrokerLiveOptions, aligned: BrokerAlignedOptions): BrokerLiveSeries {
    let state: BrokerLiveState = EMPTY_BROKER_LIVE;
    let stopped = false;
    let officialThrough: number | null = null;
    let pending = false;
    let failures = 0;
    let cancelCycle: (() => void) | null = null;
    let firstTick = true;
    let ticked = false;
    let idleCycles = 0;
    let seeded = false;
    let held: OHLCV[] = [];
    const show = (prev: BrokerLiveState) => {
        if (state.candle === prev.candle)
            return;
        try {
            opts.onLive(state.candle);
        }
        catch (e) {
            console.error('[TradingProof WS] broker onLive error:', e);
        }
    };
    const deliverClosed = (candle: OHLCV) => {
        try {
            opts.onClosed(candle);
        }
        catch (e) {
            console.error('[TradingProof WS] broker onClosed error:', e);
        }
    };
    const emitClosed = (candle: OHLCV | null) => {
        if (!candle)
            return;
        pending = true;
        if (seeded) {
            deliverClosed(candle);
            return;
        }
        held.push(candle);
        if (held.length > BROKER_ALIGNED_TAIL_MAX)
            held.shift();
    };
    const failed = () => {
        if (stopped)
            return;
        failures += 1;
        pending = true;
        arm(BROKER_ALIGNED_RECONCILE_MS);
    };
    const cycle = () => {
        cancelCycle = null;
        if (stopped)
            return;
        idleCycles = ticked ? 0 : idleCycles + 1;
        ticked = false;
        const latest = Math.max(state.lastTickAt, state.candle ? state.candle.time : -Infinity);
        const limit = alignedTailLimit(officialThrough, latest, opts.bucketMs);
        pending = false;
        if (limit === null) {
            try {
                opts.refetch();
            }
            catch (e) {
                console.warn('[TradingProof WS] broker refetch falló:', (e as Error)?.message);
            }
        }
        else {
            try {
                void Promise.resolve(aligned.reconcile(limit, failures))
                    .then((ok) => { if (ok === false)
                    failed();
                else
                    failures = 0; })
                    .catch(() => failed());
            }
            catch {
                failed();
            }
        }
        arm(BROKER_ALIGNED_RECONCILE_MS);
    };
    function arm(delayMs: number): void {
        if (stopped || cancelCycle)
            return;
        if (!pending && (state.candle === null || idleCycles >= BROKER_ALIGNED_IDLE_CYCLES))
            return;
        cancelCycle = startTimer(cycle, delayMs);
    }
    const release = opts.subscribe((tick) => {
        if (stopped)
            return;
        const prev = state;
        const r = foldTickAligned(prev, tick, opts.bucketMs);
        state = r.state;
        if (state === prev)
            return;
        ticked = true;
        idleCycles = 0;
        emitClosed(r.closed);
        show(prev);
        let delay = BROKER_ALIGNED_RECONCILE_MS;
        if (firstTick) {
            firstTick = false;
            const known = Math.max(officialThrough ?? -Infinity, prev.candle ? prev.candle.time : -Infinity);
            if (state.candle && Number.isFinite(known) && state.candle.time - known > opts.bucketMs) {
                pending = true;
                delay = BROKER_ALIGNED_FIRST_RECONCILE_MS;
                cancelCycle?.();
                cancelCycle = null;
            }
        }
        arm(delay);
    });
    return {
        seed(live, _liveEndsAt, closedThrough) {
            if (stopped)
                return;
            if (isNum(closedThrough) && (officialThrough === null || closedThrough > officialThrough))
                officialThrough = closedThrough;
            let ahead = false;
            if (!seeded) {
                seeded = true;
                const waiting = held;
                held = [];
                const through = isNum(closedThrough) ? closedThrough : -Infinity;
                ahead = state.candle !== null && state.candle.time - through > opts.bucketMs;
                for (const candle of waiting) {
                    if (candle.time <= through)
                        continue;
                    ahead = true;
                    deliverClosed(candle);
                }
            }
            const prev = state;
            const r = seedLiveAligned(prev, live, opts.bucketMs, closedThrough);
            state = r.state;
            emitClosed(r.closed);
            show(prev);
            if (ahead) {
                pending = true;
                cancelCycle?.();
                cancelCycle = null;
                arm(BROKER_ALIGNED_FIRST_RECONCILE_MS);
            }
            else {
                arm(BROKER_ALIGNED_RECONCILE_MS);
            }
        },
        stop() {
            if (stopped)
                return;
            stopped = true;
            held = [];
            cancelCycle?.();
            cancelCycle = null;
            try {
                release();
            }
            catch { }
        },
    };
}
export interface AlignedTailInput {
    source: BrokerDataSource;
    symbol: string;
    timeframe: string;
    limit: number;
    failures: number;
    isCurrent: () => boolean;
    getCandles: () => readonly OHLCV[];
    setCandles: (candles: OHLCV[]) => void;
    seed: (live: OHLCV | null, liveEndsAt: number | null, closedThrough: number | null) => void;
    fetchPage?: typeof fetchBrokerCandles;
}
export async function reconcileAlignedTail(input: AlignedTailInput): Promise<boolean> {
    const page = await (input.fetchPage ?? fetchBrokerCandles)(input.source, input.symbol, input.timeframe, {
        limit: input.limit,
        quiet: input.failures < BROKER_ALIGNED_QUIET_FAILURES,
    });
    if (!input.isCurrent())
        return true;
    if (!page)
        return false;
    const existing = input.getCandles() as OHLCV[];
    const merged = reconcileOfficialTail(existing, page.candles);
    if (merged !== existing)
        input.setCandles(merged);
    input.seed(page.live, page.liveEndsAt, page.candles.length > 0 ? page.candles[page.candles.length - 1].time : null);
    return true;
}
export const BROKER_RECOVERY_DELAYS_MS: readonly number[] = [30000, 60000, 120000, 300000];
export const BROKER_WAKING_PROBE_MS = 15000;
export const BROKER_WAKING_FAST_MS = 180000;
export const BROKER_WAKING_SLOW_DELAYS_MS: readonly number[] = [30000, 60000, 120000];
export function brokerWakingProbeDelay(elapsedMs: number): number {
    if (!(elapsedMs >= BROKER_WAKING_FAST_MS))
        return BROKER_WAKING_PROBE_MS;
    let edge = BROKER_WAKING_FAST_MS;
    for (const step of BROKER_WAKING_SLOW_DELAYS_MS) {
        edge += step;
        if (elapsedMs < edge)
            return step;
    }
    return BROKER_WAKING_SLOW_DELAYS_MS[BROKER_WAKING_SLOW_DELAYS_MS.length - 1];
}
export const BROKER_RECOVERY_MAX_RELAPSES = 3;
export const BROKER_RECOVERY_CONFIRMATIONS = 2;
export const BROKER_RECOVERY_CONFIRM_MS = 10000;
interface RecoveryInterest {
    symbol: string;
    timeframe: string;
}
interface RecoveryState {
    connectionId: string;
    attempt: number;
    cancel: (() => void) | null;
    down: boolean;
    recoveredAt: number;
    byProbe: boolean;
    relapses: number;
    confirmed: number;
}
const recoveryInterests = new Set<RecoveryInterest>();
let recovery: RecoveryState | null = null;
let recoveryStoreUnsub: (() => void) | null = null;
let wakingSince: {
    connectionId: string;
    at: number;
} | null = null;
const pageHidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';
function stopRecoveryTimer(): void {
    recovery?.cancel?.();
    if (recovery)
        recovery.cancel = null;
}
function recoveryTarget(s: Pick<BrokerDataState, 'broker' | 'indices'>, source: BrokerDataSource): RecoveryInterest | null {
    let first: RecoveryInterest | null = null;
    for (const i of recoveryInterests) {
        if (!connectionCoversSeries(s, i.symbol, i.timeframe) || brokerSeriesUnserved(source, i.symbol, i.timeframe))
            continue;
        if (lastFailed && lastFailed.connectionId === source.connectionId &&
            lastFailed.timeframe === i.timeframe && lastFailed.symbol === String(i.symbol).toUpperCase())
            return i;
        first ??= i;
    }
    return first;
}
function evalRecovery(): void {
    const s = useBrokerDataStore.getState();
    const slowStart = s.waking || s.synchronizing;
    if (s.status === 'degraded' && slowStart && s.connectionId) {
        if (wakingSince?.connectionId !== s.connectionId)
            wakingSince = { connectionId: s.connectionId, at: nowMs() };
    }
    else {
        wakingSince = null;
    }
    if (s.status !== 'degraded' || !s.connectionId || !s.ownerId) {
        stopRecoveryTimer();
        if (recovery?.down) {
            recovery.down = false;
            if (!recovery.byProbe) {
                recovery.attempt = 0;
                recovery.relapses = 0;
                recovery.recoveredAt = -Infinity;
            }
            recovery.byProbe = false;
        }
        return;
    }
    if (authHalted.has(s.connectionId)) {
        stopRecoveryTimer();
        return;
    }
    const source: BrokerDataSource = { connectionId: s.connectionId, ownerId: s.ownerId };
    if (recovery?.connectionId !== source.connectionId) {
        stopRecoveryTimer();
        recovery = {
            connectionId: source.connectionId, attempt: 0, cancel: null,
            down: false, recoveredAt: -Infinity, byProbe: false, relapses: 0, confirmed: 0,
        };
    }
    const r = recovery;
    if (!r.down) {
        r.down = true;
        r.confirmed = 0;
        if (nowMs() - r.recoveredAt <= BROKER_STREAM_CALM_MS)
            r.relapses += 1;
        else {
            r.relapses = 0;
            r.attempt = 0;
        }
    }
    if (r.relapses >= BROKER_RECOVERY_MAX_RELAPSES || !recoveryTarget(s, source)) {
        stopRecoveryTimer();
        return;
    }
    if (r.cancel)
        return;
    const confirming = r.confirmed > 0;
    const delay = confirming
        ? BROKER_RECOVERY_CONFIRM_MS
        : slowStart
            ? brokerWakingProbeDelay(wakingSince ? nowMs() - wakingSince.at : 0)
            : BROKER_RECOVERY_DELAYS_MS[Math.min(r.attempt, BROKER_RECOVERY_DELAYS_MS.length - 1)];
    r.cancel = startTimer(() => {
        r.cancel = null;
        if (recovery !== r)
            return;
        if (pageHidden()) {
            evalRecovery();
            return;
        }
        const probe = recoveryTarget(useBrokerDataStore.getState(), source);
        if (!probe) {
            evalRecovery();
            return;
        }
        if (!confirming)
            r.attempt += 1;
        void fetchBrokerCandles(source, probe.symbol, probe.timeframe, { limit: 2, quiet: true }).then((page) => {
            const now = useBrokerDataStore.getState();
            const stillDown = now.status === 'degraded' && now.connectionId === source.connectionId && now.ownerId === source.ownerId;
            if (page && stillDown) {
                r.confirmed += 1;
                if (r.confirmed >= BROKER_RECOVERY_CONFIRMATIONS) {
                    r.recoveredAt = nowMs();
                    r.byProbe = true;
                    now.setDegraded(false);
                    return;
                }
            }
            else {
                r.confirmed = 0;
            }
            if (recovery === r)
                evalRecovery();
        });
    }, delay);
}
export function watchBrokerRecovery(symbol: string, timeframe: string): () => void {
    const interest: RecoveryInterest = { symbol, timeframe };
    recoveryInterests.add(interest);
    if (!recoveryStoreUnsub)
        recoveryStoreUnsub = useBrokerDataStore.subscribe(evalRecovery);
    evalRecovery();
    return () => {
        recoveryInterests.delete(interest);
        if (recoveryInterests.size > 0) {
            evalRecovery();
            return;
        }
        recoveryStoreUnsub?.();
        recoveryStoreUnsub = null;
        stopRecoveryTimer();
        wakingSince = null;
    };
}
export function watchBrokerRecoveryLastFailed(): () => void {
    const f = lastFailed;
    if (!f || f.connectionId !== useBrokerDataStore.getState().connectionId)
        return () => { };
    return watchBrokerRecovery(f.symbol, f.timeframe);
}
export const BROKER_SOURCE_WAIT_MS = 3000;
let sourcePending = false;
const sourceWaiters = new Set<() => void>();
export function reportBrokerSourcePending(pending: boolean): void {
    sourcePending = pending;
    if (pending)
        return;
    for (const done of [...sourceWaiters])
        done();
}
export function whenBrokerSourceKnown(maxWaitMs: number = BROKER_SOURCE_WAIT_MS): Promise<void> | null {
    if (!sourcePending)
        return null;
    return new Promise<void>((resolve) => {
        const done = () => {
            cancel();
            sourceWaiters.delete(done);
            resolve();
        };
        const cancel = startTimer(done, maxWaitMs);
        sourceWaiters.add(done);
    });
}
export function _resetBrokerDataFeedForTests(opts: {
    timer?: BrokerFeedTimer;
    now?: () => number;
    holdRetryDelaysMs?: readonly number[];
    firstLoadSameAttemptMs?: number;
} = {}): void {
    for (const entry of [...conns.values()])
        dropEntry(entry);
    conns.clear();
    if (socket)
        detachBrokerSocket(socket);
    socket = null;
    identified = false;
    reidentify = null;
    clearNudge();
    nudged = false;
    authHalted.clear();
    connectionResync = null;
    syncQueued = false;
    stopRecoveryTimer();
    recovery = null;
    health?.cancelRetry?.();
    health = null;
    lastFailed = null;
    recoveryInterests.clear();
    recoveryStoreUnsub?.();
    recoveryStoreUnsub = null;
    wakingSince = null;
    sourcePending = false;
    sourceWaiters.clear();
    unserved.clear();
    unservedListeners.clear();
    unservedVersion = 0;
    unservedStoreUnsub?.();
    unservedStoreUnsub = null;
    priceBasisBySource.clear();
    startTimer = opts.timer ?? realTimer;
    nowMs = opts.now ?? (() => Date.now());
    holdRetryDelays = opts.holdRetryDelaysMs && opts.holdRetryDelaysMs.length > 0 ? opts.holdRetryDelaysMs : BROKER_HOLD_RETRY_DELAYS_MS;
    firstLoadSameAttemptMs =
        typeof opts.firstLoadSameAttemptMs === 'number' && opts.firstLoadSameAttemptMs >= 0
            ? opts.firstLoadSameAttemptMs
            : BROKER_FIRST_LOAD_SAME_ATTEMPT_MS;
}
