import { create } from 'zustand';
import { devtools, subscribeWithSelector } from 'zustand/middleware';
import { newWindowId, type SyncFlagColor, type SyncPeer, type SyncRole, } from '@/lib/windowSync';
export interface SyncControllerHandle {
    join(group: SyncFlagColor): void;
    leave(): void;
}
let controller: SyncControllerHandle | null = null;
export function setSyncController(c: SyncControllerHandle | null): void {
    controller = c;
}
export interface SyncState {
    windowId: string;
    activeGroup: SyncFlagColor | null;
    role: SyncRole;
    followTimeframe: boolean;
    peers: SyncPeer[];
    capExceeded: number | null;
    joinGroup: (group: SyncFlagColor) => void;
    leaveGroup: () => void;
    setFollowTimeframe: (v: boolean) => void;
    _setPeers: (peers: SyncPeer[]) => void;
    _setRole: (role: SyncRole) => void;
    _capExpelled: (cap: number) => void;
}
export const useSyncStore = create<SyncState>()(devtools(subscribeWithSelector((set) => ({
    windowId: newWindowId(),
    activeGroup: null,
    role: 'primary' as SyncRole,
    followTimeframe: false,
    peers: [],
    capExceeded: null,
    joinGroup: (group) => {
        set({ activeGroup: group, capExceeded: null });
        controller?.join(group);
    },
    leaveGroup: () => {
        set({ activeGroup: null, role: 'primary', peers: [], capExceeded: null });
        controller?.leave();
    },
    setFollowTimeframe: (followTimeframe) => set({ followTimeframe }),
    _setPeers: (peers) => set({ peers }),
    _setRole: (role) => set({ role }),
    _capExpelled: (capExceeded) => set({ activeGroup: null, role: 'primary', peers: [], capExceeded }),
})), { name: 'TradingProofSyncStore' }));
