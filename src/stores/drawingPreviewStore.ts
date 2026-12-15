'use client';
import { create } from 'zustand';
import { parseDrawingPreview } from '@/lib/tvDrawingFlags';
import { parseChartTabsSync } from '@/lib/chartTabsSync';
import { parseSettingsSync } from '@/lib/settingsSync';
import { parsePositionPriceShift } from '@/lib/positionPriceShift';
import { applyTradingPreviews, noteTradingPreviewsLoading, useTradingPreviewStore } from '@/lib/tradingPreviews';
import { _resetCgPairsPreviewForTests, applyCgPairsPreview } from '@/lib/cgPairsPreview';
import { applyGammaPreview } from '@/lib/gamma/gammaStore';
import { _resetWatchlistSheetV2ForTests, applyWatchlistSheetV2Preview } from '@/lib/watchlistSheetV2';
import { applyAgentModePreview } from '@/stores/agentModeStore';
export const DRAWING_PREVIEWS_PATH = '/api/me/previews';
export type PreviewStatus = 'idle' | 'loading' | 'ready' | 'off';
export interface PreviewDeps {
    getToken: () => Promise<string | null>;
    fetchImpl?: typeof fetch;
    baseUrl?: string;
}
interface DrawingPreviewState {
    previewDrawing: boolean;
    previewChartTabsSync: boolean;
    previewPendingShow: boolean;
    previewSettingsSync: boolean;
    previewPositionPriceShift: boolean;
    previewMt5LiveClosePnl: boolean;
    previewCgPairs: boolean;
    previewStatus: PreviewStatus;
    loadPreviews: (deps: PreviewDeps) => Promise<void>;
}
let inflight: Promise<void> | null = null;
export const useDrawingPreviewStore = create<DrawingPreviewState>()((set, get) => ({
    previewDrawing: false,
    previewChartTabsSync: false,
    previewPendingShow: false,
    previewSettingsSync: false,
    previewPositionPriceShift: false,
    previewMt5LiveClosePnl: false,
    previewCgPairs: false,
    previewStatus: 'idle',
    loadPreviews: (deps) => {
        if (inflight)
            return inflight;
        if (get().previewStatus === 'ready')
            return Promise.resolve();
        set({ previewStatus: 'loading' });
        noteTradingPreviewsLoading();
        const tradingOff = () => {
            if (useTradingPreviewStore.getState().status !== 'ready')
                applyTradingPreviews(null);
            applyWatchlistSheetV2Preview(null);
            applyAgentModePreview(null);
        };
        inflight = (async () => {
            try {
                const token = await deps.getToken();
                if (!token) {
                    set({ previewDrawing: false, previewStatus: 'off' });
                    tradingOff();
                    return;
                }
                const f = deps.fetchImpl ?? fetch;
                const res = await f(`${deps.baseUrl ?? ''}${DRAWING_PREVIEWS_PATH}`, {
                    headers: { Authorization: `Bearer ${token}` },
                    cache: 'no-store',
                });
                if (!res.ok) {
                    set({ previewDrawing: false, previewStatus: 'off' });
                    tradingOff();
                    return;
                }
                const body: unknown = await res.json().catch(() => null);
                const cgPairs = applyCgPairsPreview(body);
                set({ previewDrawing: parseDrawingPreview(body), previewChartTabsSync: parseChartTabsSync(body), previewPendingShow: parsePendingShow(body), previewSettingsSync: parseSettingsSync(body), previewPositionPriceShift: parsePositionPriceShift(body), previewMt5LiveClosePnl: parseMt5LiveClosePnl(body), previewCgPairs: cgPairs, previewStatus: 'ready' });
                applyTradingPreviews(body);
                applyWatchlistSheetV2Preview(body);
                applyGammaPreview(body);
                applyAgentModePreview(body);
            }
            catch {
                set({ previewDrawing: false, previewStatus: 'off' });
                tradingOff();
            }
            finally {
                inflight = null;
            }
        })();
        return inflight;
    },
}));
export const selectPreviewDrawing = (s: DrawingPreviewState): boolean => s.previewDrawing;
export const selectPreviewChartTabsSync = (s: DrawingPreviewState): boolean => s.previewChartTabsSync;
export const selectPreviewPendingShow = (s: DrawingPreviewState): boolean => s.previewPendingShow;
export const selectPreviewSettingsSync = (s: DrawingPreviewState): boolean => s.previewSettingsSync;
export const selectPreviewPositionPriceShift = (s: DrawingPreviewState): boolean => s.previewPositionPriceShift;
export const selectPreviewCgPairs = (s: DrawingPreviewState): boolean => s.previewCgPairs;
export function parsePendingShow(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        pendingShow?: unknown;
    }).pendingShow === true;
}
export function parseMt5LiveClosePnl(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        mt5LiveClosePnl?: unknown;
    }).mt5LiveClosePnl === true;
}
export function _resetDrawingPreviewForTests(): void {
    inflight = null;
    _resetCgPairsPreviewForTests();
    _resetWatchlistSheetV2ForTests();
    useDrawingPreviewStore.setState({ previewDrawing: false, previewChartTabsSync: false, previewPendingShow: false, previewSettingsSync: false, previewPositionPriceShift: false, previewMt5LiveClosePnl: false, previewCgPairs: false, previewStatus: 'idle' });
}
