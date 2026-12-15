'use client';
import { useEffect, useRef, type RefObject } from 'react';
import { attachDropdownDismiss, embeddedFrameOf, type DismissReason } from '@/lib/dropdownDismiss';
import { isEditingEvent } from '@/hooks/useKeyboardShortcuts';
export interface UseDropdownDismissOptions {
    active: boolean;
    wrapRef: RefObject<HTMLElement>;
    triggerRef?: RefObject<HTMLElement>;
    ownSelector?: string;
    ownKeys?: ReadonlySet<string>;
    onDismiss: (reason: DismissReason) => void;
}
export function useDropdownDismiss(options: UseDropdownDismissOptions): void {
    const latest = useRef(options);
    latest.current = options;
    const { active } = options;
    useEffect(() => {
        if (!active)
            return;
        return attachDropdownDismiss(window, {
            isInside: (target) => {
                const wrap = latest.current.wrapRef.current;
                return !!wrap && target instanceof Node && wrap.contains(target);
            },
            isOwn: (target) => {
                const selector = latest.current.ownSelector;
                return !!selector && target instanceof Element && target.closest(selector) !== null;
            },
            isEditing: (e) => isEditingEvent(e as KeyboardEvent),
            activeFrame: () => embeddedFrameOf(document.activeElement),
            later: (fn) => { window.setTimeout(fn, 0); },
            ownKeys: latest.current.ownKeys,
            onDismiss: (reason) => {
                const { wrapRef, triggerRef, onDismiss } = latest.current;
                if (reason === 'key' && triggerRef?.current && wrapRef.current?.contains(document.activeElement)) {
                    triggerRef.current.focus();
                }
                onDismiss(reason);
            },
        });
    }, [active]);
}
