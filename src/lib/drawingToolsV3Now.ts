import { DRAWING_TOOLS_V3_BUILD, drawingToolsV3FlagOn } from './drawingToolsV3Flags';
import { selectPreviewDrawing, useDrawingPreviewStore } from '@/stores/drawingPreviewStore';
export function drawingToolsV3OnNow(): boolean {
    let preview = false;
    try {
        preview = selectPreviewDrawing(useDrawingPreviewStore.getState());
    }
    catch {
        preview = false;
    }
    return drawingToolsV3FlagOn(DRAWING_TOOLS_V3_BUILD, preview);
}
