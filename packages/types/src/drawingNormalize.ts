import { drawingCatalogEntry, type FieldSpec } from './drawingCatalog';
export const DRAWING_DEFAULT_COLOR = '#F0B90B';
export const DRAWING_DEFAULT_LINE_WIDTH = 2;
export const DRAWING_DEFAULT_STYLE = 'solid';
export const FIB_LEVEL_DEFAULT_LINE_WIDTH = 1;
export const VP_RENDER_DEFAULTS: Readonly<{
    rows: number;
    valueArea: number;
    composition: string;
    placement: string;
    opacity: number;
}> = Object.freeze({ rows: 24, valueArea: 70, composition: 'total', placement: 'right', opacity: 0.55 });
export type DrawingIssueCode = 'type' | 'enum' | 'range' | 'missing';
export type DrawingFix = 'coerced' | 'removed' | 'default' | 'dropped';
export interface DrawingIssue {
    readonly path: string;
    readonly code: DrawingIssueCode;
    readonly expected: string;
    readonly repaired: boolean;
    readonly fix?: DrawingFix;
}
export const FIB_LEVEL_FALLBACK_COLOR = '#8B949E';
export interface DrawingNormalizeResult<T> {
    readonly drawing: T | null;
    readonly changed: boolean;
    readonly issues: readonly DrawingIssue[];
}
type Rec = Record<string, unknown>;
function isPlainObject(v: unknown): v is Rec {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function asFiniteNumber(v: unknown): number | null {
    if (typeof v === 'number')
        return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && v.trim() !== '' && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(v.trim())) {
        const n = Number(v.trim());
        return Number.isFinite(n) ? n : null;
    }
    return null;
}
function asBoolean(v: unknown): boolean | null {
    if (typeof v === 'boolean')
        return v;
    if (v === 'true')
        return true;
    if (v === 'false')
        return false;
    return null;
}
const STATE_STRING_PATHS: ReadonlySet<string> = new Set(['tf', 'symbol', 'folderId']);
const REQUIRED_TOP: Readonly<Record<string, unknown>> = Object.freeze({
    color: DRAWING_DEFAULT_COLOR,
    lineWidth: DRAWING_DEFAULT_LINE_WIDTH,
    style: DRAWING_DEFAULT_STYLE,
});
const REQUIRED_NESTED: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, unknown>>>>>> = Object.freeze({
    vp_fixed_range: Object.freeze({ vp: VP_RENDER_DEFAULTS as Readonly<Record<string, unknown>> }),
});
function specsFor(tool: string): readonly FieldSpec[] {
    return (drawingCatalogEntry(tool) ?? drawingCatalogEntry('rectangle'))?.fields ?? [];
}
function rangeText(spec: FieldSpec, int: boolean): string {
    const what = int ? 'a whole number' : 'a number';
    if (spec.min !== undefined && spec.max !== undefined)
        return `${what} from ${spec.min} to ${spec.max}`;
    if (spec.min !== undefined)
        return `${what} of at least ${spec.min}`;
    if (spec.max !== undefined)
        return `${what} up to ${spec.max}`;
    return what;
}
export function drawingFieldExpectation(spec: FieldSpec): string {
    switch (spec.kind) {
        case 'num': return rangeText(spec, false);
        case 'int': return rangeText(spec, true);
        case 'bool': return 'true or false';
        case 'color': return 'a color string like #3FB950';
        case 'enum': return spec.values ? `one of: ${spec.values.join(', ')}` : 'a non-empty string';
        case 'tfs': return 'a list of timeframes like ["1h", "4h"]';
        case 'extend': return 'true or false';
        case 'freeText': return 'a string';
        case 'levels': return 'a list of levels {value, visible, color, lineWidth}';
        case 'geometry': return spec.path === 'points' ? 'a list of points {price, time}' : 'a number';
        case 'state': return 'a string';
        default: return 'a valid value';
    }
}
type Verdict = {
    readonly ok: true;
    readonly value: unknown;
    readonly coerced: boolean;
    readonly range?: boolean;
} | {
    readonly ok: false;
    readonly code: 'type' | 'enum';
};
function judge(spec: FieldSpec, v: unknown): Verdict {
    switch (spec.kind) {
        case 'num':
        case 'int': {
            const n = asFiniteNumber(v);
            if (n === null)
                return { ok: false, code: 'type' };
            const outOfRange = (spec.min !== undefined && n < spec.min) || (spec.max !== undefined && n > spec.max)
                || (spec.kind === 'int' && !Number.isInteger(n));
            return { ok: true, value: n, coerced: n !== v, range: outOfRange };
        }
        case 'bool':
        case 'extend': {
            const b = asBoolean(v);
            return b === null ? { ok: false, code: 'type' } : { ok: true, value: b, coerced: b !== v };
        }
        case 'color': {
            if (typeof v === 'string' && (v !== '' || spec.path !== 'color'))
                return { ok: true, value: v, coerced: false };
            if (v === null && spec.path === 'fibSingleColor')
                return { ok: true, value: v, coerced: false };
            return { ok: false, code: 'type' };
        }
        case 'enum': {
            if (spec.values)
                return typeof v === 'string' && spec.values.includes(v) ? { ok: true, value: v, coerced: false } : { ok: false, code: 'enum' };
            return typeof v === 'string' && v !== '' ? { ok: true, value: v, coerced: false } : { ok: false, code: 'type' };
        }
        case 'freeText': {
            if (typeof v === 'string')
                return { ok: true, value: v, coerced: false };
            if (typeof v === 'number' || typeof v === 'boolean')
                return { ok: true, value: String(v), coerced: true };
            return { ok: false, code: 'type' };
        }
        case 'geometry': {
            const n = asFiniteNumber(v);
            return n === null ? { ok: false, code: 'type' } : { ok: true, value: n, coerced: n !== v };
        }
        case 'state':
            if (STATE_STRING_PATHS.has(spec.path))
                return typeof v === 'string' ? { ok: true, value: v, coerced: false } : { ok: false, code: 'type' };
            return { ok: true, value: v, coerced: false };
        default:
            return { ok: true, value: v, coerced: false };
    }
}
export function normalizeDrawing<T = Rec>(raw: unknown): DrawingNormalizeResult<T> {
    if (!isPlainObject(raw) || typeof raw.id !== 'string' || raw.id === '' || typeof raw.tool !== 'string' || raw.tool === '') {
        return { drawing: null, changed: true, issues: [{ path: '', code: 'type', expected: 'a drawing object with a string id and tool', repaired: true, fix: 'dropped' }] };
    }
    const src = raw;
    const tool = src.tool as string;
    const issues: DrawingIssue[] = [];
    let out: Rec | null = null;
    const w = (): Rec => (out ??= { ...src });
    const cur = (): Rec => out ?? src;
    const nestedCopies = new Map<string, Rec>();
    const wNested = (parent: string): Rec => {
        let c = nestedCopies.get(parent);
        if (!c) {
            c = { ...(cur()[parent] as Rec) };
            nestedCopies.set(parent, c);
            w()[parent] = c;
        }
        return c;
    };
    const note = (path: string, code: DrawingIssueCode, expected: string, fix?: DrawingFix) => {
        issues.push(fix ? { path, code, expected, repaired: true, fix } : { path, code, expected, repaired: false });
    };
    const pts = src.points;
    if (!Array.isArray(pts)) {
        note('points', pts === undefined ? 'missing' : 'type', 'a list of points {price, time}', 'default');
        w().points = [];
    }
    else {
        let next: unknown[] | null = null;
        for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            const price = isPlainObject(p) ? asFiniteNumber(p.price) : null;
            const time = isPlainObject(p) ? asFiniteNumber(p.time) : null;
            if (!isPlainObject(p) || price === null || time === null) {
                note(`points[${i}]`, 'type', 'a point {price, time} with finite numbers', 'dropped');
                next ??= pts.slice(0, i);
                continue;
            }
            let fixed: Rec | null = null;
            if (price !== p.price) {
                note(`points[${i}].price`, 'type', 'a number', 'coerced');
                (fixed ??= { ...p }).price = price;
            }
            if (time !== p.time) {
                note(`points[${i}].time`, 'type', 'a number', 'coerced');
                (fixed ??= { ...p }).time = time;
            }
            if (fixed)
                next ??= pts.slice(0, i);
            if (next)
                next.push(fixed ?? p);
        }
        if (next)
            w().points = next;
    }
    const specs = specsFor(tool);
    const required = REQUIRED_NESTED[tool] ?? {};
    const checkedParents = new Set<string>();
    let levelsDone = false;
    for (const spec of specs) {
        const path = spec.path;
        if (path === 'id' || path === 'tool' || path === 'points')
            continue;
        if (path.startsWith('fibLevels[]')) {
            if (levelsDone)
                continue;
            levelsDone = true;
            normalizeLevels(src, w, note);
            continue;
        }
        const dot = path.indexOf('.');
        if (dot > 0) {
            const parent = path.slice(0, dot);
            const child = path.slice(dot + 1);
            if (!checkedParents.has(parent)) {
                checkedParents.add(parent);
                const pv = cur()[parent];
                if (pv !== undefined && !isPlainObject(pv)) {
                    note(parent, 'type', 'an object', 'removed');
                    delete w()[parent];
                }
            }
            const obj = cur()[parent];
            if (!isPlainObject(obj))
                continue;
            const v = obj[child];
            if (v === undefined)
                continue;
            const r = judge(spec, v);
            if (!r.ok) {
                const dflt = required[parent]?.[child];
                note(path, r.code, drawingFieldExpectation(spec), dflt !== undefined ? 'default' : 'removed');
                if (dflt !== undefined)
                    wNested(parent)[child] = dflt;
                else
                    delete wNested(parent)[child];
                continue;
            }
            if (r.coerced) {
                note(path, 'type', drawingFieldExpectation(spec), 'coerced');
                wNested(parent)[child] = r.value;
            }
            if (r.range)
                note(path, 'range', drawingFieldExpectation(spec));
            continue;
        }
        for (const p of spec.kind === 'extend' && spec.pairPath ? [path, spec.pairPath] : [path]) {
            const v = cur()[p];
            if (v === undefined)
                continue;
            if (spec.kind === 'tfs') {
                normalizeTfs(p, v, w, note);
                continue;
            }
            const r = judge(spec, v);
            if (!r.ok) {
                note(p, r.code, drawingFieldExpectation(spec), REQUIRED_TOP[p] !== undefined ? 'default' : 'removed');
                if (REQUIRED_TOP[p] !== undefined)
                    w()[p] = REQUIRED_TOP[p];
                else
                    delete w()[p];
                continue;
            }
            if (r.coerced) {
                note(p, 'type', drawingFieldExpectation(spec), 'coerced');
                w()[p] = r.value;
            }
            if (r.range)
                note(p, 'range', drawingFieldExpectation(spec));
        }
    }
    for (const [k, dflt] of Object.entries(REQUIRED_TOP)) {
        if (cur()[k] === undefined) {
            note(k, 'missing', k === 'color' ? 'a color string like #3FB950' : k === 'lineWidth' ? 'a number' : 'one of: solid, dashed, dotted', 'default');
            w()[k] = dflt;
        }
    }
    for (const [parent, defaults] of Object.entries(required)) {
        if (!isPlainObject(cur()[parent]))
            continue;
        for (const [k, dflt] of Object.entries(defaults)) {
            if ((cur()[parent] as Rec)[k] === undefined) {
                note(`${parent}.${k}`, 'missing', 'a value (the tool default is used)', 'default');
                wNested(parent)[k] = dflt;
            }
        }
    }
    return { drawing: (out ?? src) as T, changed: out !== null, issues };
}
type Note = (path: string, code: DrawingIssueCode, expected: string, fix?: DrawingFix) => void;
function normalizeTfs(path: string, v: unknown, w: () => Rec, note: Note): void {
    const expected = 'a list of timeframes like ["1h", "4h"]';
    if (typeof v === 'string') {
        note(path, 'type', expected, 'coerced');
        w()[path] = [v];
        return;
    }
    if (!Array.isArray(v)) {
        note(path, 'type', expected, 'removed');
        delete w()[path];
        return;
    }
    if (v.every((x) => typeof x === 'string'))
        return;
    note(path, 'type', expected, 'dropped');
    w()[path] = v.filter((x) => typeof x === 'string');
}
function normalizeLevels(src: Rec, w: () => Rec, note: Note): void {
    const lv = src.fibLevels;
    if (lv === undefined)
        return;
    if (!Array.isArray(lv)) {
        note('fibLevels', 'type', 'a list of levels {value, visible, color, lineWidth}', 'removed');
        delete w().fibLevels;
        return;
    }
    let next: unknown[] | null = null;
    for (let i = 0; i < lv.length; i++) {
        const l = lv[i];
        if (!isPlainObject(l)) {
            note(`fibLevels[${i}]`, 'type', 'a level {value, visible, color, lineWidth}', 'dropped');
            next ??= lv.slice(0, i);
            continue;
        }
        const value = asFiniteNumber(l.value);
        if (value === null) {
            note(`fibLevels[${i}].value`, l.value === undefined ? 'missing' : 'type', 'a number', 'dropped');
            next ??= lv.slice(0, i);
            continue;
        }
        let fixed: Rec | null = null;
        const set = (k: string, val: unknown) => { (fixed ??= { ...l })[k] = val; };
        if (value !== l.value) {
            note(`fibLevels[${i}].value`, 'type', 'a number', 'coerced');
            set('value', value);
        }
        if (typeof l.visible !== 'boolean') {
            note(`fibLevels[${i}].visible`, l.visible === undefined ? 'missing' : 'type', 'true or false', l.visible === undefined ? 'default' : 'coerced');
            set('visible', !!l.visible);
        }
        if (typeof l.color !== 'string' || l.color.trim() === '') {
            note(`fibLevels[${i}].color`, l.color === undefined ? 'missing' : 'type', 'a color string like #3FB950', 'default');
            set('color', FIB_LEVEL_FALLBACK_COLOR);
        }
        const lw = asFiniteNumber(l.lineWidth);
        if (lw === null || lw <= 0) {
            note(`fibLevels[${i}].lineWidth`, l.lineWidth === undefined ? 'missing' : 'type', 'a number from 0 to 20', 'default');
            set('lineWidth', FIB_LEVEL_DEFAULT_LINE_WIDTH);
        }
        else {
            if (lw !== l.lineWidth) {
                note(`fibLevels[${i}].lineWidth`, 'type', 'a number', 'coerced');
                set('lineWidth', lw);
            }
            if (lw > 20)
                note(`fibLevels[${i}].lineWidth`, 'range', 'a number from 0 to 20');
        }
        if (fixed)
            next ??= lv.slice(0, i);
        if (next)
            next.push(fixed ?? l);
    }
    if (next)
        w().fibLevels = next;
}
export function normalizeDrawingList<T = Rec>(list: unknown): T[] {
    if (!Array.isArray(list))
        return [];
    let next: T[] | null = null;
    for (let i = 0; i < list.length; i++) {
        const r = normalizeDrawing<T>(list[i]);
        if (r.drawing === null) {
            next ??= list.slice(0, i) as T[];
            continue;
        }
        if (r.changed)
            next ??= list.slice(0, i) as T[];
        if (next)
            next.push(r.drawing);
    }
    return next ?? (list as T[]);
}
