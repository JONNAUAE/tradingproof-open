import { BACKEND_URL } from '@/lib/api';
import { parseGammaData, type GammaData } from './paint';
import type { GammaUnderlying } from './gammaStore';
export const GAMMA_REFRESH_MS = 5 * 60 * 1000;
async function clerkToken(): Promise<string | null> {
    try {
        const w = typeof window !== 'undefined' ? (window as unknown as {
            Clerk?: {
                session?: {
                    getToken?: () => Promise<string | null>;
                };
            };
        }).Clerk : undefined;
        if (w?.session?.getToken)
            return await w.session.getToken();
    }
    catch { }
    return null;
}
export interface GammaFetchDeps {
    getToken: () => Promise<string | null>;
    fetch: (url: string, init: RequestInit) => Promise<Response>;
    baseUrl: string;
}
const browserDeps: GammaFetchDeps = { getToken: clerkToken, fetch: (u, i) => fetch(u, i), baseUrl: BACKEND_URL };
export async function fetchGamma(u: GammaUnderlying, deps: GammaFetchDeps = browserDeps): Promise<GammaData | null> {
    try {
        const token = await deps.getToken();
        if (!token)
            return null;
        const res = await deps.fetch(`${deps.baseUrl}/api/gamma?underlying=${u}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (!res.ok)
            return null;
        return parseGammaData(await res.json());
    }
    catch {
        return null;
    }
}
