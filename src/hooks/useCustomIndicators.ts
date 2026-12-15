'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { BACKEND_URL } from '@/lib/api';
import { clerkUserKey } from '@/lib/clerkUserKey';
import { useChartStore } from '@/stores/chartStore';
import { registerCustomIndicators, unregisterCustomIndicator, customIndicatorId, pruneOrphanCustomIds, type CustomIndicatorStyle, } from '@tp/indicators';
import { onCustomIndicatorChange } from '@/lib/customIndicatorsBus';
import { toCustomIndicatorDef } from '@/lib/codeIndicatorChart';
import { publishDrawStyles } from '@/lib/indicatorOutputStyle';
import { getCodeSeries } from '@/hooks/useCodeIndicatorSeries';
export interface CustomIndicatorRow {
    id: string;
    name: string;
    formula: string;
    params: Record<string, number> | null;
    style: CustomIndicatorStyle | null;
    origin: string;
    kind?: 'formula' | 'code';
    code?: string | null;
    outputs?: string[];
    created_at?: string;
    updated_at?: string;
}
export interface CustomApiResult {
    status: number;
    body: any;
}
export interface CustomIndicatorInput {
    name?: string;
    formula?: string;
    params?: Record<string, number>;
    style?: CustomIndicatorStyle;
    kind?: 'code';
    code?: string;
}
export interface UseCustomIndicatorsReturn {
    enabled: boolean;
    loaded: boolean;
    customs: CustomIndicatorRow[];
    refresh: () => Promise<void>;
    remove: (id: string, opts?: {
        force?: boolean;
    }) => Promise<CustomApiResult>;
    create: (input: CustomIndicatorInput) => Promise<CustomApiResult>;
    update: (id: string, input: CustomIndicatorInput) => Promise<CustomApiResult>;
    validate: (formula: string) => Promise<CustomApiResult>;
    preview: (formula: string, symbol: string, timeframe: string, opts?: {
        limit?: number;
        params?: Record<string, number>;
    }) => Promise<CustomApiResult>;
}
function pruneAndResetActive(validCustomIds: ReadonlySet<string>): void {
    const st = useChartStore.getState();
    const active = Array.isArray(st.activeIndicators) ? st.activeIndicators : [];
    const { kept } = pruneOrphanCustomIds(active, validCustomIds);
    useChartStore.setState({ activeIndicators: [...kept] });
}
export function useCustomIndicators(): UseCustomIndicatorsReturn {
    const { isLoaded: clerkLoaded, isSignedIn, user } = useUser();
    const [enabled, setEnabled] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [customs, setCustoms] = useState<CustomIndicatorRow[]>([]);
    const registeredRef = useRef<Set<string>>(new Set());
    const userRef = useRef(user);
    userRef.current = user;
    const userKey = clerkUserKey(user);
    const getToken = useCallback(async (): Promise<string | null> => {
        try {
            const session = (userRef.current as any)?.getToken;
            if (typeof session === 'function')
                return await session();
            const w = typeof window !== 'undefined' ? (window as any).Clerk : null;
            if (w?.session?.getToken)
                return await w.session.getToken();
        }
        catch { }
        return null;
    }, [userKey]);
    const refresh = useCallback(async () => {
        if (!clerkLoaded)
            return;
        if (!isSignedIn) {
            setEnabled(false);
            setCustoms([]);
            setLoaded(true);
            return;
        }
        try {
            const token = await getToken();
            const res = await fetch(`${BACKEND_URL}/api/custom_indicators`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            if (res.status === 404) {
                setEnabled(false);
                setCustoms([]);
                setLoaded(true);
                return;
            }
            if (!res.ok) {
                setEnabled(false);
                setLoaded(true);
                return;
            }
            const body = await res.json().catch(() => ({}));
            const rows: CustomIndicatorRow[] = Array.isArray(body?.customIndicators)
                ? body.customIndicators
                : [];
            registerCustomIndicators(rows.map(toCustomIndicatorDef), { getCodeSeries });
            publishDrawStyles(rows);
            const validIds = new Set(rows.map((r) => customIndicatorId(r.id)));
            for (const old of registeredRef.current) {
                if (!validIds.has(old))
                    unregisterCustomIndicator(old);
            }
            registeredRef.current = validIds;
            pruneAndResetActive(validIds);
            setEnabled(true);
            setCustoms(rows);
            setLoaded(true);
        }
        catch {
            setEnabled(false);
            setLoaded(true);
        }
    }, [clerkLoaded, isSignedIn, getToken]);
    const remove = useCallback(async (id: string, opts: {
        force?: boolean;
    } = {}): Promise<{
        status: number;
        body: any;
    }> => {
        const token = await getToken();
        const qs = opts.force ? '?force=true' : '';
        const res = await fetch(`${BACKEND_URL}/api/custom_indicators/${id}${qs}`, {
            method: 'DELETE',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
            const fullId = customIndicatorId(id);
            unregisterCustomIndicator(fullId);
            registeredRef.current.delete(fullId);
            pruneAndResetActive(new Set(registeredRef.current));
            setCustoms((prev) => prev.filter((r) => customIndicatorId(r.id) !== fullId));
        }
        return { status: res.status, body };
    }, [getToken]);
    const authedJson = useCallback(async (path: string, method: 'POST' | 'PATCH', payload: unknown): Promise<{
        status: number;
        body: any;
    }> => {
        try {
            const token = await getToken();
            const res = await fetch(`${BACKEND_URL}${path}`, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify(payload ?? {}),
            });
            const body = await res.json().catch(() => ({}));
            return { status: res.status, body };
        }
        catch {
            return { status: 0, body: { error: 'network_error' } };
        }
    }, [getToken]);
    const create = useCallback(async (input: CustomIndicatorInput) => {
        const r = await authedJson('/api/custom_indicators', 'POST', input);
        if (r.status === 201)
            await refresh();
        return r;
    }, [authedJson, refresh]);
    const update = useCallback(async (id: string, input: CustomIndicatorInput) => {
        const r = await authedJson(`/api/custom_indicators/${id}`, 'PATCH', input);
        if (r.status === 200)
            await refresh();
        return r;
    }, [authedJson, refresh]);
    const validate = useCallback((formula: string) => authedJson('/api/custom_indicators/validate', 'POST', { formula }), [authedJson]);
    const preview = useCallback((formula: string, symbol: string, timeframe: string, opts: {
        limit?: number;
        params?: Record<string, number>;
    } = {}) => authedJson('/api/custom_indicators/preview', 'POST', {
        formula, symbol, timeframe,
        ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
        ...(opts.params !== undefined ? { params: opts.params } : {}),
    }), [authedJson]);
    useEffect(() => { void refresh(); }, [refresh]);
    useEffect(() => onCustomIndicatorChange(() => { void refresh(); }), [refresh]);
    return { enabled, loaded, customs, refresh, remove, create, update, validate, preview };
}
