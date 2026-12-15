export let TOOL_PRESETS_BUILD: string | undefined = process.env.NEXT_PUBLIC_TOOL_PRESETS_ENABLED;
export function toolPresetsBuildOn(): boolean {
    return TOOL_PRESETS_BUILD === 'true';
}
export function _setToolPresetsBuildForTests(v: string | undefined): void {
    TOOL_PRESETS_BUILD = v;
}
