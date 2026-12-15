import { create } from 'zustand';
import { FOREX_METAL_SYMBOL_IDS, INDEX_SYMBOL_IDS, BROKER_SECONDS_TIMEFRAME_IDS, availableTimeframesFor, type RemoteBrokerId, } from '@tp/types';
export const BROKER_DATA_LS_KEY = 'tpopen_broker_data';
export interface BrokerDataPrefs {
    enabled: boolean;
    hadSource?: boolean;
}
export const DEFAULT_BROKER_DATA_PREFS: BrokerDataPrefs = { enabled: true, hadSource: false };
export function parseBrokerDataPrefs(raw: string | null): BrokerDataPrefs {
    if (!raw)
        return { ...DEFAULT_BROKER_DATA_PREFS };
    try {
        const p = JSON.parse(raw) as {
            enabled?: unknown;
            hadSource?: unknown;
        } | null;
        if (p && typeof p === 'object' && !Array.isArray(p)) {
            return {
                enabled: typeof p.enabled === 'boolean' ? p.enabled : DEFAULT_BROKER_DATA_PREFS.enabled,
                hadSource: p.hadSource === true,
            };
        }
    }
    catch {
    }
    return { ...DEFAULT_BROKER_DATA_PREFS };
}
export function serializeBrokerDataPrefs(prefs: BrokerDataPrefs): string {
    return JSON.stringify(prefs.hadSource === true ? { enabled: prefs.enabled, hadSource: true } : { enabled: prefs.enabled });
}
function readPrefs(): BrokerDataPrefs {
    try {
        if (typeof localStorage === 'undefined')
            return { ...DEFAULT_BROKER_DATA_PREFS };
        return parseBrokerDataPrefs(localStorage.getItem(BROKER_DATA_LS_KEY));
    }
    catch {
        return { ...DEFAULT_BROKER_DATA_PREFS };
    }
}
function writePrefs(prefs: BrokerDataPrefs): void {
    try {
        if (typeof localStorage === 'undefined')
            return;
        localStorage.setItem(BROKER_DATA_LS_KEY, serializeBrokerDataPrefs(prefs));
    }
    catch {
    }
}
export const BROKER_CANDLE_TIMEFRAMES: readonly string[] = [
    '1m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1D', '1W', '1M',
];
export const BROKER_DATA_TIMEFRAMES: readonly string[] = availableTimeframesFor('twelvedata').filter((tf) => BROKER_CANDLE_TIMEFRAMES.includes(tf));
export const BROKER_DATA_SECONDS_TIMEFRAMES: readonly string[] = BROKER_SECONDS_TIMEFRAME_IDS;
export type BrokerPriceBasis = 'mid' | 'bid';
interface BrokerCoverage {
    symbols: ReadonlySet<string>;
    timeframes: ReadonlySet<string>;
    price: BrokerPriceBasis;
}
const COVERAGE: Partial<Record<RemoteBrokerId, BrokerCoverage>> = {
    oanda: {
        symbols: new Set(FOREX_METAL_SYMBOL_IDS),
        timeframes: new Set([...BROKER_DATA_TIMEFRAMES, ...BROKER_DATA_SECONDS_TIMEFRAMES]),
        price: 'mid',
    },
    metaapi: {
        symbols: new Set([...FOREX_METAL_SYMBOL_IDS, ...INDEX_SYMBOL_IDS]),
        timeframes: new Set([...BROKER_DATA_TIMEFRAMES, ...BROKER_DATA_SECONDS_TIMEFRAMES]),
        price: 'bid',
    },
};
const INDEX_SET: ReadonlySet<string> = new Set(INDEX_SYMBOL_IDS);
export const NO_INDICES: readonly string[] = Object.freeze([]);
export function isBrokerIndexSymbol(symbol: string | null | undefined): boolean {
    return !!symbol && INDEX_SET.has(String(symbol).toUpperCase());
}
export function normalizeIndices(raw: unknown): readonly string[] {
    if (!Array.isArray(raw) || raw.length === 0)
        return NO_INDICES;
    const got = new Set(raw.filter((v): v is string => typeof v === 'string').map((v) => v.toUpperCase()));
    const out = INDEX_SYMBOL_IDS.filter((id) => got.has(id));
    return out.length === 0 ? NO_INDICES : Object.freeze(out);
}
export function connectionServesSymbol(indices: readonly string[] | null | undefined, symbol: string | null | undefined): boolean {
    if (!isBrokerIndexSymbol(symbol))
        return true;
    return (indices ?? NO_INDICES).includes(String(symbol).toUpperCase());
}
const sameIndices = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
export const DATA_BROKERS: readonly RemoteBrokerId[] = ['oanda', 'metaapi'];
export function isDataBroker(broker: unknown): broker is RemoteBrokerId {
    return typeof broker === 'string' && Object.prototype.hasOwnProperty.call(COVERAGE, broker);
}
export function brokerPriceBasis(broker: RemoteBrokerId | null | undefined): BrokerPriceBasis {
    return (broker && COVERAGE[broker]?.price) || 'mid';
}
export function brokerServesSymbol(broker: RemoteBrokerId | null | undefined, symbol: string | null | undefined): boolean {
    if (!broker || !symbol)
        return false;
    return COVERAGE[broker]?.symbols.has(String(symbol).toUpperCase()) ?? false;
}
export function brokerCovers(broker: RemoteBrokerId | null | undefined, symbol: string | null | undefined, timeframe: string | null | undefined): boolean {
    if (!broker || !timeframe || !brokerServesSymbol(broker, symbol))
        return false;
    return COVERAGE[broker]?.timeframes.has(timeframe) ?? false;
}
export function anyBrokerServesSymbol(symbol: string | null | undefined): boolean {
    return DATA_BROKERS.some((broker) => brokerServesSymbol(broker, symbol));
}
export function anyBrokerCovers(symbol: string | null | undefined, timeframe: string | null | undefined): boolean {
    return DATA_BROKERS.some((broker) => brokerCovers(broker, symbol, timeframe));
}
export type BrokerDataStatus = 'off' | 'ready' | 'degraded';
export interface BrokerDataState {
    connectionId: string | null;
    broker: RemoteBrokerId | null;
    ownerId: string | null;
    indices: readonly string[];
    resolvedFor: string | null;
    enabled: boolean;
    hadSource: boolean;
    status: BrokerDataStatus;
    waking: boolean;
    synchronizing: boolean;
    setConnection: (connectionId: string | null, broker?: RemoteBrokerId, ownerId?: string | null, indices?: readonly string[]) => void;
    setEnabled: (enabled: boolean) => void;
    setDegraded: (degraded: boolean) => void;
    setWaking: (waking: boolean) => void;
    setSynchronizing: (synchronizing: boolean) => void;
    ensureOwner: (userId: string | null) => void;
    clear: () => void;
}
const statusFor = (connectionId: string | null, enabled: boolean): BrokerDataStatus => connectionId && enabled ? 'ready' : 'off';
const NO_CONNECTION = { connectionId: null, broker: null, ownerId: null, indices: NO_INDICES, resolvedFor: null, status: 'off', waking: false, synchronizing: false } as const;
export const useBrokerDataStore = create<BrokerDataState>()((set, get) => {
    const hint = (hadSource: boolean): boolean => {
        if (get().hadSource !== hadSource)
            writePrefs({ enabled: get().enabled, hadSource });
        return hadSource;
    };
    return {
        connectionId: null,
        broker: null,
        ownerId: null,
        indices: NO_INDICES,
        resolvedFor: null,
        enabled: readPrefs().enabled,
        hadSource: readPrefs().hadSource === true,
        status: 'off',
        waking: false,
        synchronizing: false,
        setConnection: (connectionId, broker = 'oanda', ownerId = null, indices) => {
            const s = get();
            const resolvedFor = ownerId || null;
            const id = resolvedFor ? connectionId || null : null;
            const nextBroker = id ? broker : null;
            const nextOwner = id ? resolvedFor : null;
            const sameConnection = s.connectionId === id && s.ownerId === nextOwner && s.broker === nextBroker;
            const nextIndices = !id ? NO_INDICES : indices !== undefined ? normalizeIndices(indices) : sameConnection ? s.indices : NO_INDICES;
            if (sameConnection && s.resolvedFor === resolvedFor) {
                if (!sameIndices(s.indices, nextIndices))
                    set({ indices: nextIndices });
                return;
            }
            const hadSource = resolvedFor ? hint(id !== null) : s.hadSource;
            set({ connectionId: id, broker: nextBroker, ownerId: nextOwner, indices: nextIndices, resolvedFor, hadSource, status: statusFor(id, s.enabled), waking: false, synchronizing: false });
        },
        setEnabled: (enabled) => {
            if (get().enabled === enabled)
                return;
            writePrefs({ enabled, hadSource: get().hadSource });
            set((s) => ({ enabled, status: statusFor(s.connectionId, enabled), waking: false, synchronizing: false }));
        },
        setDegraded: (degraded) => set((s) => {
            if (s.status === 'off')
                return s;
            const next: BrokerDataStatus = degraded ? 'degraded' : 'ready';
            if (s.status === next)
                return s;
            return degraded ? { status: next } : { status: next, waking: false, synchronizing: false };
        }),
        setWaking: (waking) => set((s) => {
            if (!s.connectionId || s.waking === waking)
                return s;
            return { waking };
        }),
        setSynchronizing: (synchronizing) => set((s) => {
            if (!s.connectionId || s.synchronizing === synchronizing)
                return s;
            return { synchronizing };
        }),
        ensureOwner: (userId) => {
            const s = get();
            const user = userId || null;
            const mine = (s.connectionId === null || s.ownerId === user) && (s.resolvedFor === null || s.resolvedFor === user);
            if (!mine)
                set({ ...NO_CONNECTION, hadSource: hint(false) });
        },
        clear: () => {
            const s = get();
            if (s.connectionId === null && s.broker === null && s.ownerId === null && s.resolvedFor === null &&
                s.status === 'off' && !s.hadSource && !s.waking && !s.synchronizing)
                return;
            set({ ...NO_CONNECTION, hadSource: hint(false) });
        },
    };
});
export function _resetBrokerDataStoreForTests(): void {
    const prefs = readPrefs();
    useBrokerDataStore.setState({
        connectionId: null,
        broker: null,
        ownerId: null,
        indices: NO_INDICES,
        resolvedFor: null,
        enabled: prefs.enabled,
        hadSource: prefs.hadSource === true,
        status: 'off',
        waking: false,
        synchronizing: false,
    });
}
export interface BrokerDataSource {
    connectionId: string;
    ownerId: string;
}
type SourceInput = Pick<BrokerDataState, 'connectionId' | 'broker' | 'status'> & {
    indices?: readonly string[];
};
export function resolveBrokerData(state: SourceInput & Pick<BrokerDataState, 'ownerId'>, symbol: string | null | undefined, timeframe: string | null | undefined): BrokerDataSource | null {
    if (state.status !== 'ready' || !state.connectionId || !state.ownerId)
        return null;
    if (!brokerCovers(state.broker, symbol, timeframe) || !connectionServesSymbol(state.indices, symbol))
        return null;
    return { connectionId: state.connectionId, ownerId: state.ownerId };
}
export function connectionCoversSeries(state: Pick<BrokerDataState, 'broker'> & {
    indices?: readonly string[];
}, symbol: string | null | undefined, timeframe: string | null | undefined): boolean {
    return brokerCovers(state.broker, symbol, timeframe) && connectionServesSymbol(state.indices, symbol);
}
export function selectChartIndexSymbols(s: Pick<BrokerDataState, 'connectionId' | 'ownerId' | 'broker' | 'enabled'> & {
    indices?: readonly string[];
}): readonly string[] {
    if (!s.connectionId || !s.ownerId || !s.enabled || s.broker !== 'metaapi')
        return NO_INDICES;
    return s.indices && s.indices.length > 0 ? s.indices : NO_INDICES;
}
export function useChartIndexSymbols(): readonly string[] {
    return useBrokerDataStore(selectChartIndexSymbols);
}
export function brokerDataFor(symbol: string | null | undefined, timeframe: string | null | undefined): BrokerDataSource | null {
    return resolveBrokerData(useBrokerDataStore.getState(), symbol, timeframe);
}
export function useBrokerSecondsAvailable(symbol: string | null | undefined): boolean {
    return useBrokerDataStore((s) => resolveBrokerData(s, symbol, BROKER_DATA_SECONDS_TIMEFRAMES[0]) !== null);
}
export function useBrokerDataBroker(): RemoteBrokerId | null {
    return useBrokerDataStore((s) => s.broker);
}
export function selectBrokerDataWaking(s: Pick<BrokerDataState, 'status' | 'waking'>): boolean {
    return s.status === 'degraded' && s.waking === true;
}
export function useBrokerDataWaking(): boolean {
    return useBrokerDataStore(selectBrokerDataWaking);
}
export function selectBrokerDataSynchronizing(s: Pick<BrokerDataState, 'status' | 'synchronizing'>): boolean {
    return s.status === 'degraded' && s.synchronizing === true;
}
export function useBrokerDataSynchronizing(): boolean {
    return useBrokerDataStore(selectBrokerDataSynchronizing);
}
export function useBrokerDataConnectionId(symbol: string | null | undefined, timeframe: string | null | undefined): string | null {
    return useBrokerDataStore((s) => resolveBrokerData(s, symbol, timeframe)?.connectionId ?? null);
}
export type AccountSourceState = 'account' | 'degraded' | 'offer' | null;
export function accountSourceState(input: SourceInput & {
    available: boolean;
    resolved: boolean;
    symbol: string | null | undefined;
    timeframe: string | null | undefined;
}): AccountSourceState {
    if (!input.available)
        return null;
    if (!input.connectionId)
        return input.resolved && anyBrokerServesSymbol(input.symbol) ? 'offer' : null;
    if (!brokerCovers(input.broker, input.symbol, input.timeframe) || !connectionServesSymbol(input.indices, input.symbol))
        return null;
    if (input.status === 'ready')
        return 'account';
    if (input.status === 'degraded')
        return 'degraded';
    return null;
}
export function seriesAccountSource(state: AccountSourceState, unserved: boolean): AccountSourceState {
    return unserved && state !== 'offer' ? null : state;
}
type SourceStoreState = Pick<BrokerDataState, 'connectionId' | 'broker' | 'status' | 'resolvedFor'> & {
    indices?: readonly string[];
};
export function primaryAccountSource(s: SourceStoreState, available: boolean, symbol: string | null | undefined, timeframe: string | null | undefined, unserved: boolean): AccountSourceState {
    return seriesAccountSource(accountSourceState({
        available, resolved: s.resolvedFor !== null,
        connectionId: s.connectionId, broker: s.broker, status: s.status, indices: s.indices, symbol, timeframe,
    }), unserved);
}
export function paneAccountSource(s: SourceStoreState, symbol: string | null | undefined, timeframe: string | null | undefined, unserved: boolean): AccountSourceState {
    return seriesAccountSource(accountSourceState({
        available: s.connectionId !== null, resolved: true,
        connectionId: s.connectionId, broker: s.broker, status: s.status, indices: s.indices, symbol, timeframe,
    }), unserved);
}
