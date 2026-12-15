'use client';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { DRAWING_TOOLS_WITH_LABEL } from '@/lib/drawingToolLabels';
import { isRailGroupId, type RailGroupId } from '@/lib/drawingRailGroups';
export const DRAWING_FAVORITES_KEY = 'tradingproof_drawing_favorites_v1';
export interface FavBarPos {
    x: number;
    y: number;
}
interface DrawingFavoritesState {
    tools: string[];
    lastByGroup: Partial<Record<RailGroupId, string>>;
    barPos: FavBarPos | null;
    barHidden: boolean;
    railMounted: boolean;
    toggleFavorite: (tool: string) => void;
    setLastTool: (group: RailGroupId, tool: string) => void;
    setBarPos: (pos: FavBarPos | null) => void;
    setBarHidden: (hidden: boolean) => void;
    setRailMounted: (mounted: boolean) => void;
}
const FAVORITABLE: ReadonlySet<string> = new Set(DRAWING_TOOLS_WITH_LABEL.filter((t) => t !== 'none'));
export function isFavoritableTool(tool: unknown): tool is string {
    return typeof tool === 'string' && FAVORITABLE.has(tool);
}
export function sanitizeFavorites(raw: unknown): Pick<DrawingFavoritesState, 'tools' | 'lastByGroup' | 'barPos' | 'barHidden'> {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const tools: string[] = [];
    if (Array.isArray(r.tools)) {
        for (const t of r.tools)
            if (isFavoritableTool(t) && !tools.includes(t))
                tools.push(t);
    }
    const lastByGroup: Partial<Record<RailGroupId, string>> = {};
    if (r.lastByGroup && typeof r.lastByGroup === 'object') {
        for (const [g, t] of Object.entries(r.lastByGroup as Record<string, unknown>)) {
            if (isRailGroupId(g) && isFavoritableTool(t))
                lastByGroup[g] = t;
        }
    }
    const p = r.barPos as {
        x?: unknown;
        y?: unknown;
    } | null | undefined;
    const barPos = p && typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y)
        ? { x: p.x, y: p.y }
        : null;
    return { tools, lastByGroup, barPos, barHidden: r.barHidden === true };
}
const safeLocalStorage: StateStorage = {
    getItem: (name) => {
        try {
            return globalThis.localStorage.getItem(name);
        }
        catch {
            return null;
        }
    },
    setItem: (name, value) => {
        try {
            globalThis.localStorage.setItem(name, value);
        }
        catch { }
    },
    removeItem: (name) => {
        try {
            globalThis.localStorage.removeItem(name);
        }
        catch { }
    },
};
export const useDrawingFavoritesStore = create<DrawingFavoritesState>()(persist((set) => ({
    tools: [],
    lastByGroup: {},
    barPos: null,
    barHidden: false,
    railMounted: false,
    toggleFavorite: (tool) => set((s) => {
        if (!isFavoritableTool(tool))
            return s;
        if (s.tools.includes(tool))
            return { tools: s.tools.filter((t) => t !== tool) };
        return { tools: [...s.tools, tool], barHidden: false };
    }),
    setLastTool: (group, tool) => set((s) => {
        if (!isRailGroupId(group) || !isFavoritableTool(tool) || s.lastByGroup[group] === tool)
            return s;
        return { lastByGroup: { ...s.lastByGroup, [group]: tool } };
    }),
    setBarPos: (pos) => set({
        barPos: pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) ? { x: pos.x, y: pos.y } : null,
    }),
    setBarHidden: (barHidden) => set({ barHidden }),
    setRailMounted: (railMounted) => set((s) => (s.railMounted === railMounted ? s : { railMounted })),
}), {
    name: DRAWING_FAVORITES_KEY,
    version: 1,
    storage: createJSONStorage(() => safeLocalStorage),
    partialize: (s) => ({ tools: s.tools, lastByGroup: s.lastByGroup, barPos: s.barPos, barHidden: s.barHidden }),
    merge: (persisted, current) => ({ ...current, ...sanitizeFavorites(persisted) }),
}));
export const selectFavoriteTools = (s: DrawingFavoritesState): string[] => s.tools;
export const selectFavoriteCount = (s: DrawingFavoritesState): number => s.tools.length;
export const selectRailMounted = (s: DrawingFavoritesState): boolean => s.railMounted;
