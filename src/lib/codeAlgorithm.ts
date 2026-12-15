import { n3Fetch, type N3ClientDeps, type N3FetchResult } from '@/lib/n3Client';
import type { N3ErrorBody } from '@/lib/n3Errors';
export const CODE_LIMITS = Object.freeze({
    maxCodeBytes: 64 * 1024,
    maxOutputs: 16,
    maxHostSeries: 32,
    maxHtf: 3,
    maxPreviewBars: 1500,
    previewBudgetMs: 250,
});
export const CODE_VALIDATE_DEBOUNCE_MS = 600;
export const CODE_PREVIEW_LIMIT = 300;
export const CODE_PREVIEW_TAIL = 50;
const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
export function codeByteLength(code: string): number {
    if (typeof code !== 'string' || code.length === 0)
        return 0;
    if (encoder)
        return encoder.encode(code).length;
    let n = 0;
    for (const ch of code) {
        const cp = ch.codePointAt(0) ?? 0;
        n += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    }
    return n;
}
export function formatKb(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0)
        return '0';
    const kb = bytes / 1024;
    return kb >= 10 ? kb.toFixed(0) : kb.toFixed(1);
}
export function isCodeTooLong(code: string): boolean {
    return codeByteLength(code) > CODE_LIMITS.maxCodeBytes;
}
export type CodeSnippetId = 'onBar' | 'state' | 'htf' | 'arrows' | 'levels' | 'rangeBox' | 'ofProfile';
export interface CodeSnippet {
    id: CodeSnippetId;
    labelKey: `codeSnippet.${CodeSnippetId}`;
    text: string;
}
export const CODE_SNIPPETS: readonly CodeSnippet[] = Object.freeze([
    {
        id: 'onBar',
        labelKey: 'codeSnippet.onBar',
        text: [
            "declare({ outputs: ['value'], warmup: 20 })",
            '',
            'function onBar(i) {',
            '  if (i < 20) { emit(\'value\', null); return }',
            '  let sum = 0',
            '  for (let k = 0; k < 20; k++) sum += close(k)',
            "  emit('value', sum / 20)",
            '}',
            '',
        ].join('\n'),
    },
    {
        id: 'state',
        labelKey: 'codeSnippet.state',
        text: [
            "declare({ outputs: ['trend', 'flip'] })",
            '',
            'let dir = 0',
            'function onBar(i) {',
            '  if (i < 1) { emit(\'trend\', null); emit(\'flip\', null); return }',
            '  const next = close(0) > close(1) ? 1 : close(0) < close(1) ? -1 : dir',
            "  emit('flip', next !== dir ? next : 0)",
            '  dir = next',
            "  emit('trend', dir)",
            '}',
            '',
        ].join('\n'),
    },
    {
        id: 'htf',
        labelKey: 'codeSnippet.htf',
        text: [
            "declare({ outputs: ['htfClose'], htf: ['4h'] })",
            '',
            'function onBar(i) {',
            "  emit('htfClose', htf('4h').close(0))",
            '}',
            '',
        ].join('\n'),
    },
    {
        id: 'arrows',
        labelKey: 'codeSnippet.arrows',
        text: [
            "declare({ outputs: ['fast', 'slow'], warmup: 21 })",
            '',
            'let fast = null',
            'let slow = null',
            'let prev = null',
            'function ema(last, value, n) { return last === null ? value : last + (value - last) * 2 / (n + 1) }',
            'function onBar(i) {',
            '  fast = ema(fast, close(0), 9)',
            '  slow = ema(slow, close(0), 21)',
            "  if (i < 21) { emit('fast', null); emit('slow', null); return }",
            "  emit('fast', fast)",
            "  emit('slow', slow)",
            '  const diff = fast - slow',
            "  if (prev !== null && prev <= 0 && diff > 0) draw.arrow({ dir: 'up', color: 'bull', tip: 'EMA 9 × 21 ↑' })",
            "  if (prev !== null && prev >= 0 && diff < 0) draw.arrow({ dir: 'down', color: 'bear', tip: 'EMA 9 × 21 ↓' })",
            '  prev = diff',
            '}',
            '',
        ].join('\n'),
    },
    {
        id: 'levels',
        labelKey: 'codeSnippet.levels',
        text: [
            "declare({ outputs: ['hi', 'lo'], warmup: 20 })",
            '',
            'const n = 20',
            'function onBar(i) {',
            "  if (i < n) { emit('hi', null); emit('lo', null); return }",
            '  let hi = high(1)',
            '  let lo = low(1)',
            '  for (let k = 2; k <= n; k++) { hi = Math.max(hi, high(k)); lo = Math.min(lo, low(k)) }',
            "  emit('hi', hi)",
            "  emit('lo', lo)",
            "  draw.hline({ price: hi, color: 'bear', style: 'dashed', text: 'H' + n, key: 'hi' })",
            "  draw.hline({ price: lo, color: 'bull', style: 'dashed', text: 'L' + n, key: 'lo' })",
            "  draw.label({ text: 'MID', price: (hi + lo) / 2, pos: 'right', color: 'muted', key: 'mid' })",
            '}',
            '',
        ].join('\n'),
    },
    {
        id: 'rangeBox',
        labelKey: 'codeSnippet.rangeBox',
        text: [
            "declare({ outputs: ['top', 'bottom'], warmup: 24 })",
            '',
            'const n = 24',
            'function onBar(i) {',
            "  if (i < n) { emit('top', null); emit('bottom', null); return }",
            '  let top = high(0)',
            '  let bottom = low(0)',
            '  for (let k = 1; k < n; k++) { top = Math.max(top, high(k)); bottom = Math.min(bottom, low(k)) }',
            "  emit('top', top)",
            "  emit('bottom', bottom)",
            "  draw.box({ fromBar: n - 1, toBar: 0, top, bottom, color: 'accent', opacity: 0.12, text: 'N=' + n, key: 'range' })",
            '}',
            '',
        ].join('\n'),
    },
    {
        id: 'ofProfile',
        labelKey: 'codeSnippet.ofProfile',
        text: [
            "declare({ outputs: ['delta'], levels: 24 })",
            '',
            'const n = 24',
            'const maxRows = 24',
            'const prof = new Map()',
            'const rowMarks = []',
            'function add(k, sign) {',
            '  const lv = orderflow.levels(k)',
            '  if (lv === null) return',
            '  for (const x of lv) {',
            '    const r = prof.get(x.p) || { b: 0, s: 0 }',
            '    r.b += sign * x.b',
            '    r.s += sign * x.s',
            '    if (r.b + r.s <= 1e-9) prof.delete(x.p)',
            '    else prof.set(x.p, r)',
            '  }',
            '}',
            'function onBar(i) {',
            "  emit('delta', orderflow.delta(0))",
            '  add(0, 1)',
            '  add(n, -1)',
            '  const bin = orderflow.bin()',
            '  if (bin === null || orderflow.levels(0) === null || prof.size === 0) return',
            '  const prices = [...prof.keys()].sort((a, b) => a - b)',
            '  const step = Math.ceil(prices.length / maxRows)',
            '  const rows = []',
            '  for (let j = 0; j < prices.length; j += step) {',
            '    const end = Math.min(j + step, prices.length)',
            '    let b = 0',
            '    let s = 0',
            '    for (let q = j; q < end; q++) { b += prof.get(prices[q]).b; s += prof.get(prices[q]).s }',
            '    rows.push({ bottom: prices[j], top: prices[end - 1] + bin, b, s })',
            '  }',
            '  let top = rows[0]',
            '  for (const r of rows) if (r.b + r.s > top.b + top.s) top = r',
            '  rows.forEach((r, j) => {',
            '    const w = Math.max(1, Math.round(8 * (r.b + r.s) / (top.b + top.s)))',
            "    rowMarks[j] = draw.box({ fromBar: 0, extend: w, top: r.top, bottom: r.bottom, color: r.b >= r.s ? 'bull' : 'bear', opacity: 0.25, key: 'row' + j })",
            '  })',
            '  for (let j = rows.length; j < rowMarks.length; j++) if (rowMarks[j]) { rowMarks[j].remove(); rowMarks[j] = null }',
            "  draw.label({ text: '▲' + top.b.toFixed(1) + ' ▼' + top.s.toFixed(1), price: (top.top + top.bottom) / 2, pos: 'right', size: 'xs', color: 'muted', key: 'top' })",
            '}',
            '',
        ].join('\n'),
    },
]);
export function insertSnippet(code: string, caret: number, snippet: string): {
    code: string;
    caret: number;
} {
    const src = typeof code === 'string' ? code : '';
    if (src.trim().length === 0)
        return { code: snippet, caret: snippet.length };
    const pos = Number.isFinite(caret) ? Math.max(0, Math.min(src.length, Math.floor(caret))) : src.length;
    const before = src.slice(0, pos);
    const after = src.slice(pos);
    const lead = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
    const next = before + lead + snippet + after;
    return { code: next, caret: (before + lead + snippet).length };
}
const DTS_COPY = {
    es: {
        head: '// TradingProof · algoritmos por código (JS) — tipos para autocompletar.\n// Corre aislado: sin red, sin Date, sin Math.random.',
        declare: 'Declara las salidas, los TF superiores y las series de indicadores. Llamar una vez, arriba.',
        outputs: 'Nombres de las salidas (1..16), /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/.',
        htf: "TF superiores (hasta 3), p. ej. ['4h', '1d']. Mayores que el TF del chart.",
        host: "Series de indicadores precalculadas (hasta 32), p. ej. 'rsi:14:value'.",
        warmup: 'Velas previas a la primera salida válida.',
        onBar: 'Tu función onBar(i, ctx): se llama una vez por vela cerrada, de la más vieja a la más nueva.',
        price: 'Precios de la vela actual (k = 0) o de k velas atrás (k > 0). k < 0 = E_LOOKAHEAD.',
        htfFn: 'Vela CERRADA de un TF superior declarado (k velas atrás).',
        hostFn: "Serie declarada en `host`: host('rsi:14:value')(k).",
        emit: 'Valor de una salida en la vela actual (null = sin valor).',
        params: 'Parámetros del indicador (los editables en Ajustes).',
        orderflow: 'Flujo de órdenes de la vela (solo símbolos con footprint): delta, volumen comprador y vendedor, k velas atrás, y detalle por precio de la vela (levels: { p, b, s } ascendente = precio inferior del bin, volumen comprador agresivo y vendedor agresivo; un solo bin por corrida, bin()). Solo visual: en backtests, estrategias y alertas levels y bin son null. Solo las últimas velas (1h: 300, 4h: 83, 1D: 13).',
        levels: 'Opcional: cuántas velas finales con detalle por precio (orderflow.levels) necesitas, 1..300.',
        lineHead: "Punta de flecha: 'none' (sin punta, por defecto), 'end' (en el extremo final) o 'both' (en los dos).",
        draw: 'Marcas visuales dentro de onBar (flechas, etiquetas, líneas, cajas, zonas, formas, niveles). k = velas atrás (k ≥ 0). Hasta 500 vivas; text ≤ 32 y tip ≤ 64, texto plano: sin HTML ni caracteres de control o invisibles, solo el espacio normal (los emoji unidos con ZWJ, como 👨‍💻, no pasan). Solo visuales: no alimentan estrategias, backtests ni alertas. Dónde se dibuja (sobre las velas, a la derecha o en panel aparte) se elige en el editor o con style.draw.placement; el código no cambia. A la derecha entran las marcas de las últimas 50 velas.',
        drawKey: 'key reemplaza el objeto vivo con la misma key (una sola marca, la última). La key queda dentro del algoritmo: no se muestra ni se devuelve.',
        drawHandle: 'remove() quita el objeto; set() cambia text, color, toBar/extend (line, box) o price (hline). set() sobre un objeto ya removido = E_API_MISUSE.',
    },
    en: {
        head: '// TradingProof · code algorithms (JS) — types for autocomplete.\n// Runs isolated: no network, no Date, no Math.random.',
        declare: 'Declares the outputs, higher timeframes and indicator series. Call it once, at the top.',
        outputs: 'Output names (1..16), /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/.',
        htf: "Higher timeframes (up to 3), e.g. ['4h', '1d']. Above the chart timeframe.",
        host: "Precomputed indicator series (up to 32), e.g. 'rsi:14:value'.",
        warmup: 'Candles before the first valid output.',
        onBar: 'Your function onBar(i, ctx): called once per closed candle, oldest to newest.',
        price: 'Prices of the current candle (k = 0) or k candles back (k > 0). k < 0 = E_LOOKAHEAD.',
        htfFn: 'CLOSED candle of a declared higher timeframe (k candles back).',
        hostFn: "Series declared in `host`: host('rsi:14:value')(k).",
        emit: 'Value of an output on the current candle (null = no value).',
        params: 'Indicator parameters (the ones editable in Settings).',
        orderflow: 'Candle order flow (only symbols with footprint): delta, buy and sell volume, k candles back, and the candle price detail (levels: ascending { p, b, s } = lower price of the bin, aggressive buy volume and aggressive sell volume; one bin per run, bin()). Visual only: in backtests, strategies and alerts levels and bin are null. Only the last candles (1h: 300, 4h: 83, 1D: 13).',
        levels: 'Optional: how many final candles with price detail (orderflow.levels) you need, 1..300.',
        lineHead: "Arrowhead: 'none' (no head, default), 'end' (at the final end) or 'both' (at both ends).",
        draw: 'Visual marks inside onBar (arrows, labels, lines, boxes, zones, shapes, levels). k = candles back (k ≥ 0). Up to 500 live; text ≤ 32 and tip ≤ 64, plain text: no HTML, no control or invisible characters, only the normal space (emoji joined with ZWJ, like 👨‍💻, are rejected). Visual only: they never feed strategies, backtests or alerts. Where they are drawn (on the candles, on the right or in a separate pane) is chosen in the editor or with style.draw.placement; the code does not change. On the right, the marks of the last 50 candles are shown.',
        drawKey: 'key replaces the live object with the same key (a single mark, the latest). The key stays inside the algorithm: it is never shown or returned.',
        drawHandle: 'remove() deletes the object; set() changes text, color, toBar/extend (line, box) or price (hline). set() on an already removed object = E_API_MISUSE.',
    },
} as const;
function buildDts(c: (typeof DTS_COPY)['es' | 'en']): string {
    return `${c.head}

/** ${c.declare} */
declare function declare(spec: {
  /** ${c.outputs} */
  outputs: string[]
  /** ${c.htf} */
  htf?: string[]
  /** ${c.host} */
  host?: string[]
  /** ${c.warmup} */
  warmup?: number
  /** ${c.levels} */
  levels?: number
}): void

/** ${c.onBar} */
type OnBar = (i: number, ctx: unknown) => void

/** ${c.price} */
declare function open(k: number): number | null
declare function high(k: number): number | null
declare function low(k: number): number | null
declare function close(k: number): number | null
declare function volume(k: number): number | null

/** ${c.htfFn} */
declare function htf(tf: string): {
  open(k: number): number | null
  high(k: number): number | null
  low(k: number): number | null
  close(k: number): number | null
  volume(k: number): number | null
}

/** ${c.hostFn} */
declare function host(key: string): (k: number) => number | null

/** ${c.emit} */
declare function emit(name: string, value: number | null): void

/** ${c.params} */
declare const params: Readonly<Record<string, number | boolean | string>>

/** ${c.orderflow} */
declare const orderflow: {
  delta(k: number): number | null
  buyVolume(k: number): number | null
  sellVolume(k: number): number | null
  levels(k: number): ReadonlyArray<Readonly<{ p: number; b: number; s: number }>> | null
  bin(): number | null
}

type DrawColor = string
type DrawSize = 'xs' | 'sm' | 'md' | 'lg'
type DrawPos = 'above' | 'below' | 'left' | 'right' | 'center'
type DrawLineStyle = 'solid' | 'dashed' | 'dotted'
type DrawShapeType = 'circle' | 'square' | 'diamond' | 'triangleUp' | 'triangleDown' | 'cross' | 'flag'
type DrawExtend = number | 'right'
/** ${c.drawHandle} */
interface DrawHandle {
  remove(): void
  set(p: { text?: string; color?: DrawColor; toBar?: number; extend?: DrawExtend; price?: number }): void
}
/** ${c.drawKey} */
interface DrawCommon { text?: string; tip?: string; color?: DrawColor; key?: string }

/** ${c.draw} */
declare namespace draw {
  function arrow(p: DrawCommon & { dir: 'up' | 'down'; bar?: number; price?: number; size?: DrawSize }): DrawHandle
  function label(p: DrawCommon & { text: string; price: number; bar?: number; bg?: DrawColor; pos?: DrawPos; size?: DrawSize }): DrawHandle
  /** head: ${c.lineHead} */
  function line(p: DrawCommon & { fromBar: number; fromPrice: number; toBar?: number; toPrice: number; extend?: DrawExtend; head?: 'none' | 'end' | 'both'; width?: 1 | 2 | 3 | 4; style?: DrawLineStyle }): DrawHandle
  function box(p: DrawCommon & { fromBar: number; toBar?: number; extend?: DrawExtend; top: number; bottom: number; fill?: DrawColor; opacity?: number }): DrawHandle
  function zone(p: DrawCommon & { kind: 'bull' | 'bear'; fromBar: number; toBar?: number; extend?: DrawExtend; top: number; bottom: number; fill?: DrawColor; opacity?: number }): DrawHandle
  function shape(p: DrawCommon & { type: DrawShapeType; bar?: number; price?: number; size?: DrawSize }): DrawHandle
  function hline(p: DrawCommon & { price: number; bar?: number; extend?: number | 'right' | 'both'; width?: 1 | 2 | 3 | 4; style?: DrawLineStyle }): DrawHandle
}
`;
}
export const CODE_ALGORITHM_DTS_ES = buildDts(DTS_COPY.es);
export const CODE_ALGORITHM_DTS_EN = buildDts(DTS_COPY.en);
export function codeAlgorithmDts(locale: string | null | undefined): string {
    return typeof locale === 'string' && locale.toLowerCase().startsWith('es') ? CODE_ALGORITHM_DTS_ES : CODE_ALGORITHM_DTS_EN;
}
export const CODE_API_COMPLETIONS: readonly string[] = Object.freeze([
    'declare', 'onBar', 'open', 'high', 'low', 'close', 'volume', 'htf', 'host', 'emit', 'params',
    'outputs', 'warmup',
    'orderflow', 'delta', 'buyVolume', 'sellVolume',
    'draw', 'arrow', 'label', 'line', 'box', 'zone', 'shape', 'hline',
    'levels', 'bin', 'head',
]);
const IDENT_TAIL_RE = /[A-Za-z_$][A-Za-z0-9_$]*$/;
export function completionContext(code: string, caret: number): {
    prefix: string;
    start: number;
} {
    const src = typeof code === 'string' ? code : '';
    const pos = Number.isFinite(caret) ? Math.max(0, Math.min(src.length, Math.floor(caret))) : src.length;
    const m = IDENT_TAIL_RE.exec(src.slice(0, pos));
    if (!m)
        return { prefix: '', start: pos };
    return { prefix: m[0], start: pos - m[0].length };
}
export function codeCompletions(prefix: string): string[] {
    if (typeof prefix !== 'string' || prefix.length === 0)
        return [];
    const p = prefix.toLowerCase();
    return CODE_API_COMPLETIONS.filter((n) => n.toLowerCase().startsWith(p) && n !== prefix).slice(0, 6);
}
export function applyCompletion(code: string, start: number, caret: number, name: string): {
    code: string;
    caret: number;
} {
    const src = typeof code === 'string' ? code : '';
    const a = Math.max(0, Math.min(src.length, Math.floor(start)));
    const b = Math.max(a, Math.min(src.length, Math.floor(caret)));
    const next = src.slice(0, a) + name + src.slice(b);
    return { code: next, caret: a + name.length };
}
export const SANDBOX_ERROR_CODES_FE = [
    'E_PARSE', 'E_TIMEOUT', 'E_OOM', 'E_LOOKAHEAD', 'E_NONDETERMINISTIC',
    'E_OUTPUT_SHAPE', 'E_OUTPUT_NONFINITE', 'E_TOO_LONG', 'E_HTF_INVALID', 'E_API_MISUSE', 'E_INTERNAL',
] as const;
export type SandboxErrorCodeFE = (typeof SANDBOX_ERROR_CODES_FE)[number];
const SANDBOX_CODE_SET: ReadonlySet<string> = new Set(SANDBOX_ERROR_CODES_FE);
export interface CodeErrorView {
    code: SandboxErrorCodeFE;
    message: string;
    line: number | null;
    col: number | null;
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const posInt = (v: unknown): number | null => typeof v === 'number' && Number.isSafeInteger(v) && v >= 1 && v <= 10000000 ? v : null;
export function sanitizeCodeMessage(v: unknown): string {
    if (typeof v !== 'string')
        return '';
    return v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
}
export function parseCodeError(raw: unknown): CodeErrorView | null {
    if (!isObj(raw))
        return null;
    if (raw.code === 'sandbox_error') {
        const d = isObj(raw.details) ? raw.details : {};
        const sc = typeof d.sandboxCode === 'string' && SANDBOX_CODE_SET.has(d.sandboxCode)
            ? (d.sandboxCode as SandboxErrorCodeFE)
            : 'E_INTERNAL';
        return { code: sc, message: sanitizeCodeMessage(raw.message), line: posInt(d.line), col: posInt(d.col) };
    }
    if (typeof raw.code !== 'string')
        return null;
    const code = SANDBOX_CODE_SET.has(raw.code) ? (raw.code as SandboxErrorCodeFE) : 'E_INTERNAL';
    return { code, message: sanitizeCodeMessage(raw.message), line: posInt(raw.line), col: posInt(raw.col) };
}
export function formatLineCol(err: Pick<CodeErrorView, 'line' | 'col'>): string {
    if (err.line === null)
        return '';
    return err.col === null ? `L${err.line}` : `L${err.line}:C${err.col}`;
}
export interface CodeDeclared {
    outputs: string[];
    htf: string[];
    host: string[];
    warmup: number;
}
export type CodeValidation = {
    status: 'idle';
} | {
    status: 'validating';
} | {
    status: 'valid';
    declared: CodeDeclared | null;
} | {
    status: 'invalid';
    error: CodeErrorView;
} | {
    status: 'unavailable';
} | {
    status: 'error';
};
const OUTPUT_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/;
const strList = (v: unknown, max: number, re?: RegExp): string[] | null => {
    if (v === undefined)
        return [];
    if (!Array.isArray(v) || v.length > max)
        return null;
    const out: string[] = [];
    for (const x of v) {
        if (typeof x !== 'string' || x.length === 0 || x.length > 128)
            return null;
        if (re && !re.test(x))
            return null;
        out.push(x);
    }
    return out;
};
export function parseDeclared(v: unknown): CodeDeclared | null {
    if (!isObj(v))
        return null;
    const outputs = strList(v.outputs, CODE_LIMITS.maxOutputs, OUTPUT_NAME_RE);
    const htf = strList(v.htf, CODE_LIMITS.maxHtf);
    const host = strList(v.host, CODE_LIMITS.maxHostSeries);
    const warmup = v.warmup === undefined ? 0 : v.warmup;
    if (!outputs || !htf || !host)
        return null;
    if (typeof warmup !== 'number' || !Number.isSafeInteger(warmup) || warmup < 0)
        return null;
    return { outputs, htf, host, warmup };
}
type ValidateBody = {
    valid: true;
    declared: CodeDeclared | null;
} | {
    valid: false;
    error: CodeErrorView;
};
export function parseCodeValidateBody(body: unknown): ValidateBody | null {
    if (!isObj(body))
        return null;
    if (body.valid === true)
        return { valid: true, declared: parseDeclared(body.declared) };
    if (body.valid === false) {
        const err = parseCodeError(body.error);
        return err ? { valid: false, error: err } : null;
    }
    return null;
}
export function codeValidationFromResult(res: N3FetchResult<ValidateBody>): CodeValidation {
    if (res.ok) {
        return res.data.valid
            ? { status: 'valid', declared: res.data.declared }
            : { status: 'invalid', error: res.data.error };
    }
    return codeValidationFromError(res.error);
}
export function codeValidationFromError(error: N3ErrorBody | null): CodeValidation {
    if (error?.code === 'sandbox_error') {
        const view = parseCodeError(error);
        if (view)
            return { status: 'invalid', error: view };
    }
    if (error?.code === 'sandbox_unavailable')
        return { status: 'unavailable' };
    return { status: 'error' };
}
export const CUSTOM_INDICATORS_VALIDATE_PATH = '/api/custom_indicators/validate';
export const CUSTOM_INDICATORS_PREVIEW_PATH = '/api/custom_indicators/preview';
export async function validateCode(deps: N3ClientDeps, code: string): Promise<CodeValidation> {
    if (isCodeTooLong(code)) {
        return { status: 'invalid', error: { code: 'E_TOO_LONG', message: '', line: null, col: null } };
    }
    const res = await n3Fetch(CUSTOM_INDICATORS_VALIDATE_PATH, { method: 'POST', body: { kind: 'code', code, compileOnly: true } }, deps, parseCodeValidateBody);
    return codeValidationFromResult(res);
}
export interface CodePreviewStats {
    min: number | null;
    max: number | null;
    nulls: number;
    last: number | null;
}
export interface CodePreviewData {
    tail: Array<{
        time: number;
        value: number | null;
    }>;
    stats: CodePreviewStats;
    output: string | null;
}
const finiteOrNull = (v: unknown): number | null | undefined => v === null ? null : typeof v === 'number' && Number.isFinite(v) ? v : undefined;
function statsOf(series: ReadonlyArray<number | null>): CodePreviewStats {
    let min: number | null = null;
    let max: number | null = null;
    let nulls = 0;
    let last: number | null = null;
    for (const v of series) {
        if (v === null) {
            nulls++;
            continue;
        }
        if (min === null || v < min)
            min = v;
        if (max === null || v > max)
            max = v;
        last = v;
    }
    return { min, max, nulls, last };
}
export function parseCodePreviewBody(body: unknown): CodePreviewData | null {
    if (!isObj(body))
        return null;
    if (body.ok === true && Array.isArray(body.tail)) {
        const tail: CodePreviewData['tail'] = [];
        for (const p of body.tail.slice(-CODE_PREVIEW_TAIL)) {
            if (!isObj(p) || typeof p.time !== 'number' || !Number.isFinite(p.time))
                return null;
            const v = finiteOrNull(p.value);
            if (v === undefined)
                return null;
            tail.push({ time: p.time, value: v });
        }
        const s = isObj(body.stats) ? body.stats : {};
        const stats: CodePreviewStats = {
            min: finiteOrNull(s.min) ?? null,
            max: finiteOrNull(s.max) ?? null,
            nulls: typeof s.nulls === 'number' && Number.isSafeInteger(s.nulls) && s.nulls >= 0 ? s.nulls : 0,
            last: finiteOrNull(s.last) ?? null,
        };
        const outs = Array.isArray(body.outputs) ? body.outputs.filter((x): x is string => typeof x === 'string') : [];
        return { tail, stats, output: outs[0] ?? null };
    }
    if (isObj(body.outputs) && Array.isArray(body.time)) {
        const time = body.time;
        const names = Object.keys(body.outputs);
        if (names.length === 0 || names.length > CODE_LIMITS.maxOutputs)
            return null;
        const name = names[0];
        if (!OUTPUT_NAME_RE.test(name))
            return null;
        const series = (body.outputs as Record<string, unknown>)[name];
        if (!Array.isArray(series) || series.length !== time.length)
            return null;
        const values: (number | null)[] = [];
        for (const v of series) {
            const f = finiteOrNull(v);
            if (f === undefined)
                return null;
            values.push(f);
        }
        const tail: CodePreviewData['tail'] = [];
        const from = Math.max(0, values.length - CODE_PREVIEW_TAIL);
        for (let i = from; i < values.length; i++) {
            const t = time[i];
            if (typeof t !== 'number' || !Number.isFinite(t))
                return null;
            tail.push({ time: t, value: values[i] });
        }
        return { tail, stats: statsOf(values), output: name };
    }
    return null;
}
export type CodePreviewResult = {
    status: 'ready';
    data: CodePreviewData;
} | {
    status: 'invalid';
    error: CodeErrorView;
} | {
    status: 'unavailable';
} | {
    status: 'error';
};
export interface CodePreviewInput {
    code: string;
    symbol: string;
    timeframe: string;
    limit?: number;
    params?: Record<string, number | boolean | string>;
}
export async function previewCode(deps: N3ClientDeps, input: CodePreviewInput): Promise<CodePreviewResult> {
    const limit = Math.max(10, Math.min(CODE_LIMITS.maxPreviewBars, Math.floor(input.limit ?? CODE_PREVIEW_LIMIT)));
    const res = await n3Fetch(CUSTOM_INDICATORS_PREVIEW_PATH, {
        method: 'POST',
        body: {
            kind: 'code',
            code: input.code,
            symbol: input.symbol,
            timeframe: input.timeframe,
            limit,
            ...(input.params ? { params: input.params } : {}),
        },
    }, deps, parseCodePreviewBody);
    if (res.ok)
        return { status: 'ready', data: res.data };
    const v = codeValidationFromError(res.error);
    if (v.status === 'invalid')
        return { status: 'invalid', error: v.error };
    if (v.status === 'unavailable')
        return { status: 'unavailable' };
    return { status: 'error' };
}
export function buildCodeIndicatorPayload<S extends {
    color?: string;
    display?: 'overlay' | 'pane';
}>(input: {
    name: string;
    code: string;
    color: string;
    display: 'overlay' | 'pane';
    style?: S;
}): {
    name: string;
    kind: 'code';
    code: string;
    style: S | {
        color: string;
        display: 'overlay' | 'pane';
    };
} {
    return {
        name: input.name.trim(),
        kind: 'code',
        code: input.code,
        style: input.style
            ? { ...input.style, color: input.color, display: input.display }
            : { color: input.color, display: input.display },
    };
}
export function isCodeRow(row: {
    kind?: unknown;
} | null | undefined): boolean {
    return !!row && row.kind === 'code';
}
export const CODE_MODE_I18N_KEYS: readonly string[] = [
    'codeMode',
    'formulaMode',
    'modeAria',
    'writeCode',
    'code',
    'codePlaceholder',
    'codeRecalcNotice',
    'codeBytes',
    'codeValid',
    'codeOutputs',
    'codeErrorAt',
    'codeSnippets',
    'codeSnippet.onBar',
    'codeSnippet.state',
    'codeSnippet.htf',
    'codeSnippet.arrows',
    'codeSnippet.levels',
    'codeSnippet.rangeBox',
    'codeTypes',
    'codeTypesCopied',
    'codeTypesHint',
    'codeCompletions',
    'codeReadOnlyKind',
    'codeLocked',
    'codeErrors.E_PARSE',
    'codeErrors.E_TIMEOUT',
    'codeErrors.E_OOM',
    'codeErrors.E_LOOKAHEAD',
    'codeErrors.E_NONDETERMINISTIC',
    'codeErrors.E_OUTPUT_SHAPE',
    'codeErrors.E_OUTPUT_NONFINITE',
    'codeErrors.E_TOO_LONG',
    'codeErrors.E_HTF_INVALID',
    'codeErrors.E_API_MISUSE',
    'codeErrors.E_INTERNAL',
    'limits.title',
    'limits.source',
    'limits.outputs',
    'limits.host',
    'limits.htf',
    'limits.preview',
] as const;
