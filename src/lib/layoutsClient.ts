import type { WorkspaceLayoutState } from '@/lib/workspaceLayouts';
export interface LayoutRequest {
    path: string;
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
}
const BASE = '/api/users/me/layouts';
const idPath = (id: string) => `${BASE}/${encodeURIComponent(id)}`;
export function listLayoutsReq(): LayoutRequest {
    return { path: BASE, method: 'GET' };
}
export function createLayoutReq(name: string, state: WorkspaceLayoutState): LayoutRequest {
    return { path: BASE, method: 'POST', body: { name, state } };
}
export function renameLayoutReq(id: string, name: string): LayoutRequest {
    return { path: idPath(id), method: 'PUT', body: { name } };
}
export function saveLayoutStateReq(id: string, state: WorkspaceLayoutState): LayoutRequest {
    return { path: idPath(id), method: 'PUT', body: { state } };
}
export function deleteLayoutReq(id: string): LayoutRequest {
    return { path: idPath(id), method: 'DELETE' };
}
export function favoriteLayoutReq(id: string, favorite: boolean): LayoutRequest {
    return { path: `${idPath(id)}/favorite`, method: 'PATCH', body: { favorite } };
}
interface ClerkWindow {
    Clerk?: {
        session?: {
            getToken?: () => Promise<string>;
        };
    };
}
export async function getClerkToken(user: unknown): Promise<string | null> {
    try {
        const u = user as {
            getToken?: () => Promise<string>;
        } | null;
        if (u && typeof u.getToken === 'function')
            return await u.getToken();
        const w = typeof window !== 'undefined' ? (window as ClerkWindow).Clerk : null;
        if (w?.session?.getToken)
            return await w.session.getToken();
    }
    catch { }
    return null;
}
