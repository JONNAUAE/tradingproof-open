import { useSyncExternalStore } from 'react';
export const RIGHT_STRIP_COL_W_DESKTOP = 192;
export const RIGHT_STRIP_COL_W_MOBILE = 96;
export const RIGHT_STRIP_MAX_COLS_DESKTOP = 3;
export const RIGHT_STRIP_MAX_COLS_MOBILE = 1;
export const RIGHT_STRIP_MOBILE_BELOW = 768;
export const RIGHT_STRIP_COARSE_BELOW = 1024;
export function isMobileStripViewport(W: number): boolean {
    const w = typeof window !== 'undefined' ? window : undefined;
    const vw = w && typeof w.innerWidth === 'number' && w.innerWidth > 0 ? w.innerWidth : undefined;
    if (vw === undefined)
        return W < RIGHT_STRIP_MOBILE_BELOW;
    if (vw < RIGHT_STRIP_MOBILE_BELOW)
        return true;
    if (vw < RIGHT_STRIP_COARSE_BELOW && typeof w!.matchMedia === 'function') {
        try {
            return w!.matchMedia('(pointer: coarse)').matches;
        }
        catch {
            return false;
        }
    }
    return false;
}
export const RIGHT_STRIP_MAX_FRACTION = 0.4;
export const RIGHT_STRIP_MIN_COL_W = 48;
export interface RightStripGeometry {
    readonly w: number;
    readonly cols: number;
    readonly colW: number;
}
export const NO_RIGHT_STRIP: RightStripGeometry = Object.freeze({ w: 0, cols: 0, colW: 0 });
export function rightStripGeometry(cols: number, W: number, PRICE_W: number, RIGHT_PAD: number): RightStripGeometry {
    if (!(cols > 0) || !(W > 0))
        return NO_RIGHT_STRIP;
    const mobile = isMobileStripViewport(W);
    const colW0 = mobile ? RIGHT_STRIP_COL_W_MOBILE : RIGHT_STRIP_COL_W_DESKTOP;
    const maxCols = mobile ? RIGHT_STRIP_MAX_COLS_MOBILE : RIGHT_STRIP_MAX_COLS_DESKTOP;
    const n = Math.min(Math.floor(cols), maxCols);
    const area = W - PRICE_W - RIGHT_PAD;
    if (!(area > 0))
        return NO_RIGHT_STRIP;
    const cap = Math.floor(RIGHT_STRIP_MAX_FRACTION * area);
    const s = Math.min(n * colW0, cap);
    const colW = Math.floor(s / n);
    if (colW < RIGHT_STRIP_MIN_COL_W)
        return NO_RIGHT_STRIP;
    return { w: colW * n, cols: n, colW };
}
export function rightStripColumnFor(order: number, geo: RightStripGeometry): number {
    if (geo.cols <= 0)
        return -1;
    return order < geo.cols ? order : geo.cols - 1;
}
type Listener = () => void;
const listeners = new Set<Listener>();
let reserveCols = 0;
export function setRightReserveCols(n: number): void {
    const v = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    if (v === reserveCols)
        return;
    reserveCols = v;
    for (const cb of Array.from(listeners)) {
        try {
            cb();
        }
        catch { }
    }
}
export function getRightReserveCols(): number {
    return reserveCols;
}
export function onRightReserveChange(cb: Listener): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
}
const getServerCols = (): number => 0;
export function useRightReserveCols(): number {
    return useSyncExternalStore(onRightReserveChange, getRightReserveCols, getServerCols);
}
export function _resetRightReserve(): void {
    reserveCols = 0;
    listeners.clear();
}
