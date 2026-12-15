export const SYNC_WINDOW_NAME_PREFIX = 'tpopen_sync_';
export const SYNC_ROLE_PARAM = 'syncRole';
export const SYNC_ROLE_SECONDARY = 'secondary';
export function computeIsSecondary(windowName: string | null | undefined, search: string | null | undefined): boolean {
    if (windowName && windowName.startsWith(SYNC_WINDOW_NAME_PREFIX))
        return true;
    if (search) {
        try {
            const params = new URLSearchParams(search);
            if (params.get(SYNC_ROLE_PARAM) === SYNC_ROLE_SECONDARY)
                return true;
        }
        catch {
        }
    }
    return false;
}
export function isSecondarySyncWindow(): boolean {
    if (typeof window === 'undefined')
        return false;
    return computeIsSecondary(window.name, window.location?.search);
}
