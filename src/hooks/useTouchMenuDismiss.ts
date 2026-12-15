'use client';
import { useEffect, useRef, type RefObject } from 'react';
import { attachTouchMenuDismiss, isInsideTouchMenu, TOUCH_MENU_QUERY } from '@/lib/touchMenuDismiss';
export interface UseTouchMenuDismissOptions {
    active: boolean;
    triggerRef?: RefObject<HTMLElement | null>;
    ownRefs?: ReadonlyArray<RefObject<HTMLElement | null>>;
    ownSelector?: string;
    onDismiss: () => void;
}
function isTouchViewport(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
        return false;
    try {
        return window.matchMedia(TOUCH_MENU_QUERY).matches;
    }
    catch {
        return false;
    }
}
export function useTouchMenuDismiss(options: UseTouchMenuDismissOptions): void {
    const latest = useRef(options);
    latest.current = options;
    const { active } = options;
    useEffect(() => {
        if (!active || typeof document === 'undefined')
            return;
        return attachTouchMenuDismiss(document, {
            isTouchViewport,
            isInside: (target) => {
                const { triggerRef, ownRefs, ownSelector } = latest.current;
                const bySelector = ownSelector ? Array.from(document.querySelectorAll(ownSelector)) : [];
                return isInsideTouchMenu(target, [triggerRef?.current, ...(ownRefs ?? []).map((r) => r.current), ...bySelector]);
            },
            onDismiss: () => latest.current.onDismiss(),
        });
    }, [active]);
}
