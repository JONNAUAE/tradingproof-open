import { create } from 'zustand';
import { EMPTY_AGENT_VIEW, optimisticControl, parseAgentCommand, reduceAgentView, type AgentViewState, } from '@/lib/agentMode/protocol';
export type AgentControlAction = 'pause' | 'resume' | 'take_over';
type ControlEmitter = (payload: {
    action: AgentControlAction | 'hello';
    sessionId?: string;
}) => void;
let emitter: ControlEmitter | null = null;
interface AgentModeState {
    on: boolean;
    view: AgentViewState;
    receive: (raw: unknown) => void;
    control: (action: AgentControlAction) => void;
}
export const useAgentModeStore = create<AgentModeState>()((set, get) => ({
    on: false,
    view: EMPTY_AGENT_VIEW,
    receive: (raw) => {
        if (!get().on)
            return;
        const cmd = parseAgentCommand(raw);
        if (!cmd)
            return;
        const prev = get().view;
        const next = reduceAgentView(prev, cmd);
        if (next !== prev)
            set({ view: next });
    },
    control: (action) => {
        const prev = get().view;
        const sessionId = prev.session?.sessionId ?? undefined;
        const next = optimisticControl(prev, action);
        if (next === prev)
            return;
        set({ view: next });
        try {
            emitter?.({ action, ...(sessionId ? { sessionId } : {}) });
        }
        catch { }
    },
}));
export const selectAgentModeOn = (s: AgentModeState): boolean => s.on;
export const selectAgentSessionActive = (s: AgentModeState): boolean => s.on && s.view.session?.active === true;
export function setAgentControlEmitter(fn: ControlEmitter | null): void {
    emitter = fn;
}
export function parseAgentModePreview(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        agentMode?: unknown;
    }).agentMode === true;
}
export function applyAgentModePreview(body: unknown): boolean {
    const on = parseAgentModePreview(body);
    if (useAgentModeStore.getState().on !== on) {
        useAgentModeStore.setState(on ? { on } : { on, view: EMPTY_AGENT_VIEW });
    }
    return on;
}
export function _resetAgentModeForTests(): void {
    emitter = null;
    useAgentModeStore.setState({ on: false, view: EMPTY_AGENT_VIEW });
}
