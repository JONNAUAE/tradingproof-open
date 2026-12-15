import type { CustomIndicatorStyle, CustomOutputStyle, CustomZoneSpec } from '@tp/indicators';
type Display = 'overlay' | 'pane';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const OUTPUT_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/;
export const OUTPUT_RENDER_KINDS = ['line', 'step', 'histogram', 'area', 'dots', 'hidden'] as const;
export type OutputRenderKind = (typeof OUTPUT_RENDER_KINDS)[number];
export const OUTPUT_DASH_KINDS = ['solid', 'dashed', 'dotted'] as const;
export type OutputDashKind = (typeof OUTPUT_DASH_KINDS)[number];
export const OUTPUT_DASH_PATTERNS: Readonly<Record<OutputDashKind, readonly number[] | null>> = Object.freeze({
    solid: null,
    dashed: Object.freeze([6, 4]),
    dotted: Object.freeze([2, 3]),
});
export const OUTPUT_WIDTHS = [1, 2, 3, 4] as const;
export const STYLE_MAX_OUTPUT_ENTRIES = 16;
export interface OutputStyleDraft {
    name: string;
    render: OutputRenderKind;
    color: string | null;
    width: number | null;
    dash: OutputDashKind | 'custom';
}
export type OutputUnavailableReason = 'overlayOnly' | 'paneOnly' | 'oneHistogram';
export type Availability = {
    ok: true;
} | {
    ok: false;
    reason: OutputUnavailableReason;
};
const sameDash = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
function dashKindOf(dash: unknown): OutputDashKind | 'custom' {
    if (!Array.isArray(dash) || dash.length === 0)
        return 'solid';
    const nums = dash.filter((d): d is number => typeof d === 'number');
    if (nums.length !== dash.length)
        return 'custom';
    if (sameDash(nums, OUTPUT_DASH_PATTERNS.dashed!))
        return 'dashed';
    if (sameDash(nums, OUTPUT_DASH_PATTERNS.dotted!))
        return 'dotted';
    return 'custom';
}
export function outputDraftFromStored(name: string, stored: CustomOutputStyle | null | undefined): OutputStyleDraft {
    const s: Record<string, unknown> = isObj(stored) ? stored : {};
    const rt = s.renderType;
    const render: OutputRenderKind = s.hidden === true
        ? 'hidden'
        : rt === 'dots' || rt === 'histogram' || rt === 'step' || rt === 'area' ? rt : 'line';
    const color = typeof s.color === 'string' && s.color.length > 0 ? s.color : null;
    const width = typeof s.lineWidth === 'number' && Number.isFinite(s.lineWidth) ? s.lineWidth : null;
    return { name, render, color, width, dash: dashKindOf(s.dash) };
}
export function renderKindAvailability(kind: OutputRenderKind, display: Display, self: string, histogramOwner: string | null): Availability {
    if (display === 'overlay') {
        if (kind === 'histogram')
            return { ok: false, reason: 'paneOnly' };
        return { ok: true };
    }
    if (kind === 'dots' || kind === 'step' || kind === 'area')
        return { ok: false, reason: 'overlayOnly' };
    if (kind === 'histogram' && histogramOwner !== null && histogramOwner !== self)
        return { ok: false, reason: 'oneHistogram' };
    return { ok: true };
}
export function histogramOwnerOf(names: readonly string[], drafts: Readonly<Record<string, OutputStyleDraft>>, display: Display): string | null {
    if (display !== 'pane')
        return null;
    for (const n of names)
        if (drafts[n]?.render === 'histogram')
            return n;
    return null;
}
export function effectiveRenderKind(draft: OutputStyleDraft, display: Display, histogramOwner: string | null): OutputRenderKind {
    return renderKindAvailability(draft.render, display, draft.name, histogramOwner).ok ? draft.render : 'line';
}
export function strokeControls(kind: OutputRenderKind, display: Display): {
    color: Availability;
    width: Availability;
    dash: Availability;
} {
    const off: Availability = { ok: false, reason: 'overlayOnly' };
    if (kind === 'hidden')
        return { color: off, width: off, dash: off };
    if (display === 'pane')
        return { color: off, width: off, dash: off };
    const lineLike = kind === 'line' || kind === 'step';
    return {
        color: { ok: true },
        width: lineLike ? { ok: true } : off,
        dash: lineLike ? { ok: true } : off,
    };
}
export function outputStyleToStored(draft: OutputStyleDraft, existing: CustomOutputStyle | null | undefined, display: Display, histogramOwner: string | null): CustomOutputStyle | null {
    const out: Record<string, unknown> = isObj(existing) ? { ...existing } : {};
    const typeTouched = draft.render !== outputDraftFromStored(draft.name, existing).render;
    if (typeTouched) {
        const kind = effectiveRenderKind(draft, display, histogramOwner);
        if (kind === 'hidden') {
            out.hidden = true;
            delete out.renderType;
        }
        else {
            delete out.hidden;
            if (kind === 'line')
                delete out.renderType;
            else
                out.renderType = kind;
        }
    }
    if (draft.color === null)
        delete out.color;
    else
        out.color = draft.color;
    if (draft.width === null)
        delete out.lineWidth;
    else
        out.lineWidth = Math.max(1, Math.min(10, draft.width));
    if (draft.dash === 'solid')
        delete out.dash;
    else if (draft.dash !== 'custom')
        out.dash = OUTPUT_DASH_PATTERNS[draft.dash]!.slice();
    return Object.keys(out).length > 0 ? (out as CustomOutputStyle) : null;
}
export const ZONE_LIMITS = Object.freeze({ maxZones: 8, maxExtend: 1000, maxLabel: 8 });
export interface ZoneDraft {
    trigger: string;
    top: string;
    bottom: string;
    until: string;
    extend: number | null;
    kind: 'bull' | 'bear';
    color: string | null;
    label: string;
}
export type ZoneIssue = 'trigger' | 'top' | 'bottom' | 'until' | 'extend' | 'label';
export function zoneDraftFromStored(z: CustomZoneSpec | null | undefined): ZoneDraft {
    const s: Record<string, unknown> = isObj(z) ? z : {};
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    return {
        trigger: str(s.trigger),
        top: str(s.top),
        bottom: str(s.bottom),
        until: str(s.until),
        extend: typeof s.extend === 'number' && Number.isFinite(s.extend) ? s.extend : null,
        kind: s.kind === 'bear' ? 'bear' : 'bull',
        color: typeof s.color === 'string' && s.color.length > 0 ? s.color : null,
        label: str(s.label),
    };
}
export function newZoneDraft(outputs: readonly string[]): ZoneDraft {
    const at = (i: number) => outputs[i] ?? outputs[0] ?? '';
    return { trigger: at(0), top: at(1), bottom: at(2), until: '', extend: 50, kind: 'bull', color: null, label: '' };
}
export function zoneIssues(z: ZoneDraft, outputs: readonly string[]): ZoneIssue[] {
    const declared = new Set(outputs);
    const ok = (n: string) => OUTPUT_NAME_RE.test(n) && (declared.size === 0 || declared.has(n));
    const issues: ZoneIssue[] = [];
    if (!ok(z.trigger))
        issues.push('trigger');
    if (!ok(z.top))
        issues.push('top');
    if (!ok(z.bottom))
        issues.push('bottom');
    if (z.until !== '' && !ok(z.until))
        issues.push('until');
    if (z.extend !== null && (!Number.isInteger(z.extend) || z.extend < 1 || z.extend > ZONE_LIMITS.maxExtend))
        issues.push('extend');
    if (z.label.length > ZONE_LIMITS.maxLabel)
        issues.push('label');
    return issues;
}
export function zoneToStored(z: ZoneDraft): CustomZoneSpec {
    const out: CustomZoneSpec = { trigger: z.trigger, top: z.top, bottom: z.bottom, kind: z.kind };
    if (z.until !== '')
        out.until = z.until;
    if (z.extend !== null)
        out.extend = Math.max(1, Math.min(ZONE_LIMITS.maxExtend, Math.floor(z.extend)));
    if (z.color !== null)
        out.color = z.color;
    const label = z.label.trim();
    if (label.length > 0)
        out.label = label.slice(0, ZONE_LIMITS.maxLabel);
    return out;
}
export function parseZoneExtend(raw: string): number | null {
    const s = raw.trim();
    if (s === '')
        return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : Number.NaN;
}
export const DRAW_TYPE_KINDS = ['arrow', 'label', 'line', 'box', 'zone', 'shape', 'hline'] as const;
export type DrawTypeKind = (typeof DRAW_TYPE_KINDS)[number];
const DRAW_TYPE_SET: ReadonlySet<string> = new Set(DRAW_TYPE_KINDS);
function stripComments(src: string): string {
    return src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}
export function detectDrawKinds(code: string | null | undefined): DrawTypeKind[] {
    if (typeof code !== 'string' || code.length === 0)
        return [];
    const src = stripComments(code);
    const found = new Set<string>();
    const re = /\bdraw\s*\.\s*([A-Za-z]+)\s*\(/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) {
        if (DRAW_TYPE_SET.has(m[1]))
            found.add(m[1]);
    }
    return DRAW_TYPE_KINDS.filter((k) => found.has(k));
}
export function drawHiddenKinds(style: CustomIndicatorStyle | null | undefined): DrawTypeKind[] {
    const d = isObj(style) ? (style as Record<string, unknown>).draw : undefined;
    const hide = isObj(d) ? d.hide : undefined;
    if (!Array.isArray(hide))
        return [];
    const set = new Set(hide.filter((k): k is string => typeof k === 'string' && DRAW_TYPE_SET.has(k)));
    return DRAW_TYPE_KINDS.filter((k) => set.has(k));
}
export function drawVisibilityKind(obj: {
    k: string;
    zone?: unknown;
}): DrawTypeKind | null {
    if (obj.k === 'box' && (obj.zone === 'bull' || obj.zone === 'bear'))
        return 'zone';
    return DRAW_TYPE_SET.has(obj.k) && obj.k !== 'zone' ? (obj.k as DrawTypeKind) : null;
}
export function isDrawObjectVisible(style: CustomIndicatorStyle | null | undefined, obj: {
    k: string;
    zone?: unknown;
}): boolean {
    const kind = drawVisibilityKind(obj);
    if (kind === null)
        return false;
    return !drawHiddenKinds(style).includes(kind);
}
export function toggleDrawKind(hidden: readonly DrawTypeKind[], kind: DrawTypeKind): DrawTypeKind[] {
    const set = new Set(hidden);
    if (set.has(kind))
        set.delete(kind);
    else
        set.add(kind);
    return DRAW_TYPE_KINDS.filter((k) => set.has(k));
}
export const DRAW_PLACEMENTS = ['overlay', 'right', 'pane'] as const;
export type DrawPlacement = (typeof DRAW_PLACEMENTS)[number];
const DRAW_PLACEMENT_SET: ReadonlySet<string> = new Set(DRAW_PLACEMENTS);
export function isDrawPlacement(v: unknown): v is DrawPlacement {
    return typeof v === 'string' && DRAW_PLACEMENT_SET.has(v);
}
export function drawPlacementOf(style: CustomIndicatorStyle | null | undefined): DrawPlacement {
    const d = isObj(style) ? (style as Record<string, unknown>).draw : undefined;
    const v = isObj(d) ? d.placement : undefined;
    return isDrawPlacement(v) ? v : 'overlay';
}
export function withDrawPlacement(style: CustomIndicatorStyle | null | undefined, placement: DrawPlacement): CustomIndicatorStyle {
    const base: Record<string, unknown> = isObj(style) ? { ...style } : {};
    const draw: Record<string, unknown> = isObj(base.draw) ? { ...(base.draw as Record<string, unknown>) } : {};
    if (placement === 'overlay' || !isDrawPlacement(placement))
        delete draw.placement;
    else
        draw.placement = placement;
    if (Object.keys(draw).length > 0)
        base.draw = draw;
    else
        delete base.draw;
    return base as CustomIndicatorStyle;
}
export interface StyleSavePatch {
    color: string;
    display: Display;
    outputs?: {
        names: readonly string[];
        drafts: Readonly<Record<string, OutputStyleDraft>>;
    };
    zones?: readonly ZoneDraft[];
    drawHide?: readonly DrawTypeKind[];
    drawPlacement?: DrawPlacement;
}
export function mergeStyleForSave(existing: CustomIndicatorStyle | null | undefined, patch: StyleSavePatch): CustomIndicatorStyle {
    const base: Record<string, unknown> = isObj(existing) ? { ...existing } : {};
    base.color = patch.color;
    base.display = patch.display;
    if (patch.outputs) {
        const prev: Record<string, CustomOutputStyle> = isObj(base.outputs) ? { ...(base.outputs as Record<string, CustomOutputStyle>) } : {};
        const { names, drafts } = patch.outputs;
        const owner = histogramOwnerOf(names, drafts, patch.display);
        for (const name of names) {
            const draft = drafts[name];
            if (!draft || !OUTPUT_NAME_RE.test(name))
                continue;
            const entry = outputStyleToStored(draft, prev[name], patch.display, owner);
            if (entry)
                prev[name] = entry;
            else
                delete prev[name];
        }
        let keys = Object.keys(prev);
        if (keys.length > STYLE_MAX_OUTPUT_ENTRIES) {
            const shown = new Set(names);
            keys = [...keys.filter((k) => shown.has(k)), ...keys.filter((k) => !shown.has(k))].slice(0, STYLE_MAX_OUTPUT_ENTRIES);
            const capped: Record<string, CustomOutputStyle> = {};
            for (const k of keys)
                capped[k] = prev[k];
            base.outputs = capped;
        }
        else if (keys.length > 0) {
            base.outputs = prev;
        }
        else {
            delete base.outputs;
        }
    }
    if (patch.zones) {
        const zones = patch.zones.slice(0, ZONE_LIMITS.maxZones).map(zoneToStored);
        if (zones.length > 0)
            base.zones = zones;
        else
            delete base.zones;
    }
    if (patch.drawHide) {
        const prevDraw = isObj(base.draw) ? { ...(base.draw as Record<string, unknown>) } : {};
        const hide = DRAW_TYPE_KINDS.filter((k) => patch.drawHide!.includes(k));
        if (hide.length > 0)
            prevDraw.hide = hide;
        else
            delete prevDraw.hide;
        if (Object.keys(prevDraw).length > 0)
            base.draw = prevDraw;
        else
            delete base.draw;
    }
    if (patch.drawPlacement !== undefined) {
        return withDrawPlacement(base as CustomIndicatorStyle, patch.drawPlacement);
    }
    return base as CustomIndicatorStyle;
}
export const OUTPUT_STYLE_I18N_KEYS: readonly string[] = [
    'outputs.title',
    'outputs.hint',
    'outputs.empty',
    'outputs.type',
    'outputs.color',
    'outputs.colorDefault',
    'outputs.width',
    'outputs.dash',
    ...OUTPUT_RENDER_KINDS.map((k) => `outputs.render.${k}`),
    ...OUTPUT_DASH_KINDS.map((k) => `outputs.dashKind.${k}`),
    'outputs.dashKind.custom',
    'outputs.reason.overlayOnly',
    'outputs.reason.paneOnly',
    'outputs.reason.oneHistogram',
    'zones.title',
    'zones.hint',
    'zones.add',
    'zones.remove',
    'zones.item',
    'zones.trigger',
    'zones.top',
    'zones.bottom',
    'zones.until',
    'zones.untilNone',
    'zones.extend',
    'zones.extendHint',
    'zones.kind',
    'zones.bull',
    'zones.bear',
    'zones.color',
    'zones.colorDefault',
    'zones.label',
    'zones.max',
    'zones.needOutputs',
    'zones.invalid',
    'draw.title',
    'draw.hint',
    'draw.empty',
    'draw.visual',
    'draw.show',
    'draw.hide',
    ...DRAW_TYPE_KINDS.map((k) => `draw.kind.${k}`),
    'placement.title',
    'placement.hint',
    ...DRAW_PLACEMENTS.map((p) => `placement.${p}`),
    ...DRAW_PLACEMENTS.map((p) => `placement.${p}Desc`),
    'placement.paneForcesDisplay',
] as const;
export const DRAW_PLACEMENT_SETTINGS_I18N_KEYS: readonly string[] = [
    'placement',
    'placementHint',
    'placementError',
] as const;
export const EDIT_CUSTOM_INDICATOR_EVENT = 'nx:edit-custom-indicator';
export function customRowIdOf(indicatorId: string | null | undefined): string | null {
    if (typeof indicatorId !== 'string' || !indicatorId.startsWith('custom:'))
        return null;
    const id = indicatorId.slice('custom:'.length);
    return id.length > 0 ? id : null;
}
export function requestEditCustomIndicator(indicatorId: string): boolean {
    const id = customRowIdOf(indicatorId);
    if (id === null || typeof window === 'undefined')
        return false;
    try {
        window.dispatchEvent(new CustomEvent(EDIT_CUSTOM_INDICATOR_EVENT, { detail: { id } }));
        return true;
    }
    catch {
        return false;
    }
}
export const SET_CUSTOM_DRAW_PLACEMENT_EVENT = 'nx:set-custom-draw-placement';
export interface SetCustomDrawPlacementDetail {
    id: string;
    placement: DrawPlacement;
    onResult?: (ok: boolean) => void;
}
export async function applySetCustomDrawPlacement(detail: SetCustomDrawPlacementDetail | null | undefined, rows: ReadonlyArray<{
    id: string;
    kind?: string | null;
    style?: CustomIndicatorStyle | null;
}>, update: (id: string, input: {
    style: CustomIndicatorStyle;
}) => Promise<{
    status: number;
}>): Promise<boolean> {
    const reply = (ok: boolean): boolean => {
        try {
            detail?.onResult?.(ok);
        }
        catch { }
        return ok;
    };
    if (!detail || typeof detail.id !== 'string' || !isDrawPlacement(detail.placement))
        return reply(false);
    const row = (Array.isArray(rows) ? rows : []).find((r) => r && r.id === detail.id);
    if (!row || row.kind !== 'code')
        return reply(false);
    try {
        const res = await update(row.id, { style: withDrawPlacement(row.style ?? null, detail.placement) });
        return reply(res?.status === 200);
    }
    catch {
        return reply(false);
    }
}
export function requestSetCustomDrawPlacement(indicatorId: string, placement: DrawPlacement, timeoutMs = 15000): Promise<boolean> {
    const id = customRowIdOf(indicatorId);
    if (id === null || !isDrawPlacement(placement) || typeof window === 'undefined')
        return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
        let done = false;
        const finish = (ok: boolean) => {
            if (done)
                return;
            done = true;
            clearTimeout(timer);
            resolve(ok);
        };
        const timer = setTimeout(() => finish(false), timeoutMs);
        try {
            const detail: SetCustomDrawPlacementDetail = { id, placement, onResult: (ok) => finish(ok === true) };
            window.dispatchEvent(new CustomEvent(SET_CUSTOM_DRAW_PLACEMENT_EVENT, { detail }));
        }
        catch {
            finish(false);
        }
    });
}
const drawHiddenById = new Map<string, readonly DrawTypeKind[]>();
const drawPlacementById = new Map<string, DrawPlacement>();
const codeDrawIds = new Set<string>();
const codeLiveEligibleIds = new Set<string>();
export function codeReadsOrderflow(code: unknown): boolean {
    return typeof code === 'string' && /\borderflow\b/.test(code);
}
let drawStylesVersion = 0;
const drawStylesListeners = new Set<() => void>();
const fullCustomId = (id: string): string => (id.startsWith('custom:') ? id : `custom:${id}`);
function drawStylesSignature(): string {
    const parts: string[] = [];
    for (const [k, v] of drawHiddenById)
        parts.push(`h|${k}|${v.join(',')}`);
    for (const [k, v] of drawPlacementById)
        parts.push(`p|${k}|${v}`);
    for (const k of codeDrawIds)
        parts.push(`c|${k}`);
    return parts.sort().join(';');
}
export function publishDrawStyles(rows: ReadonlyArray<{
    id: string;
    style?: CustomIndicatorStyle | null;
    kind?: string | null;
    code?: string | null;
    htf?: unknown;
}>): void {
    const before = drawStylesSignature();
    drawHiddenById.clear();
    drawPlacementById.clear();
    codeDrawIds.clear();
    codeLiveEligibleIds.clear();
    for (const r of Array.isArray(rows) ? rows : []) {
        if (!r || typeof r.id !== 'string' || r.id.length === 0)
            continue;
        const id = fullCustomId(r.id);
        const hidden = drawHiddenKinds(r.style ?? null);
        if (hidden.length > 0)
            drawHiddenById.set(id, Object.freeze(hidden));
        if (r.kind === 'code') {
            codeDrawIds.add(id);
            if (codeReadsOrderflow(r.code) && !(Array.isArray(r.htf) && r.htf.length > 0))
                codeLiveEligibleIds.add(id);
            const placement = drawPlacementOf(r.style ?? null);
            if (placement !== 'overlay')
                drawPlacementById.set(id, placement);
        }
    }
    if (drawStylesSignature() === before)
        return;
    drawStylesVersion++;
    for (const cb of [...drawStylesListeners]) {
        try {
            cb();
        }
        catch { }
    }
}
export const publishDrawHidden = publishDrawStyles;
export function getDrawStylesVersion(): number {
    return drawStylesVersion;
}
export function onDrawStylesChange(cb: () => void): () => void {
    drawStylesListeners.add(cb);
    return () => { drawStylesListeners.delete(cb); };
}
export function getDrawHidden(indicatorId: string): readonly DrawTypeKind[] {
    if (typeof indicatorId !== 'string')
        return [];
    return drawHiddenById.get(fullCustomId(indicatorId)) ?? [];
}
export function getDrawPlacement(indicatorId: string): DrawPlacement {
    if (typeof indicatorId !== 'string')
        return 'overlay';
    return drawPlacementById.get(fullCustomId(indicatorId)) ?? 'overlay';
}
export function isCodeLiveEligible(indicatorId: string | null | undefined): boolean {
    if (typeof indicatorId !== 'string' || indicatorId.length === 0)
        return false;
    return codeLiveEligibleIds.has(fullCustomId(indicatorId));
}
export function isCodeDrawAlgorithm(indicatorId: string | null | undefined): boolean {
    if (typeof indicatorId !== 'string' || indicatorId.length === 0)
        return false;
    return codeDrawIds.has(fullCustomId(indicatorId));
}
export function snapshotDrawPlacements(): Map<string, DrawPlacement> {
    const out = new Map<string, DrawPlacement>();
    for (const id of codeDrawIds)
        out.set(id, drawPlacementById.get(id) ?? 'overlay');
    return out;
}
export function isDrawObjectShown(indicatorId: string, obj: {
    k: string;
    zone?: unknown;
}): boolean {
    const kind = drawVisibilityKind(obj);
    if (kind === null)
        return false;
    const hidden = getDrawHidden(indicatorId);
    return hidden.length === 0 || !hidden.includes(kind);
}
