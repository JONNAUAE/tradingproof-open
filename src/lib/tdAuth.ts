import { usesBinanceFallback } from '@/lib/marketDataRouting';
import { getClerkToken } from '@/lib/layoutsClient';
export const TD_AUTH_WAIT_MS = 1000;
const STEP_MS = 200;
export async function tdAuthHeaders(symbol: string, opts: {
    getToken?: () => Promise<string | null>;
    waitMs?: number;
    sleep?: (ms: number) => Promise<void>;
} = {}): Promise<Record<string, string>> {
    if (usesBinanceFallback(symbol))
        return {};
    const getToken = opts.getToken ?? (() => getClerkToken(null));
    const waitMs = opts.waitMs ?? TD_AUTH_WAIT_MS;
    const sleep = opts.sleep ?? ((ms: number) => new Promise<void>(r => setTimeout(r, ms)));
    let token: string | null = null;
    try {
        token = await getToken();
    }
    catch {
        token = null;
    }
    for (let waited = 0; !token && waited < waitMs; waited += STEP_MS) {
        await sleep(STEP_MS);
        try {
            token = await getToken();
        }
        catch {
            token = null;
        }
    }
    return token ? { Authorization: `Bearer ${token}` } : {};
}
