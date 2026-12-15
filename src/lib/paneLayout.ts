import type { LayerPlacement, PaneLayoutState, PlacementState } from '@tp/types';
import type { ActiveIndicator } from '@/stores/chartStore';
import { LAYER_Z } from '@/lib/chartLayers/zIndex';
import { nextFreeSubPane } from '@tp/indicators';
export const PANE_HEIGHT_MIN = 40;
export const PANE_HEIGHT_MAX = 600;
export const WIDTH_PCT_MIN = 5;
export const WIDTH_PCT_MAX = 100;
export const Z_OVERRIDE_MIN = 0;
export const Z_OVERRIDE_MAX = 99;
export const PANE_NUMBER_MAX = 32;
export const PLACEMENTS_MAX = 64;
export const PANE_ORDER_MAX = PANE_NUMBER_MAX + 1;
export const DEFAULT_SUB_PANE_H = 90;
export const DEFAULT_VOL_H = 70;
export const PANE_ID_RE = /^(vol|[1-9]|[12][0-9]|3[0-2])$/;
export const PLACEMENT_KEY_RE = /^[A-Za-z0-9_:.-]{1,80}$/;
export const VOLUME_POSITIONS = ['top', 'bottom', 'overlay'] as const;
export type VolumePosition = (typeof VOLUME_POSITIONS)[number];
export const PLACEMENT_SIDES = ['left', 'right'] as const;
export type PlacementSide = (typeof PLACEMENT_SIDES)[number];
export const PLACEABLE_CHART_LAYERS = ['liquidations', 'trade_bubbles', 'sweeps', 'stop_run'] as const;
export type PlaceableChartLayer = (typeof PLACEABLE_CHART_LAYERS)[number];
export const NON_PLACEABLE_CHART_LAYERS = ['cluster_magnifier', 'footprint_style', 'volume', 'crosshair_sync'] as const;
export const PROFILE_INDICATOR_IDS = ['volume_profile', 'session_volume_profile', 'sd_volume_profile'] as const;
const SD_PROFILE_ID = 'sd_volume_profile';
const SD_WIDTH_PCT_MIN = 10;
const SD_WIDTH_PCT_MAX = 60;
const SD_PROFILE_WIDTH_MIN = SD_WIDTH_PCT_MIN / 100;
const SD_PROFILE_WIDTH_MAX = SD_WIDTH_PCT_MAX / 100;
export type PaneLayoutReason = 'invalid_params' | 'invalid_value' | 'unknown_layer' | 'not_placeable' | 'unsupported_pane' | 'z_conflict' | 'not_active' | 'cap_reached' | 'internal_error';
export interface PaneApplyResult {
    applied: boolean;
    reason?: PaneLayoutReason;
}
export interface PaneLayoutTarget {
    paneLayout: PaneLayoutState | null;
    placements: Readonly<Record<string, LayerPlacement>>;
    setPaneLayout(next: PaneLayoutState | null): void;
    setPlacement(key: string, placement: LayerPlacement | null): void;
}
export interface PlacementChartTarget {
    symbol: string;
    showVolume: boolean;
    activeIndicators: readonly ActiveIndicator[];
    setShowVolume(v: boolean): void;
    updateIndicator(instanceId: string, updates: Partial<ActiveIndicator>): void;
}
export interface PanePrevState {
    paneLayout: PaneLayoutState | null;
    showVolume: boolean;
}
export interface PlacementIndicatorPrev {
    instanceId: string;
    pane: number;
    params: {
        placement?: string | null;
        profile_width?: number | null;
    };
}
export interface PlacementPrevState {
    layer: string;
    placement: LayerPlacement | null;
    indicator?: PlacementIndicatorPrev;
}
function isPlainObject(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function finiteOrNull(v: unknown): number | null {
    if (typeof v === 'number')
        return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && v.trim() !== '') {
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }
    return null;
}
function boolOrNull(v: unknown): boolean | null {
    if (typeof v === 'boolean')
        return v;
    if (v === 1 || v === 0)
        return v === 1;
    if (typeof v === 'string') {
        const s = v.trim().toLowerCase();
        if (s === 'true' || s === 'on' || s === '1')
            return true;
        if (s === 'false' || s === 'off' || s === '0')
            return false;
    }
    return null;
}
const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const fail = (reason: PaneLayoutReason): {
    ok: false;
    reason: PaneLayoutReason;
} => ({ ok: false, reason });
export function paneIdOf(v: unknown): string | null {
    if (v === 'main' || v === 'vol')
        return v;
    if (typeof v === 'number') {
        return Number.isInteger(v) && v >= 1 && v <= PANE_NUMBER_MAX ? String(v) : null;
    }
    if (typeof v === 'string' && PANE_ID_RE.test(v))
        return v;
    return null;
}
export function placementPaneOf(v: unknown): LayerPlacement['pane'] | null {
    if (v === 'main' || v === 'vol')
        return v;
    const n = typeof v === 'string' && /^\d{1,2}$/.test(v) ? Number(v) : v;
    if (n === 0)
        return 'main';
    if (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= PANE_NUMBER_MAX)
        return n;
    return null;
}
function inRange(n: number, lo: number, hi: number): boolean {
    return n >= lo && n <= hi;
}
export function defaultPaneLayout(showVolume = true): PaneLayoutState {
    return { order: [], heights: {}, volume: { visible: showVolume, heightPx: DEFAULT_VOL_H, position: 'top' } };
}
export function normalizePaneLayout(layout: PaneLayoutState): PaneLayoutState {
    const order: string[] = [];
    for (const id of layout.order)
        if (id !== 'main' && !order.includes(id))
            order.push(id);
    let position = layout.volume.position;
    if (position === 'overlay') {
        const k = order.indexOf('vol');
        if (k >= 0)
            order.splice(k, 1);
    }
    else {
        const k = order.indexOf('vol');
        if (k >= 0)
            position = k === 0 ? 'top' : 'bottom';
    }
    const heights: Record<string, number> = {};
    for (const id of Object.keys(layout.heights)) {
        if (id === 'main' || id === 'vol')
            continue;
        heights[id] = layout.heights[id];
    }
    return { order, heights, volume: { visible: layout.volume.visible, heightPx: layout.volume.heightPx, position } };
}
export function sanitizePaneLayout(raw: unknown): PaneLayoutState | null {
    if (!isPlainObject(raw))
        return null;
    const vol = isPlainObject(raw.volume) ? raw.volume : null;
    if (!vol || typeof vol.visible !== 'boolean')
        return null;
    const heightPx = typeof vol.heightPx === 'number' && Number.isFinite(vol.heightPx) && inRange(vol.heightPx, PANE_HEIGHT_MIN, PANE_HEIGHT_MAX)
        ? vol.heightPx : null;
    const position = (VOLUME_POSITIONS as readonly unknown[]).includes(vol.position) ? (vol.position as VolumePosition) : null;
    if (heightPx === null || position === null)
        return null;
    const order: string[] = [];
    if (Array.isArray(raw.order)) {
        for (const id of raw.order.slice(0, PANE_ORDER_MAX)) {
            if (typeof id === 'string' && PANE_ID_RE.test(id) && !order.includes(id))
                order.push(id);
        }
    }
    const heights: Record<string, number> = {};
    if (isPlainObject(raw.heights)) {
        for (const [id, h] of Object.entries(raw.heights)) {
            if (id === 'vol' || !PANE_ID_RE.test(id))
                continue;
            if (typeof h === 'number' && Number.isFinite(h) && inRange(h, PANE_HEIGHT_MIN, PANE_HEIGHT_MAX))
                heights[id] = h;
        }
    }
    return normalizePaneLayout({ order, heights, volume: { visible: vol.visible, heightPx, position } });
}
export function samePaneLayout(a: PaneLayoutState | null, b: PaneLayoutState | null): boolean {
    if (a === b)
        return true;
    if (!a || !b)
        return false;
    if (a.order.length !== b.order.length || a.order.some((id, k) => id !== b.order[k]))
        return false;
    const ka = Object.keys(a.heights);
    if (ka.length !== Object.keys(b.heights).length)
        return false;
    if (ka.some((k) => b.heights[k] !== a.heights[k]))
        return false;
    return a.volume.visible === b.volume.visible
        && a.volume.heightPx === b.volume.heightPx
        && a.volume.position === b.volume.position;
}
export type PanePlan = {
    ok: true;
    next: PaneLayoutState;
    volumeVisible: boolean | null;
} | {
    ok: false;
    reason: PaneLayoutReason;
};
export function planPaneLayout(raw: unknown, current: PaneLayoutState | null, showVolume: boolean): PanePlan {
    if (!isPlainObject(raw))
        return fail('invalid_params');
    const hasOrder = raw.order !== undefined;
    const hasHeights = raw.heights !== undefined;
    const hasVolume = raw.volume !== undefined;
    if (!hasOrder && !hasHeights && !hasVolume)
        return fail('invalid_params');
    const base = current ?? defaultPaneLayout(showVolume);
    let order = base.order.slice();
    const heights: Record<string, number> = { ...base.heights };
    const volume = { heightPx: base.volume.heightPx, position: base.volume.position as VolumePosition };
    let volumeVisible: boolean | null = null;
    let explicitPosition = false;
    if (hasOrder) {
        if (!Array.isArray(raw.order))
            return fail('invalid_params');
        if (raw.order.length > PANE_ORDER_MAX + 1)
            return fail('invalid_value');
        const next: string[] = [];
        for (const v of raw.order) {
            const id = paneIdOf(v);
            if (id === null)
                return fail('invalid_value');
            if (id === 'main' || next.includes(id))
                continue;
            next.push(id);
        }
        order = next;
    }
    if (hasHeights) {
        if (!isPlainObject(raw.heights))
            return fail('invalid_params');
        const entries = Object.entries(raw.heights);
        if (entries.length > PANE_ORDER_MAX + 1)
            return fail('invalid_value');
        for (const [k, v] of entries) {
            const id = paneIdOf(k);
            if (id === null)
                return fail('invalid_value');
            if (id === 'main')
                continue;
            if (v === null) {
                if (id === 'vol')
                    volume.heightPx = DEFAULT_VOL_H;
                else
                    delete heights[id];
                continue;
            }
            const px = finiteOrNull(v);
            if (px === null || !inRange(px, PANE_HEIGHT_MIN, PANE_HEIGHT_MAX))
                return fail('invalid_value');
            if (id === 'vol')
                volume.heightPx = Math.round(px);
            else
                heights[id] = Math.round(px);
        }
    }
    if (hasVolume) {
        const rv = raw.volume;
        if (!isPlainObject(rv))
            return fail('invalid_params');
        let any = false;
        if (rv.visible !== undefined) {
            const b = boolOrNull(rv.visible);
            if (b === null)
                return fail('invalid_value');
            volumeVisible = b;
            any = true;
        }
        if (rv.heightPx !== undefined) {
            const px = finiteOrNull(rv.heightPx);
            if (px === null || !inRange(px, PANE_HEIGHT_MIN, PANE_HEIGHT_MAX))
                return fail('invalid_value');
            volume.heightPx = Math.round(px);
            any = true;
        }
        if (rv.position !== undefined) {
            if (!(VOLUME_POSITIONS as readonly unknown[]).includes(rv.position))
                return fail('invalid_value');
            volume.position = rv.position as VolumePosition;
            explicitPosition = true;
            any = true;
        }
        if (!any)
            return fail('invalid_params');
    }
    if (explicitPosition && !(hasOrder && order.includes('vol')))
        order = order.filter((id) => id !== 'vol');
    const next = normalizePaneLayout({
        order,
        heights,
        volume: { visible: volumeVisible ?? showVolume, heightPx: volume.heightPx, position: volume.position },
    });
    return { ok: true, next, volumeVisible };
}
export function applyPaneLayoutInput(raw: unknown, target: PaneLayoutTarget, chart: PlacementChartTarget): PaneApplyResult {
    try {
        const plan = planPaneLayout(raw, target.paneLayout, chart.showVolume);
        if (!plan.ok)
            return { applied: false, reason: plan.reason };
        if (plan.volumeVisible !== null && plan.volumeVisible !== chart.showVolume)
            chart.setShowVolume(plan.volumeVisible);
        target.setPaneLayout(plan.next);
        return { applied: true };
    }
    catch {
        return { applied: false, reason: 'internal_error' };
    }
}
export function capturePanePrev(target: PaneLayoutTarget, chart: PlacementChartTarget): PanePrevState {
    const pl = target.paneLayout;
    return {
        paneLayout: pl ? { order: pl.order.slice(), heights: { ...pl.heights }, volume: { ...pl.volume } } : null,
        showVolume: chart.showVolume,
    };
}
export function strictRestorePaneLayout(raw: unknown): PaneLayoutState | null {
    if (!isPlainObject(raw))
        return null;
    if (raw.order !== undefined && !Array.isArray(raw.order))
        return null;
    if (raw.heights !== undefined && !isPlainObject(raw.heights))
        return null;
    const order = (raw.order ?? []) as unknown[];
    const heights = (raw.heights ?? {}) as Record<string, unknown>;
    if (order.length > PANE_ORDER_MAX)
        return null;
    if (order.some((id) => typeof id !== 'string' || !PANE_ID_RE.test(id)))
        return null;
    const hk = Object.keys(heights);
    if (hk.length > PANE_NUMBER_MAX)
        return null;
    for (const id of hk) {
        if (id === 'vol' || !PANE_ID_RE.test(id))
            return null;
        const h = heights[id];
        if (typeof h !== 'number' || !Number.isFinite(h) || !inRange(h, PANE_HEIGHT_MIN, PANE_HEIGHT_MAX))
            return null;
    }
    const clean = sanitizePaneLayout(raw);
    if (!clean)
        return null;
    const vol = raw.volume as Record<string, unknown>;
    const asGiven: PaneLayoutState = {
        order: order as string[],
        heights: heights as Record<string, number>,
        volume: { visible: vol.visible as boolean, heightPx: vol.heightPx as number, position: vol.position as VolumePosition },
    };
    return samePaneLayout(clean, asGiven) ? clean : null;
}
export function restorePane(raw: unknown, target: PaneLayoutTarget, chart: PlacementChartTarget): PaneApplyResult {
    try {
        if (!isPlainObject(raw) || !hasOwn(raw, 'paneLayout'))
            return { applied: false, reason: 'invalid_params' };
        let next: PaneLayoutState | null = null;
        if (raw.paneLayout !== null) {
            next = strictRestorePaneLayout(raw.paneLayout);
            if (next === null)
                return { applied: false, reason: 'invalid_value' };
        }
        if (raw.showVolume !== undefined) {
            const b = boolOrNull(raw.showVolume);
            if (b === null)
                return { applied: false, reason: 'invalid_value' };
            if (b !== chart.showVolume)
                chart.setShowVolume(b);
        }
        target.setPaneLayout(next);
        return { applied: true };
    }
    catch {
        return { applied: false, reason: 'internal_error' };
    }
}
export function validateZOverride(slot: keyof typeof LAYER_Z, id: string, z: unknown, placements: Readonly<Record<string, LayerPlacement>>): 'invalid_value' | 'z_conflict' | null {
    if (typeof z !== 'number' || !Number.isInteger(z) || !inRange(z, Z_OVERRIDE_MIN, Z_OVERRIDE_MAX))
        return 'invalid_value';
    const table = LAYER_Z[slot] as Record<string, number>;
    for (const other of Object.keys(table)) {
        if (other === id)
            continue;
        const override = isPlaceableChartLayer(other) && hasOwn(placements, other) ? placements[other]?.zOverride : undefined;
        const eff = override ?? table[other];
        if (eff === z)
            return 'z_conflict';
    }
    return null;
}
export function validateResultingLayerZ(key: PlaceableChartLayer, zOverride: number | undefined, placements: Readonly<Record<string, LayerPlacement>>): 'invalid_value' | 'z_conflict' | null {
    const z = zOverride ?? (LAYER_Z.under as Record<string, number>)[key];
    return validateZOverride('under', key, z, placements);
}
export function enforceUniqueLayerZ(placements: Readonly<Record<string, LayerPlacement>>, prefer: readonly string[] = []): Readonly<Record<string, LayerPlacement>> {
    const dropOrder = [...PLACEABLE_CHART_LAYERS].reverse()
        .sort((a, b) => Number(prefer.includes(a)) - Number(prefer.includes(b)));
    let out: Record<string, LayerPlacement> | null = null;
    for (let guard = 0; guard <= PLACEABLE_CHART_LAYERS.length; guard++) {
        const cur: Readonly<Record<string, LayerPlacement>> = out ?? placements;
        const victim = dropOrder.find((k) => {
            const p = hasOwn(cur, k) ? cur[k] : undefined;
            return p !== undefined && p.zOverride !== undefined && validateZOverride('under', k, p.zOverride, cur) !== null;
        });
        if (!victim)
            break;
        const p = cur[victim];
        out = { ...cur, [victim]: { pane: p.pane, side: p.side, widthPct: p.widthPct } };
    }
    return out ?? placements;
}
export function orphanPlacementKeys(placements: Readonly<Record<string, LayerPlacement>>, activeIndicators: readonly ActiveIndicator[]): string[] {
    const live = new Set<string>();
    for (const a of activeIndicators)
        if (a && typeof a.instanceId === 'string')
            live.add(a.instanceId);
    return Object.keys(placements).filter((k) => !isChartLayerId(k) && !live.has(k));
}
function capReachedFor(key: string, placements: Readonly<Record<string, LayerPlacement>>, activeIndicators: readonly ActiveIndicator[]): boolean {
    if (hasOwn(placements, key))
        return false;
    return Object.keys(placements).length - orphanPlacementKeys(placements, activeIndicators).length >= PLACEMENTS_MAX;
}
function pruneOrphanPlacements(target: PaneLayoutTarget, activeIndicators: readonly ActiveIndicator[]): void {
    for (const k of orphanPlacementKeys(target.placements, activeIndicators))
        target.setPlacement(k, null);
}
export function sanitizeLayerPlacement(raw: unknown): LayerPlacement | null {
    if (!isPlainObject(raw))
        return null;
    const pane = raw.pane === 'main' || raw.pane === 'vol'
        ? raw.pane
        : (typeof raw.pane === 'number' && Number.isInteger(raw.pane) && inRange(raw.pane, 1, PANE_NUMBER_MAX) ? raw.pane : null);
    if (pane === null)
        return null;
    if (raw.side !== 'left' && raw.side !== 'right')
        return null;
    if (typeof raw.widthPct !== 'number' || !Number.isFinite(raw.widthPct) || !inRange(raw.widthPct, WIDTH_PCT_MIN, WIDTH_PCT_MAX))
        return null;
    const out: LayerPlacement = { pane, side: raw.side, widthPct: raw.widthPct };
    if (raw.zOverride !== undefined) {
        if (typeof raw.zOverride !== 'number' || !Number.isInteger(raw.zOverride) || !inRange(raw.zOverride, Z_OVERRIDE_MIN, Z_OVERRIDE_MAX))
            return null;
        out.zOverride = raw.zOverride;
    }
    return out;
}
export function sanitizePlacementEntry(key: unknown, raw: unknown): LayerPlacement | null {
    if (typeof key !== 'string' || key === '__proto__' || !PLACEMENT_KEY_RE.test(key))
        return null;
    if (isChartLayerId(key) && !isPlaceableChartLayer(key))
        return null;
    const p = sanitizeLayerPlacement(raw);
    if (!p)
        return null;
    if (p.zOverride !== undefined && !isPlaceableChartLayer(key))
        return { pane: p.pane, side: p.side, widthPct: p.widthPct };
    return p;
}
export function sanitizePlacements(raw: unknown): Record<string, LayerPlacement> {
    const out: Record<string, LayerPlacement> = {};
    if (!isPlainObject(raw))
        return out;
    let n = 0;
    for (const [key, v] of Object.entries(raw)) {
        if (n >= PLACEMENTS_MAX)
            break;
        const p = sanitizePlacementEntry(key, v);
        if (!p)
            continue;
        out[key] = p;
        n++;
    }
    return enforceUniqueLayerZ(out) as Record<string, LayerPlacement>;
}
export function sameLayerPlacement(a: LayerPlacement | null | undefined, b: LayerPlacement | null | undefined): boolean {
    if (!a || !b)
        return !a && !b;
    return a.pane === b.pane && a.side === b.side && a.widthPct === b.widthPct && a.zOverride === b.zOverride;
}
export type PlacementTargetKind = 'layer' | 'profile' | 'indicator';
export type PlacementPlan = {
    ok: true;
    key: string;
    kind: PlacementTargetKind;
    placement: LayerPlacement | null;
    indicatorUpdate?: {
        instanceId: string;
        updates: Partial<ActiveIndicator>;
    };
} | {
    ok: false;
    reason: PaneLayoutReason;
};
export function isChartLayerId(id: string): boolean {
    return (PLACEABLE_CHART_LAYERS as readonly string[]).includes(id)
        || (NON_PLACEABLE_CHART_LAYERS as readonly string[]).includes(id);
}
export function isPlaceableChartLayer(id: string): id is PlaceableChartLayer {
    return (PLACEABLE_CHART_LAYERS as readonly string[]).includes(id);
}
export function isProfileIndicatorId(id: string): boolean {
    return (PROFILE_INDICATOR_IDS as readonly string[]).includes(id);
}
export function planPlacement(raw: unknown, state: {
    placements: Readonly<Record<string, LayerPlacement>>;
    activeIndicators: readonly ActiveIndicator[];
}): PlacementPlan {
    if (!isPlainObject(raw))
        return fail('invalid_params');
    if (typeof raw.layer !== 'string')
        return fail('invalid_params');
    const key = raw.layer;
    if (!PLACEMENT_KEY_RE.test(key) || key === '__proto__')
        return fail('unknown_layer');
    if (raw.pane === undefined || raw.side === undefined || raw.widthPct === undefined)
        return fail('invalid_params');
    const pane = placementPaneOf(raw.pane);
    if (pane === null)
        return fail('invalid_value');
    if (raw.side !== 'left' && raw.side !== 'right')
        return fail('invalid_value');
    const side: PlacementSide = raw.side;
    const widthPct = finiteOrNull(raw.widthPct);
    if (widthPct === null || !inRange(widthPct, WIDTH_PCT_MIN, WIDTH_PCT_MAX))
        return fail('invalid_value');
    let zOverride: number | undefined;
    if (raw.zOverride !== undefined && raw.zOverride !== null) {
        const z = finiteOrNull(raw.zOverride);
        if (z === null || !Number.isInteger(z) || !inRange(z, Z_OVERRIDE_MIN, Z_OVERRIDE_MAX))
            return fail('invalid_value');
        zOverride = z;
    }
    if (isChartLayerId(key)) {
        if (!isPlaceableChartLayer(key))
            return fail('not_placeable');
        const zr = validateResultingLayerZ(key, zOverride, state.placements);
        if (zr !== null)
            return fail(zr);
        if (capReachedFor(key, state.placements, state.activeIndicators))
            return fail('cap_reached');
        const placement: LayerPlacement = { pane, side, widthPct, ...(zOverride !== undefined ? { zOverride } : {}) };
        return { ok: true, key, kind: 'layer', placement };
    }
    const inst = state.activeIndicators.find((a) => a && a.instanceId === key);
    if (!inst)
        return fail('not_active');
    if (zOverride !== undefined)
        return fail('invalid_params');
    if (pane === 'vol')
        return fail('unsupported_pane');
    if (isProfileIndicatorId(inst.id)) {
        if (pane !== 'main')
            return fail('unsupported_pane');
        const params = inst.params ?? {};
        const nextParams: Record<string, number | boolean | string> = { ...params };
        let changed = false;
        if (params.placement !== side) {
            nextParams.placement = side;
            changed = true;
        }
        if (inst.id === SD_PROFILE_ID) {
            if (!inRange(widthPct, SD_WIDTH_PCT_MIN, SD_WIDTH_PCT_MAX))
                return fail('invalid_value');
            const frac = Math.round(widthPct * 100) / 10000;
            if (params.profile_width !== frac) {
                nextParams.profile_width = frac;
                changed = true;
            }
        }
        else if (capReachedFor(key, state.placements, state.activeIndicators)) {
            return fail('cap_reached');
        }
        const updates: Partial<ActiveIndicator> = {};
        if ((inst.pane ?? 0) !== 0)
            updates.pane = 0;
        if (changed)
            updates.params = nextParams;
        return {
            ok: true, key, kind: 'profile',
            placement: inst.id === SD_PROFILE_ID ? null : { pane: 'main', side, widthPct },
            ...(Object.keys(updates).length > 0 ? { indicatorUpdate: { instanceId: key, updates } } : {}),
        };
    }
    const nextPane = pane === 'main' ? 0 : pane;
    return {
        ok: true, key, kind: 'indicator', placement: null,
        ...((inst.pane ?? 0) !== nextPane ? { indicatorUpdate: { instanceId: key, updates: { pane: nextPane } } } : {}),
    };
}
export function applyPlacementInput(raw: unknown, target: PaneLayoutTarget, chart: PlacementChartTarget): PaneApplyResult {
    try {
        const active = Array.isArray(chart.activeIndicators) ? chart.activeIndicators : [];
        const plan = planPlacement(raw, { placements: target.placements, activeIndicators: active });
        if (!plan.ok)
            return { applied: false, reason: plan.reason };
        if (plan.indicatorUpdate)
            chart.updateIndicator(plan.indicatorUpdate.instanceId, plan.indicatorUpdate.updates);
        if (plan.placement) {
            pruneOrphanPlacements(target, active);
            target.setPlacement(plan.key, plan.placement);
        }
        return { applied: true };
    }
    catch {
        return { applied: false, reason: 'internal_error' };
    }
}
export function capturePlacementPrev(raw: unknown, target: PaneLayoutTarget, chart: PlacementChartTarget): PlacementPrevState | null {
    if (!isPlainObject(raw) || typeof raw.layer !== 'string' || !PLACEMENT_KEY_RE.test(raw.layer))
        return null;
    const key = raw.layer;
    const cur = hasOwn(target.placements, key) ? target.placements[key] : undefined;
    const placement = cur ? { ...cur } : null;
    if (isChartLayerId(key))
        return { layer: key, placement };
    const active = Array.isArray(chart.activeIndicators) ? chart.activeIndicators : [];
    const inst = active.find((a) => a && a.instanceId === key);
    if (!inst)
        return null;
    const params: PlacementIndicatorPrev['params'] = {};
    if (isProfileIndicatorId(inst.id)) {
        const p = inst.params ?? {};
        if (typeof p.placement === 'string')
            params.placement = p.placement;
        else if (!hasOwn(p, 'placement'))
            params.placement = null;
        if (inst.id === SD_PROFILE_ID) {
            if (typeof p.profile_width === 'number')
                params.profile_width = p.profile_width;
            else if (!hasOwn(p, 'profile_width'))
                params.profile_width = null;
        }
    }
    return { layer: key, placement, indicator: { instanceId: key, pane: inst.pane ?? 0, params } };
}
export function restorePlacement(raw: unknown, target: PaneLayoutTarget, chart: PlacementChartTarget): PaneApplyResult {
    try {
        if (!isPlainObject(raw) || typeof raw.layer !== 'string')
            return { applied: false, reason: 'invalid_params' };
        const key = raw.layer;
        if (!PLACEMENT_KEY_RE.test(key) || key === '__proto__')
            return { applied: false, reason: 'unknown_layer' };
        if (!hasOwn(raw, 'placement'))
            return { applied: false, reason: 'invalid_params' };
        const hasIndicator = raw.indicator !== undefined && raw.indicator !== null;
        const isLayer = isChartLayerId(key);
        const active = Array.isArray(chart.activeIndicators) ? chart.activeIndicators : [];
        let inst: ActiveIndicator | undefined;
        if (isLayer) {
            if (!isPlaceableChartLayer(key))
                return { applied: false, reason: 'not_placeable' };
            if (hasIndicator)
                return { applied: false, reason: 'invalid_params' };
        }
        else {
            inst = active.find((a) => a && a.instanceId === key);
            if (!inst)
                return { applied: false, reason: 'not_active' };
        }
        let placement: LayerPlacement | null = null;
        if (raw.placement !== null) {
            placement = sanitizeLayerPlacement(raw.placement);
            if (!placement)
                return { applied: false, reason: 'invalid_value' };
            if (isLayer) {
                const zr = validateResultingLayerZ(key as PlaceableChartLayer, placement.zOverride, target.placements);
                if (zr !== null)
                    return { applied: false, reason: zr };
            }
            else if (inst) {
                if (!isProfileIndicatorId(inst.id) || inst.id === SD_PROFILE_ID)
                    return { applied: false, reason: 'invalid_params' };
                if (placement.pane !== 'main')
                    return { applied: false, reason: 'unsupported_pane' };
                if (placement.zOverride !== undefined)
                    return { applied: false, reason: 'invalid_params' };
            }
            if (capReachedFor(key, target.placements, active))
                return { applied: false, reason: 'cap_reached' };
        }
        else if (isLayer) {
            const zr = validateResultingLayerZ(key as PlaceableChartLayer, undefined, target.placements);
            if (zr !== null)
                return { applied: false, reason: zr };
        }
        let indicatorUpdate: {
            instanceId: string;
            updates: Partial<ActiveIndicator>;
        } | null = null;
        if (hasIndicator && inst) {
            const ri = raw.indicator;
            if (!isPlainObject(ri) || ri.instanceId !== key)
                return { applied: false, reason: 'invalid_params' };
            const pane = typeof ri.pane === 'number' && Number.isInteger(ri.pane) && inRange(ri.pane, 0, PANE_NUMBER_MAX) ? ri.pane : null;
            if (pane === null)
                return { applied: false, reason: 'invalid_value' };
            const updates: Partial<ActiveIndicator> = {};
            if ((inst.pane ?? 0) !== pane)
                updates.pane = pane;
            if (isProfileIndicatorId(inst.id)) {
                const rp = isPlainObject(ri.params) ? ri.params : {};
                const cur = inst.params ?? {};
                const nextParams: Record<string, number | boolean | string> = { ...cur };
                let paramsChanged = false;
                if (rp.placement === 'left' || rp.placement === 'right') {
                    if (nextParams.placement !== rp.placement) {
                        nextParams.placement = rp.placement;
                        paramsChanged = true;
                    }
                }
                else if (rp.placement === null && hasOwn(nextParams, 'placement')) {
                    delete nextParams.placement;
                    paramsChanged = true;
                }
                if (inst.id === SD_PROFILE_ID && rp.profile_width !== undefined) {
                    if (rp.profile_width === null) {
                        if (hasOwn(nextParams, 'profile_width')) {
                            delete nextParams.profile_width;
                            paramsChanged = true;
                        }
                    }
                    else {
                        const w = rp.profile_width;
                        if (typeof w !== 'number' || !Number.isFinite(w) || !inRange(w, SD_PROFILE_WIDTH_MIN, SD_PROFILE_WIDTH_MAX)) {
                            return { applied: false, reason: 'invalid_value' };
                        }
                        if (nextParams.profile_width !== w) {
                            nextParams.profile_width = w;
                            paramsChanged = true;
                        }
                    }
                }
                if (paramsChanged)
                    updates.params = nextParams;
            }
            if (Object.keys(updates).length > 0)
                indicatorUpdate = { instanceId: key, updates };
        }
        if (indicatorUpdate)
            chart.updateIndicator(indicatorUpdate.instanceId, indicatorUpdate.updates);
        pruneOrphanPlacements(target, active);
        target.setPlacement(key, placement);
        return { applied: true };
    }
    catch {
        return { applied: false, reason: 'internal_error' };
    }
}
export function subPaneIdsFor(activeIndicators: readonly ActiveIndicator[], visibleForSymbol: (ind: ActiveIndicator) => boolean, extraPanes: readonly number[] = []): number[] {
    const set = new Set<number>();
    for (const i of activeIndicators) {
        if (i && i.visible && typeof i.pane === 'number' && i.pane > 0 && visibleForSymbol(i))
            set.add(i.pane);
    }
    for (const p of extraPanes)
        if (Number.isInteger(p) && p > 0)
            set.add(p);
    return [...set].sort((a, b) => a - b);
}
export function effectivePaneStack(layout: PaneLayoutState | null, subPaneIds: readonly number[], volumeShown: boolean): string[] {
    const existing = subPaneIds.map(String);
    const position = layout?.volume.position ?? 'top';
    const volStacked = volumeShown && position !== 'overlay';
    if (!layout)
        return [...(volStacked ? ['vol'] : []), ...existing];
    const ordered = layout.order.filter((id) => (id === 'vol' ? volStacked : existing.includes(id)));
    const rest = existing.filter((id) => !ordered.includes(id));
    const out: string[] = [];
    const volInOrder = ordered.includes('vol');
    if (volStacked && !volInOrder && position === 'top')
        out.push('vol');
    out.push(...ordered, ...rest);
    if (volStacked && !volInOrder && position === 'bottom')
        out.push('vol');
    return out;
}
export function movePaneInStack(stack: readonly string[], id: string, dir: -1 | 1): string[] | null {
    const k = stack.indexOf(id);
    const j = k + dir;
    if (k < 0 || j < 0 || j >= stack.length)
        return null;
    const next = stack.slice();
    next[k] = stack[j];
    next[j] = stack[k];
    return next;
}
export function nextFreePane(inUse: readonly number[]): number | null {
    return nextFreeSubPane(inUse);
}
export type PlaceableEnabled = Readonly<Record<PlaceableChartLayer, boolean>>;
export function placementPaneKey(placements: Readonly<Record<string, LayerPlacement>>, enabled: PlaceableEnabled): string {
    const panes: number[] = [];
    for (const id of PLACEABLE_CHART_LAYERS) {
        if (!enabled[id])
            continue;
        const p = placements[id];
        if (p && typeof p.pane === 'number' && !panes.includes(p.pane))
            panes.push(p.pane);
    }
    return panes.sort((a, b) => a - b).join(',');
}
export const NO_PANES: readonly number[] = Object.freeze([]) as readonly number[];
const paneKeyCache = new Map<string, readonly number[]>();
export function parsePaneKey(key: string): readonly number[] {
    if (!key)
        return NO_PANES;
    const hit = paneKeyCache.get(key);
    if (hit)
        return hit;
    const out = Object.freeze(key.split(',').map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= PANE_NUMBER_MAX)) as readonly number[];
    if (paneKeyCache.size > 256)
        paneKeyCache.clear();
    paneKeyCache.set(key, out);
    return out;
}
export function buildPlacementState(paneLayout: PaneLayoutState | null, placements: Readonly<Record<string, LayerPlacement>>, showVolume: boolean): PlacementState | null {
    const layers: Record<string, LayerPlacement> = {};
    for (const [k, v] of Object.entries(placements))
        layers[k] = { ...v };
    const hasLayers = Object.keys(layers).length > 0;
    if (!paneLayout && !hasLayers)
        return null;
    const out: PlacementState = { layers };
    if (paneLayout) {
        out.paneLayout = {
            order: paneLayout.order.slice(),
            heights: { ...paneLayout.heights },
            volume: { ...paneLayout.volume, visible: showVolume },
        };
    }
    return out;
}
export function sanitizePlacementState(raw: unknown): PlacementState | null {
    if (!isPlainObject(raw))
        return null;
    const layers = sanitizePlacements(raw.layers);
    const paneLayout = raw.paneLayout !== undefined ? sanitizePaneLayout(raw.paneLayout) : null;
    if (!paneLayout && Object.keys(layers).length === 0)
        return null;
    return paneLayout ? { paneLayout, layers } : { layers };
}
