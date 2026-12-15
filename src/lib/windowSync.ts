import { normalizeSymbolParam, normalizeTfParam, urlTimeframe } from './deepLink';
import { SYNC_WINDOW_NAME_PREFIX, SYNC_ROLE_PARAM, SYNC_ROLE_SECONDARY, } from './syncWindowRole';
import type { Tier } from './tierLimits';
import { TIER_LIMITS } from './tierLimits';
export { isSecondarySyncWindow, computeIsSecondary, SYNC_WINDOW_NAME_PREFIX, SYNC_ROLE_PARAM, SYNC_ROLE_SECONDARY } from './syncWindowRole';
export const SYNC_PROTOCOL_VERSION = 1;
export const SYNC_CHANNEL_NAME = 'tpopen_window_sync_v1';
export const SYNC_FLAG_PARAM = 'syncFlag';
export const PING_INTERVAL_MS = 5000;
export const PEER_TTL_MS = 15000;
export const SYNC_FLAG_COLORS = ['blue', 'green', 'amber', 'purple'] as const;
export type SyncFlagColor = (typeof SYNC_FLAG_COLORS)[number];
export function isSyncFlagColor(v: unknown): v is SyncFlagColor {
    return typeof v === 'string' && (SYNC_FLAG_COLORS as readonly string[]).includes(v);
}
export function syncWindowCap(tier: Tier): number {
    return TIER_LIMITS[tier].sync_windows;
}
export function canJoinGroup(tier: Tier, liveWindowsInGroup: number): boolean {
    return liveWindowsInGroup + 1 <= syncWindowCap(tier);
}
export function newWindowId(): string {
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return `w_${crypto.randomUUID()}`;
        }
    }
    catch {
    }
    return `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
export type SyncKind = 'hello' | 'presence' | 'market' | 'ping' | 'bye';
export type SyncRole = 'primary' | 'secondary';
export interface SyncMarket {
    symbol: string;
    timeframe: string;
}
export interface SyncEnvelope {
    v: number;
    kind: SyncKind;
    group: SyncFlagColor;
    from: string;
    joinedAt: number;
    ts: number;
    market?: SyncMarket;
}
const SYNC_KINDS: readonly SyncKind[] = ['hello', 'presence', 'market', 'ping', 'bye'];
export function parseSyncEnvelope(data: unknown): SyncEnvelope | null {
    if (typeof data !== 'object' || data === null)
        return null;
    const d = data as Record<string, unknown>;
    if (d.v !== SYNC_PROTOCOL_VERSION)
        return null;
    if (typeof d.kind !== 'string' || !(SYNC_KINDS as readonly string[]).includes(d.kind))
        return null;
    if (!isSyncFlagColor(d.group))
        return null;
    if (typeof d.from !== 'string' || d.from.length === 0)
        return null;
    if (typeof d.joinedAt !== 'number' || !Number.isFinite(d.joinedAt))
        return null;
    if (typeof d.ts !== 'number' || !Number.isFinite(d.ts))
        return null;
    let market: SyncMarket | undefined;
    if (d.market !== undefined) {
        if (typeof d.market !== 'object' || d.market === null)
            return null;
        const m = d.market as Record<string, unknown>;
        if (typeof m.symbol !== 'string' || typeof m.timeframe !== 'string')
            return null;
        market = { symbol: m.symbol, timeframe: m.timeframe };
    }
    return {
        v: SYNC_PROTOCOL_VERSION,
        kind: d.kind as SyncKind,
        group: d.group,
        from: d.from,
        joinedAt: d.joinedAt,
        ts: d.ts,
        ...(market ? { market } : {}),
    };
}
export interface SyncPeer {
    windowId: string;
    group: SyncFlagColor;
    joinedAt: number;
    lastSeen: number;
}
export function isOlder(aJoinedAt: number, aId: string, bJoinedAt: number, bId: string): boolean {
    if (aJoinedAt !== bJoinedAt)
        return aJoinedAt < bJoinedAt;
    return aId < bId;
}
export function computeRole(selfId: string, selfJoinedAt: number, peers: readonly SyncPeer[]): SyncRole {
    for (const p of peers) {
        if (isOlder(p.joinedAt, p.windowId, selfJoinedAt, selfId))
            return 'secondary';
    }
    return 'primary';
}
export function prunePeers(peers: readonly SyncPeer[], now: number, ttlMs: number = PEER_TTL_MS): SyncPeer[] {
    return peers.filter(p => now - p.lastSeen <= ttlMs);
}
export function groupRank(selfId: string, selfJoinedAt: number, peers: readonly SyncPeer[]): number {
    let rank = 0;
    for (const p of peers) {
        if (isOlder(p.joinedAt, p.windowId, selfJoinedAt, selfId))
            rank++;
    }
    return rank;
}
export interface SyncChannelLike {
    postMessage(data: unknown): void;
    close(): void;
    onmessage: ((ev: {
        data: unknown;
    }) => void) | null;
}
export type SyncChannelFactory = (name: string) => SyncChannelLike;
export function isBroadcastSupported(): boolean {
    return typeof BroadcastChannel !== 'undefined';
}
export function defaultChannelFactory(name: string): SyncChannelLike {
    return new BroadcastChannel(name) as unknown as SyncChannelLike;
}
export function buildSecondaryWindowTarget(symbol: string, tf: string, flag: SyncFlagColor | null): {
    url: string;
    name: string;
} {
    const params = new URLSearchParams();
    params.set('symbol', symbol.trim().toUpperCase());
    params.set('tf', urlTimeframe(tf));
    if (flag)
        params.set(SYNC_FLAG_PARAM, flag);
    params.set(SYNC_ROLE_PARAM, SYNC_ROLE_SECONDARY);
    return {
        url: `/dashboard?${params.toString()}`,
        name: `${SYNC_WINDOW_NAME_PREFIX}${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    };
}
export function parseSyncFlagParam(search: string): SyncFlagColor | null {
    try {
        const raw = new URLSearchParams(search).get(SYNC_FLAG_PARAM);
        return isSyncFlagColor(raw) ? raw : null;
    }
    catch {
        return null;
    }
}
export interface WindowSyncDeps {
    windowId: string;
    getMarket: () => SyncMarket;
    setMarket: (m: {
        symbol?: string;
        timeframe?: string;
    }) => void;
    subscribeMarket: (cb: () => void) => () => void;
    followTimeframe?: () => boolean;
    validSymbols?: readonly string[];
    channelFactory?: SyncChannelFactory;
    now?: () => number;
    onPeers?: (peers: SyncPeer[]) => void;
    onRole?: (role: SyncRole) => void;
    getTier?: () => Tier | null;
    onCapExceeded?: (cap: number) => void;
}
export interface WindowSyncController {
    join(group: SyncFlagColor): void;
    leave(): void;
    announce(): void;
    announceBye(): void;
    tick(): void;
    getGroup(): SyncFlagColor | null;
    getRole(): SyncRole;
    getPeers(): SyncPeer[];
    destroy(): void;
}
export function createWindowSyncController(deps: WindowSyncDeps): WindowSyncController {
    const now = deps.now ?? (() => Date.now());
    const factory = deps.channelFactory ?? defaultChannelFactory;
    let group: SyncFlagColor | null = null;
    let joinedAt = 0;
    let channel: SyncChannelLike | null = null;
    let unsubMarket: (() => void) | null = null;
    let applyingRemote = false;
    const peers = new Map<string, SyncPeer>();
    let lastRole: SyncRole = 'primary';
    function post(kind: SyncKind, withMarket: boolean): void {
        if (!channel || !group)
            return;
        const env: SyncEnvelope = {
            v: SYNC_PROTOCOL_VERSION,
            kind,
            group,
            from: deps.windowId,
            joinedAt,
            ts: now(),
            ...(withMarket ? { market: deps.getMarket() } : {}),
        };
        channel.postMessage(env);
    }
    function emit(): void {
        const list = [...peers.values()];
        lastRole = computeRole(deps.windowId, joinedAt, list);
        deps.onPeers?.(list);
        deps.onRole?.(lastRole);
    }
    function upsertPeer(env: SyncEnvelope): void {
        peers.set(env.from, {
            windowId: env.from,
            group: env.group,
            joinedAt: env.joinedAt,
            lastSeen: now(),
        });
    }
    function applyRemoteMarket(m: SyncMarket, sender: {
        joinedAt: number;
        from: string;
    }, adoptGate: boolean): void {
        if (adoptGate && !isOlder(sender.joinedAt, sender.from, joinedAt, deps.windowId))
            return;
        const symbol = normalizeSymbolParam(m.symbol, deps.validSymbols);
        const tf = normalizeTfParam(m.timeframe);
        const cur = deps.getMarket();
        const nextSymbol = symbol && symbol !== cur.symbol ? symbol : undefined;
        const wantTf = deps.followTimeframe?.() ?? false;
        const nextTf = wantTf && tf && tf !== cur.timeframe ? tf : undefined;
        if (!nextSymbol && !nextTf)
            return;
        applyingRemote = true;
        try {
            deps.setMarket({ symbol: nextSymbol, timeframe: nextTf });
        }
        finally {
            applyingRemote = false;
        }
    }
    function enforceCap(): boolean {
        if (!group)
            return false;
        const tier = deps.getTier?.();
        if (!tier)
            return false;
        const cap = syncWindowCap(tier);
        if (groupRank(deps.windowId, joinedAt, [...peers.values()]) < cap)
            return false;
        leave();
        deps.onCapExceeded?.(cap);
        return true;
    }
    function handleMessage(ev: {
        data: unknown;
    }): void {
        const env = parseSyncEnvelope(ev.data);
        if (!env)
            return;
        if (env.from === deps.windowId)
            return;
        if (!group || env.group !== group)
            return;
        switch (env.kind) {
            case 'hello':
                upsertPeer(env);
                if (enforceCap())
                    return;
                post('presence', true);
                if (env.market)
                    applyRemoteMarket(env.market, env, true);
                break;
            case 'presence':
                upsertPeer(env);
                if (enforceCap())
                    return;
                if (env.market)
                    applyRemoteMarket(env.market, env, true);
                break;
            case 'market':
                upsertPeer(env);
                if (enforceCap())
                    return;
                if (env.market)
                    applyRemoteMarket(env.market, env, false);
                break;
            case 'ping':
                upsertPeer(env);
                if (enforceCap())
                    return;
                break;
            case 'bye':
                peers.delete(env.from);
                break;
        }
        emit();
    }
    function onLocalMarketChange(): void {
        if (!group || applyingRemote)
            return;
        post('market', true);
    }
    function leave(): void {
        if (!group)
            return;
        post('bye', false);
        unsubMarket?.();
        unsubMarket = null;
        group = null;
        joinedAt = 0;
        peers.clear();
        channel?.close();
        channel = null;
        emit();
    }
    function join(next: SyncFlagColor): void {
        if (group === next)
            return;
        if (group)
            leave();
        group = next;
        joinedAt = now();
        if (!channel) {
            channel = factory(SYNC_CHANNEL_NAME);
            channel.onmessage = handleMessage;
        }
        unsubMarket = deps.subscribeMarket(onLocalMarketChange);
        post('hello', true);
        emit();
    }
    function tick(): void {
        if (!group)
            return;
        post('ping', false);
        const t = now();
        let changed = false;
        for (const [id, p] of peers) {
            if (t - p.lastSeen > PEER_TTL_MS) {
                peers.delete(id);
                changed = true;
            }
        }
        if (enforceCap())
            return;
        if (changed)
            emit();
    }
    return {
        join,
        leave,
        announce: () => post('hello', true),
        announceBye: () => post('bye', false),
        tick,
        getGroup: () => group,
        getRole: () => lastRole,
        getPeers: () => [...peers.values()],
        destroy: leave,
    };
}
