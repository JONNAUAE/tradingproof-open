import type { OfCandle, OfEvent, OfHeatColumn } from '@tp/types';
export type OfFeedMode = 'direct' | 'relay' | 'off';
export interface OfStatus {
    mode: OfFeedMode;
    connected: boolean;
    latencyMs: number | null;
    lastTradeAgoMs: number | null;
    detail?: string;
    latencyP95Ms?: number | null;
    clockOffsetMs?: number | null;
    lastEventMs?: number | null;
    book?: 'synced' | 'syncing' | 'unavailable' | 'off';
    history?: 'loading' | 'ready' | 'partial' | 'none';
    reconnects?: number;
}
export interface OfOpenOptions {
    bin?: number;
}
export interface OfBookSnapshot {
    t: number;
    bids: ReadonlyArray<readonly [
        number,
        number
    ]>;
    asks: ReadonlyArray<readonly [
        number,
        number
    ]>;
}
export interface OfSession {
    readonly symbol: string;
    readonly tfMs: number;
    rev(): number;
    status(): OfStatus;
    candles(from: number, to: number): ReadonlyArray<OfCandle>;
    ensure(from: number, to: number): void;
    book(): OfBookSnapshot | null;
    heat(from: number, to: number): ReadonlyArray<OfHeatColumn>;
    events(from: number, to: number): ReadonlyArray<OfEvent>;
    onChange(cb: () => void): () => void;
    close(): void;
}
export interface OrderFlowEngine {
    open(symbol: string, tfMs: number, opts?: OfOpenOptions): OfSession;
}
let engine: OrderFlowEngine | null = null;
const engineSubs = new Set<() => void>();
export function setOrderFlowEngine(e: OrderFlowEngine | null): void {
    if (engine === e)
        return;
    engine = e;
    for (const cb of [...engineSubs])
        cb();
}
export function getOrderFlowEngine(): OrderFlowEngine | null { return engine; }
export function subscribeOrderFlowEngine(cb: () => void): () => void {
    engineSubs.add(cb);
    return () => { engineSubs.delete(cb); };
}
