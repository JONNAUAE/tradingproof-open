import type { LayerCtx } from '@/lib/chartLayers/types';
import type { XrayPaintState } from './paint';
let active: XrayPaintState | null = null;
let bull = '';
let bear = '';
let lensArmed = false;
let lensHold = false;
export function setActiveXrayState(st: XrayPaintState | null): void {
    active = st;
    if (st === null) {
        bull = '';
        bear = '';
    }
}
export function getActiveXrayState(): XrayPaintState | null {
    return active;
}
export function noteXrayCandleColors(b: string, r: string): void {
    bull = b;
    bear = r;
}
export function activeXrayBull(): string { return bull; }
export function activeXrayBear(): string { return bear; }
export function setLensArmed(v: boolean): void { lensArmed = v === true; }
export function setLensHold(v: boolean): void { lensHold = v === true; }
export function lensHoldShowing(): boolean { return lensHold; }
export function lensWanted(lc: LayerCtx): boolean {
    if (lensHold)
        return true;
    if (!lensArmed)
        return false;
    const c = lc.frame.cross;
    return !!c && c.pane === 'main' && c.ci != null;
}
export function _resetXrayShared(): void {
    active = null;
    bull = '';
    bear = '';
    lensArmed = false;
    lensHold = false;
}
