import type { Drawing, FibLevel } from '@/stores/drawingStore';
import type { ToolDefault } from '@/stores/drawingViewStore';
import { colors } from './designTokens';
import { isV2StrokeTool } from './drawingToolsV2';
import { clampDrawingOpacity } from './drawingStyleValues';
import { isFibLevelObject } from './fibLevelsEdit';
import { v3BarStyleKind, v3UsesFibSettings } from './drawingTools/v3Registry';
import { isFreehandDrawingTool } from './drawingTools/v3Types';
const LINE_KIND: ReadonlySet<string> = new Set(['trendline', 'ray', 'extended', 'arrow', 'brush', 'hline', 'vline']);
const SWATCH_KIND: ReadonlySet<string> = new Set(['fibonacci', 'fib_extension', 'fib_fan', 'vp_fixed_range', 'text']);
export function tvBarStyleKind(tool: unknown): 'line' | 'swatches' | null {
    if (typeof tool !== 'string')
        return null;
    if (LINE_KIND.has(tool) || isV2StrokeTool(tool))
        return 'line';
    if (SWATCH_KIND.has(tool))
        return 'swatches';
    return v3BarStyleKind(tool);
}
export function isFibLevelsEditableTool(tool: unknown): boolean {
    return tool === 'fibonacci' || tool === 'fib_extension' || tool === 'fib_fan' || v3UsesFibSettings(tool);
}
export function tvBarHasOpacity(tool: unknown): boolean {
    return tvBarStyleKind(tool) !== null && tool !== 'vp_fixed_range';
}
export function drawingOpacity(d: {
    tool?: unknown;
    opacity?: unknown;
}): number {
    if (d.tool === 'brush' || d.tool === 'vp_fixed_range' || isFreehandDrawingTool(d.tool))
        return 1;
    if (d.opacity === undefined || d.opacity === null)
        return 1;
    return clampDrawingOpacity(d.opacity);
}
export const TV_BAR_SWATCHES: readonly string[] = [
    '#F0B90B', colors.green, colors.red, colors.blue, colors.purple, '#8B949E',
    '#FFFFFF', colors.indOrange, '#DB61A2', colors.cyan, colors.indLime, colors.indSalmon,
];
export function parseHexColor(text: unknown): string | null {
    if (typeof text !== 'string')
        return null;
    const m = text.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m)
        return null;
    const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
    return `#${h.toUpperCase()}`;
}
export function hexForColorInput(c: unknown): string {
    const hex = typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : parseHexColor(c);
    return (hex ?? '#000000').toLowerCase();
}
export function sameColor(a: unknown, b: unknown): boolean {
    return typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
}
export function toolDefaultKey(d: {
    tool: string;
    vp?: {
        anchor?: unknown;
    } | null;
}): string {
    if (d.tool !== 'vp_fixed_range')
        return d.tool;
    const a = d.vp?.anchor;
    return a === 'anchored' ? 'vp_anchored' : a === 'auto' ? 'vp_auto_anchored' : 'vp_fixed_range';
}
export interface RailTouched {
    color: number;
    lineWidth: number;
    style: number;
}
export function effectiveToolDefault(def: ToolDefault | null | undefined, rail: RailTouched): ToolDefault | null {
    if (!def)
        return null;
    const at = def.savedAt ?? 0;
    const drop = (['color', 'lineWidth', 'style'] as const).filter((k) => rail[k] > at && def[k] !== undefined);
    if (drop.length === 0)
        return def;
    const rest: ToolDefault = { ...def };
    for (const k of drop)
        delete rest[k];
    return rest;
}
export function toolDefaultFromDrawing(d: Drawing): ToolDefault {
    const out: ToolDefault = { color: d.color, lineWidth: d.lineWidth, style: d.style };
    if (typeof d.opacity === 'number' && tvBarHasOpacity(d.tool))
        out.opacity = clampDrawingOpacity(d.opacity);
    if (isFibLevelsEditableTool(d.tool)) {
        const levels = Array.isArray(d.fibLevels) ? d.fibLevels.filter(isFibLevelObject) : [];
        if (levels.length > 0) {
            out.fibLevels = levels.map((l) => ({ value: l.value, visible: l.visible, color: l.color, lineWidth: l.lineWidth }));
        }
        out.fibSingleColor = d.fibSingleColor ?? null;
        out.fibGradient = !!d.fibGradient;
        if (typeof d.fibBandAlpha === 'number')
            out.fibBandAlpha = d.fibBandAlpha;
        if (d.tool !== 'fib_fan') {
            out.fibExtendLeft = !!d.fibExtendLeft;
            out.fibExtendRight = !!d.fibExtendRight;
            out.fibLabelAlign = d.fibLabelAlign ?? 'left';
            out.fibLogScale = !!d.fibLogScale;
        }
    }
    return out;
}
type DrawingLike = {
    tool: string;
} & Partial<Pick<Drawing, 'color' | 'lineWidth' | 'style' | 'opacity' | 'fibLevels' | 'fibSingleColor' | 'fibGradient' | 'fibBandAlpha' | 'fibExtendLeft' | 'fibExtendRight' | 'fibLabelAlign' | 'fibLogScale'>>;
export function applyToolDefault<T extends DrawingLike>(d: T, def: ToolDefault | null | undefined): T {
    if (!def || tvBarStyleKind(d.tool) === null)
        return d;
    const out: DrawingLike = { ...d };
    if (def.color !== undefined)
        out.color = def.color;
    if (def.lineWidth !== undefined)
        out.lineWidth = def.lineWidth;
    if (def.style !== undefined)
        out.style = def.style;
    if (def.opacity !== undefined && tvBarHasOpacity(d.tool))
        out.opacity = def.opacity;
    if (isFibLevelsEditableTool(d.tool)) {
        if (def.fibLevels)
            out.fibLevels = def.fibLevels.map((l): FibLevel => ({ ...l }));
        if (def.fibSingleColor !== undefined)
            out.fibSingleColor = def.fibSingleColor;
        if (def.fibGradient !== undefined)
            out.fibGradient = def.fibGradient;
        if (def.fibBandAlpha !== undefined)
            out.fibBandAlpha = def.fibBandAlpha;
        if (d.tool !== 'fib_fan') {
            if (def.fibExtendLeft !== undefined)
                out.fibExtendLeft = def.fibExtendLeft;
            if (def.fibExtendRight !== undefined)
                out.fibExtendRight = def.fibExtendRight;
            if (def.fibLabelAlign !== undefined)
                out.fibLabelAlign = def.fibLabelAlign;
            if (def.fibLogScale !== undefined)
                out.fibLogScale = def.fibLogScale;
        }
    }
    return out as T;
}
