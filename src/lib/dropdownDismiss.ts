export type DropdownLeave = {
    via: 'pointer';
    inside: boolean;
} | {
    via: 'focus';
    inside: boolean;
    own: boolean;
} | {
    via: 'frame';
    inside: boolean;
} | {
    via: 'key';
    key: string;
    combo: boolean;
    editing: boolean;
};
const OWN_KEYS: ReadonlySet<string> = new Set([
    'Tab', 'Enter', ' ', 'Spacebar',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);
const MODIFIER_KEYS: ReadonlySet<string> = new Set([
    'Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'OS',
    'CapsLock', 'NumLock', 'ScrollLock', 'Fn', 'FnLock', 'Hyper', 'Super', 'Symbol', 'SymbolLock',
]);
export function leavesDropdown(s: DropdownLeave): boolean {
    if (s.via === 'pointer')
        return !s.inside;
    if (s.via === 'focus')
        return !s.inside && !s.own;
    if (s.via === 'frame')
        return !s.inside;
    if (s.key === 'Escape')
        return true;
    if (s.editing)
        return false;
    if (MODIFIER_KEYS.has(s.key))
        return false;
    if (s.combo)
        return true;
    return !OWN_KEYS.has(s.key);
}
export type DismissReason = DropdownLeave['via'];
export function embeddedFrameOf<T extends {
    tagName?: unknown;
}>(el: T | null | undefined): T | null {
    const tag = el && typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
    return el && (tag === 'IFRAME' || tag === 'FRAME') ? el : null;
}
export interface DismissEvent {
    target: unknown;
    key?: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
}
type DismissListener = (e: DismissEvent) => void;
export interface DismissEventTarget {
    addEventListener(type: string, listener: DismissListener, capture: boolean): void;
    removeEventListener(type: string, listener: DismissListener, capture: boolean): void;
}
export interface DropdownDismissOptions {
    isInside: (target: unknown) => boolean;
    isOwn?: (target: unknown) => boolean;
    isEditing: (e: DismissEvent) => boolean;
    activeFrame?: () => unknown;
    later?: (fn: () => void) => void;
    ownKeys?: ReadonlySet<string>;
    onDismiss: (reason: DismissReason) => void;
}
export const DROPDOWN_DISMISS_EVENTS = ['pointerdown', 'focusin', 'keydown', 'blur'] as const;
export function attachDropdownDismiss(target: DismissEventTarget, o: DropdownDismissOptions): () => void {
    const onPointer: DismissListener = (e) => {
        if (leavesDropdown({ via: 'pointer', inside: o.isInside(e.target) }))
            o.onDismiss('pointer');
    };
    const onFocus: DismissListener = (e) => {
        const inside = o.isInside(e.target);
        const own = !inside && !!o.isOwn?.(e.target);
        if (leavesDropdown({ via: 'focus', inside, own }))
            o.onDismiss('focus');
    };
    const onKey: DismissListener = (e) => {
        if (typeof e.key !== 'string')
            return;
        const combo = !!(e.ctrlKey || e.metaKey || e.altKey);
        if (!combo && o.ownKeys?.has(e.key) && o.isInside(e.target))
            return;
        if (leavesDropdown({ via: 'key', key: e.key, combo, editing: o.isEditing(e) }))
            o.onDismiss('key');
    };
    let attached = true;
    const frameCheck = (): boolean => {
        const frame = o.activeFrame?.();
        if (frame === null || frame === undefined)
            return false;
        if (leavesDropdown({ via: 'frame', inside: o.isInside(frame) }))
            o.onDismiss('frame');
        return true;
    };
    const onBlur: DismissListener = (e) => {
        if (e.target !== target)
            return;
        if (frameCheck())
            return;
        o.later?.(() => {
            if (attached)
                frameCheck();
        });
    };
    const listeners: Record<(typeof DROPDOWN_DISMISS_EVENTS)[number], DismissListener> = {
        pointerdown: onPointer,
        focusin: onFocus,
        keydown: onKey,
        blur: onBlur,
    };
    for (const type of DROPDOWN_DISMISS_EVENTS)
        target.addEventListener(type, listeners[type], true);
    return () => {
        attached = false;
        for (const type of DROPDOWN_DISMISS_EVENTS)
            target.removeEventListener(type, listeners[type], true);
    };
}
