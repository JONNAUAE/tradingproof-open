import { cssVars } from './designTokens';
import type { Tier } from './tierLimits';
import { canJoinGroup, SYNC_FLAG_COLORS, syncWindowCap, type SyncFlagColor, } from './windowSync';
export function liveWindowsForOpen(activeGroup: SyncFlagColor | null, peerCount: number): number {
    return activeGroup ? peerCount + 1 : 1;
}
export function canOpenSyncedWindow(tier: Tier, activeGroup: SyncFlagColor | null, peerCount: number): boolean {
    return canJoinGroup(tier, liveWindowsForOpen(activeGroup, peerCount));
}
export function syncWindowCapFor(tier: Tier): number {
    return syncWindowCap(tier);
}
export function openFlagFor(activeGroup: SyncFlagColor | null): SyncFlagColor {
    return activeGroup ?? SYNC_FLAG_COLORS[0];
}
export function windowsInGroupCount(activeGroup: SyncFlagColor | null, peerCount: number): number {
    return activeGroup ? peerCount + 1 : 0;
}
export function syncFlagLabelKey(flag: SyncFlagColor): string {
    return `sync.flags.${flag}`;
}
export const SYNC_FLAG_CSS: Record<SyncFlagColor, string> = {
    blue: cssVars.blue,
    green: cssVars.green,
    amber: cssVars.amber,
    purple: cssVars.purple,
};
