import { create } from 'zustand';
export interface PaneCommands {
    quickRange: (rangeKey: string) => void;
    autoFit: () => void;
}
const registry = new Map<number, PaneCommands>();
export function registerPaneCommands(paneIndex: number, cmds: PaneCommands): () => void {
    registry.set(paneIndex, cmds);
    return () => {
        if (registry.get(paneIndex) === cmds)
            registry.delete(paneIndex);
        usePaneScaleManualStore.getState().clear(paneIndex);
    };
}
export type PaneCommand = {
    kind: 'quickRange';
    rangeKey: string;
} | {
    kind: 'autoFit';
};
export function runPaneCommand(paneIndex: number, cmd: PaneCommand): boolean {
    const c = registry.get(paneIndex);
    if (!c)
        return false;
    if (cmd.kind === 'quickRange')
        c.quickRange(cmd.rangeKey);
    else
        c.autoFit();
    return true;
}
export function hasPaneCommands(paneIndex: number): boolean {
    return registry.has(paneIndex);
}
interface PaneScaleManualState {
    manual: Readonly<Record<number, boolean>>;
    set: (i: number, manual: boolean) => void;
    clear: (i: number) => void;
}
export const usePaneScaleManualStore = create<PaneScaleManualState>()((set, get) => ({
    manual: {},
    set: (i, manual) => {
        const cur = get().manual;
        if (manual === true) {
            if (cur[i] === true)
                return;
            set({ manual: { ...cur, [i]: true } });
            return;
        }
        if (!(i in cur))
            return;
        const { [i]: _drop, ...rest } = cur;
        set({ manual: rest });
    },
    clear: (i) => {
        if (!(i in get().manual))
            return;
        const { [i]: _drop, ...rest } = get().manual;
        set({ manual: rest });
    },
}));
export const selectPaneScaleManual = (i: number | null) => (s: PaneScaleManualState): boolean => i !== null && s.manual[i] === true;
export function _resetPaneCommandsForTests(): void {
    registry.clear();
    usePaneScaleManualStore.setState({ manual: {} });
}
