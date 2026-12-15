import { getOrderFlowEngine, type OrderFlowEngine } from '../engine';
let pending: Promise<OrderFlowEngine> | null = null;
export function loadOrderFlowEngine(): Promise<OrderFlowEngine> {
    if (!pending) {
        pending = import('./register').then((m) => m.registerOrderFlowEngine()).catch((err) => {
            pending = null;
            throw err;
        });
    }
    return pending;
}
export const ENGINE_LOAD_RETRY_MS: readonly number[] = [2000, 5000, 15000, 30000];
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let fails = 0;
export function ensureOrderFlowEngine(): void {
    if (typeof window === 'undefined' || getOrderFlowEngine() || retryTimer !== null)
        return;
    loadOrderFlowEngine().then(() => { fails = 0; }, (err: unknown) => {
        console.warn('[TradingProof] orderflow2: no se pudo bajar el motor', err);
        if (fails >= ENGINE_LOAD_RETRY_MS.length) {
            fails = 0;
            return;
        }
        retryTimer = setTimeout(() => { retryTimer = null; ensureOrderFlowEngine(); }, ENGINE_LOAD_RETRY_MS[fails]);
        fails++;
    });
}
