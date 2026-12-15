'use client';
import { useEffect } from 'react';
import { ensureDrawingPreviews } from '@/hooks/useTvDrawingFlags';
import { DRAWING_TOOLS_V3_BUILD, drawingToolsV3BuildOn, drawingToolsV3FlagOn } from '@/lib/drawingToolsV3Flags';
import { selectPreviewDrawing, useDrawingPreviewStore } from '@/stores/drawingPreviewStore';
export { drawingToolsV3OnNow } from '@/lib/drawingToolsV3Now';
export function useDrawingToolsV3(): boolean {
    const preview = useDrawingPreviewStore(selectPreviewDrawing);
    const build = drawingToolsV3BuildOn();
    useEffect(() => {
        if (!build)
            ensureDrawingPreviews();
    }, [build]);
    return drawingToolsV3FlagOn(DRAWING_TOOLS_V3_BUILD, preview);
}
