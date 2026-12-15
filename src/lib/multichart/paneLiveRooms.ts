import { io as socketIO } from 'socket.io-client';
import type { OHLCV } from '@tp/types';
import { candleCorrectedEvent } from '@tp/types';
import { BACKEND_URL_ABSOLUTE } from '@/lib/api';
import { candleCompatField } from '@/lib/candleClientCompat';
import { getClerkToken } from '@/lib/layoutsClient';
import { MARKET_SOCKET_RECONNECT } from '@/lib/marketSocketReconnect';
import { isRegionBlockedSocketError, markRegionBlocked } from '@/lib/regionBlock';
import { identifySocketWhenReady } from '@/lib/socketIdentify';
export const PANE_TD_ROOMS_PER_SOCKET = 4;
export const PANE_ROOM_SOCKET_IDLE_MS = 10000;
export interface PaneRoomHandlers {
    onLive(candle: OHLCV): void;
    onConfirmed(candle: OHLCV): void;
    onCorrected?(raw: unknown): void;
    onConnection?(connected: boolean): void;
}
export interface PaneRoomFeed {
    subscribe(symbol: string, timeframe: string, handlers: PaneRoomHandlers): () => void;
}
export interface PaneRoomSocket {
    connected: boolean;
    on(event: string, cb: (...args: any[]) => void): unknown;
    off(event: string, cb?: (...args: any[]) => void): unknown;
    emit(event: string, ...args: any[]): unknown;
    disconnect(): unknown;
}
type Timers = {
    set: (fn: () => void, ms: number) => unknown;
    clear: (t: unknown) => void;
};
const defaultFactory = (): PaneRoomSocket => socketIO(BACKEND_URL_ABSOLUTE, { transports: ['websocket', 'polling'], ...MARKET_SOCKET_RECONNECT, timeout: 4000 }) as unknown as PaneRoomSocket;
const defaultTimers: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t as ReturnType<typeof setTimeout>) };
let factory: () => PaneRoomSocket = defaultFactory;
let getToken: () => Promise<string | null> = () => getClerkToken(null);
let timers: Timers = defaultTimers;
interface Room {
    key: string;
    symbol: string;
    timeframe: string;
    handlers: Set<PaneRoomHandlers>;
    slot: Slot;
    events: Array<[
        string,
        (raw: unknown) => void
    ]>;
}
interface Slot {
    sock: PaneRoomSocket;
    rooms: Map<string, Room>;
    connected: boolean;
    cancelIdentify: (() => void) | null;
    idleTimer: unknown;
    listeners: Array<[
        string,
        (...args: any[]) => void
    ]>;
}
const rooms = new Map<string, Room>();
const slots: Slot[] = [];
const safe = (fn: () => void): void => { try {
    fn();
}
catch (e) {
    console.error('[PaneLiveRooms] handler error:', e);
} };
function candleOf(raw: unknown): OHLCV | null {
    if (!raw || typeof raw !== 'object')
        return null;
    const c = raw as Record<string, unknown>;
    const time = Number(c.time);
    const open = Number(c.open);
    const high = Number(c.high);
    const low = Number(c.low);
    const close = Number(c.close);
    if (![time, open, high, low, close].every(Number.isFinite))
        return null;
    const volume = Number(c.volume);
    return { time, open, high, low, close, volume: Number.isFinite(volume) ? volume : 0 };
}
function emitSubscribe(slot: Slot, room: Room): void {
    try {
        slot.sock.emit('subscribe', { symbol: room.symbol, timeframe: room.timeframe, ...candleCompatField(room.symbol) });
    }
    catch (e) {
        console.warn('[PaneLiveRooms] subscribe failed:', e);
    }
}
function notifyConnection(slot: Slot, connected: boolean): void {
    for (const room of slot.rooms.values())
        for (const h of [...room.handlers])
            safe(() => h.onConnection?.(connected));
}
function closeSlot(slot: Slot): void {
    const i = slots.indexOf(slot);
    if (i >= 0)
        slots.splice(i, 1);
    if (slot.idleTimer != null) {
        timers.clear(slot.idleTimer);
        slot.idleTimer = null;
    }
    slot.cancelIdentify?.();
    slot.cancelIdentify = null;
    for (const [ev, cb] of slot.listeners) {
        try {
            slot.sock.off(ev, cb);
        }
        catch { }
    }
    slot.listeners = [];
    try {
        slot.sock.disconnect();
    }
    catch { }
}
function openSlot(): Slot {
    const sock = factory();
    const slot: Slot = { sock, rooms: new Map(), connected: false, cancelIdentify: null, idleTimer: null, listeners: [] };
    const on = (ev: string, cb: (...args: any[]) => void) => { sock.on(ev, cb); slot.listeners.push([ev, cb]); };
    const onConnect = () => {
        slot.connected = true;
        for (const room of slot.rooms.values())
            emitSubscribe(slot, room);
        slot.cancelIdentify?.();
        slot.cancelIdentify = identifySocketWhenReady(sock, { getToken });
        notifyConnection(slot, true);
    };
    on('connect', onConnect);
    on('disconnect', () => {
        slot.connected = false;
        slot.cancelIdentify?.();
        slot.cancelIdentify = null;
        notifyConnection(slot, false);
    });
    on('connect_error', (err: unknown) => { if (isRegionBlockedSocketError(err))
        markRegionBlocked(); });
    slots.push(slot);
    if (sock.connected)
        onConnect();
    return slot;
}
function slotWithRoom(): Slot {
    const slot = slots.find(s => s.rooms.size < PANE_TD_ROOMS_PER_SOCKET) ?? openSlot();
    if (slot.idleTimer != null) {
        timers.clear(slot.idleTimer);
        slot.idleTimer = null;
    }
    return slot;
}
function releaseRoom(room: Room): void {
    const slot = room.slot;
    rooms.delete(room.key);
    slot.rooms.delete(room.key);
    for (const [ev, cb] of room.events) {
        try {
            slot.sock.off(ev, cb);
        }
        catch { }
    }
    if (slot.connected) {
        try {
            slot.sock.emit('unsubscribe', { symbol: room.symbol, timeframe: room.timeframe });
        }
        catch { }
    }
    if (slot.rooms.size === 0 && slot.idleTimer == null) {
        slot.idleTimer = timers.set(() => {
            slot.idleTimer = null;
            if (slot.rooms.size === 0)
                closeSlot(slot);
        }, PANE_ROOM_SOCKET_IDLE_MS);
    }
}
export function subscribePaneRoom(symbol: string, timeframe: string, handlers: PaneRoomHandlers): () => void {
    const sym = String(symbol ?? '').trim().toLowerCase();
    const key = `${sym}_${timeframe}`;
    let room = rooms.get(key);
    if (!room) {
        const slot = slotWithRoom();
        const created: Room = { key, symbol: sym, timeframe, handlers: new Set(), slot, events: [] };
        const dispatch = (pick: (h: PaneRoomHandlers) => ((x: any) => void) | undefined, parse: (raw: unknown) => unknown) => (raw: unknown) => {
            const value = parse(raw);
            if (value == null)
                return;
            for (const h of [...created.handlers]) {
                const fn = pick(h);
                if (fn)
                    safe(() => fn.call(h, value));
            }
        };
        created.events = [
            [`candle:live:${sym}:${timeframe}`, dispatch(h => h.onLive, candleOf)],
            [`candle:confirmed:${sym}:${timeframe}`, dispatch(h => h.onConfirmed, candleOf)],
            [candleCorrectedEvent(sym, timeframe), dispatch(h => h.onCorrected, raw => raw)],
        ];
        for (const [ev, cb] of created.events)
            slot.sock.on(ev, cb);
        rooms.set(key, created);
        slot.rooms.set(key, created);
        if (slot.connected)
            emitSubscribe(slot, created);
        room = created;
    }
    const mine = room;
    mine.handlers.add(handlers);
    if (mine.slot.connected)
        safe(() => handlers.onConnection?.(true));
    let done = false;
    return () => {
        if (done)
            return;
        done = true;
        mine.handlers.delete(handlers);
        if (mine.handlers.size === 0 && rooms.get(mine.key) === mine)
            releaseRoom(mine);
    };
}
export const paneRoomFeed: PaneRoomFeed = { subscribe: subscribePaneRoom };
export function __setPaneRoomSocketFactoryForTests(f: (() => PaneRoomSocket) | null): void {
    factory = f ?? defaultFactory;
}
export function __setPaneRoomTokenProviderForTests(p: (() => Promise<string | null>) | null): void {
    getToken = p ?? (() => getClerkToken(null));
}
export function __setPaneRoomTimersForTests(t: Timers | null): void {
    timers = t ?? defaultTimers;
}
export function __resetPaneRoomsForTests(): void {
    for (const slot of [...slots])
        closeSlot(slot);
    rooms.clear();
}
export function __paneRoomStatsForTests(): {
    sockets: number;
    roomsPerSocket: string[][];
} {
    return { sockets: slots.length, roomsPerSocket: slots.map(s => [...s.rooms.keys()]) };
}
