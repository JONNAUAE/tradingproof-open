'use client';
import { useEffect } from 'react';
import { getClerkToken } from '@/lib/layoutsClient';
import { BACKEND_URL } from '@/lib/api';
import { DRAWING_TV_BAR_BUILD, DRAWING_TV_RAIL_BUILD, tvDrawingFlagOn } from '@/lib/tvDrawingFlags';
import { selectPreviewDrawing, useDrawingPreviewStore } from '@/stores/drawingPreviewStore';
const TOKEN_RETRY_MS = [1500, 4000, 10000] as const;
let started = false;
export function ensureDrawingPreviews(): void {
    if (started || typeof window === 'undefined')
        return;
    started = true;
    let attempt = 0;
    const run = async (): Promise<void> => {
        const token = await getClerkToken(null);
        if (!token) {
            if (attempt < TOKEN_RETRY_MS.length) {
                const h = setTimeout(() => { void run(); }, TOKEN_RETRY_MS[attempt++]);
                (h as unknown as {
                    unref?: () => void;
                } | undefined)?.unref?.();
            }
            else {
                useDrawingPreviewStore.setState({ previewDrawing: false, previewStatus: 'off' });
            }
            return;
        }
        await useDrawingPreviewStore.getState().loadPreviews({ getToken: async () => token, baseUrl: BACKEND_URL });
    };
    void run();
}
export function useTvDrawingBar(): boolean {
    const preview = useDrawingPreviewStore(selectPreviewDrawing);
    const build = DRAWING_TV_BAR_BUILD === 'true';
    useEffect(() => {
        if (!build)
            ensureDrawingPreviews();
    }, [build]);
    return tvDrawingFlagOn(DRAWING_TV_BAR_BUILD, preview);
}
export function useTvDrawingRail(): boolean {
    const preview = useDrawingPreviewStore(selectPreviewDrawing);
    const build = DRAWING_TV_RAIL_BUILD === 'true';
    useEffect(() => {
        if (!build)
            ensureDrawingPreviews();
    }, [build]);
    return tvDrawingFlagOn(DRAWING_TV_RAIL_BUILD, preview);
}
export function _resetDrawingPreviewsBootstrapForTests(): void {
    started = false;
}
