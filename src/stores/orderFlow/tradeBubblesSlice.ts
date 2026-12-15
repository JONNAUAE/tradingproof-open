import { defineOrderFlowSlice } from './types';
export const BUBBLE_OPACITY_MIN = 0.2;
export const BUBBLE_OPACITY_MAX = 1;
export const BUBBLE_OPACITY_DEFAULT = 0.85;
export type BubbleMinMode = 'auto' | 'usd';
export type BubbleRadiusScale = 'sqrt' | 'log';
export interface TradeBubblesSettings {
    enabled: boolean;
    showBuy: boolean;
    showSell: boolean;
    minMode: BubbleMinMode;
    minUsd: number;
    scale: BubbleRadiusScale;
    showLabels: boolean;
    snapToCandle: boolean;
    opacity: number;
}
export interface TradeBubblesSlice {
    tradeBubbles: TradeBubblesSettings;
    setTradeBubbles: (patch: Partial<TradeBubblesSettings>) => void;
    setTradeBubblesEnabled: (enabled: boolean) => void;
    resetTradeBubbles: () => void;
}
export const TRADE_BUBBLES_DEFAULTS: TradeBubblesSettings = {
    enabled: false,
    showBuy: true,
    showSell: true,
    minMode: 'auto',
    minUsd: 0,
    scale: 'sqrt',
    showLabels: true,
    snapToCandle: false,
    opacity: BUBBLE_OPACITY_DEFAULT,
};
export function sanitizeTradeBubbles(base: TradeBubblesSettings, patch: Partial<TradeBubblesSettings>): TradeBubblesSettings {
    const next: TradeBubblesSettings = { ...base };
    if (patch.enabled !== undefined)
        next.enabled = !!patch.enabled;
    if (patch.showBuy !== undefined)
        next.showBuy = !!patch.showBuy;
    if (patch.showSell !== undefined)
        next.showSell = !!patch.showSell;
    if (patch.minMode !== undefined)
        next.minMode = patch.minMode === 'usd' ? 'usd' : 'auto';
    if (patch.minUsd !== undefined) {
        const v = Number(patch.minUsd);
        next.minUsd = Number.isFinite(v) && v >= 0 ? v : base.minUsd;
    }
    if (patch.scale !== undefined)
        next.scale = patch.scale === 'log' ? 'log' : 'sqrt';
    if (patch.showLabels !== undefined)
        next.showLabels = !!patch.showLabels;
    if (patch.snapToCandle !== undefined)
        next.snapToCandle = !!patch.snapToCandle;
    if (patch.opacity !== undefined) {
        const o = Number(patch.opacity);
        next.opacity = Number.isFinite(o)
            ? Math.min(BUBBLE_OPACITY_MAX, Math.max(BUBBLE_OPACITY_MIN, o))
            : base.opacity;
    }
    return next;
}
export const tradeBubblesSlice = defineOrderFlowSlice<TradeBubblesSlice>({
    id: 'tradeBubbles',
    create: (set, get) => ({
        tradeBubbles: { ...TRADE_BUBBLES_DEFAULTS },
        setTradeBubbles: (patch) => set({ tradeBubbles: sanitizeTradeBubbles(get().tradeBubbles, patch) }),
        setTradeBubblesEnabled: (enabled) => set({ tradeBubbles: sanitizeTradeBubbles(get().tradeBubbles, { enabled }) }),
        resetTradeBubbles: () => set({ tradeBubbles: { ...TRADE_BUBBLES_DEFAULTS } }),
    }),
    persistKeys: ['tradeBubbles'],
});
