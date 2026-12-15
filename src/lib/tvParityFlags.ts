export function tvParityFlagOn(v: string | undefined): boolean {
    return v === 'true';
}
export let OBJECT_ALERTS_ENABLED = tvParityFlagOn(process.env.NEXT_PUBLIC_OBJECT_ALERTS_ENABLED);
export let FIB_EXTENSION_ENABLED = tvParityFlagOn(process.env.NEXT_PUBLIC_FIB_EXTENSION_ENABLED);
export function _setTvParityFlagsForTests(f: {
    objectAlerts?: boolean;
    fibExtension?: boolean;
}): void {
    if (f.objectAlerts !== undefined)
        OBJECT_ALERTS_ENABLED = f.objectAlerts;
    if (f.fibExtension !== undefined)
        FIB_EXTENSION_ENABLED = f.fibExtension;
}
