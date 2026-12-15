import type { FibLevel } from '@/stores/drawingStore';
import { colors } from './designTokens';
export const DEFAULT_FIB_EXT_LEVELS: FibLevel[] = [
    { value: 0, visible: true, color: '#8B949E', lineWidth: 1 },
    { value: 0.236, visible: true, color: colors.red, lineWidth: 1 },
    { value: 0.382, visible: true, color: '#F0B90B', lineWidth: 1 },
    { value: 0.5, visible: true, color: colors.green, lineWidth: 1 },
    { value: 0.618, visible: true, color: colors.green, lineWidth: 2 },
    { value: 0.786, visible: true, color: colors.indLime, lineWidth: 1 },
    { value: 1, visible: true, color: colors.blue, lineWidth: 2 },
    { value: 1.272, visible: false, color: colors.blue, lineWidth: 1 },
    { value: 1.414, visible: false, color: colors.purple, lineWidth: 1 },
    { value: 1.618, visible: true, color: colors.purple, lineWidth: 2 },
    { value: 2, visible: false, color: '#DB61A2', lineWidth: 1 },
    { value: 2.618, visible: true, color: '#DB61A2', lineWidth: 1 },
    { value: 3.618, visible: true, color: '#8B949E', lineWidth: 1 },
    { value: 4.236, visible: true, color: '#8B949E', lineWidth: 1 },
];
export const FIB_EXT_MIN_SPAN_PX = 40;
export function fibExtensionPrice(a: number, b: number, c: number, r: number, log = false): number {
    if (log && a > 0 && b > 0 && c > 0) {
        return Math.pow(10, Math.log10(c) + (Math.log10(b) - Math.log10(a)) * r);
    }
    return c + (b - a) * r;
}
export function fibExtensionSpan(xA: number, xB: number, xC: number, canvasW: number, extendLeft: boolean, extendRight: boolean): {
    x0: number;
    x1: number;
} {
    const w = Math.max(FIB_EXT_MIN_SPAN_PX, Math.abs(xB - xA));
    return { x0: extendLeft ? 0 : xC, x1: extendRight ? canvasW : xC + w };
}
export function fibExtensionSynthC(a: {
    price: number;
    time: number;
}, b: {
    price: number;
    time: number;
}): {
    price: number;
    time: number;
} {
    return { price: b.price - (b.price - a.price) * 0.382, time: b.time + Math.round((b.time - a.time) / 2) };
}
