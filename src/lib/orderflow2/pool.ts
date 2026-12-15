import { getOrderFlowEngine, type OfSession, type OrderFlowEngine } from './engine';
export const OF_POOL_MAX = 12;
export interface OfSessionLease {
    readonly session: OfSession;
    release(): void;
}
interface Entry {
    session: OfSession;
    engine: OrderFlowEngine;
    refs: number;
}
const entries = new Map<string, Entry>();
export function ofPoolKey(symbol: string, tfMs: number): string {
    return `${String(symbol ?? '').toUpperCase()}|${tfMs}`;
}
function validArgs(symbol: string, tfMs: number): boolean {
    return typeof symbol === 'string' && symbol.trim().length > 0 && Number.isFinite(tfMs) && tfMs > 0;
}
export function acquireOfSession(symbol: string, tfMs: number): OfSessionLease | null {
    if (!validArgs(symbol, tfMs))
        return null;
    const key = ofPoolKey(symbol, tfMs);
    let entry = entries.get(key);
    if (!entry) {
        const engine = getOrderFlowEngine();
        if (!engine)
            return null;
        if (entries.size >= OF_POOL_MAX)
            return null;
        entry = { session: engine.open(String(symbol).toUpperCase(), tfMs), engine, refs: 0 };
        entries.set(key, entry);
    }
    entry.refs++;
    const held = entry;
    let released = false;
    return {
        session: held.session,
        release: () => {
            if (released)
                return;
            released = true;
            held.refs--;
            if (held.refs <= 0 && entries.get(key) === held) {
                entries.delete(key);
                held.session.close();
            }
        },
    };
}
export function peekOfSession(symbol: string, tfMs: number): OfSession | null {
    if (!validArgs(symbol, tfMs))
        return null;
    return entries.get(ofPoolKey(symbol, tfMs))?.session ?? null;
}
export function ofPoolSize(): number {
    return entries.size;
}
export function ofPoolRefs(symbol: string, tfMs: number): number {
    return entries.get(ofPoolKey(symbol, tfMs))?.refs ?? 0;
}
export function _resetOfPoolForTests(): void {
    for (const e of entries.values())
        e.session.close();
    entries.clear();
}
