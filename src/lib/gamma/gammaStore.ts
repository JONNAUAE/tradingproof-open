import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
export type GammaUnderlying = 'SOL' | 'BTC';
interface GammaPreviewState {
    on: boolean;
}
export const useGammaPreviewStore = create<GammaPreviewState>()(() => ({ on: false }));
export const selectGammaPreviewOn = (s: GammaPreviewState): boolean => s.on;
export function parseGammaPreview(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        gamma?: unknown;
    }).gamma === true;
}
export function applyGammaPreview(body: unknown): boolean {
    const on = parseGammaPreview(body);
    if (useGammaPreviewStore.getState().on !== on)
        useGammaPreviewStore.setState({ on });
    return on;
}
interface GammaLayerState {
    on: boolean;
    setOn: (on: boolean) => void;
}
export const GAMMA_LAYER_STORAGE_KEY = 'tradingproof_gamma_layer';
const NO_STORAGE = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
export const useGammaLayerStore = create<GammaLayerState>()(persist((set) => ({ on: false, setOn: (on) => set({ on: on === true }) }), {
    name: GAMMA_LAYER_STORAGE_KEY,
    storage: createJSONStorage(() => (typeof window !== 'undefined' && window.localStorage ? window.localStorage : NO_STORAGE)),
    partialize: (s) => ({ on: s.on }),
}));
export const selectGammaLayerOn = (s: GammaLayerState): boolean => s.on;
export function gammaUnderlyingForSymbol(symbol: unknown): GammaUnderlying | null {
    if (typeof symbol !== 'string')
        return null;
    const s = symbol.trim().toUpperCase();
    if (s === 'SOLUSDCCG' || s === 'SOLUSDT')
        return 'SOL';
    if (s === 'CBBTCUSDCCG' || s === 'BTCUSDT')
        return 'BTC';
    return null;
}
export function _resetGammaStoresForTests(): void {
    useGammaPreviewStore.setState({ on: false });
    useGammaLayerStore.setState({ on: false });
}
