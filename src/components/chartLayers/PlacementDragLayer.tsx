'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { LayerPlacement } from '@tp/types';
import { getIndicator } from '@tp/indicators';
import { getLastChartFrame } from '@/lib/chartLayers/frameBus';
import type { ChartFrameLayout } from '@/lib/chartLayers/types';
import { usePaneLayoutStore } from '@/stores/paneLayoutStore';
import { useChartStore, type ActiveIndicator } from '@/stores/chartStore';
import { cssVars, glass, motion, radius } from '@/lib/designTokens';
import { paneLabel } from '@/components/indicators/PlacementControls';
import { applyPlacementInput, capturePlacementPrev, isChartLayerId, isPlaceableChartLayer, isProfileIndicatorId, nextFreePane, restorePlacement, WIDTH_PCT_MAX, WIDTH_PCT_MIN, type PaneLayoutReason, type PlacementPrevState, } from '@/lib/paneLayout';
export const PLACEMENT_KEY_ATTR = 'data-placement-key';
export const DRAG_THRESHOLD_PX = 6;
export const UNDO_TOAST_MS = 6000;
export const UNDO_TOAST_BOTTOM_PX = 66;
export const UNDO_TOAST_LEFT_PX = 58;
export function placementDragSourceProps(key: string, on: boolean): Record<string, string> {
    return on ? { [PLACEMENT_KEY_ATTR]: key } : {};
}
export type DropPaneId = 'main' | 'vol' | number;
export interface DropPane {
    id: DropPaneId;
    y: number;
    h: number;
}
type LayoutWithPanes = ChartFrameLayout & {
    panes?: ReadonlyArray<{
        id: DropPaneId;
        y: number;
        h: number;
    }>;
};
export function panesFromLayout(layout: ChartFrameLayout): DropPane[] {
    const withPanes = layout as LayoutWithPanes;
    if (Array.isArray(withPanes.panes) && withPanes.panes.length > 0) {
        return withPanes.panes.map((p) => ({ id: p.id, y: p.y, h: p.h }));
    }
    const out: DropPane[] = [{ id: 'main', y: 0, h: layout.mainH }];
    if (layout.volH > 0)
        out.push({ id: 'vol', y: layout.volY, h: layout.volH });
    layout.subPanes.forEach((p, k) => out.push({ id: p, y: layout.subStartY + k * layout.subH, h: layout.subH }));
    return out;
}
export interface DropRules {
    allowVol: boolean;
    mainOnly: boolean;
    freshPane: number | null;
}
export interface DropTarget {
    pane: DropPaneId;
    side: 'left' | 'right';
    rect: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
}
export function resolveDrop(layout: ChartFrameLayout, x: number, y: number, rules: DropRules): DropTarget | null {
    const w = layout.chartW;
    if (!(x >= 0 && x < w) || !(y >= 0 && y < layout.H))
        return null;
    const half = w / 2;
    const side: 'left' | 'right' = x < half ? 'left' : 'right';
    const rx = side === 'left' ? 0 : half;
    if (y >= layout.timeY) {
        if (rules.mainOnly || rules.freshPane === null)
            return null;
        return { pane: rules.freshPane, side, rect: { x: rx, y: layout.timeY, w: half, h: layout.H - layout.timeY } };
    }
    const pane = panesFromLayout(layout).find((p) => y >= p.y && y < p.y + p.h);
    if (!pane)
        return null;
    if (pane.id === 'vol' && !rules.allowVol)
        return null;
    if (rules.mainOnly && pane.id !== 'main')
        return null;
    return { pane: pane.id, side, rect: { x: rx, y: pane.y, w: half, h: pane.h } };
}
export function sdDefaultWidthPct(): number {
    const d = getIndicator('sd_volume_profile')?.params.find((p) => p.key === 'profile_width')?.default;
    return typeof d === 'number' && Number.isFinite(d) ? Math.round(d * 100) : 32;
}
export function dragRulesFor(key: string, activeIndicators: readonly ActiveIndicator[], placements: Readonly<Record<string, LayerPlacement>>, layout: ChartFrameLayout): {
    rules: DropRules;
    base: {
        widthPct: number;
        zOverride?: number;
    };
} | null {
    const inUse = new Set<number>(layout.subPanes);
    for (const p of Object.values(placements))
        if (typeof p.pane === 'number')
            inUse.add(p.pane);
    const freshPane = nextFreePane([...inUse]);
    if (isChartLayerId(key)) {
        if (!isPlaceableChartLayer(key))
            return null;
        const cur = placements[key];
        return {
            rules: { allowVol: true, mainOnly: false, freshPane },
            base: { widthPct: cur?.widthPct ?? WIDTH_PCT_MAX, ...(cur?.zOverride !== undefined ? { zOverride: cur.zOverride } : {}) },
        };
    }
    const inst = activeIndicators.find((a) => a && a.instanceId === key);
    if (!inst)
        return null;
    if (isProfileIndicatorId(inst.id)) {
        const pw = inst.params?.profile_width;
        const widthPct = inst.id === 'sd_volume_profile'
            ? (typeof pw === 'number' && Number.isFinite(pw) ? Math.round(pw * 100) : sdDefaultWidthPct())
            : placements[key]?.widthPct ?? 28;
        return { rules: { allowVol: false, mainOnly: true, freshPane: null }, base: { widthPct: Math.min(WIDTH_PCT_MAX, Math.max(WIDTH_PCT_MIN, widthPct)) } };
    }
    return { rules: { allowVol: false, mainOnly: false, freshPane }, base: { widthPct: WIDTH_PCT_MAX } };
}
interface Pending {
    key: string;
    label: string;
    sx: number;
    sy: number;
}
interface DragView {
    label: string;
    x: number;
    y: number;
    target: DropTarget | null;
    zones: DropTarget[];
}
interface Toast {
    text: string;
    undo: PlacementPrevState | null;
}
function reasonKey(reason: PaneLayoutReason | undefined): string {
    switch (reason) {
        case 'invalid_params':
        case 'invalid_value':
        case 'unknown_layer':
        case 'not_placeable':
        case 'unsupported_pane':
        case 'z_conflict':
        case 'not_active':
        case 'cap_reached':
            return `placement.reason.${reason}`;
        default:
            return 'placement.reason.generic';
    }
}
export const PlacementDragLayer: React.FC = () => {
    const t = useTranslations('common');
    const rootRef = useRef<HTMLDivElement>(null);
    const [drag, setDrag] = useState<DragView | null>(null);
    const [toast, setToast] = useState<Toast | null>(null);
    const tRef = useRef(t);
    tRef.current = t;
    useEffect(() => {
        if (!toast)
            return;
        const id = setTimeout(() => setToast(null), UNDO_TOAST_MS);
        return () => clearTimeout(id);
    }, [toast]);
    useEffect(() => {
        let pending: Pending | null = null;
        let active = false;
        let prevCursor = '';
        let prevSelect = '';
        const container = () => rootRef.current?.parentElement ?? null;
        const local = (clientX: number, clientY: number) => {
            const r = rootRef.current?.getBoundingClientRect();
            return r ? { x: clientX - r.left, y: clientY - r.top } : null;
        };
        const context = (key: string) => {
            const frame = getLastChartFrame();
            if (!frame)
                return null;
            const layout = frame.layout;
            const chart = useChartStore.getState();
            const store = usePaneLayoutStore.getState();
            const list = Array.isArray(chart.activeIndicators) ? chart.activeIndicators : [];
            const r = dragRulesFor(key, list, store.placements, layout);
            return r ? { layout, ...r } : null;
        };
        const zonesFor = (layout: ChartFrameLayout, rules: DropRules): DropTarget[] => {
            const out: DropTarget[] = [];
            const half = layout.chartW / 2;
            for (const p of panesFromLayout(layout)) {
                const probe = resolveDrop(layout, 1, p.y + Math.max(0, p.h / 2), rules);
                if (!probe)
                    continue;
                out.push({ pane: p.id, side: 'left', rect: { x: 0, y: p.y, w: half, h: p.h } });
                out.push({ pane: p.id, side: 'right', rect: { x: half, y: p.y, w: half, h: p.h } });
            }
            if (rules.freshPane !== null && !rules.mainOnly) {
                const h = layout.H - layout.timeY;
                out.push({ pane: rules.freshPane, side: 'left', rect: { x: 0, y: layout.timeY, w: half, h } });
                out.push({ pane: rules.freshPane, side: 'right', rect: { x: half, y: layout.timeY, w: half, h } });
            }
            return out;
        };
        const endDrag = () => {
            pending = null;
            if (active) {
                document.body.style.cursor = prevCursor;
                document.body.style.userSelect = prevSelect;
            }
            active = false;
            setDrag(null);
        };
        const onDown = (e: PointerEvent) => {
            if (e.button !== 0)
                return;
            const tgt = e.target instanceof Element ? e.target : null;
            const el = tgt?.closest(`[${PLACEMENT_KEY_ATTR}]`);
            if (!el || !tgt)
                return;
            if (tgt.closest('button, input, select, a'))
                return;
            const c = container();
            if (!c || !c.contains(el))
                return;
            const key = el.getAttribute(PLACEMENT_KEY_ATTR);
            if (!key)
                return;
            pending = { key, label: (el.textContent ?? '').trim().slice(0, 40), sx: e.clientX, sy: e.clientY };
        };
        const onMove = (e: PointerEvent) => {
            if (!pending)
                return;
            if (!active) {
                if (Math.hypot(e.clientX - pending.sx, e.clientY - pending.sy) < DRAG_THRESHOLD_PX)
                    return;
                active = true;
                prevCursor = document.body.style.cursor;
                prevSelect = document.body.style.userSelect;
                document.body.style.cursor = 'grabbing';
                document.body.style.userSelect = 'none';
                setToast(null);
            }
            const ctx = context(pending.key);
            const p = local(e.clientX, e.clientY);
            if (!ctx || !p) {
                setDrag({ label: pending.label, x: p?.x ?? 0, y: p?.y ?? 0, target: null, zones: [] });
                return;
            }
            setDrag({
                label: pending.label, x: p.x, y: p.y,
                target: resolveDrop(ctx.layout, p.x, p.y, ctx.rules),
                zones: zonesFor(ctx.layout, ctx.rules),
            });
        };
        const onUp = (e: PointerEvent) => {
            const p0 = pending;
            const wasActive = active;
            if (!p0)
                return;
            endDrag();
            if (!wasActive)
                return;
            const tr = tRef.current;
            const ctx = context(p0.key);
            const p = local(e.clientX, e.clientY);
            const target = ctx && p ? resolveDrop(ctx.layout, p.x, p.y, ctx.rules) : null;
            if (!ctx || !target) {
                setToast({ text: tr('placement.drag.invalid'), undo: null });
                return;
            }
            const input: Record<string, unknown> = {
                layer: p0.key, pane: target.pane, side: target.side, widthPct: ctx.base.widthPct,
                ...(ctx.base.zOverride !== undefined ? { zOverride: ctx.base.zOverride } : {}),
            };
            const store = usePaneLayoutStore.getState();
            const chart = useChartStore.getState();
            const prev = capturePlacementPrev(input, store, chart);
            const res = applyPlacementInput(input, store, chart);
            if (!res.applied) {
                setToast({ text: tr(reasonKey(res.reason)), undo: null });
                return;
            }
            setToast({ text: tr('placement.drag.moved', { pane: paneLabel(tr, target.pane) }), undo: prev });
        };
        const onCancel = () => { if (pending)
            endDrag(); };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && pending)
            endDrag(); };
        document.addEventListener('pointerdown', onDown, true);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        window.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onDown, true);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onCancel);
            window.removeEventListener('keydown', onKey);
            if (active) {
                document.body.style.cursor = prevCursor;
                document.body.style.userSelect = prevSelect;
            }
        };
    }, []);
    const undo = () => {
        const prev = toast?.undo;
        setToast(null);
        if (!prev)
            return;
        const res = restorePlacement(prev, usePaneLayoutStore.getState(), useChartStore.getState());
        if (!res.applied)
            setToast({ text: t(reasonKey(res.reason)), undo: null });
    };
    return (<div ref={rootRef} aria-hidden={drag ? undefined : true} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {drag && drag.zones.map((z) => {
            const hot = drag.target !== null && drag.target.pane === z.pane && drag.target.side === z.side;
            return (<div key={`${String(z.pane)}:${z.side}`} style={{
                    position: 'absolute', left: z.rect.x, top: z.rect.y, width: z.rect.w, height: z.rect.h,
                    boxSizing: 'border-box',
                    border: `1px dashed ${hot ? cssVars.blue : cssVars.border}`,
                    background: hot ? `color-mix(in srgb, ${cssVars.blue} 12%, transparent)` : 'transparent',
                    transition: `background ${motion.durFast} ${motion.easeOut}`,
                }}/>);
        })}
      {drag && (<div role="status" style={{
                position: 'absolute', left: drag.x + 12, top: drag.y + 12, maxWidth: 240,
                padding: '3px 8px', borderRadius: radius.md,
                background: glass.bgStrong, border: `1px solid ${glass.border}`,
                fontSize: 11, color: drag.target ? cssVars.text : cssVars.textMuted, whiteSpace: 'nowrap',
            }}>
          {drag.target ? t('placement.moveTo', { pane: paneLabel(t, drag.target.pane) }) : t('placement.drag.hint')}
          <span style={{ marginLeft: 6, color: cssVars.textMuted }}>{t('placement.drag.cancel')}</span>
        </div>)}
      {toast && (<div role="status" style={{
                position: 'absolute', left: UNDO_TOAST_LEFT_PX, bottom: UNDO_TOAST_BOTTOM_PX, pointerEvents: 'auto',
                display: 'inline-flex', alignItems: 'center', gap: 10,
                padding: '4px 10px', borderRadius: radius.md,
                background: glass.bgStrong, border: `1px solid ${glass.border}`,
                fontSize: 11, color: cssVars.text,
            }}>
          <span>{toast.text}</span>
          {toast.undo && (<button type="button" onClick={undo} style={{ border: 'none', background: 'transparent', color: cssVars.blue, cursor: 'pointer', fontSize: 11, fontWeight: 600, padding: 0 }}>
              {t('placement.undo')}
            </button>)}
        </div>)}
    </div>);
};
export default PlacementDragLayer;
