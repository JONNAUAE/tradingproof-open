'use client';
import { useSyncExternalStore } from 'react';
import { frame0212Enabled } from './frame0212';
export const LOW_SCREEN_MAX_H = 500;
export const LOW_SCREEN_QUERY = `(min-width: 768px) and (max-height: ${LOW_SCREEN_MAX_H}px)`;
export function isLowScreen(width: number, height: number): boolean {
    return width >= 768 && height <= LOW_SCREEN_MAX_H;
}
function media(): MediaQueryList | null {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
        return null;
    try {
        return window.matchMedia(LOW_SCREEN_QUERY);
    }
    catch {
        return null;
    }
}
function subscribeMedia(cb: () => void): () => void {
    const mql = media();
    if (!mql)
        return () => { };
    mql.addEventListener('change', cb);
    return () => mql.removeEventListener('change', cb);
}
const getMedia = (): boolean => media()?.matches ?? false;
const getServer = (): boolean => false;
export function useLowScreen(): boolean {
    const low = useSyncExternalStore(subscribeMedia, getMedia, getServer);
    return frame0212Enabled() && low;
}
export function lowScreenNow(): boolean {
    return frame0212Enabled() && getMedia();
}
let legendFolded = true;
const listeners = new Set<() => void>();
export function lowLegendFolded(): boolean { return legendFolded; }
export function setLowLegendFolded(v: boolean): void {
    if (legendFolded === v)
        return;
    legendFolded = v;
    for (const cb of Array.from(listeners))
        cb();
}
export function subscribeLowLegend(cb: () => void): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
}
const getFolded = () => legendFolded;
export function useLowLegendFolded(): boolean {
    const low = useLowScreen();
    const folded = useSyncExternalStore(subscribeLowLegend, getFolded, getFolded);
    return low && folded;
}
