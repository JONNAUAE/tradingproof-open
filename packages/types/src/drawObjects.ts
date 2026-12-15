export const SANDBOX_MAX_DRAW_OBJECTS = 500;
export const SANDBOX_MAX_DRAW_CALLS = 50000;
export const SANDBOX_DRAW_TEXT_MAX = 32;
export const SANDBOX_DRAW_TIP_MAX = 64;
export const SANDBOX_DRAW_MAX_EXTEND = 1000;
export const SANDBOX_DRAW_KEY_RE = /^[A-Za-z0-9_]{1,32}$/;
export const SANDBOX_DRAW_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
export const SANDBOX_DRAW_COLOR_TOKENS = ['bull', 'bear', 'accent', 'violet', 'warn', 'neutral', 'muted'] as const;
export const SANDBOX_DRAW_TEXT_FORBIDDEN_RE = /[<>\u0000-\u001f\u007f-\u00a0\u00ad\u034f\u0600-\u0605\u061c\u06dd\u070f\u0890\u0891\u08e2\u115f\u1160\u1680\u17b4\u17b5\u180b-\u180f\u2000-\u200f\u2028-\u202f\u205f-\u206f\u2800\u3000\u3164\ufe00-\ufe0e\ufeff\uffa0\ufff0-\ufffb]|[\udb40-\udb43][\udc00-\udfff]|\ud804[\udcbd\udccd]|\ud80d[\udc30-\udc3f]|\ud82f[\udca0-\udca3]|\ud834[\udd73-\udd7a]|(?:^|[\s\u0000-\u0022\u0024-\u0029\u002b-\u002f\u003a-\u007f\ufe0f])\ufe0f|[0-9#*]\ufe0f(?!\u20e3)|[\ud800-\udbff](?![\udc00-\udfff])|(?:^|[^\ud800-\udbff])[\udc00-\udfff]/;
export const SANDBOX_DRAW_MAX_ABS_PRICE = 1e12;
export const SANDBOX_DRAW_OPACITY_MIN = 0.05;
export const SANDBOX_DRAW_OPACITY_MAX = 0.6;
export const SANDBOX_DRAW_OPACITY_DEFAULT = 0.15;
export const SANDBOX_DRAW_KINDS = ['arrow', 'label', 'line', 'box', 'shape', 'hline'] as const;
export const SANDBOX_DRAW_SIZES = ['xs', 'sm', 'md', 'lg'] as const;
export const SANDBOX_DRAW_POSITIONS = ['above', 'below', 'left', 'right', 'center'] as const;
export const SANDBOX_DRAW_LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;
export const SANDBOX_DRAW_SHAPES = ['circle', 'square', 'diamond', 'triangleUp', 'triangleDown', 'cross', 'flag'] as const;
export const SANDBOX_DRAW_WIDTHS = [1, 2, 3, 4] as const;
export const SANDBOX_DRAW_LINE_HEADS = ['none', 'end', 'both'] as const;
export const SANDBOX_DRAW_WIRE_BYTES_PER_OBJECT = 768;
export type DrawKind = (typeof SANDBOX_DRAW_KINDS)[number];
export type DrawColorToken = (typeof SANDBOX_DRAW_COLOR_TOKENS)[number];
export type DrawColor = string;
export type DrawSize = (typeof SANDBOX_DRAW_SIZES)[number];
export type DrawPos = (typeof SANDBOX_DRAW_POSITIONS)[number];
export type DrawLineStyle = (typeof SANDBOX_DRAW_LINE_STYLES)[number];
export type DrawShapeType = (typeof SANDBOX_DRAW_SHAPES)[number];
export type DrawWidth = (typeof SANDBOX_DRAW_WIDTHS)[number];
export type DrawLineHead = (typeof SANDBOX_DRAW_LINE_HEADS)[number];
export type DrawLineHeadWire = Exclude<DrawLineHead, 'none'>;
export type DrawExtend = number | 'right';
export type DrawHlineExtend = number | 'right' | 'both';
export interface DrawObjectBase {
    id: number;
    born: number;
    upd: number;
    key?: string;
    text?: string;
    tip?: string;
    color?: DrawColor;
}
export interface DrawArrowWire extends DrawObjectBase {
    k: 'arrow';
    t: number;
    dir: 'up' | 'down';
    p?: number;
    size: DrawSize;
}
export interface DrawLabelWire extends DrawObjectBase {
    k: 'label';
    t: number;
    p: number;
    bg?: DrawColor;
    pos: DrawPos;
    size: DrawSize;
}
export interface DrawLineWire extends DrawObjectBase {
    k: 'line';
    t: number;
    p: number;
    t2: number;
    p2: number;
    ext?: DrawExtend;
    width: DrawWidth;
    style: DrawLineStyle;
    head?: DrawLineHeadWire;
}
export interface DrawBoxWire extends DrawObjectBase {
    k: 'box';
    t: number;
    t2?: number;
    ext?: DrawExtend;
    top: number;
    bottom: number;
    fill?: DrawColor;
    opacity: number;
    zone?: 'bull' | 'bear';
}
export interface DrawShapeWire extends DrawObjectBase {
    k: 'shape';
    t: number;
    type: DrawShapeType;
    p?: number;
    size: DrawSize;
}
export interface DrawHlineWire extends DrawObjectBase {
    k: 'hline';
    t: number;
    p: number;
    ext: DrawHlineExtend;
    width: DrawWidth;
    style: DrawLineStyle;
}
export type DrawObjectWire = DrawArrowWire | DrawLabelWire | DrawLineWire | DrawBoxWire | DrawShapeWire | DrawHlineWire;
export interface DrawMetaWire {
    count: number;
    dropped: number;
    skipped: number;
    calls: number;
}
const TOKENS: ReadonlySet<string> = new Set(SANDBOX_DRAW_COLOR_TOKENS);
const WIRE_HEADS: readonly DrawLineHeadWire[] = SANDBOX_DRAW_LINE_HEADS.filter((h): h is DrawLineHeadWire => h !== 'none');
export function isDrawColor(v: unknown): v is DrawColor {
    return typeof v === 'string' && (SANDBOX_DRAW_COLOR_RE.test(v) || TOKENS.has(v));
}
export function isDrawColorToken(v: unknown): v is DrawColorToken {
    return typeof v === 'string' && TOKENS.has(v);
}
export function drawTextProblem(v: unknown, max: number = SANDBOX_DRAW_TEXT_MAX): string | null {
    if (typeof v !== 'string')
        return 'is not a string';
    if (v.length === 0)
        return 'is empty';
    if (v.length > max)
        return `is longer than ${max} characters`;
    if (SANDBOX_DRAW_TEXT_FORBIDDEN_RE.test(v))
        return 'has HTML, control or invisible characters, or a broken UTF-16 pair';
    if (typeof v.normalize === 'function' && v.normalize('NFC') !== v)
        return 'is not normalized (NFC)';
    return null;
}
export type DrawParseResult = {
    ok: true;
    objects: DrawObjectWire[];
} | {
    ok: false;
    reason: string;
};
export interface DrawParseOptions {
    times?: ReadonlySet<number>;
    max?: number;
}
const BASE_KEYS = ['k', 'id', 'born', 'upd', 'key', 'text', 'tip', 'color'] as const;
const KIND_KEYS: Readonly<Record<DrawKind, readonly string[]>> = {
    arrow: ['t', 'dir', 'p', 'size'],
    label: ['t', 'p', 'bg', 'pos', 'size'],
    line: ['t', 'p', 't2', 'p2', 'ext', 'width', 'style', 'head'],
    box: ['t', 't2', 'ext', 'top', 'bottom', 'fill', 'opacity', 'zone'],
    shape: ['t', 'type', 'p', 'size'],
    hline: ['t', 'p', 'ext', 'width', 'style'],
};
class DrawWireError extends Error {
}
function bad(reason: string): never {
    throw new DrawWireError(reason);
}
function isPlain(x: unknown): x is Record<string, unknown> {
    if (typeof x !== 'object' || x === null || Array.isArray(x))
        return false;
    const proto = Object.getPrototypeOf(x);
    return proto === Object.prototype || proto === null;
}
function oneOf<T extends string | number>(v: unknown, list: readonly T[], what: string): T {
    if (!(list as readonly unknown[]).includes(v))
        bad(`${what} is not one of ${list.join('/')}`);
    return v as T;
}
function price(v: unknown, what: string): number {
    if (typeof v !== 'number' || !Number.isFinite(v))
        bad(`${what} is not a finite number`);
    if (Math.abs(v) > SANDBOX_DRAW_MAX_ABS_PRICE)
        bad(`${what} is out of range`);
    return v;
}
function time(v: unknown, what: string, times: ReadonlySet<number> | undefined): number {
    if (typeof v !== 'number' || !Number.isFinite(v))
        bad(`${what} is not a finite time`);
    if (times !== undefined && !times.has(v))
        bad(`${what} is not a candle time of the run`);
    return v;
}
function extend(v: unknown, allowBoth: boolean): number | 'right' | 'both' {
    if (v === 'right' || (allowBoth && v === 'both'))
        return v;
    if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= SANDBOX_DRAW_MAX_EXTEND)
        return v;
    return bad('ext is invalid');
}
function color(v: unknown, what: string): DrawColor {
    if (!isDrawColor(v))
        bad(`${what} is not a valid color`);
    return v;
}
function parseOne(raw: unknown, times: ReadonlySet<number> | undefined): DrawObjectWire {
    if (!isPlain(raw))
        bad('object is not a plain object');
    const k = oneOf(raw.k, SANDBOX_DRAW_KINDS, 'k');
    const allowed = new Set<string>([...BASE_KEYS, ...KIND_KEYS[k]]);
    for (const key of Object.keys(raw))
        if (!allowed.has(key))
            bad(`unknown field ${JSON.stringify(key.slice(0, 32))}`);
    const has = (f: string) => Object.prototype.hasOwnProperty.call(raw, f) && raw[f] !== undefined;
    const id = raw.id;
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 0)
        bad('id is invalid');
    const born = time(raw.born, 'born', times);
    const upd = time(raw.upd, 'upd', times);
    if (upd < born)
        bad('upd is before born');
    const base: DrawObjectBase = { id, born, upd };
    if (has('key')) {
        if (typeof raw.key !== 'string' || !SANDBOX_DRAW_KEY_RE.test(raw.key))
            bad('key is invalid');
        base.key = raw.key;
    }
    if (has('text')) {
        const p = drawTextProblem(raw.text, SANDBOX_DRAW_TEXT_MAX);
        if (p !== null)
            bad(`text ${p}`);
        base.text = raw.text as string;
    }
    if (has('tip')) {
        const p = drawTextProblem(raw.tip, SANDBOX_DRAW_TIP_MAX);
        if (p !== null)
            bad(`tip ${p}`);
        base.tip = raw.tip as string;
    }
    if (has('color'))
        base.color = color(raw.color, 'color');
    const t = time(raw.t, 't', times);
    switch (k) {
        case 'arrow': {
            const o: DrawArrowWire = { ...base, k, t, dir: oneOf(raw.dir, ['up', 'down'] as const, 'dir'), size: oneOf(raw.size, SANDBOX_DRAW_SIZES, 'size') };
            if (has('p'))
                o.p = price(raw.p, 'p');
            return o;
        }
        case 'label': {
            const o: DrawLabelWire = {
                ...base, k, t, p: price(raw.p, 'p'),
                pos: oneOf(raw.pos, SANDBOX_DRAW_POSITIONS, 'pos'), size: oneOf(raw.size, SANDBOX_DRAW_SIZES, 'size'),
            };
            if (has('bg'))
                o.bg = color(raw.bg, 'bg');
            if (o.text === undefined)
                bad('label without text');
            return o;
        }
        case 'line': {
            const o: DrawLineWire = {
                ...base, k, t, p: price(raw.p, 'p'), t2: time(raw.t2, 't2', times), p2: price(raw.p2, 'p2'),
                width: oneOf(raw.width, SANDBOX_DRAW_WIDTHS, 'width'), style: oneOf(raw.style, SANDBOX_DRAW_LINE_STYLES, 'style'),
            };
            if (has('ext'))
                o.ext = extend(raw.ext, false) as DrawExtend;
            if (has('head'))
                o.head = oneOf(raw.head, WIRE_HEADS, 'head');
            return o;
        }
        case 'box': {
            const top = price(raw.top, 'top');
            const bottom = price(raw.bottom, 'bottom');
            if (top < bottom)
                bad('top is below bottom');
            const opacity = raw.opacity;
            if (typeof opacity !== 'number' || !Number.isFinite(opacity) || opacity < SANDBOX_DRAW_OPACITY_MIN || opacity > SANDBOX_DRAW_OPACITY_MAX)
                bad('opacity is out of range');
            const o: DrawBoxWire = { ...base, k, t, top, bottom, opacity };
            if (has('t2')) {
                o.t2 = time(raw.t2, 't2', times);
                if (o.t2 < t)
                    bad('t2 is before t');
            }
            if (has('ext'))
                o.ext = extend(raw.ext, false) as DrawExtend;
            if (o.t2 === undefined && o.ext === undefined)
                bad('box without t2 or ext');
            if (has('fill'))
                o.fill = color(raw.fill, 'fill');
            if (has('zone'))
                o.zone = oneOf(raw.zone, ['bull', 'bear'] as const, 'zone');
            return o;
        }
        case 'shape': {
            const o: DrawShapeWire = { ...base, k, t, type: oneOf(raw.type, SANDBOX_DRAW_SHAPES, 'type'), size: oneOf(raw.size, SANDBOX_DRAW_SIZES, 'size') };
            if (has('p'))
                o.p = price(raw.p, 'p');
            return o;
        }
        case 'hline': {
            return {
                ...base, k, t, p: price(raw.p, 'p'), ext: extend(raw.ext, true),
                width: oneOf(raw.width, SANDBOX_DRAW_WIDTHS, 'width'), style: oneOf(raw.style, SANDBOX_DRAW_LINE_STYLES, 'style'),
            };
        }
    }
    return bad('unknown kind');
}
export function parseDrawObjectsWire(raw: unknown, opts: DrawParseOptions = {}): DrawParseResult {
    const max = opts.max ?? SANDBOX_MAX_DRAW_OBJECTS;
    if (!Array.isArray(raw))
        return { ok: false, reason: 'objects is not a list' };
    if (raw.length > max)
        return { ok: false, reason: `too many objects: ${raw.length} (maximum ${max})` };
    const out: DrawObjectWire[] = [];
    const keys = new Set<string>();
    let lastId = -1;
    try {
        for (let i = 0; i < raw.length; i++) {
            let o: DrawObjectWire;
            try {
                o = parseOne(raw[i], opts.times);
            }
            catch (err) {
                if (err instanceof DrawWireError)
                    bad(`objects[${i}]: ${err.message}`);
                throw err;
            }
            if (o.id <= lastId)
                bad(`objects[${i}]: id is not increasing`);
            lastId = o.id;
            if (o.key !== undefined) {
                if (keys.has(o.key))
                    bad(`objects[${i}]: key is repeated`);
                keys.add(o.key);
            }
            out.push(o);
        }
    }
    catch (err) {
        if (err instanceof DrawWireError)
            return { ok: false, reason: err.message };
        throw err;
    }
    return { ok: true, objects: out };
}
export function parseDrawMetaWire(raw: unknown): DrawMetaWire | null {
    if (!isPlain(raw))
        return null;
    const n = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
    const { count, dropped, skipped, calls } = raw;
    if (!n(count) || !n(dropped) || !n(skipped) || !n(calls))
        return null;
    if ((count as number) > SANDBOX_MAX_DRAW_OBJECTS || (calls as number) > SANDBOX_MAX_DRAW_CALLS)
        return null;
    return { count: count as number, dropped: dropped as number, skipped: skipped as number, calls: calls as number };
}
