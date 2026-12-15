export const TOUCH_MENU_QUERY = '(max-width: 767.98px)';
export const TOUCH_MENU_ATTR = 'data-nx-touch-menu';
export const TOUCH_VEIL_CLASS = 'nx-touch-veil';
export interface TouchMenuDismissOptions {
    isTouchViewport: () => boolean;
    isInside: (target: EventTarget | null) => boolean;
    onDismiss: () => void;
}
interface ListenerTarget {
    addEventListener: (type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions | boolean) => void;
    removeEventListener: (type: string, fn: (e: Event) => void, opts?: EventListenerOptions | boolean) => void;
}
export function attachTouchMenuDismiss(target: ListenerTarget, opts: TouchMenuDismissOptions): () => void {
    let done = false;
    const onPointerDown = (e: Event) => {
        if (done)
            return;
        if (!opts.isTouchViewport())
            return;
        if (opts.isInside(e.target))
            return;
        done = true;
        opts.onDismiss();
    };
    target.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    target.addEventListener('touchstart', onPointerDown, { capture: true, passive: true });
    return () => {
        target.removeEventListener('pointerdown', onPointerDown, { capture: true });
        target.removeEventListener('touchstart', onPointerDown, { capture: true });
    };
}
export function isInsideTouchMenu(target: EventTarget | null, own: ReadonlyArray<Element | null | undefined>): boolean {
    if (!target || typeof (target as Node).nodeType !== 'number')
        return false;
    const node = target as Node;
    for (const el of own)
        if (el && el.contains(node))
            return true;
    const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
    return !!el && typeof el.closest === 'function' && el.closest(`[${TOUCH_MENU_ATTR}]`) !== null;
}
