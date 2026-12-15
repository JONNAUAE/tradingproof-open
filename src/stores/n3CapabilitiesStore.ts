import { create } from 'zustand';
import type { N3Capabilities } from '@tp/types';
import { fetchN3Capabilities, liveBarSymbol, liveBarTf, type N3BooleanCapability, type N3ClientDeps, type N3FailureReason, type N3NumericCap, } from '@/lib/n3Client';
export type N3CapabilitiesStatus = 'idle' | 'loading' | 'ready' | 'off';
export interface N3CapabilitiesState {
    caps: N3Capabilities | null;
    live: boolean;
    status: N3CapabilitiesStatus;
    reason: N3FailureReason | null;
    load: (deps: N3ClientDeps) => Promise<void>;
}
let inflight: Promise<void> | null = null;
export const useN3CapabilitiesStore = create<N3CapabilitiesState>()((set) => ({
    caps: null,
    live: false,
    status: 'idle',
    reason: null,
    load: (deps) => {
        if (inflight)
            return inflight;
        set({ status: 'loading' });
        inflight = (async () => {
            try {
                const res = await fetchN3Capabilities(deps);
                if (res.ok) {
                    set({ caps: res.data, live: true, status: 'ready', reason: null });
                }
                else {
                    set({ live: false, status: 'off', reason: res.reason });
                }
            }
            catch {
                set({ live: false, status: 'off', reason: 'network' });
            }
            finally {
                inflight = null;
            }
        })();
        return inflight;
    },
}));
type Sel<T> = (s: N3CapabilitiesState) => T;
const boolSelectors = new Map<N3BooleanCapability, Sel<boolean>>();
const capSelectors = new Map<N3NumericCap, Sel<number | null>>();
export const selectN3Live: Sel<boolean> = (s) => s.live && s.caps !== null;
export function selectN3Capability(key: N3BooleanCapability): Sel<boolean> {
    let sel = boolSelectors.get(key);
    if (!sel) {
        sel = (s) => (s.live && s.caps !== null ? s.caps[key] === true : false);
        boolSelectors.set(key, sel);
    }
    return sel;
}
export function selectN3Cap(key: N3NumericCap): Sel<number | null> {
    let sel = capSelectors.get(key);
    if (!sel) {
        sel = (s) => (s.live && s.caps !== null ? s.caps.caps[key] : 0);
        capSelectors.set(key, sel);
    }
    return sel;
}
export const selectN3Tier: Sel<N3Capabilities['tier'] | null> = (s) => s.live && s.caps !== null ? s.caps.tier : null;
export function liveBarMarketAllowed(symbol: unknown, timeframe: unknown): boolean {
    const s = useN3CapabilitiesStore.getState();
    if (!s.live || s.caps === null || s.caps.liveBar !== true)
        return false;
    const m = s.caps.liveBarMarkets;
    if (!m)
        return false;
    return m.symbols.includes(liveBarSymbol(symbol)) && m.timeframes.includes(liveBarTf(timeframe));
}
export const useN3Live = (): boolean => useN3CapabilitiesStore(selectN3Live);
export const useN3Capability = (key: N3BooleanCapability): boolean => useN3CapabilitiesStore(selectN3Capability(key));
export const useN3Cap = (key: N3NumericCap): number | null => useN3CapabilitiesStore(selectN3Cap(key));
export function _resetN3CapabilitiesForTests(): void {
    inflight = null;
    useN3CapabilitiesStore.setState({ caps: null, live: false, status: 'idle', reason: null });
}
