'use client';
import { useSyncExternalStore } from 'react';
export const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';
export const TOUCH_POINTER_QUERY = '(hover: none), (pointer: coarse)';
function media(query: string): MediaQueryList | null {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
        return null;
    try {
        return window.matchMedia(query);
    }
    catch {
        return null;
    }
}
function subscribeTo(query: string, onChange: () => void): () => void {
    const mql = media(query);
    if (!mql || typeof mql.addEventListener !== 'function')
        return () => { };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
}
const subscribeFine = (onChange: () => void) => subscribeTo(FINE_POINTER_QUERY, onChange);
const subscribeTouch = (onChange: () => void) => subscribeTo(TOUCH_POINTER_QUERY, onChange);
const getFine = (): boolean => media(FINE_POINTER_QUERY)?.matches ?? false;
const getTouch = (): boolean => media(TOUCH_POINTER_QUERY)?.matches ?? false;
const getServerSnapshot = (): boolean => false;
export function useFinePointer(): boolean {
    return useSyncExternalStore(subscribeFine, getFine, getServerSnapshot);
}
export function useTouchPointer(): boolean {
    return useSyncExternalStore(subscribeTouch, getTouch, getServerSnapshot);
}
export default useFinePointer;
