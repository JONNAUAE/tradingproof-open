'use client';
import { useEffect } from 'react';
import { ensureDrawingPreviews } from '@/hooks/useTvDrawingFlags';
import { quickOrdersBuildOn, selectOrderPanelV2Preview, selectQuickOrdersPreview, selectSltpInstantPreview, useTradingPreviewStore, } from '@/lib/tradingPreviews';
export function useQuickOrdersOn(): boolean {
    const build = quickOrdersBuildOn();
    const preview = useTradingPreviewStore(selectQuickOrdersPreview);
    const v2Preview = useTradingPreviewStore(selectOrderPanelV2Preview);
    useEffect(() => {
        if (!build)
            ensureDrawingPreviews();
    }, [build]);
    return build || preview || v2Preview;
}
export function useOrderPanelV2On(): boolean {
    const preview = useTradingPreviewStore(selectOrderPanelV2Preview);
    useEffect(() => {
        ensureDrawingPreviews();
    }, []);
    return preview;
}
export function useSltpInstantOn(): boolean {
    const preview = useTradingPreviewStore(selectSltpInstantPreview);
    useEffect(() => {
        ensureDrawingPreviews();
    }, []);
    return preview;
}
