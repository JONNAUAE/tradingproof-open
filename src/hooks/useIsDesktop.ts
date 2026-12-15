'use client';
import { useSyncExternalStore } from 'react';
export const DESKTOP_QUERY = '(min-width: 768px)';
function media(): MediaQueryList | null {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
        return null;
    try {
        return window.matchMedia(DESKTOP_QUERY);
    }
    catch {
        return null;
    }
}
function subscribe(onChange: () => void): () => void {
    const mql = media();
    if (!mql)
        return () => { };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
}
const getSnapshot = (): boolean => media()?.matches ?? false;
const getServerSnapshot = (): boolean => false;
export function useIsDesktop(): boolean {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
export default useIsDesktop;
