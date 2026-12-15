import type { Drawing, DrawingFolder } from '@/stores/drawingStore';
import { isEmptyTextNote } from './drawingToolsV2';
export const DRAWING_HISTORY_LIMIT = 100;
export const HISTORY_COALESCE_MS = 700;
export const GEOMETRY_KEYS: ReadonlySet<string> = new Set(['points', 'position']);
export type HistoryKind = 'create' | 'delete' | 'move' | 'style' | 'hide' | 'lock' | 'lockAll' | 'clear' | 'paste' | 'clone' | 'order' | 'folder';
export interface DrawingChange {
    id: string;
    before: Drawing | null;
    after: Drawing | null;
    beforeIndex: number;
    afterIndex: number;
    keys: string[];
}
export interface FolderChange {
    id: string;
    before: DrawingFolder | null;
    after: DrawingFolder | null;
    beforeIndex: number;
    afterIndex: number;
}
export interface HistoryStep {
    kind: HistoryKind;
    drawings: DrawingChange[];
    folders: FolderChange[];
    order: {
        before: string[];
        after: string[];
    } | null;
    lockAll: {
        before: boolean;
        after: boolean;
    } | null;
    lockAllAtRecord: boolean;
    tick: number;
    gesture: number | null;
    at: number;
    sealed: boolean;
}
export interface HistoryStacks {
    undo: HistoryStep[];
    redo: HistoryStep[];
}
export interface DrawingsSnapshot {
    drawings: readonly Drawing[];
    folders: readonly DrawingFolder[];
    lockAll: boolean;
}
export interface RecordContext {
    kind: HistoryKind;
    tick: number;
    gesture: number | null;
    at: number;
    ignore?: ReadonlySet<string>;
}
export function emptyStacks(): HistoryStacks {
    return { undo: [], redo: [] };
}
function present(d: Drawing | undefined | null): Drawing | null {
    if (!d)
        return null;
    return isEmptyTextNote(d) ? null : d;
}
export function sameValue(a: unknown, b: unknown): boolean {
    if (a === b)
        return true;
    if (a === undefined || b === undefined || a === null || b === null)
        return false;
    if (typeof a !== 'object' || typeof b !== 'object')
        return false;
    try {
        return JSON.stringify(a) === JSON.stringify(b);
    }
    catch {
        return false;
    }
}
export function changedKeys(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    const out: string[] = [];
    for (const k of keys) {
        if (k === 'id')
            continue;
        if (!sameValue(a[k], b[k]))
            out.push(k);
    }
    return out.sort();
}
function indexById<T extends {
    id: string;
}>(list: readonly T[]): Map<string, {
    item: T;
    index: number;
}> {
    const m = new Map<string, {
        item: T;
        index: number;
    }>();
    list.forEach((item, index) => { if (item && typeof item.id === 'string')
        m.set(item.id, { item, index }); });
    return m;
}
function sameSequence(a: readonly string[], b: readonly string[]): boolean {
    if (a.length !== b.length)
        return false;
    for (let i = 0; i < a.length; i++)
        if (a[i] !== b[i])
            return false;
    return true;
}
export function diffSnapshots(prev: DrawingsSnapshot, next: DrawingsSnapshot, ctx: RecordContext): HistoryStep | null {
    const ignore = ctx.ignore;
    const drawings: DrawingChange[] = [];
    if (prev.drawings !== next.drawings) {
        const a = indexById(prev.drawings);
        const b = indexById(next.drawings);
        for (const [id, { item, index }] of a) {
            if (ignore?.has(id))
                continue;
            const nb = b.get(id);
            const before = present(item);
            const after = present(nb?.item);
            if (!before && !after)
                continue;
            if (before && after) {
                if (item === nb!.item)
                    continue;
                const keys = changedKeys(before as unknown as Record<string, unknown>, after as unknown as Record<string, unknown>);
                if (keys.length === 0)
                    continue;
                drawings.push({ id, before, after, beforeIndex: index, afterIndex: nb!.index, keys });
            }
            else {
                drawings.push({ id, before, after, beforeIndex: before ? index : -1, afterIndex: after ? nb!.index : -1, keys: [] });
            }
        }
        for (const [id, { item, index }] of b) {
            if (a.has(id) || ignore?.has(id))
                continue;
            const after = present(item);
            if (!after)
                continue;
            drawings.push({ id, before: null, after, beforeIndex: -1, afterIndex: index, keys: [] });
        }
    }
    const folders: FolderChange[] = [];
    if (prev.folders !== next.folders) {
        const a = indexById(prev.folders);
        const b = indexById(next.folders);
        for (const [id, { item, index }] of a) {
            const nb = b.get(id);
            if (nb && (nb.item === item || sameValue(nb.item, item)))
                continue;
            folders.push({ id, before: item, after: nb?.item ?? null, beforeIndex: index, afterIndex: nb ? nb.index : -1 });
        }
        for (const [id, { item, index }] of b) {
            if (a.has(id))
                continue;
            folders.push({ id, before: null, after: item, beforeIndex: -1, afterIndex: index });
        }
    }
    let order: HistoryStep['order'] = null;
    if (prev.drawings !== next.drawings) {
        const inNext = new Set(next.drawings.map((d) => d.id));
        const inPrev = new Set(prev.drawings.map((d) => d.id));
        const before = prev.drawings.map((d) => d.id).filter((id) => inNext.has(id) && !ignore?.has(id));
        const after = next.drawings.map((d) => d.id).filter((id) => inPrev.has(id) && !ignore?.has(id));
        if (!sameSequence(before, after)) {
            order = { before: prev.drawings.map((d) => d.id), after: next.drawings.map((d) => d.id) };
        }
    }
    const lockAll = prev.lockAll !== next.lockAll ? { before: prev.lockAll, after: next.lockAll } : null;
    if (drawings.length === 0 && folders.length === 0 && !order && !lockAll)
        return null;
    return {
        kind: ctx.kind,
        drawings, folders, order, lockAll,
        lockAllAtRecord: prev.lockAll,
        tick: ctx.tick, gesture: ctx.gesture, at: ctx.at, sealed: false,
    };
}
function batchSignature(step: HistoryStep): string | null {
    if (step.folders.length > 0 || step.order || step.lockAll)
        return null;
    if (step.drawings.length === 0)
        return null;
    const parts: string[] = [];
    for (const c of step.drawings) {
        if (!c.before || !c.after)
            return null;
        parts.push(`${c.id}:${c.keys.join(',')}`);
    }
    return parts.sort().join('|');
}
export function shouldMerge(top: HistoryStep | undefined, next: HistoryStep): boolean {
    if (!top || top.sealed)
        return false;
    if (top.tick === next.tick)
        return true;
    if (top.gesture !== null && top.gesture === next.gesture)
        return true;
    const sig = batchSignature(top);
    return sig !== null && sig === batchSignature(next) && next.at - top.at <= HISTORY_COALESCE_MS;
}
export function mergeSteps(top: HistoryStep, next: HistoryStep): HistoryStep | null {
    const byId = new Map<string, DrawingChange>();
    for (const c of top.drawings)
        byId.set(c.id, c);
    for (const c of next.drawings) {
        const prev = byId.get(c.id);
        if (!prev) {
            byId.set(c.id, c);
            continue;
        }
        const before = prev.before;
        const after = c.after;
        if (!before && !after) {
            byId.delete(c.id);
            continue;
        }
        if (before && after) {
            const keys = changedKeys(before as unknown as Record<string, unknown>, after as unknown as Record<string, unknown>);
            if (keys.length === 0) {
                byId.delete(c.id);
                continue;
            }
            byId.set(c.id, { id: c.id, before, after, beforeIndex: prev.beforeIndex, afterIndex: c.afterIndex, keys });
        }
        else {
            byId.set(c.id, { id: c.id, before, after, beforeIndex: before ? prev.beforeIndex : -1, afterIndex: after ? c.afterIndex : -1, keys: [] });
        }
    }
    const folderById = new Map<string, FolderChange>();
    for (const f of top.folders)
        folderById.set(f.id, f);
    for (const f of next.folders) {
        const prev = folderById.get(f.id);
        if (!prev) {
            folderById.set(f.id, f);
            continue;
        }
        if (!prev.before && !f.after) {
            folderById.delete(f.id);
            continue;
        }
        if (prev.before && f.after && sameValue(prev.before, f.after)) {
            folderById.delete(f.id);
            continue;
        }
        folderById.set(f.id, { id: f.id, before: prev.before, after: f.after, beforeIndex: prev.beforeIndex, afterIndex: f.afterIndex });
    }
    let order = top.order;
    if (next.order)
        order = order ? { before: order.before, after: next.order.after } : next.order;
    if (order && sameSequence(order.before, order.after))
        order = null;
    let lockAll = top.lockAll;
    if (next.lockAll)
        lockAll = lockAll ? { before: lockAll.before, after: next.lockAll.after } : next.lockAll;
    if (lockAll && lockAll.before === lockAll.after)
        lockAll = null;
    const drawings = [...byId.values()];
    const folders = [...folderById.values()];
    if (drawings.length === 0 && folders.length === 0 && !order && !lockAll)
        return null;
    return {
        ...top,
        drawings, folders, order, lockAll,
        at: next.at,
        gesture: next.gesture ?? top.gesture,
    };
}
export function pushStep(stacks: HistoryStacks, step: HistoryStep): HistoryStacks {
    const undo = stacks.undo.slice();
    const top = undo[undo.length - 1];
    if (shouldMerge(top, step)) {
        const merged = mergeSteps(top, step);
        if (merged)
            undo[undo.length - 1] = merged;
        else
            undo.pop();
    }
    else {
        undo.push(step);
    }
    while (undo.length > DRAWING_HISTORY_LIMIT)
        undo.shift();
    return { undo, redo: [] };
}
export function sealTop(stacks: HistoryStacks, onlyGesture?: number): HistoryStacks {
    const top = stacks.undo[stacks.undo.length - 1];
    if (!top || top.sealed)
        return stacks;
    if (onlyGesture !== undefined && top.gesture !== onlyGesture)
        return stacks;
    const undo = stacks.undo.slice();
    undo[undo.length - 1] = { ...top, sealed: true };
    return { undo, redo: stacks.redo };
}
export interface ApplyGuard {
    lockAllNow: boolean;
}
export interface ApplyResult {
    drawings: Drawing[];
    folders: DrawingFolder[];
    lockAll: boolean;
    applied: number;
    blocked: number;
}
function clampIndex(i: number, len: number): number {
    if (!Number.isFinite(i) || i < 0)
        return len;
    return Math.min(i, len);
}
export function applyStep(state: DrawingsSnapshot, step: HistoryStep, direction: 'undo' | 'redo', guard: ApplyGuard): ApplyResult {
    const undo = direction === 'undo';
    let drawings = state.drawings.slice();
    let applied = 0;
    let blocked = 0;
    const lockAllFromOutside = guard.lockAllNow && !step.lockAllAtRecord && !(undo ? step.lockAll?.after : step.lockAll?.before);
    const lockedFromOutside = (cur: Drawing, leaving: Drawing | null): boolean => lockAllFromOutside || (cur.locked === true && leaving?.locked !== true);
    const removals: DrawingChange[] = [];
    const edits: DrawingChange[] = [];
    const returns: DrawingChange[] = [];
    for (const c of step.drawings) {
        const target = undo ? c.before : c.after;
        const leaving = undo ? c.after : c.before;
        if (!target)
            removals.push(c);
        else if (!leaving)
            returns.push(c);
        else
            edits.push(c);
    }
    for (const c of removals) {
        const leaving = undo ? c.after : c.before;
        const at = drawings.findIndex((d) => d.id === c.id);
        if (at < 0)
            continue;
        if (lockedFromOutside(drawings[at], leaving)) {
            blocked++;
            continue;
        }
        drawings.splice(at, 1);
        applied++;
    }
    for (const c of edits) {
        const target = (undo ? c.before : c.after) as Drawing;
        const leaving = undo ? c.after : c.before;
        const at = drawings.findIndex((d) => d.id === c.id);
        if (at < 0)
            continue;
        const cur = drawings[at];
        if (c.keys.some((k) => GEOMETRY_KEYS.has(k)) && lockedFromOutside(cur, leaving)) {
            blocked++;
            continue;
        }
        const next: Record<string, unknown> = { ...(cur as unknown as Record<string, unknown>) };
        const src = target as unknown as Record<string, unknown>;
        for (const k of c.keys) {
            if (k in src && src[k] !== undefined)
                next[k] = src[k];
            else
                delete next[k];
        }
        drawings[at] = next as unknown as Drawing;
        applied++;
    }
    const indexOf = (c: DrawingChange) => (undo ? c.beforeIndex : c.afterIndex);
    for (const c of returns.slice().sort((x, y) => indexOf(x) - indexOf(y))) {
        const target = (undo ? c.before : c.after) as Drawing;
        const at = drawings.findIndex((d) => d.id === c.id);
        if (at >= 0) {
            if (isEmptyTextNote(drawings[at])) {
                drawings[at] = target;
                applied++;
            }
            continue;
        }
        drawings.splice(clampIndex(indexOf(c), drawings.length), 0, target);
        applied++;
    }
    if (step.order) {
        const ids = undo ? step.order.before : step.order.after;
        const rank = new Map(ids.map((id, i) => [id, i]));
        const known = drawings.filter((d) => rank.has(d.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
        const unknown = drawings.filter((d) => !rank.has(d.id));
        drawings = [...known, ...unknown];
        applied++;
    }
    let folders = state.folders.slice();
    const fchanges = undo ? step.folders.slice().reverse() : step.folders;
    for (const f of fchanges) {
        const target = undo ? f.before : f.after;
        const at = folders.findIndex((x) => x.id === f.id);
        if (!target) {
            if (at >= 0) {
                folders.splice(at, 1);
                applied++;
            }
            continue;
        }
        if (at >= 0)
            folders[at] = target;
        else
            folders.splice(clampIndex(undo ? f.beforeIndex : f.afterIndex, folders.length), 0, target);
        applied++;
    }
    if (fchanges.length === 0)
        folders = state.folders as DrawingFolder[];
    let lockAll = state.lockAll;
    if (step.lockAll) {
        lockAll = undo ? step.lockAll.before : step.lockAll.after;
        applied++;
    }
    return { drawings, folders, lockAll, applied, blocked };
}
