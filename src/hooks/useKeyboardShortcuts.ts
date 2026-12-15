'use client';
import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useHotkeyStore } from '@/stores/hotkeyStore';
import { useAvailableSymbols } from '@/hooks/useAvailableSymbols';
import { detectPlatform } from '@/lib/hotkeys/resolve';
import { dispatchKeydown, inHotkeyMenuScope, legacyUndoRedoAction } from '@/lib/hotkeys/dispatch';
import { runAction, runDigitBuffer, runFreeLetter, type RunnerContext } from '@/lib/hotkeys/runners';
import { DIGIT_BUFFER_MS } from '@/lib/hotkeys/defaults';
import { drawingTvRailOn } from '@/stores/drawingStore';
const EDITING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
function isEditingElement(el: Element | null): boolean {
    if (!el)
        return false;
    const h = el as HTMLElement;
    if (EDITING_TAGS.has(h.tagName))
        return true;
    if (h.isContentEditable)
        return true;
    if (h.getAttribute?.('role') === 'textbox')
        return true;
    if (h.closest?.('[data-hotkey-capture]'))
        return true;
    return false;
}
export function isMenuScopedEvent(e: KeyboardEvent): boolean {
    if (inHotkeyMenuScope(e.target))
        return true;
    return typeof document !== 'undefined' && inHotkeyMenuScope(document.activeElement);
}
export function isTvActionBarActivationEvent(e: Pick<KeyboardEvent, 'key' | 'code' | 'target'>): boolean {
    if (e.key !== ' ' && e.code !== 'Space' && e.key !== 'Enter')
        return false;
    const inBar = (n: unknown): boolean => {
        const el = n as {
            closest?: (sel: string) => unknown;
        } | null;
        return !!el && typeof el.closest === 'function' && (!!el.closest('[data-drawing-action-bar]') || !!el.closest('[data-tf-picker-menu]'));
    };
    return inBar(e.target) || (typeof document !== 'undefined' && inBar(document.activeElement));
}
const NON_TEXT_INPUT_TYPES = new Set(['range', 'color', 'checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'file']);
function isNonTextControl(el: Element | null): boolean {
    if (!el)
        return false;
    const h = el as HTMLInputElement;
    if (h.tagName !== 'INPUT')
        return false;
    if (h.closest?.('[data-hotkey-capture]'))
        return false;
    return NON_TEXT_INPUT_TYPES.has(String(h.type || h.getAttribute?.('type') || '').toLowerCase());
}
export function isModComboOnNonTextControl(e: KeyboardEvent): boolean {
    if (!(e.ctrlKey || e.metaKey) || e.altKey)
        return false;
    if (!drawingTvRailOn())
        return false;
    if (legacyUndoRedoAction(e) === null)
        return false;
    const t = e.target as Element | null;
    const a = typeof document !== 'undefined' ? document.activeElement : null;
    if (isEditingElement(t) && !isNonTextControl(t))
        return false;
    if (isEditingElement(a) && !isNonTextControl(a))
        return false;
    return isNonTextControl(t) || isNonTextControl(a);
}
export function isEditingEvent(e: KeyboardEvent): boolean {
    if (isModComboOnNonTextControl(e))
        return false;
    if (isEditingElement(e.target as Element | null))
        return true;
    if (typeof document !== 'undefined' && isEditingElement(document.activeElement))
        return true;
    return false;
}
export function useKeyboardShortcuts() {
    const { symbols: availableSymbols } = useAvailableSymbols();
    const tShortcuts = useTranslations('common');
    const tRef = useRef(tShortcuts);
    const symbolsRef = useRef(availableSymbols);
    tRef.current = tShortcuts;
    symbolsRef.current = availableSymbols;
    const digitBufRef = useRef<string>('');
    const digitTimerRef = useRef<number | null>(null);
    useEffect(() => {
        const platform = detectPlatform();
        const flushDigitBuffer = () => {
            const buf = digitBufRef.current;
            digitBufRef.current = '';
            if (digitTimerRef.current !== null) {
                clearTimeout(digitTimerRef.current);
                digitTimerRef.current = null;
            }
            if (buf)
                runDigitBuffer(buf);
        };
        const onKey = (e: KeyboardEvent) => {
            const hk = useHotkeyStore.getState();
            if (hk.captureActive)
                return;
            if (!hk.flags.enabled) {
                if (isEditingEvent(e))
                    return;
                const id = legacyUndoRedoAction(e);
                if (id && runAction(id, {}))
                    e.preventDefault();
                return;
            }
            if (isEditingEvent(e))
                return;
            if (isTvActionBarActivationEvent(e))
                return;
            const ctx: RunnerContext = {
                t: (key) => tRef.current(key as Parameters<typeof tShortcuts>[0]),
                availableSymbols: symbolsRef.current,
            };
            const r = dispatchKeydown(e, {
                inMenuScope: isMenuScopedEvent(e),
                menuScopeBlocksBuiltins: drawingTvRailOn(),
                bindings: hk.effectiveBindings(),
                flags: hk.flags,
                platform,
                runAction: (id) => runAction(id, ctx),
                onDigit: (d) => {
                    digitBufRef.current += d;
                    if (digitTimerRef.current !== null)
                        clearTimeout(digitTimerRef.current);
                    digitTimerRef.current = window.setTimeout(flushDigitBuffer, DIGIT_BUFFER_MS);
                },
                onFreeLetter: (letter) => { runFreeLetter(letter); },
            });
            if (r.preventDefault)
                e.preventDefault();
            if (r.stopPropagation)
                e.stopPropagation();
        };
        window.addEventListener('keydown', onKey, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            if (digitTimerRef.current !== null)
                clearTimeout(digitTimerRef.current);
        };
    }, []);
}
