import type { ComboString, HotkeyBindings, HotkeyCombo, HotkeyPlatform, KeyLike, ValidateResult, } from './types';
import { HOTKEY_ACTIONS, isFixedAction } from './registry';
const MODIFIER_CODE = /^(Shift|Control|Alt|Meta|OS)(Left|Right)?$|^(AltGraph|CapsLock|NumLock|ScrollLock|Fn|FnLock)$/;
export function isModifierCode(code: string): boolean {
    return code === '' || MODIFIER_CODE.test(code);
}
const MOD_ALIASES: Record<string, 'mod' | 'shift' | 'alt'> = {
    mod: 'mod', ctrl: 'mod', control: 'mod', meta: 'mod', cmd: 'mod', command: 'mod',
    shift: 'shift',
    alt: 'alt', option: 'alt', opt: 'alt',
};
const MOD_KEYWORD_TO_CODE: Record<'mod' | 'shift' | 'alt', string> = {
    mod: 'ControlLeft', shift: 'ShiftLeft', alt: 'AltLeft',
};
export function parseCombo(input: unknown): HotkeyCombo | null {
    if (typeof input !== 'string')
        return null;
    const raw = input.trim();
    if (!raw)
        return null;
    const tokens = raw.split('+').map(t => t.trim()).filter(Boolean);
    if (tokens.length === 0)
        return null;
    const combo: HotkeyCombo = { code: '', mod: false, shift: false, alt: false };
    const last = tokens[tokens.length - 1];
    const lastAsMod = MOD_ALIASES[last.toLowerCase()];
    const codeToken = lastAsMod ? MOD_KEYWORD_TO_CODE[lastAsMod] : last;
    const modTokens = lastAsMod ? tokens : tokens.slice(0, -1);
    for (const t of modTokens) {
        const m = MOD_ALIASES[t.toLowerCase()];
        if (!m)
            return null;
        combo[m] = true;
    }
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(codeToken))
        return null;
    combo.code = codeToken;
    return combo;
}
export function serializeCombo(c: HotkeyCombo): ComboString {
    const parts: string[] = [];
    if (c.mod)
        parts.push('mod');
    if (c.shift)
        parts.push('shift');
    if (c.alt)
        parts.push('alt');
    parts.push(c.code);
    return parts.join('+');
}
export function normalizeCombo(input: unknown): ComboString | null {
    const c = parseCombo(input);
    return c ? serializeCombo(c) : null;
}
export function comboFromEvent(e: KeyLike): HotkeyCombo {
    return { code: e.code ?? '', mod: !!(e.ctrlKey || e.metaKey), shift: !!e.shiftKey, alt: !!e.altKey };
}
const KEY_TO_US_CODE: Readonly<Record<string, string>> = Object.freeze({
    '/': 'Slash', '\\': 'Backslash', '[': 'BracketLeft', ']': 'BracketRight',
    ',': 'Comma', '.': 'Period', ';': 'Semicolon', "'": 'Quote', '`': 'Backquote',
    '-': 'Minus', '=': 'Equal',
});
export function usCodeFromKey(key: string | undefined): string | null {
    if (!key)
        return null;
    if (KEY_TO_US_CODE[key])
        return KEY_TO_US_CODE[key];
    if (/^\d$/.test(key))
        return `Digit${key}`;
    if (/^[a-zA-Z]$/.test(key))
        return `Key${key.toUpperCase()}`;
    return null;
}
export function bareComboFromEvent(e: KeyLike): HotkeyCombo {
    const c = comboFromEvent(e);
    if (c.mod || c.alt)
        return c;
    const code = usCodeFromKey(e.key);
    if (!code)
        return c;
    return { code, mod: false, alt: false, shift: /^Key[A-Z]$/.test(code) ? c.shift : false };
}
export function detectPlatform(): HotkeyPlatform {
    if (typeof navigator === 'undefined')
        return 'other';
    const p = (navigator.platform || '') + ' ' + (navigator.userAgent || '');
    return /Mac|iPhone|iPad|iPod/.test(p) ? 'mac' : 'other';
}
const KEY_LABELS: Record<string, string> = {
    Space: 'Space', Escape: 'Esc', Enter: 'Enter', NumpadEnter: 'Enter', Tab: 'Tab',
    Delete: 'Del', Backspace: 'Backspace',
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
    Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']',
    Comma: ',', Period: '.', Semicolon: ';', Quote: "'", Backquote: '`',
    Minus: '-', Equal: '=', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn', Insert: 'Ins',
    NumpadAdd: '+', NumpadSubtract: '-', NumpadMultiply: '*', NumpadDivide: '/', NumpadDecimal: '.',
};
export function keyLabel(code: string, platform: HotkeyPlatform = 'other'): string {
    if (KEY_LABELS[code]) {
        if (code === 'Backspace' && platform === 'mac')
            return '⌫';
        return KEY_LABELS[code];
    }
    const key = /^Key([A-Z])$/.exec(code);
    if (key)
        return key[1];
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
    if (digit)
        return digit[1];
    const fn = /^F(\d{1,2})$/.exec(code);
    if (fn)
        return `F${fn[1]}`;
    return code;
}
export function formatComboParts(combo: HotkeyCombo | ComboString, platform: HotkeyPlatform = 'other'): string[] {
    const c = typeof combo === 'string' ? parseCombo(combo) : combo;
    if (!c)
        return [];
    const mac = platform === 'mac';
    const parts: string[] = [];
    if (c.mod)
        parts.push(mac ? '⌘' : 'Ctrl');
    if (c.shift)
        parts.push(mac ? '⇧' : 'Shift');
    if (c.alt)
        parts.push(mac ? '⌥' : 'Alt');
    parts.push(keyLabel(c.code, platform));
    return parts;
}
export function formatCombo(combo: HotkeyCombo | ComboString, platform: HotkeyPlatform = 'other'): string {
    const parts = formatComboParts(combo, platform);
    return platform === 'mac' ? parts.join('') : parts.join('+');
}
export const RESERVED_COMBOS: ReadonlySet<ComboString> = new Set(HOTKEY_ACTIONS.filter(isFixedAction).flatMap(a => [a.defaultCombo, ...(a.altCombos ?? [])]).filter((c): c is string => !!c));
const RESERVED_CODES = new Set(['Enter', 'NumpadEnter', 'Tab', 'Delete', 'Backspace']);
function isReservedCombo(c: HotkeyCombo): boolean {
    const s = serializeCombo(c);
    if (RESERVED_COMBOS.has(s))
        return true;
    if (/^Arrow(Left|Right|Up|Down)$/.test(c.code))
        return true;
    if (RESERVED_CODES.has(c.code))
        return true;
    if (c.code === 'Escape' && !c.alt && !c.mod)
        return true;
    return false;
}
const BROWSER_MOD_CODES = new Set([
    'KeyT', 'KeyN', 'KeyW', 'KeyQ', 'KeyL', 'KeyR', 'KeyP', 'KeyS', 'KeyO', 'KeyD', 'KeyF', 'KeyH',
    'KeyG', 'KeyJ', 'KeyU', 'KeyM', 'KeyY', 'KeyE',
    'Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9',
    'Equal', 'Minus', 'Comma', 'NumpadAdd', 'NumpadSubtract',
]);
const BROWSER_MOD_SHIFT_CODES = new Set(['KeyT', 'KeyN', 'KeyW', 'KeyP', 'KeyI', 'KeyJ', 'KeyC', 'KeyR', 'KeyB', 'KeyO', 'KeyD', 'KeyM']);
const BROWSER_BARE_CODES = new Set(['F1', 'F3', 'F5', 'F6', 'F7', 'F11', 'F12', 'ContextMenu', 'PrintScreen']);
function isBrowserCombo(c: HotkeyCombo): boolean {
    if (c.mod && c.alt)
        return true;
    if (c.mod && !c.shift && BROWSER_MOD_CODES.has(c.code))
        return true;
    if (c.mod && c.shift && BROWSER_MOD_SHIFT_CODES.has(c.code))
        return true;
    if (!c.mod && !c.alt && BROWSER_BARE_CODES.has(c.code))
        return true;
    if (c.mod && c.code === 'F5')
        return true;
    return false;
}
export interface ValidateOptions {
    bindings?: HotkeyBindings;
    forActionId?: string;
}
export function validateCombo(input: HotkeyCombo | ComboString, opts: ValidateOptions = {}): ValidateResult {
    const c = typeof input === 'string' ? parseCombo(input) : input;
    if (!c)
        return { ok: false, reason: 'bare_modifier' };
    if (isModifierCode(c.code))
        return { ok: false, reason: 'bare_modifier' };
    if (isReservedCombo(c))
        return { ok: false, reason: 'reserved' };
    if (isBrowserCombo(c))
        return { ok: false, reason: 'browser' };
    if (opts.bindings) {
        const s = serializeCombo(c);
        for (const [id, combo] of Object.entries(opts.bindings)) {
            if (id === opts.forActionId)
                continue;
            if (combo === s)
                return { ok: false, reason: 'conflict', conflictWith: id };
        }
    }
    return { ok: true };
}
const RESERVED_ALT_INDEX: ReadonlyMap<ComboString, string> = new Map(HOTKEY_ACTIONS.filter(isFixedAction).flatMap(a => (a.altCombos ?? []).map(c => [c, a.id] as const)));
const DEFAULT_ALT_ACTIONS = HOTKEY_ACTIONS.filter(a => !isFixedAction(a) && (a.altCombos?.length ?? 0) > 0);
const INDEX_CACHE = new WeakMap<object, Map<ComboString, string>>();
export function reverseIndex(bindings: HotkeyBindings): Map<ComboString, string> {
    const cached = INDEX_CACHE.get(bindings);
    if (cached)
        return cached;
    const m = new Map<ComboString, string>(RESERVED_ALT_INDEX);
    for (const [id, combo] of Object.entries(bindings)) {
        if (!combo)
            continue;
        const norm = normalizeCombo(combo);
        if (norm && !m.has(norm))
            m.set(norm, id);
    }
    for (const a of DEFAULT_ALT_ACTIONS) {
        if (!a.defaultCombo || normalizeCombo(bindings[a.id]) !== a.defaultCombo)
            continue;
        for (const alt of a.altCombos ?? [])
            if (!m.has(alt))
                m.set(alt, a.id);
    }
    INDEX_CACHE.set(bindings, m);
    return m;
}
export function isAltGraph(e: KeyLike, platform: HotkeyPlatform): boolean {
    if (e.getModifierState?.('AltGraph'))
        return true;
    return platform !== 'mac' && !!e.ctrlKey && !!e.altKey && !e.metaKey;
}
export function resolveKeydown(e: KeyLike, bindings: HotkeyBindings, platform: HotkeyPlatform = detectPlatform()): string | null {
    if (isAltGraph(e, platform))
        return null;
    const c = comboFromEvent(e);
    if (isModifierCode(c.code))
        return null;
    return reverseIndex(bindings).get(serializeCombo(c)) ?? null;
}
