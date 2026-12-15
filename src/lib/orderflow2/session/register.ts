import { ofCgSpecFor } from '@tp/types';
import { BACKEND_URL } from '@/lib/api';
import { getOrderFlowEngine, setOrderFlowEngine, type OfSession, type OrderFlowEngine } from '../engine';
import { createCgTapeSession, type CgSessionDeps, type CgTapeBody } from '../cgSession';
import { isOfTapeOnlySymbol } from '../cgTape';
function unavailableSession(symbol: string, tfMs: number): OfSession {
    return {
        symbol,
        tfMs,
        rev: () => 0,
        status: () => ({ mode: 'off', connected: false, latencyMs: null, lastTradeAgoMs: null }),
        candles: () => [],
        ensure: () => { },
        book: () => null,
        heat: () => [],
        events: () => [],
        onChange: () => () => { },
        close: () => { },
    };
}
export function registerOrderFlowEngine(): OrderFlowEngine {
    const current = getOrderFlowEngine();
    if (current && (current as {
        __tpReal?: boolean;
    }).__tpReal)
        return current;
    const routed = withCgTapePairs({ open: (symbol, tfMs) => unavailableSession(symbol, tfMs) });
    Object.defineProperty(routed, '__tpReal', { value: true });
    setOrderFlowEngine(routed);
    return routed;
}
export function withCgTapePairs(inner: OrderFlowEngine, deps: CgSessionDeps = browserCgDeps): OrderFlowEngine {
    return {
        open(symbol, tfMs, opts) {
            return isOfTapeOnlySymbol(symbol) ? createCgTapeSession(symbol, tfMs, deps) : inner.open(symbol, tfMs, opts);
        },
    };
}
export function cgOrderflowUrl(symbol: string, from: number, to: number): string {
    const bin = ofCgSpecFor(symbol)?.bin;
    const step = typeof bin === 'number' && bin > 0 && Number.isFinite(bin) ? `&bin=${encodeURIComponent(String(bin))}` : '';
    return `${BACKEND_URL}/api/candles/cg-orderflow?symbol=${encodeURIComponent(symbol)}&from=${from}&to=${to}${step}`;
}
const browserCgDeps: CgSessionDeps = {
    async fetchSeries(symbol, from, to) {
        const url = cgOrderflowUrl(symbol, from, to);
        try {
            const res = await fetch(url);
            return res.ok ? (await res.json()) as CgTapeBody : null;
        }
        catch {
            return null;
        }
    },
    phoenix: () => false,
    now: () => Date.now(),
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval: (h) => clearInterval(h as ReturnType<typeof setInterval>),
    visible: () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
};
