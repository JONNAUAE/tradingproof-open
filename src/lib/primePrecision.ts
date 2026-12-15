import { BACKEND_URL } from '@/lib/api';
import { applyObservedPrecision, needsObservedPrecision } from '@/lib/symbolFormat';
import { tdAuthHeaders } from '@/lib/tdAuth';
export async function primePrecision(sym: string): Promise<void> {
    if (!needsObservedPrecision(sym))
        return;
    try {
        const res = await fetch(`${BACKEND_URL}/api/candles/latest?symbol=${encodeURIComponent(sym)}&timeframe=1D`, {
            signal: AbortSignal.timeout(1500),
            headers: await tdAuthHeaders(sym, { waitMs: 0 }),
        });
        if (!res.ok)
            return;
        const json = await res.json();
        const src = String(json?.source ?? '');
        if (src === 'mock' || src === 'unavailable')
            return;
        const close = Number(json?.candle?.close);
        if (Number.isFinite(close))
            applyObservedPrecision(sym, close);
    }
    catch { }
}
