import type { FibLevel } from '@/stores/drawingStore';
import { colors } from './designTokens';
import { isDrawingColor } from './drawingStyleValues';
export const FIB_LEVEL_MIN = -10;
export const FIB_LEVEL_MAX = 10;
export const FIB_LEVEL_DECIMALS = 4;
export const FIB_LEVELS_MAX = 24;
export const FIB_LEVEL_WIDTH_MIN = 1;
export const FIB_LEVEL_WIDTH_MAX = 4;
const SCALE = 10 ** FIB_LEVEL_DECIMALS;
export function roundFibLevelValue(v: number): number {
    const r = Math.round(v * SCALE) / SCALE;
    return r === 0 ? 0 : r;
}
export function parseFibLevelValue(text: unknown): number | null {
    if (typeof text !== 'string')
        return null;
    const s = text.trim().replace(/−/g, '-').replace(',', '.');
    if (!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(s))
        return null;
    const n = Number(s);
    if (!Number.isFinite(n))
        return null;
    const r = roundFibLevelValue(n);
    if (r < FIB_LEVEL_MIN || r > FIB_LEVEL_MAX)
        return null;
    return r;
}
export function formatFibLevelValue(v: number): string {
    if (!Number.isFinite(v))
        return '';
    return String(roundFibLevelValue(v));
}
export type FibLevelEdit = {
    kind: 'commit';
    value: number;
} | {
    kind: 'reset';
} | {
    kind: 'keep';
};
export function fibLevelEdit(text: string, edited: boolean, current: number): FibLevelEdit {
    if (!edited)
        return { kind: 'keep' };
    const v = parseFibLevelValue(text);
    if (v === null)
        return { kind: 'reset' };
    if (Number.isFinite(current) && v === roundFibLevelValue(current))
        return { kind: 'reset' };
    return { kind: 'commit', value: v };
}
const sortKey = (v: number): number => (Number.isFinite(v) ? v : Number.POSITIVE_INFINITY);
export function sortFibLevels(levels: readonly FibLevel[]): FibLevel[] {
    return levels
        .map((l, i) => ({ l, i }))
        .sort((a, b) => (sortKey(a.l.value) - sortKey(b.l.value)) || (a.i - b.i))
        .map((x) => x.l);
}
export function setFibLevelValue(levels: readonly FibLevel[], idx: number, value: number): {
    levels: FibLevel[];
    index: number;
} | null {
    if (!Number.isInteger(idx) || idx < 0 || idx >= levels.length || !Number.isFinite(value))
        return null;
    const edited = { ...levels[idx], value };
    const next = sortFibLevels(levels.map((l, i) => (i === idx ? edited : l)));
    return { levels: next, index: next.indexOf(edited) };
}
const NEXT_CANDIDATES: readonly number[] = [
    1.272, 1.414, 2, 2.272, 2.414, 3, 3.272, 3.414, 4, 4.272, 4.414, 4.618, 4.764,
    0.236, 0.382, 0.5, 0.618, 0.65, 0.705, 0.786, 0.886, 1, 1.618, 2.618, 3.618, 4.236,
    0, -0.272, -0.618, -1,
];
export function nextFibLevelValue(levels: readonly FibLevel[]): number {
    const has = (v: number) => levels.some((l) => Number.isFinite(l.value) && Math.abs(l.value - v) < 1e-9);
    for (const c of NEXT_CANDIDATES)
        if (!has(c))
            return c;
    const max = Math.max(...levels.map((l) => (Number.isFinite(l.value) ? l.value : FIB_LEVEL_MIN)));
    return roundFibLevelValue(Math.min(FIB_LEVEL_MAX, Math.max(FIB_LEVEL_MIN, max + 1)));
}
export const FIB_NEW_LEVEL_COLORS: readonly string[] = [
    colors.blue, colors.purple, '#DB61A2', '#8B949E', '#F0B90B', colors.green, colors.red, colors.indLime,
];
export function addFibLevel(levels: readonly FibLevel[]): {
    levels: FibLevel[];
    index: number;
} | null {
    if (levels.length >= FIB_LEVELS_MAX)
        return null;
    const added: FibLevel = {
        value: nextFibLevelValue(levels),
        visible: true,
        color: FIB_NEW_LEVEL_COLORS[levels.length % FIB_NEW_LEVEL_COLORS.length],
        lineWidth: 1,
    };
    const next = sortFibLevels([...levels, added]);
    return { levels: next, index: next.indexOf(added) };
}
export function removeFibLevel(levels: readonly FibLevel[], idx: number): FibLevel[] | null {
    if (levels.length <= 1 || !Number.isInteger(idx) || idx < 0 || idx >= levels.length)
        return null;
    return levels.filter((_, i) => i !== idx);
}
export function isFibLevelObject(l: unknown): l is FibLevel {
    return !!l && typeof l === 'object' && typeof (l as {
        value?: unknown;
    }).value === 'number'
        && Number.isFinite((l as {
            value: number;
        }).value);
}
export const FIB_LEVEL_FALLBACK_COLOR = '#8B949E';
export function normalizeFibLevel(l: FibLevel): FibLevel {
    const visible = !!l.visible;
    const color = typeof l.color === 'string' && l.color.trim().length > 0 ? l.color : FIB_LEVEL_FALLBACK_COLOR;
    const lineWidth = typeof l.lineWidth === 'number' && Number.isFinite(l.lineWidth) && l.lineWidth > 0 ? l.lineWidth : FIB_LEVEL_WIDTH_MIN;
    if (l.visible === visible && l.color === color && l.lineWidth === lineWidth)
        return l;
    return { ...l, visible, color, lineWidth };
}
export function editableFibLevels(raw: readonly unknown[] | undefined | null, fallback: readonly FibLevel[]): readonly FibLevel[] {
    const ok = Array.isArray(raw) ? raw.filter(isFibLevelObject) : [];
    return ok.length > 0 ? ok : fallback;
}
export function sanitizeFibLevels(raw: unknown): FibLevel[] | null {
    if (!Array.isArray(raw))
        return null;
    const out: FibLevel[] = [];
    for (const r of raw) {
        if (out.length >= FIB_LEVELS_MAX)
            break;
        if (!r || typeof r !== 'object')
            continue;
        const l = r as Record<string, unknown>;
        if (typeof l.value !== 'number' || !Number.isFinite(l.value))
            continue;
        const value = roundFibLevelValue(l.value);
        if (value < FIB_LEVEL_MIN || value > FIB_LEVEL_MAX)
            continue;
        if (typeof l.visible !== 'boolean')
            continue;
        if (!isDrawingColor(l.color))
            continue;
        if (typeof l.lineWidth !== 'number' || !Number.isInteger(l.lineWidth)
            || l.lineWidth < FIB_LEVEL_WIDTH_MIN || l.lineWidth > FIB_LEVEL_WIDTH_MAX)
            continue;
        out.push({ value, visible: l.visible, color: l.color, lineWidth: l.lineWidth });
    }
    return out.length > 0 ? out : null;
}
