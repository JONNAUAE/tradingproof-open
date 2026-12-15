export const KEYBOARD_MIN_PX = 120;
export const KEYBOARD_GAP_PX = 6;
export interface KeyboardBox {
    top: number;
    height: number;
    bottom: number;
}
export function keyboardBox(innerHeight: number, vv: {
    height: number;
    offsetTop: number;
} | null | undefined): KeyboardBox | null {
    if (!vv || !Number.isFinite(innerHeight) || !Number.isFinite(vv.height) || !Number.isFinite(vv.offsetTop))
        return null;
    if (innerHeight - vv.height <= KEYBOARD_MIN_PX)
        return null;
    return {
        top: Math.max(0, Math.round(vv.offsetTop)),
        height: Math.max(0, Math.round(vv.height)),
        bottom: Math.max(0, Math.round(innerHeight - (vv.offsetTop + vv.height))),
    };
}
export function sameKeyboardBox(a: KeyboardBox | null, b: KeyboardBox | null): boolean {
    if (a === b)
        return true;
    if (!a || !b)
        return false;
    return a.top === b.top && a.height === b.height && a.bottom === b.bottom;
}
const NO_KEYBOARD_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'hidden', 'image']);
export function opensKeyboard(el: Element | null | undefined): boolean {
    if (!el)
        return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA')
        return !(el as HTMLTextAreaElement).disabled && !(el as HTMLTextAreaElement).readOnly;
    if (tag !== 'INPUT')
        return false;
    const input = el as HTMLInputElement;
    return !NO_KEYBOARD_INPUTS.has((input.type || 'text').toLowerCase()) && !input.disabled && !input.readOnly;
}
export function revealDelta(el: {
    top: number;
    bottom: number;
}, view: {
    top: number;
    bottom: number;
}, gap = KEYBOARD_GAP_PX): number {
    if (![el.top, el.bottom, view.top, view.bottom].every(Number.isFinite) || view.bottom <= view.top)
        return 0;
    if (el.bottom + gap > view.bottom)
        return Math.ceil(Math.min(el.bottom + gap - view.bottom, el.top - gap - view.top));
    if (el.top - gap < view.top)
        return Math.floor(el.top - gap - view.top);
    return 0;
}
export function liftAboveKeyboard(bottom: number, kb: KeyboardBox | null, gap = KEYBOARD_GAP_PX): number {
    if (!kb || !Number.isFinite(bottom))
        return 0;
    return Math.max(0, Math.ceil(bottom - (kb.top + kb.height) + gap));
}
export interface SheetPlacement {
    top?: number | string;
    bottom?: number | string;
    left?: number | string;
    right?: number | string;
    width?: number | string;
    maxHeight?: number | string;
}
const SIDE_LEFT = `calc(env(safe-area-inset-left, 0px) + ${KEYBOARD_GAP_PX}px)`;
const SIDE_RIGHT = `calc(env(safe-area-inset-right, 0px) + ${KEYBOARD_GAP_PX}px)`;
export function ov2Safe(side: 'top' | 'right' | 'bottom' | 'left'): string {
    const k = side === 'top' ? 't' : side === 'right' ? 'r' : side === 'bottom' ? 'b' : 'l';
    return `var(--nx-ov2-safe-${k}, env(safe-area-inset-${side}, 0px))`;
}
const ov2Gap = (side: 'top' | 'right' | 'bottom' | 'left') => `calc(${ov2Safe(side)} + ${KEYBOARD_GAP_PX}px)`;
export const OV2_FLOAT_B_VAR = '--nx-ov2-float-b';
export const OV2_FLOAT_ABOVE_RANGE_PX = 88;
export const OV2_FLOAT_ABOVE_DOCK_PX = 124;
export function ov2FloaterBottom(step: number): string {
    const base = `var(${OV2_FLOAT_B_VAR}, calc(184px + env(safe-area-inset-bottom, 0px)))`;
    return step ? `calc(${base} + ${step}px)` : base;
}
export const OV2_PROOF_B_VAR = '--nx-ov2-proof-b';
export const OV2_PROOF_ABOVE_RANGE_PX = 13;
export function quickTicketSheetPlacement({ landscape, typing, kb, safe = false, }: {
    landscape: boolean;
    typing: boolean;
    kb: KeyboardBox | null;
    safe?: boolean;
}): SheetPlacement {
    const g = KEYBOARD_GAP_PX;
    if (safe) {
        if (landscape && typing) {
            return {
                left: ov2Gap('left'),
                right: ov2Gap('right'),
                bottom: kb ? kb.bottom + g : ov2Gap('bottom'),
                maxHeight: kb ? Math.max(0, kb.height - 2 * g) : '60dvh',
            };
        }
        if (landscape) {
            return kb
                ? { top: kb.top + g, bottom: kb.bottom + g, left: ov2Gap('left'), width: 'min(300px, 30vw)' }
                : { top: ov2Gap('top'), bottom: ov2Gap('bottom'), left: ov2Gap('left'), width: 'min(300px, 30vw)' };
        }
        return kb
            ? { left: g, right: g, bottom: kb.bottom + g, maxHeight: Math.max(0, kb.height - 2 * g) }
            : { left: g, right: g, bottom: ov2Gap('bottom'), maxHeight: '40dvh' };
    }
    if (landscape && typing) {
        return {
            left: SIDE_LEFT,
            right: SIDE_RIGHT,
            bottom: kb ? kb.bottom + g : `calc(env(safe-area-inset-bottom, 0px) + ${g}px)`,
            maxHeight: kb ? Math.max(0, kb.height - 2 * g) : '60dvh',
        };
    }
    if (landscape) {
        return kb
            ? { top: kb.top + g, bottom: kb.bottom + g, left: g, width: 'min(300px, 30vw)' }
            : { top: g, bottom: g, left: g, width: 'min(300px, 30vw)' };
    }
    return kb
        ? { left: g, right: g, bottom: kb.bottom + g, maxHeight: Math.max(0, kb.height - 2 * g) }
        : { left: g, right: g, bottom: `calc(env(safe-area-inset-bottom, 0px) + ${g}px)`, maxHeight: '40dvh' };
}
export function quickFullSheetPlacement({ landscape, kb, }: {
    landscape: boolean;
    kb: KeyboardBox | null;
}): {
    height: string | number;
    maxHeight: string | number;
    bottom?: number;
} {
    const height = landscape ? '65dvh' : '40dvh';
    if (!kb)
        return { height, maxHeight: 'calc(100dvh - 44px)' };
    return { height, maxHeight: Math.max(0, kb.height - KEYBOARD_GAP_PX), bottom: kb.bottom };
}
