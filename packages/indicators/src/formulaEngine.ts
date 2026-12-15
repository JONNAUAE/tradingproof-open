export type FormulaSeries = (number | null)[];
export interface FormulaCandle {
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}
export interface FormulaParamMeta {
    key: string;
    type: 'number' | 'boolean' | 'select';
    default: number | boolean | string;
    min?: number;
    max?: number;
}
export interface FormulaIndicatorMeta {
    id: string;
    name: string;
    description: string;
    outputs: string[];
    params: FormulaParamMeta[];
}
export type FormulaCalcParams = Record<string, number | boolean | string | undefined>;
export type CalculateIndicatorFn<C extends FormulaCandle = FormulaCandle> = (id: string, candles: C[], params: FormulaCalcParams) => {
    id: string;
    values: Record<string, (number | null)[]>;
};
export interface FormulaResult {
    id: string;
    values: Record<string, FormulaSeries>;
}
export type FormulaErrorCode = 'E_EMPTY' | 'E_TOO_LONG' | 'E_PARSE' | 'E_UNKNOWN_IDENTIFIER' | 'E_UNKNOWN_INDICATOR' | 'E_CUSTOM_IN_FORMULA' | 'E_UNKNOWN_OUTPUT' | 'E_UNKNOWN_PARAM_KEY' | 'E_BAD_ARG' | 'E_SOURCE_ARG_UNSUPPORTED' | 'E_SHIFT_NEGATIVE' | 'E_PARAM_CONFLICT' | 'E_TOO_MANY_NODES' | 'E_TOO_DEEP' | 'E_TOO_MANY_CALLS' | 'E_TOO_MANY_PARAMS' | 'E_MISSING_OUTPUT' | 'E_BAD_PARAM_VALUE' | 'E_OUTPUT_NAME_INVALID' | 'E_MIXED_OUTPUTS' | 'E_DUPLICATE_OUTPUT' | 'E_TOO_MANY_OUTPUTS';
export interface FormulaErrorInfo {
    code: FormulaErrorCode;
    position: number;
    token?: string;
    expected?: string;
    hint: string;
    suggestions?: string[];
}
export class FormulaError extends Error {
    readonly info: FormulaErrorInfo;
    constructor(info: FormulaErrorInfo) {
        super(`[${info.code}] ${info.hint}`);
        this.name = 'FormulaError';
        this.info = info;
    }
}
export const FORMULA_MAX_LENGTH = 2000;
export const FORMULA_MAX_NODES = 64;
export const FORMULA_MAX_DEPTH = 8;
export const FORMULA_MAX_INDICATOR_CALLS = 6;
export const FORMULA_MAX_PARAMS = 8;
export const FORMULA_MAX_WINDOW = 500;
export const FORMULA_MAX_OUTPUTS = 8;
export const FORMULA_OUTPUT_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/;
export const FORMULA_SOURCES = [
    'open', 'high', 'low', 'close', 'volume', 'hlc3', 'ohlc4', 'hl2',
] as const;
export type FormulaSource = (typeof FORMULA_SOURCES)[number];
const FN_NAMES = [
    'shift', 'crossover', 'crossunder', 'highest', 'lowest',
    'abs', 'min', 'max', 'sqrt', 'log', 'pow',
    'pivothigh', 'pivotlow',
] as const;
type FnName = (typeof FN_NAMES)[number];
const DEFAULT_OUTPUT_OVERRIDES: Record<string, string> = {
    stoch: 'k',
    stoch_rsi: 'k',
    macd: 'histogram',
    bb: 'middle',
};
export interface LiteralNode {
    kind: 'Literal';
    pos: number;
    value: number;
}
export interface SourceNode {
    kind: 'Source';
    pos: number;
    source: FormulaSource;
}
export interface ParamRefNode {
    kind: 'ParamRef';
    pos: number;
    name: string;
    default: number;
}
export type BakedParam = {
    key: string;
    kind: 'literal';
    value: number | boolean | string;
} | {
    key: string;
    kind: 'param';
    ref: ParamRefNode;
    min?: number;
    max?: number;
};
export interface IndicatorCallNode {
    kind: 'IndicatorCall';
    pos: number;
    id: string;
    baked: BakedParam[];
    output: string;
}
export interface OutputAccessNode {
    kind: 'OutputAccess';
    pos: number;
    call: IndicatorCallNode;
    output: string;
}
export interface BinOpNode {
    kind: 'BinOp';
    pos: number;
    op: '+' | '-' | '*' | '/' | '%' | '>' | '<' | '>=' | '<=' | '==' | '!=' | 'and' | 'or';
    left: FormulaNode;
    right: FormulaNode;
}
export interface UnaryOpNode {
    kind: 'UnaryOp';
    pos: number;
    op: '-' | 'not';
    operand: FormulaNode;
}
export type WindowArg = {
    kind: 'literal';
    value: number;
} | {
    kind: 'param';
    ref: ParamRefNode;
};
export interface FnCallNode {
    kind: 'FnCall';
    pos: number;
    fn: FnName;
    args: FormulaNode[];
    window?: WindowArg;
    window2?: WindowArg;
}
export type FormulaNode = LiteralNode | SourceNode | ParamRefNode | IndicatorCallNode | OutputAccessNode | BinOpNode | UnaryOpNode | FnCallNode;
export interface FormulaParamSpec {
    name: string;
    default: number;
}
export interface FormulaOutput {
    name: string;
    ast: FormulaNode;
}
export interface CompiledFormula {
    source: string;
    ast: FormulaNode;
    outputs: FormulaOutput[];
    outputNames: string[];
    params: FormulaParamSpec[];
    indicatorCalls: number;
    nodeCount: number;
    depth: number;
}
export type CompileResult = {
    ok: true;
    formula: CompiledFormula;
} | {
    ok: false;
    error: FormulaErrorInfo;
};
interface Token {
    type: 'num' | 'str' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma' | 'dot' | 'colon' | 'assign' | 'semi' | 'eof';
    value: string;
    pos: number;
}
class TokenizeError {
    constructor(readonly info: FormulaErrorInfo) { }
}
function tokenize(src: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    const n = src.length;
    while (i < n) {
        const ch = src[i]!;
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
            i++;
            continue;
        }
        if (ch >= '0' && ch <= '9') {
            const start = i;
            while (i < n && src[i]! >= '0' && src[i]! <= '9')
                i++;
            if (i < n && src[i] === '.' && i + 1 < n && src[i + 1]! >= '0' && src[i + 1]! <= '9') {
                i++;
                while (i < n && src[i]! >= '0' && src[i]! <= '9')
                    i++;
            }
            tokens.push({ type: 'num', value: src.slice(start, i), pos: start });
            continue;
        }
        if (/[a-zA-Z_]/.test(ch)) {
            const start = i;
            while (i < n && /[a-zA-Z0-9_]/.test(src[i]!))
                i++;
            tokens.push({ type: 'ident', value: src.slice(start, i), pos: start });
            continue;
        }
        if (ch === '"' || ch === "'") {
            const start = i;
            i++;
            while (i < n && src[i] !== ch)
                i++;
            if (i >= n) {
                throw new TokenizeError({
                    code: 'E_PARSE', position: start, token: ch,
                    expected: `closing ${ch}`, hint: 'Unterminated string literal.',
                });
            }
            tokens.push({ type: 'str', value: src.slice(start + 1, i), pos: start });
            i++;
            continue;
        }
        const two = src.slice(i, i + 2);
        if (two === '>=' || two === '<=' || two === '==' || two === '!=') {
            tokens.push({ type: 'op', value: two, pos: i });
            i += 2;
            continue;
        }
        if ('+-*/%><'.includes(ch)) {
            tokens.push({ type: 'op', value: ch, pos: i });
            i++;
            continue;
        }
        if (ch === '(') {
            tokens.push({ type: 'lparen', value: ch, pos: i });
            i++;
            continue;
        }
        if (ch === ')') {
            tokens.push({ type: 'rparen', value: ch, pos: i });
            i++;
            continue;
        }
        if (ch === ',') {
            tokens.push({ type: 'comma', value: ch, pos: i });
            i++;
            continue;
        }
        if (ch === '.') {
            tokens.push({ type: 'dot', value: ch, pos: i });
            i++;
            continue;
        }
        if (ch === ':') {
            tokens.push({ type: 'colon', value: ch, pos: i });
            i++;
            continue;
        }
        if (ch === ';') {
            tokens.push({ type: 'semi', value: ch, pos: i });
            i++;
            continue;
        }
        if (ch === '=') {
            tokens.push({ type: 'assign', value: ch, pos: i });
            i++;
            continue;
        }
        throw new TokenizeError({
            code: 'E_PARSE', position: i, token: ch,
            expected: 'a valid formula character',
            hint: `Unexpected character '${ch}'.`,
        });
    }
    tokens.push({ type: 'eof', value: '', pos: n });
    return tokens;
}
class ParseError {
    constructor(readonly info: FormulaErrorInfo) { }
}
function suggestIndicators(query: string, registry: readonly FormulaIndicatorMeta[]): string[] {
    const q = query.toLowerCase();
    if (q.length === 0)
        return [];
    return registry
        .filter(m => m.id.includes(q) || m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q))
        .map(m => m.id)
        .slice(0, 5);
}
function clampNum(v: number, min: number | undefined, max: number | undefined): number {
    let out = v;
    if (typeof min === 'number' && out < min)
        out = min;
    if (typeof max === 'number' && out > max)
        out = max;
    return out;
}
function clampWindow(v: number): number {
    return clampNum(Math.floor(v), 1, FORMULA_MAX_WINDOW);
}
const MAX_PAREN_DEPTH = 64;
class Parser {
    private t = 0;
    private parenDepth = 0;
    private paramSpecs = new Map<string, ParamRefNode>();
    private indicatorCallCount = 0;
    constructor(private readonly tokens: Token[], private readonly registry: readonly FormulaIndicatorMeta[], private readonly byId: Map<string, FormulaIndicatorMeta>) { }
    private peek(): Token { return this.tokens[this.t]!; }
    private next(): Token { return this.tokens[this.t++]!; }
    private expect(type: Token['type'], expected: string): Token {
        const tok = this.peek();
        if (tok.type !== type) {
            throw new ParseError({
                code: 'E_PARSE', position: tok.pos, token: tok.value || '<end>',
                expected, hint: `Expected ${expected}.`,
            });
        }
        return this.next();
    }
    parse(): {
        outputs: FormulaOutput[];
        params: FormulaParamSpec[];
        indicatorCalls: number;
    } {
        const statements: Array<{
            name: string | null;
            pos: number;
            ast: FormulaNode;
        }> = [];
        statements.push(this.parseStatement());
        while (this.peek().type === 'semi') {
            this.next();
            if (this.peek().type === 'eof')
                break;
            statements.push(this.parseStatement());
        }
        const tok = this.peek();
        if (tok.type !== 'eof') {
            throw new ParseError({
                code: 'E_PARSE', position: tok.pos, token: tok.value,
                expected: "end of formula (or ';' between named outputs)",
                hint: `Unexpected '${tok.value}' after a complete expression.`,
            });
        }
        const outputs = this.resolveOutputs(statements);
        const params = [...this.paramSpecs.values()].map(p => ({ name: p.name, default: p.default }));
        return { outputs, params, indicatorCalls: this.indicatorCallCount };
    }
    private parseStatement(): {
        name: string | null;
        pos: number;
        ast: FormulaNode;
    } {
        const tok = this.peek();
        if (tok.type === 'ident' && this.tokens[this.t + 1]!.type === 'assign') {
            const nameTok = this.next();
            this.next();
            if (!FORMULA_OUTPUT_NAME_RE.test(nameTok.value)) {
                throw new ParseError({
                    code: 'E_OUTPUT_NAME_INVALID', position: nameTok.pos, token: nameTok.value,
                    expected: 'a name matching [a-zA-Z_][a-zA-Z0-9_]* (max 32 chars)',
                    hint: `Invalid output name '${nameTok.value}'.`,
                });
            }
            const ast = this.parseOr();
            return { name: nameTok.value, pos: nameTok.pos, ast };
        }
        const ast = this.parseOr();
        return { name: null, pos: tok.pos, ast };
    }
    private resolveOutputs(statements: Array<{
        name: string | null;
        pos: number;
        ast: FormulaNode;
    }>): FormulaOutput[] {
        if (statements.length === 1 && statements[0]!.name === null) {
            return [{ name: 'value', ast: statements[0]!.ast }];
        }
        const seen = new Set<string>();
        const outputs: FormulaOutput[] = [];
        for (const s of statements) {
            if (s.name === null) {
                throw new ParseError({
                    code: 'E_MIXED_OUTPUTS', position: s.pos, token: '<expr>',
                    expected: 'every statement to be a named output (name = expr)',
                    hint: 'When a formula declares more than one output, every statement must be named — e.g. "upper = …; lower = …".',
                });
            }
            if (seen.has(s.name)) {
                throw new ParseError({
                    code: 'E_DUPLICATE_OUTPUT', position: s.pos, token: s.name,
                    expected: 'each output name at most once',
                    hint: `Output '${s.name}' is declared more than once.`,
                });
            }
            seen.add(s.name);
            outputs.push({ name: s.name, ast: s.ast });
        }
        return outputs;
    }
    private parseOr(): FormulaNode {
        let left = this.parseAnd();
        while (this.peek().type === 'ident' && this.peek().value === 'or') {
            const op = this.next();
            const right = this.parseAnd();
            left = { kind: 'BinOp', pos: op.pos, op: 'or', left, right };
        }
        return left;
    }
    private parseAnd(): FormulaNode {
        let left = this.parseNot();
        while (this.peek().type === 'ident' && this.peek().value === 'and') {
            const op = this.next();
            const right = this.parseNot();
            left = { kind: 'BinOp', pos: op.pos, op: 'and', left, right };
        }
        return left;
    }
    private parseNot(): FormulaNode {
        if (this.peek().type === 'ident' && this.peek().value === 'not') {
            const op = this.next();
            const operand = this.parseNot();
            return { kind: 'UnaryOp', pos: op.pos, op: 'not', operand };
        }
        return this.parseComparison();
    }
    private parseComparison(): FormulaNode {
        let left = this.parseAdditive();
        while (this.peek().type === 'op' && ['>', '<', '>=', '<=', '==', '!='].includes(this.peek().value)) {
            const op = this.next();
            const right = this.parseAdditive();
            left = { kind: 'BinOp', pos: op.pos, op: op.value as BinOpNode['op'], left, right };
        }
        return left;
    }
    private parseAdditive(): FormulaNode {
        let left = this.parseMultiplicative();
        while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
            const op = this.next();
            const right = this.parseMultiplicative();
            left = { kind: 'BinOp', pos: op.pos, op: op.value as '+' | '-', left, right };
        }
        return left;
    }
    private parseMultiplicative(): FormulaNode {
        let left = this.parseUnary();
        while (this.peek().type === 'op' && ['*', '/', '%'].includes(this.peek().value)) {
            const op = this.next();
            const right = this.parseUnary();
            left = { kind: 'BinOp', pos: op.pos, op: op.value as '*' | '/' | '%', left, right };
        }
        return left;
    }
    private parseUnary(): FormulaNode {
        if (this.peek().type === 'op' && this.peek().value === '-') {
            const op = this.next();
            const operand = this.parseUnary();
            if (operand.kind === 'Literal') {
                return { kind: 'Literal', pos: op.pos, value: -operand.value };
            }
            return { kind: 'UnaryOp', pos: op.pos, op: '-', operand };
        }
        return this.parsePostfix();
    }
    private parsePostfix(): FormulaNode {
        const base = this.parsePrimary();
        if (this.peek().type === 'dot') {
            const dot = this.next();
            if (base.kind !== 'IndicatorCall') {
                throw new ParseError({
                    code: 'E_PARSE', position: dot.pos, token: '.',
                    expected: 'dot-access only after an indicator call',
                    hint: "Output access ('.name') is only valid after an indicator call, e.g. macd(12,26).histogram.",
                });
            }
            const outTok = this.expect('ident', 'an output name after "."');
            const meta = this.byId.get(base.id)!;
            if (!meta.outputs.includes(outTok.value)) {
                throw new ParseError({
                    code: 'E_UNKNOWN_OUTPUT', position: outTok.pos, token: outTok.value,
                    expected: `one of: ${meta.outputs.join(', ')}`,
                    hint: `Indicator '${base.id}' has no output '${outTok.value}'.`,
                    suggestions: meta.outputs,
                });
            }
            base.output = outTok.value;
            return { kind: 'OutputAccess', pos: dot.pos, call: base, output: outTok.value };
        }
        return base;
    }
    private parsePrimary(): FormulaNode {
        const tok = this.peek();
        if (tok.type === 'num') {
            this.next();
            return { kind: 'Literal', pos: tok.pos, value: parseFloat(tok.value) };
        }
        if (tok.type === 'lparen') {
            this.parenDepth++;
            if (this.parenDepth > MAX_PAREN_DEPTH) {
                throw new ParseError({
                    code: 'E_TOO_DEEP', position: tok.pos, token: '(',
                    expected: `≤ ${MAX_PAREN_DEPTH} nested parentheses`,
                    hint: 'Too many nested parentheses.',
                });
            }
            this.next();
            const inner = this.parseOr();
            this.expect('rparen', "')'");
            this.parenDepth--;
            return inner;
        }
        if (tok.type === 'ident') {
            this.next();
            const name = tok.value;
            if (this.peek().type === 'colon') {
                if (name === 'custom') {
                    throw new ParseError({
                        code: 'E_CUSTOM_IN_FORMULA', position: tok.pos, token: 'custom:',
                        expected: 'a registry indicator id',
                        hint: 'Custom indicators cannot reference other custom indicators — only registry indicators are allowed inside a formula.',
                    });
                }
                throw new ParseError({
                    code: 'E_PARSE', position: this.peek().pos, token: ':',
                    expected: 'an operator or end of expression',
                    hint: `Unexpected ':' after '${name}'.`,
                });
            }
            if (this.peek().type === 'lparen') {
                if (name === 'param')
                    return this.parseParamCall(tok);
                if ((FN_NAMES as readonly string[]).includes(name))
                    return this.parseFnCall(tok, name as FnName);
                return this.parseIndicatorCall(tok, name);
            }
            if ((FORMULA_SOURCES as readonly string[]).includes(name)) {
                return { kind: 'Source', pos: tok.pos, source: name as FormulaSource };
            }
            const sourceSugg = FORMULA_SOURCES.filter(s => s.includes(name.toLowerCase()) || name.toLowerCase().includes(s));
            const indSugg = suggestIndicators(name, this.registry);
            throw new ParseError({
                code: 'E_UNKNOWN_IDENTIFIER', position: tok.pos, token: name,
                expected: 'a source (open/high/low/close/volume/hlc3/ohlc4/hl2), a function, or an indicator call',
                hint: `Unknown identifier '${name}'. Indicators must be called with parentheses, e.g. rsi(14).`,
                suggestions: [...new Set([...sourceSugg, ...indSugg])].slice(0, 5),
            });
        }
        throw new ParseError({
            code: 'E_PARSE', position: tok.pos, token: tok.value || '<end>',
            expected: 'a number, source, function or indicator call',
            hint: 'Expected an expression.',
        });
    }
    private parseParamCall(identTok: Token): ParamRefNode {
        this.expect('lparen', "'('");
        const nameTok = this.peek();
        if (nameTok.type !== 'str') {
            throw new ParseError({
                code: 'E_BAD_ARG', position: nameTok.pos, token: nameTok.value || '<end>',
                expected: 'a quoted param name',
                hint: 'param() takes a quoted name and a numeric default, e.g. param("length", 14).',
            });
        }
        this.next();
        const name = nameTok.value;
        if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/.test(name)) {
            throw new ParseError({
                code: 'E_BAD_ARG', position: nameTok.pos, token: name,
                expected: 'a name matching [a-zA-Z_][a-zA-Z0-9_]* (max 32 chars)',
                hint: `Invalid param name '${name}'.`,
            });
        }
        this.expect('comma', "','");
        const def = this.parseSignedNumber('a numeric default for param()');
        this.expect('rparen', "')'");
        const node: ParamRefNode = { kind: 'ParamRef', pos: identTok.pos, name, default: def };
        const existing = this.paramSpecs.get(name);
        if (existing && existing.default !== def) {
            throw new ParseError({
                code: 'E_PARAM_CONFLICT', position: identTok.pos, token: name,
                expected: `the same default (${existing.default}) everywhere`,
                hint: `param("${name}") is declared twice with different defaults (${existing.default} vs ${def}).`,
            });
        }
        if (!existing)
            this.paramSpecs.set(name, node);
        return node;
    }
    private parseSignedNumber(what: string): number {
        let sign = 1;
        if (this.peek().type === 'op' && this.peek().value === '-') {
            this.next();
            sign = -1;
        }
        const numTok = this.peek();
        if (numTok.type !== 'num') {
            throw new ParseError({
                code: 'E_BAD_ARG', position: numTok.pos, token: numTok.value || '<end>',
                expected: what, hint: `Expected ${what}.`,
            });
        }
        this.next();
        return sign * parseFloat(numTok.value);
    }
    private parseFnCall(identTok: Token, fn: FnName): FnCallNode {
        this.expect('lparen', "'('");
        const args: FormulaNode[] = [];
        if (this.peek().type !== 'rparen') {
            args.push(this.parseOr());
            while (this.peek().type === 'comma') {
                this.next();
                args.push(this.parseOr());
            }
        }
        this.expect('rparen', "')'");
        const arity = (min: number, max: number) => {
            if (args.length < min || args.length > max) {
                throw new ParseError({
                    code: 'E_BAD_ARG', position: identTok.pos, token: fn,
                    expected: min === max ? `${min} argument(s)` : `${min}-${max} arguments`,
                    hint: `${fn}() takes ${min === max ? min : `${min} to ${max}`} argument(s), got ${args.length}.`,
                });
            }
        };
        const node: FnCallNode = { kind: 'FnCall', pos: identTok.pos, fn, args };
        if (fn === 'abs' || fn === 'sqrt' || fn === 'log')
            arity(1, 1);
        else if (fn === 'pow' || fn === 'crossover' || fn === 'crossunder')
            arity(2, 2);
        else if (fn === 'min' || fn === 'max')
            arity(2, 8);
        else if (fn === 'pivothigh' || fn === 'pivotlow') {
            arity(2, 2);
            const validateWin = (a: FormulaNode): WindowArg => {
                if (a.kind === 'Literal')
                    return { kind: 'literal', value: clampWindow(a.value) };
                if (a.kind === 'ParamRef')
                    return { kind: 'param', ref: a };
                throw new ParseError({
                    code: 'E_BAD_ARG', position: a.pos, token: fn,
                    expected: 'a numeric literal or param() for the left/right window',
                    hint: `${fn}(left, right): left and right must be a number or param(), not an expression.`,
                });
            };
            node.window = validateWin(args[0]!);
            node.window2 = validateWin(args[1]!);
            const kept: FormulaNode[] = [];
            if (node.window.kind === 'param')
                kept.push(node.window.ref);
            if (node.window2.kind === 'param')
                kept.push(node.window2.ref);
            node.args = kept;
        }
        else if (fn === 'shift' || fn === 'highest' || fn === 'lowest') {
            arity(2, 2);
            const w = args[1]!;
            if (w.kind === 'Literal') {
                if (fn === 'shift' && w.value < 0) {
                    throw new ParseError({
                        code: 'E_SHIFT_NEGATIVE', position: w.pos, token: String(w.value),
                        expected: 'n >= 0',
                        hint: 'shift(x, n) requires n >= 0 — negative shifts would look into the future (anti-lookahead).',
                    });
                }
                node.window = {
                    kind: 'literal',
                    value: fn === 'shift' ? clampNum(Math.floor(w.value), 0, FORMULA_MAX_WINDOW) : clampWindow(w.value),
                };
                node.args = [args[0]!];
            }
            else if (w.kind === 'ParamRef') {
                node.window = { kind: 'param', ref: w };
                node.args = [args[0]!, w];
            }
            else {
                throw new ParseError({
                    code: 'E_BAD_ARG', position: w.pos, token: fn,
                    expected: 'a numeric literal or param() as the window argument',
                    hint: `${fn}(x, n): n must be a number or param(), not an expression.`,
                });
            }
        }
        return node;
    }
    private parseIndicatorCall(identTok: Token, id: string): IndicatorCallNode {
        const meta = this.byId.get(id);
        if (!meta) {
            throw new ParseError({
                code: 'E_UNKNOWN_INDICATOR', position: identTok.pos, token: id,
                expected: 'an indicator id from the public registry',
                hint: `Unknown indicator '${id}'. Use list_indicators to browse the catalog.`,
                suggestions: suggestIndicators(id, this.registry),
            });
        }
        this.indicatorCallCount++;
        this.expect('lparen', "'('");
        const numericParams = meta.params.filter(p => p.type === 'number');
        const provided = new Map<string, BakedParam>();
        let positionalIdx = 0;
        let argCount = 0;
        let sawNamed = false;
        while (this.peek().type !== 'rparen') {
            if (argCount > 0)
                this.expect('comma', "','");
            argCount++;
            const argTok = this.peek();
            if (argCount === 1 && argTok.type === 'ident' &&
                (FORMULA_SOURCES as readonly string[]).includes(argTok.value) &&
                this.tokens[this.t + 1]!.type !== 'assign') {
                this.next();
                if (argTok.value !== 'close') {
                    throw new ParseError({
                        code: 'E_SOURCE_ARG_UNSUPPORTED', position: argTok.pos, token: argTok.value,
                        expected: "'close'",
                        hint: `v1 indicator calls compute on close only — '${id}(${argTok.value}, …)' is not supported yet. Use '${id}(close, …)' or build the transformation with formula operators.`,
                    });
                }
                continue;
            }
            if (argTok.type === 'ident' && this.tokens[this.t + 1]!.type === 'assign') {
                this.next();
                this.next();
                sawNamed = true;
                const key = argTok.value;
                const pMeta = meta.params.find(p => p.key === key);
                if (!pMeta) {
                    throw new ParseError({
                        code: 'E_UNKNOWN_PARAM_KEY', position: argTok.pos, token: key,
                        expected: `one of: ${meta.params.map(p => p.key).join(', ') || '(no params)'}`,
                        hint: `Indicator '${id}' has no param '${key}'.`,
                        suggestions: meta.params.map(p => p.key).slice(0, 5),
                    });
                }
                if (pMeta.type !== 'number') {
                    throw new ParseError({
                        code: 'E_BAD_ARG', position: argTok.pos, token: key,
                        expected: 'a numeric param',
                        hint: `Param '${key}' of '${id}' is type '${pMeta.type}' — only numeric params can be set in a formula (others use their defaults).`,
                    });
                }
                if (provided.has(key)) {
                    throw new ParseError({
                        code: 'E_BAD_ARG', position: argTok.pos, token: key,
                        expected: 'each param at most once',
                        hint: `Param '${key}' of '${id}' is set twice.`,
                    });
                }
                provided.set(key, this.parseIndicatorParamValue(id, pMeta));
                continue;
            }
            if (sawNamed) {
                throw new ParseError({
                    code: 'E_BAD_ARG', position: argTok.pos, token: argTok.value || '<end>',
                    expected: 'named args after the first named arg',
                    hint: `Positional args cannot follow named args in '${id}(…)'.`,
                });
            }
            const pMeta = numericParams[positionalIdx];
            if (!pMeta) {
                throw new ParseError({
                    code: 'E_BAD_ARG', position: argTok.pos, token: argTok.value || '<end>',
                    expected: `at most ${numericParams.length} positional numeric arg(s)`,
                    hint: `Too many positional args for '${id}' — its numeric params are: ${numericParams.map(p => p.key).join(', ') || '(none)'}.`,
                });
            }
            positionalIdx++;
            if (provided.has(pMeta.key)) {
                throw new ParseError({
                    code: 'E_BAD_ARG', position: argTok.pos, token: pMeta.key,
                    expected: 'each param at most once',
                    hint: `Param '${pMeta.key}' of '${id}' is set twice.`,
                });
            }
            provided.set(pMeta.key, this.parseIndicatorParamValue(id, pMeta));
        }
        this.expect('rparen', "')'");
        const baked: BakedParam[] = meta.params.map(p => {
            const given = provided.get(p.key);
            if (given)
                return given;
            return { key: p.key, kind: 'literal', value: p.default };
        });
        return {
            kind: 'IndicatorCall',
            pos: identTok.pos,
            id,
            baked,
            output: DEFAULT_OUTPUT_OVERRIDES[id] ?? meta.outputs[0] ?? 'value',
        };
    }
    private parseIndicatorParamValue(id: string, pMeta: FormulaParamMeta): BakedParam {
        const tok = this.peek();
        if (tok.type === 'ident' && tok.value === 'param') {
            this.next();
            const ref = this.parseParamCall(tok);
            return { key: pMeta.key, kind: 'param', ref, min: pMeta.min, max: pMeta.max };
        }
        if (tok.type === 'num' || (tok.type === 'op' && tok.value === '-')) {
            const v = this.parseSignedNumber(`a numeric value for '${pMeta.key}'`);
            return { key: pMeta.key, kind: 'literal', value: clampNum(v, pMeta.min, pMeta.max) };
        }
        throw new ParseError({
            code: 'E_BAD_ARG', position: tok.pos, token: tok.value || '<end>',
            expected: `a number or param() for '${pMeta.key}'`,
            hint: `Indicator params must be numbers or param() refs — '${id}(${pMeta.key}=…)' got '${tok.value || '<end>'}'.`,
        });
    }
}
function childrenOf(node: FormulaNode): FormulaNode[] {
    switch (node.kind) {
        case 'Literal':
        case 'Source':
        case 'ParamRef':
            return [];
        case 'IndicatorCall':
            return node.baked.flatMap(b => (b.kind === 'param' ? [b.ref] : []));
        case 'OutputAccess':
            return [node.call];
        case 'BinOp':
            return [node.left, node.right];
        case 'UnaryOp':
            return [node.operand];
        case 'FnCall':
            return node.args;
    }
}
function countNodes(node: FormulaNode): number {
    return 1 + childrenOf(node).reduce((acc, c) => acc + countNodes(c), 0);
}
function maxDepth(node: FormulaNode): number {
    const kids = childrenOf(node);
    if (kids.length === 0)
        return 1;
    return 1 + Math.max(...kids.map(maxDepth));
}
export function compileFormula(source: string, registry: readonly FormulaIndicatorMeta[]): CompileResult {
    if (typeof source !== 'string' || source.trim().length === 0) {
        return {
            ok: false,
            error: { code: 'E_EMPTY', position: 0, hint: 'Formula is empty.' },
        };
    }
    if (source.length > FORMULA_MAX_LENGTH) {
        return {
            ok: false,
            error: {
                code: 'E_TOO_LONG', position: FORMULA_MAX_LENGTH,
                expected: `≤ ${FORMULA_MAX_LENGTH} chars`,
                hint: `Formula is ${source.length} chars — max is ${FORMULA_MAX_LENGTH}.`,
            },
        };
    }
    try {
        const tokens = tokenize(source);
        const byId = new Map(registry.map(m => [m.id, m]));
        const parser = new Parser(tokens, registry, byId);
        const { outputs, params, indicatorCalls } = parser.parse();
        if (outputs.length > FORMULA_MAX_OUTPUTS) {
            return {
                ok: false,
                error: {
                    code: 'E_TOO_MANY_OUTPUTS', position: 0,
                    expected: `≤ ${FORMULA_MAX_OUTPUTS} named outputs`,
                    hint: `Formula declares ${outputs.length} outputs — max is ${FORMULA_MAX_OUTPUTS}.`,
                },
            };
        }
        if (indicatorCalls > FORMULA_MAX_INDICATOR_CALLS) {
            return {
                ok: false,
                error: {
                    code: 'E_TOO_MANY_CALLS', position: 0,
                    expected: `≤ ${FORMULA_MAX_INDICATOR_CALLS} indicator calls`,
                    hint: `Formula has ${indicatorCalls} indicator calls — max is ${FORMULA_MAX_INDICATOR_CALLS}.`,
                },
            };
        }
        if (params.length > FORMULA_MAX_PARAMS) {
            return {
                ok: false,
                error: {
                    code: 'E_TOO_MANY_PARAMS', position: 0,
                    expected: `≤ ${FORMULA_MAX_PARAMS} param() inputs`,
                    hint: `Formula declares ${params.length} param() inputs — max is ${FORMULA_MAX_PARAMS}.`,
                },
            };
        }
        const nodeCount = outputs.reduce((acc, o) => acc + countNodes(o.ast), 0);
        if (nodeCount > FORMULA_MAX_NODES) {
            return {
                ok: false,
                error: {
                    code: 'E_TOO_MANY_NODES', position: 0,
                    expected: `≤ ${FORMULA_MAX_NODES} nodes`,
                    hint: `Formula has ${nodeCount} nodes — max is ${FORMULA_MAX_NODES}. Simplify the expression.`,
                },
            };
        }
        const depth = outputs.reduce((acc, o) => Math.max(acc, maxDepth(o.ast)), 0);
        if (depth > FORMULA_MAX_DEPTH) {
            return {
                ok: false,
                error: {
                    code: 'E_TOO_DEEP', position: 0,
                    expected: `depth ≤ ${FORMULA_MAX_DEPTH}`,
                    hint: `Formula nesting depth is ${depth} — max is ${FORMULA_MAX_DEPTH}. Flatten the expression.`,
                },
            };
        }
        return {
            ok: true,
            formula: {
                source,
                ast: outputs[0]!.ast,
                outputs,
                outputNames: outputs.map(o => o.name),
                params, indicatorCalls, nodeCount, depth,
            },
        };
    }
    catch (err) {
        if (err instanceof TokenizeError || err instanceof ParseError) {
            return { ok: false, error: err.info };
        }
        throw err;
    }
}
type Val = number | FormulaSeries;
export interface EvaluateOptions<C extends FormulaCandle = FormulaCandle> {
    calculateIndicator: CalculateIndicatorFn<C>;
    paramValues?: Record<string, number>;
    id?: string;
}
function normalize(v: number | null | undefined): number | null {
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
function at(v: Val, i: number): number | null {
    return typeof v === 'number' ? v : normalize(v[i]);
}
function materialize(v: Val, n: number): FormulaSeries {
    if (typeof v === 'number')
        return new Array<number | null>(n).fill(v);
    return v;
}
function truthy(v: number | null): boolean {
    return v !== null && v !== 0;
}
export function evaluateFormula<C extends FormulaCandle>(compiled: CompiledFormula, candles: C[], opts: EvaluateOptions<C>): FormulaResult {
    const id = opts.id ?? 'formula';
    const n = Array.isArray(candles) ? candles.length : 0;
    if (n === 0) {
        const empty: Record<string, FormulaSeries> = {};
        for (const o of compiled.outputs)
            empty[o.name] = [];
        return { id, values: empty };
    }
    const paramValues = opts.paramValues ?? {};
    const sourceCache = new Map<FormulaSource, FormulaSeries>();
    const indicatorCache = new Map<string, FormulaSeries>();
    const resolveParam = (ref: ParamRefNode): number => {
        const raw = paramValues[ref.name];
        if (raw === undefined)
            return ref.default;
        if (typeof raw !== 'number' || !Number.isFinite(raw)) {
            throw new FormulaError({
                code: 'E_BAD_PARAM_VALUE', position: ref.pos, token: ref.name,
                expected: 'a finite number',
                hint: `Value for param("${ref.name}") must be a finite number.`,
            });
        }
        return raw;
    };
    const getSource = (s: FormulaSource): FormulaSeries => {
        let cached = sourceCache.get(s);
        if (cached)
            return cached;
        const out: FormulaSeries = new Array(n);
        for (let i = 0; i < n; i++) {
            const c = candles[i]!;
            let v: number;
            switch (s) {
                case 'open':
                    v = c.open;
                    break;
                case 'high':
                    v = c.high;
                    break;
                case 'low':
                    v = c.low;
                    break;
                case 'close':
                    v = c.close;
                    break;
                case 'volume':
                    v = c.volume;
                    break;
                case 'hlc3':
                    v = (c.high + c.low + c.close) / 3;
                    break;
                case 'ohlc4':
                    v = (c.open + c.high + c.low + c.close) / 4;
                    break;
                case 'hl2':
                    v = (c.high + c.low) / 2;
                    break;
            }
            out[i] = normalize(v);
        }
        cached = out;
        sourceCache.set(s, out);
        return out;
    };
    const evalIndicator = (node: IndicatorCallNode): FormulaSeries => {
        const params: FormulaCalcParams = {};
        for (const b of node.baked) {
            if (b.kind === 'literal') {
                params[b.key] = b.value;
            }
            else {
                params[b.key] = clampNum(resolveParam(b.ref), b.min, b.max);
            }
        }
        const key = `${node.id}|${node.output}|${JSON.stringify(params)}`;
        const cached = indicatorCache.get(key);
        if (cached)
            return cached;
        const result = opts.calculateIndicator(node.id, candles, params);
        const series = result?.values?.[node.output];
        if (!Array.isArray(series)) {
            throw new FormulaError({
                code: 'E_MISSING_OUTPUT', position: node.pos, token: node.output,
                expected: `series '${node.output}' in the '${node.id}' result`,
                hint: `Indicator '${node.id}' did not produce output '${node.output}'.`,
            });
        }
        const out: FormulaSeries = new Array(n);
        for (let i = 0; i < n; i++)
            out[i] = normalize(series[i]);
        indicatorCache.set(key, out);
        return out;
    };
    const arith = (op: '+' | '-' | '*' | '/' | '%', a: number | null, b: number | null): number | null => {
        if (a === null || b === null)
            return null;
        let r: number;
        switch (op) {
            case '+':
                r = a + b;
                break;
            case '-':
                r = a - b;
                break;
            case '*':
                r = a * b;
                break;
            case '/':
                r = b === 0 ? NaN : a / b;
                break;
            case '%':
                r = b === 0 ? NaN : a % b;
                break;
        }
        return Number.isFinite(r) ? r : null;
    };
    const compare = (op: '>' | '<' | '>=' | '<=' | '==' | '!=', a: number | null, b: number | null): number | null => {
        if (a === null || b === null)
            return null;
        switch (op) {
            case '>': return a > b ? 1 : 0;
            case '<': return a < b ? 1 : 0;
            case '>=': return a >= b ? 1 : 0;
            case '<=': return a <= b ? 1 : 0;
            case '==': return a === b ? 1 : 0;
            case '!=': return a !== b ? 1 : 0;
        }
    };
    const combine = (a: Val, b: Val, fn: (x: number | null, y: number | null) => number | null): Val => {
        if (typeof a === 'number' && typeof b === 'number')
            return fn(normalize(a), normalize(b)) ?? NaN;
        const out: FormulaSeries = new Array(n);
        for (let i = 0; i < n; i++)
            out[i] = fn(at(a, i), at(b, i));
        return out;
    };
    const evalNode = (node: FormulaNode): Val => {
        switch (node.kind) {
            case 'Literal':
                return node.value;
            case 'Source':
                return getSource(node.source);
            case 'ParamRef':
                return resolveParam(node);
            case 'IndicatorCall':
                return evalIndicator(node);
            case 'OutputAccess':
                return evalIndicator(node.call);
            case 'UnaryOp': {
                const v = evalNode(node.operand);
                if (node.op === '-') {
                    if (typeof v === 'number')
                        return -v;
                    const out: FormulaSeries = new Array(n);
                    for (let i = 0; i < n; i++) {
                        const x = at(v, i);
                        out[i] = x === null ? null : -x;
                    }
                    return out;
                }
                if (typeof v === 'number')
                    return truthy(normalize(v)) ? 0 : 1;
                const out: FormulaSeries = new Array(n);
                for (let i = 0; i < n; i++)
                    out[i] = truthy(at(v, i)) ? 0 : 1;
                return out;
            }
            case 'BinOp': {
                const a = evalNode(node.left);
                const b = evalNode(node.right);
                switch (node.op) {
                    case '+':
                    case '-':
                    case '*':
                    case '/':
                    case '%':
                        return combine(a, b, (x, y) => arith(node.op as '+' | '-' | '*' | '/' | '%', x, y));
                    case '>':
                    case '<':
                    case '>=':
                    case '<=':
                    case '==':
                    case '!=':
                        return combine(a, b, (x, y) => compare(node.op as '>' | '<' | '>=' | '<=' | '==' | '!=', x, y));
                    case 'and':
                        return combine(a, b, (x, y) => (truthy(x) && truthy(y) ? 1 : 0));
                    case 'or':
                        return combine(a, b, (x, y) => (truthy(x) || truthy(y) ? 1 : 0));
                }
                break;
            }
            case 'FnCall':
                return evalFn(node);
        }
        throw new FormulaError({
            code: 'E_PARSE', position: 0, hint: 'Internal: unknown AST node.',
        });
    };
    const resolveWindow = (node: FnCallNode): number => {
        const w = node.window!;
        if (w.kind === 'literal')
            return w.value;
        const v = resolveParam(w.ref);
        if (node.fn === 'shift') {
            if (v < 0) {
                throw new FormulaError({
                    code: 'E_SHIFT_NEGATIVE', position: node.pos, token: String(v),
                    expected: 'n >= 0',
                    hint: 'shift(x, n) requires n >= 0 — negative shifts would look into the future (anti-lookahead).',
                });
            }
            return clampNum(Math.floor(v), 0, FORMULA_MAX_WINDOW);
        }
        return clampWindow(v);
    };
    const resolvePivotWindow = (w: WindowArg): number => {
        if (w.kind === 'literal')
            return w.value;
        return clampWindow(resolveParam(w.ref));
    };
    const evalFn = (node: FnCallNode): Val => {
        switch (node.fn) {
            case 'abs':
            case 'sqrt':
            case 'log': {
                const v = evalNode(node.args[0]!);
                const f = (x: number | null): number | null => {
                    if (x === null)
                        return null;
                    let r: number;
                    if (node.fn === 'abs')
                        r = Math.abs(x);
                    else if (node.fn === 'sqrt')
                        r = x < 0 ? NaN : Math.sqrt(x);
                    else
                        r = x <= 0 ? NaN : Math.log(x);
                    return Number.isFinite(r) ? r : null;
                };
                if (typeof v === 'number') {
                    const r = f(v);
                    return r === null ? NaN : r;
                }
                const out: FormulaSeries = new Array(n);
                for (let i = 0; i < n; i++)
                    out[i] = f(at(v, i));
                return out;
            }
            case 'pow': {
                const a = evalNode(node.args[0]!);
                const b = evalNode(node.args[1]!);
                return combine(a, b, (x, y) => {
                    if (x === null || y === null)
                        return null;
                    const r = Math.pow(x, y);
                    return Number.isFinite(r) ? r : null;
                });
            }
            case 'min':
            case 'max': {
                const vals = node.args.map(evalNode);
                const pick = node.fn === 'min' ? Math.min : Math.max;
                const out: FormulaSeries = new Array(n);
                for (let i = 0; i < n; i++) {
                    let acc: number | null = at(vals[0]!, i);
                    for (let k = 1; k < vals.length && acc !== null; k++) {
                        const x = at(vals[k]!, i);
                        acc = x === null ? null : pick(acc, x);
                    }
                    out[i] = acc;
                }
                return out;
            }
            case 'shift': {
                const w = resolveWindow(node);
                const x = materialize(evalNode(node.args[0]!), n);
                const out: FormulaSeries = new Array(n);
                for (let i = 0; i < n; i++)
                    out[i] = i - w >= 0 ? x[i - w] ?? null : null;
                return out;
            }
            case 'highest':
            case 'lowest': {
                const w = resolveWindow(node);
                const x = materialize(evalNode(node.args[0]!), n);
                const pick = node.fn === 'highest' ? Math.max : Math.min;
                const out: FormulaSeries = new Array(n);
                for (let i = 0; i < n; i++) {
                    if (i < w - 1) {
                        out[i] = null;
                        continue;
                    }
                    let acc: number | null = null;
                    for (let k = i - w + 1; k <= i; k++) {
                        const v = x[k] ?? null;
                        if (v === null)
                            continue;
                        acc = acc === null ? v : pick(acc, v);
                    }
                    out[i] = acc;
                }
                return out;
            }
            case 'crossover':
            case 'crossunder': {
                const a = evalNode(node.args[0]!);
                const b = evalNode(node.args[1]!);
                const out: FormulaSeries = new Array(n);
                for (let i = 0; i < n; i++) {
                    if (i === 0) {
                        out[i] = 0;
                        continue;
                    }
                    const ap = at(a, i - 1), bp = at(b, i - 1), ac = at(a, i), bc = at(b, i);
                    if (ap === null || bp === null || ac === null || bc === null) {
                        out[i] = 0;
                        continue;
                    }
                    out[i] = node.fn === 'crossover'
                        ? (ap <= bp && ac > bc ? 1 : 0)
                        : (ap >= bp && ac < bc ? 1 : 0);
                }
                return out;
            }
            case 'pivothigh':
            case 'pivotlow': {
                const left = resolvePivotWindow(node.window!);
                const right = resolvePivotWindow(node.window2!);
                const isHigh = node.fn === 'pivothigh';
                const src = getSource(isHigh ? 'high' : 'low');
                const out: FormulaSeries = new Array(n);
                for (let i = 0; i < n; i++) {
                    const p = i - right;
                    if (p - left < 0) {
                        out[i] = null;
                        continue;
                    }
                    const cv = src[p] ?? null;
                    if (cv === null) {
                        out[i] = null;
                        continue;
                    }
                    let isPivot = true;
                    for (let j = p - left; j < p && isPivot; j++) {
                        const o = src[j];
                        if (o === null || o === undefined)
                            continue;
                        if (isHigh ? o > cv : o < cv)
                            isPivot = false;
                    }
                    for (let j = p + 1; j <= p + right && isPivot; j++) {
                        const o = src[j];
                        if (o === null || o === undefined)
                            continue;
                        if (isHigh ? o >= cv : o <= cv)
                            isPivot = false;
                    }
                    out[i] = isPivot ? cv : null;
                }
                return out;
            }
        }
    };
    const values: Record<string, FormulaSeries> = {};
    for (const o of compiled.outputs) {
        values[o.name] = materialize(evalNode(o.ast), n).map(normalize);
    }
    return { id, values };
}
