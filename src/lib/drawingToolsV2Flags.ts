export function drawingToolsV2FlagOn(v: string | undefined): boolean {
    return v === 'true';
}
const COMPILED = drawingToolsV2FlagOn(process.env.NEXT_PUBLIC_DRAWING_TOOLS_V2_ENABLED);
export let DRAWING_TOOLS_V2_ENABLED = COMPILED;
export const _compiledDrawingToolsV2Flag: boolean = COMPILED;
export function _setDrawingToolsV2FlagForTests(on: boolean | null): void {
    DRAWING_TOOLS_V2_ENABLED = on ?? COMPILED;
}
