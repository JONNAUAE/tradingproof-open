import { tvDrawingFlagOn } from './tvDrawingFlags';
export let DRAWING_TOOLS_V3_BUILD: string | undefined = process.env.NEXT_PUBLIC_DRAWING_TOOLS_V3_ENABLED;
export function drawingToolsV3FlagOn(buildValue: string | undefined, inPreviewList: boolean): boolean {
    return tvDrawingFlagOn(buildValue, inPreviewList);
}
export function drawingToolsV3BuildOn(): boolean {
    return DRAWING_TOOLS_V3_BUILD === 'true';
}
export function _setDrawingToolsV3BuildForTests(v: string | undefined): void {
    DRAWING_TOOLS_V3_BUILD = v;
}
