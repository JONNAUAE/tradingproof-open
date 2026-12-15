export function tvDrawingFlagOn(buildValue: string | undefined, inPreviewList: boolean): boolean {
    return buildValue === 'true' || inPreviewList === true;
}
export function parseDrawingPreview(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        drawing?: unknown;
    }).drawing === true;
}
export let DRAWING_TV_BAR_BUILD: string | undefined = process.env.NEXT_PUBLIC_DRAWING_TV_BAR_ENABLED;
export let DRAWING_TV_RAIL_BUILD: string | undefined = process.env.NEXT_PUBLIC_DRAWING_TV_RAIL_ENABLED;
export function _setTvDrawingFlagsForTests(f: {
    bar?: string | undefined;
    rail?: string | undefined;
}): void {
    if ('bar' in f)
        DRAWING_TV_BAR_BUILD = f.bar;
    if ('rail' in f)
        DRAWING_TV_RAIL_BUILD = f.rail;
}
