'use client';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { sanitizeBarPos, type BarLayout, type BarPos } from '@/lib/drawingActionBarPos';
import { clampDrawingOpacity, isDrawingColor } from '@/lib/drawingStyleValues';
import { sanitizeFibLevels } from '@/lib/fibLevelsEdit';
export const DRAWING_VIEW_KEY = 'tradingproof_drawing_view_v1';
export interface ActionBarPosByLayout {
    desktop: BarPos | null;
    mobile: BarPos | null;
}
export type ToolDefaultStyle = 'solid' | 'dashed' | 'dotted';
export interface ToolDefaultFibLevel {
    value: number;
    visible: boolean;
    color: string;
    lineWidth: number;
}
export interface ToolDefault {
    color?: string;
    lineWidth?: number;
    style?: ToolDefaultStyle;
    opacity?: number;
    fibLevels?: ToolDefaultFibLevel[];
    fibSingleColor?: string | null;
    fibGradient?: boolean;
    fibBandAlpha?: number;
    fibExtendLeft?: boolean;
    fibExtendRight?: boolean;
    fibLabelAlign?: 'left' | 'center' | 'right';
    fibLogScale?: boolean;
    savedAt?: number;
}
interface DrawingViewState {
    actionBarPos: ActionBarPosByLayout;
    toolDefaults: Record<string, ToolDefault>;
    hideAll: boolean;
    lockAll: boolean;
    lockAllPending: boolean;
    lockAllOwner: string | null;
    setActionBarPos: (layout: BarLayout, pos: BarPos | null) => void;
    setToolDefault: (tool: string, def: ToolDefault | null) => void;
    setHideAll: (hideAll: boolean) => void;
    setLockAll: (lockAll: boolean) => void;
    setLockAllPending: (pending: boolean) => void;
    claimLockAll: (owner: string) => void;
}
const OWNER_ID = /^[A-Za-z0-9_-]{1,128}$/;
const TOOL_ID = /^[a-z][a-z0-9_]{0,39}$/;
const STYLES: ReadonlySet<string> = new Set(['solid', 'dashed', 'dotted']);
const LABEL_ALIGNS: ReadonlySet<string> = new Set(['left', 'center', 'right']);
const MAX_TOOL_DEFAULTS = 64;
const MAX_LINE_WIDTH = 12;
export function sanitizeToolDefault(raw: unknown): ToolDefault | null {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw as Record<string, unknown>;
    const out: ToolDefault = {};
    if (typeof r.color === 'string' && isDrawingColor(r.color.trim()))
        out.color = r.color.trim();
    if (typeof r.lineWidth === 'number' && Number.isInteger(r.lineWidth) && r.lineWidth >= 1 && r.lineWidth <= MAX_LINE_WIDTH)
        out.lineWidth = r.lineWidth;
    if (typeof r.style === 'string' && STYLES.has(r.style))
        out.style = r.style as ToolDefaultStyle;
    if (typeof r.opacity === 'number' && Number.isFinite(r.opacity) && r.opacity >= 0 && r.opacity <= 1)
        out.opacity = clampDrawingOpacity(r.opacity);
    const levels = sanitizeFibLevels(r.fibLevels);
    if (levels)
        out.fibLevels = levels;
    if (r.fibSingleColor === null)
        out.fibSingleColor = null;
    else if (typeof r.fibSingleColor === 'string' && isDrawingColor(r.fibSingleColor.trim()))
        out.fibSingleColor = r.fibSingleColor.trim();
    if (typeof r.fibGradient === 'boolean')
        out.fibGradient = r.fibGradient;
    if (typeof r.fibBandAlpha === 'number' && Number.isFinite(r.fibBandAlpha) && r.fibBandAlpha >= 0 && r.fibBandAlpha <= 1)
        out.fibBandAlpha = r.fibBandAlpha;
    if (typeof r.fibExtendLeft === 'boolean')
        out.fibExtendLeft = r.fibExtendLeft;
    if (typeof r.fibExtendRight === 'boolean')
        out.fibExtendRight = r.fibExtendRight;
    if (typeof r.fibLabelAlign === 'string' && LABEL_ALIGNS.has(r.fibLabelAlign))
        out.fibLabelAlign = r.fibLabelAlign as ToolDefault['fibLabelAlign'];
    if (typeof r.fibLogScale === 'boolean')
        out.fibLogScale = r.fibLogScale;
    if (Object.keys(out).length > 0 && typeof r.savedAt === 'number' && Number.isFinite(r.savedAt) && r.savedAt > 0)
        out.savedAt = Math.round(r.savedAt);
    return Object.keys(out).length > 0 ? out : null;
}
export function sanitizeDrawingView(raw: unknown): Pick<DrawingViewState, 'actionBarPos' | 'toolDefaults' | 'hideAll' | 'lockAll' | 'lockAllPending' | 'lockAllOwner'> {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const pos = (r.actionBarPos && typeof r.actionBarPos === 'object' ? r.actionBarPos : {}) as Record<string, unknown>;
    const toolDefaults: Record<string, ToolDefault> = {};
    if (r.toolDefaults && typeof r.toolDefaults === 'object' && !Array.isArray(r.toolDefaults)) {
        for (const [tool, def] of Object.entries(r.toolDefaults as Record<string, unknown>)) {
            if (Object.keys(toolDefaults).length >= MAX_TOOL_DEFAULTS)
                break;
            if (!TOOL_ID.test(tool))
                continue;
            const clean = sanitizeToolDefault(def);
            if (clean)
                toolDefaults[tool] = clean;
        }
    }
    return {
        actionBarPos: { desktop: sanitizeBarPos(pos.desktop), mobile: sanitizeBarPos(pos.mobile) },
        toolDefaults,
        hideAll: r.hideAll === true,
        lockAll: r.lockAll === true,
        lockAllPending: r.lockAllPending === true,
        lockAllOwner: typeof r.lockAllOwner === 'string' && OWNER_ID.test(r.lockAllOwner) ? r.lockAllOwner : null,
    };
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
export const useDrawingViewStore = create<DrawingViewState>()(persist((set) => ({
    actionBarPos: { desktop: null, mobile: null },
    toolDefaults: {},
    hideAll: false,
    lockAll: false,
    lockAllPending: false,
    lockAllOwner: null,
    setActionBarPos: (layout, pos) => set((s) => {
        if (layout !== 'desktop' && layout !== 'mobile')
            return s;
        const clean = pos === null ? null : sanitizeBarPos(pos);
        const cur = s.actionBarPos[layout];
        if (cur === clean || (cur && clean && cur.x === clean.x && cur.y === clean.y))
            return s;
        return { actionBarPos: { ...s.actionBarPos, [layout]: clean } };
    }),
    setToolDefault: (tool, def) => set((s) => {
        if (!TOOL_ID.test(tool))
            return s;
        if (def === null) {
            if (!(tool in s.toolDefaults))
                return s;
            const next = { ...s.toolDefaults };
            delete next[tool];
            return { toolDefaults: next };
        }
        const clean = sanitizeToolDefault(def);
        if (!clean)
            return s;
        if (!(tool in s.toolDefaults) && Object.keys(s.toolDefaults).length >= MAX_TOOL_DEFAULTS)
            return s;
        return { toolDefaults: { ...s.toolDefaults, [tool]: clean } };
    }),
    setHideAll: (hideAll) => set((s) => (s.hideAll === (hideAll === true) ? s : { hideAll: hideAll === true })),
    setLockAll: (lockAll) => set((s) => (s.lockAll === (lockAll === true) ? s : { lockAll: lockAll === true })),
    setLockAllPending: (pending) => set((s) => (s.lockAllPending === (pending === true) ? s : { lockAllPending: pending === true })),
    claimLockAll: (owner) => set((s) => {
        if (typeof owner !== 'string' || !OWNER_ID.test(owner) || s.lockAllOwner === owner)
            return s;
        return s.lockAllOwner === null
            ? { lockAllOwner: owner }
            : { lockAllOwner: owner, lockAll: false, lockAllPending: false };
    }),
}), {
    name: DRAWING_VIEW_KEY,
    version: 1,
    storage: createJSONStorage(() => safeLocalStorage),
    partialize: (s) => ({ actionBarPos: s.actionBarPos, toolDefaults: s.toolDefaults, hideAll: s.hideAll, lockAll: s.lockAll, lockAllPending: s.lockAllPending, lockAllOwner: s.lockAllOwner }),
    merge: (persisted, current) => (persisted && typeof persisted === 'object'
        ? { ...current, ...sanitizeDrawingView(persisted) }
        : current),
}));
export const selectHideAll = (s: DrawingViewState): boolean => s.hideAll;
export const selectLockAll = (s: DrawingViewState): boolean => s.lockAll;
export const selectActionBarPosDesktop = (s: DrawingViewState): BarPos | null => s.actionBarPos.desktop;
export const selectActionBarPosMobile = (s: DrawingViewState): BarPos | null => s.actionBarPos.mobile;
const toolDefaultSelectors = new Map<string, (s: DrawingViewState) => ToolDefault | null>();
export function selectToolDefault(tool: string): (s: DrawingViewState) => ToolDefault | null {
    let sel = toolDefaultSelectors.get(tool);
    if (!sel) {
        sel = (s) => s.toolDefaults[tool] ?? null;
        toolDefaultSelectors.set(tool, sel);
    }
    return sel;
}
export function _resetDrawingViewForTests(): void {
    useDrawingViewStore.setState({ actionBarPos: { desktop: null, mobile: null }, toolDefaults: {}, hideAll: false, lockAll: false, lockAllPending: false, lockAllOwner: null });
}
