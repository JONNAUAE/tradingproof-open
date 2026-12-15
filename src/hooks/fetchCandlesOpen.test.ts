import { afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { fetchCandles, OPEN_CANDLES_TIMEOUT_MS } from './useMarketData';
import { encodeOpenSymbol } from '@/open/symbols';
import { installOpenRegistry } from '@/open/registry';
const OC = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' });
const CG = encodeOpenSymbol({ kind: 'coin', coinId: 'ripple' });
const realFetch = globalThis.fetch;
beforeAll(() => installOpenRegistry());
afterEach(() => { globalThis.fetch = realFetch; });
describe('fetchCandles — Open ids', () => {
    test('a backend that does not answer in time reads as "loading" with a retry', async () => {
        globalThis.fetch = (async () => { throw new DOMException('The operation timed out.', 'TimeoutError'); }) as unknown as typeof fetch;
        const r = await fetchCandles(OC, '1h');
        expect(r.source).toBe('loading');
        expect(r.candles).toEqual([]);
        expect(r.retryAfterMs).toBeGreaterThan(0);
    });
    test('a 5xx from the backend is said over the chart («server_error») and still retries (CG_ coin too)', async () => {
        globalThis.fetch = (async () => new Response('{}', { status: 502 })) as unknown as typeof fetch;
        const r = await fetchCandles(CG, '1D');
        expect(r.historyStatus).toBe('unavailable');
        expect(r.reason).toBe('server_error');
        expect(r.retryAfterMs).toBeGreaterThan(0);
    });
    test('a normal answer is untouched', async () => {
        const candles = [{ time: 1700000000000, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 }];
        globalThis.fetch = (async () => new Response(JSON.stringify({ symbol: OC, candles, source: 'coingecko', hasMore: false }), { status: 200 })) as unknown as typeof fetch;
        const r = await fetchCandles(OC, '1h');
        expect(r.source).toBe('backend');
        expect(r.candles.length).toBe(1);
    });
    test('Open ids wait long enough for a cold CoinGecko read', () => {
        expect(OPEN_CANDLES_TIMEOUT_MS).toBeGreaterThanOrEqual(8000);
    });
});
