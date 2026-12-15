import type { HotkeyBindings, HotkeyFlags, HotkeyPlatform, KeyLike } from './types';
import { getAction } from './registry';
import { bareComboFromEvent, comboFromEvent, isAltGraph, normalizeCombo, resolveKeydown, reverseIndex, serializeCombo, usCodeFromKey } from './resolve';
export const HOTKEY_SCOPE_ATTR = 'data-hotkey-scope';
export const HOTKEY_MENU_SCOPE = 'menu';
interface ScopeNode {
    parentNode?: unknown;
    getAttribute?: (name: string) => string | null;
}
export function inHotkeyMenuScope(node: unknown): boolean {
    for (let n = node as ScopeNode | null | undefined, i = 0; n && i < 64; n = n.parentNode as ScopeNode | null | undefined, i++) {
        if (typeof n.getAttribute === 'function' && n.getAttribute(HOTKEY_SCOPE_ATTR) === HOTKEY_MENU_SCOPE)
            return true;
    }
    return false;
}
export interface DispatchDeps {
    inMenuScope?: boolean;
    menuScopeBlocksBuiltins?: boolean;
    bindings: HotkeyBindings;
    flags: Pick<HotkeyFlags, 'digitTimeframes' | 'freeLetterSearch'>;
    platform: HotkeyPlatform;
    runAction: (actionId: string) => boolean;
    onDigit: (digit: string) => void;
    onFreeLetter: (letter: string) => void;
}
export interface DispatchResult {
    kind: 'action' | 'digit' | 'letter' | 'none';
    actionId: string | null;
    handled: boolean;
    preventDefault: boolean;
    stopPropagation: boolean;
}
const NONE: DispatchResult = { kind: 'none', actionId: null, handled: false, preventDefault: false, stopPropagation: false };
const DIGIT_CODE = /^(?:Digit|Numpad)(\d)$/;
const LETTER_CODE = /^Key([A-Z])$/;
const LATIN_LETTER = /^[a-zA-Z]$/;
const DIGIT = /^\d$/;
export function resolveByKey(e: KeyLike, bindings: HotkeyBindings): string | null {
    if (!usCodeFromKey(e.key))
        return null;
    return reverseIndex(bindings).get(serializeCombo(bareComboFromEvent(e))) ?? null;
}
export function legacyUndoRedoAction(e: Pick<KeyLike, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey'>): 'drawing.undo' | 'drawing.redo' | null {
    if (!(e.ctrlKey || e.metaKey))
        return null;
    if (e.key === 'z' || e.key === 'Z')
        return e.shiftKey ? 'drawing.redo' : 'drawing.undo';
    if (e.key === 'y' || e.key === 'Y')
        return 'drawing.redo';
    return null;
}
function keyMatchedWithDefault(actionId: string | null, bindings: HotkeyBindings): boolean {
    if (!actionId)
        return false;
    const a = getAction(actionId);
    return !!a?.matchByKey && !!a.defaultCombo && normalizeCombo(bindings[actionId]) === a.defaultCombo;
}
export function resolveModCombo(e: KeyLike, bindings: HotkeyBindings, platform: HotkeyPlatform): string | null {
    const byCode = resolveKeydown(e, bindings, platform);
    const c = comboFromEvent(e);
    if (!c.mod || c.alt || isAltGraph(e, platform))
        return byCode;
    const key = typeof e.key === 'string' ? e.key : '';
    if (!/^[a-zA-Z]$/.test(key))
        return byCode;
    const keyCode = `Key${key.toUpperCase()}`;
    if (keyCode === c.code)
        return byCode;
    const byKey = reverseIndex(bindings).get(serializeCombo({ ...c, code: keyCode })) ?? null;
    if (byKey && getAction(byKey)?.matchByKey)
        return byKey;
    if (keyMatchedWithDefault(byCode, bindings))
        return null;
    return byCode;
}
export function dispatchKeydown(e: KeyLike, deps: DispatchDeps): DispatchResult {
    if (deps.inMenuScope && (e.code === 'Escape' || e.key === 'Escape'))
        return NONE;
    const altGraph = isAltGraph(e, deps.platform);
    const c = comboFromEvent(e);
    const bare = !altGraph && !c.mod && !c.alt;
    const actionId = bare && usCodeFromKey(e.key)
        ? resolveByKey(e, deps.bindings)
        : resolveModCombo(e, deps.bindings, deps.platform);
    if (actionId) {
        const action = getAction(actionId);
        const handled = deps.runAction(actionId);
        const reserved = !!action?.reserved;
        return {
            kind: 'action', actionId, handled,
            preventDefault: handled,
            stopPropagation: handled && !reserved && (c.mod || c.alt),
        };
    }
    if (!bare)
        return NONE;
    if (deps.inMenuScope && deps.menuScopeBlocksBuiltins)
        return NONE;
    const hasKey = typeof e.key === 'string';
    const digit = hasKey
        ? (DIGIT.test(e.key as string) ? (e.key as string) : null)
        : (!c.shift ? (DIGIT_CODE.exec(c.code)?.[1] ?? null) : null);
    if (digit) {
        if (!deps.flags.digitTimeframes)
            return NONE;
        deps.onDigit(digit);
        return { kind: 'digit', actionId: null, handled: true, preventDefault: true, stopPropagation: false };
    }
    const letter = hasKey
        ? (LATIN_LETTER.test(e.key as string) ? (e.key as string) : null)
        : (LETTER_CODE.exec(c.code)?.[1] ?? null);
    if (letter) {
        if (!deps.flags.freeLetterSearch)
            return NONE;
        deps.onFreeLetter(letter);
        return { kind: 'letter', actionId: null, handled: true, preventDefault: true, stopPropagation: false };
    }
    return NONE;
}
