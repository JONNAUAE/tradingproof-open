import { create } from 'zustand';
import { createJSONStorage, devtools, persist, subscribeWithSelector } from 'zustand/middleware';
import type { OrderFlowSliceDef, OrderFlowSet, OrderFlowGet } from './orderFlow/types';
import { sectionSlice, type SectionSlice } from './orderFlow/sectionSlice';
import { footprintStyleSlice, type FootprintStyleSlice } from './orderFlow/footprintStyleSlice';
import { liquidationsSlice, type LiquidationsSlice } from './orderFlow/liquidationsSlice';
import { tradeBubblesSlice, type TradeBubblesSlice } from './orderFlow/tradeBubblesSlice';
import { sweepsSlice, type SweepsSlice } from './orderFlow/sweepsSlice';
import { stopRunSlice, type StopRunSlice } from './orderFlow/stopRunSlice';
import { clusterMagnifierSlice, type ClusterMagnifierSlice } from './orderFlow/clusterMagnifierSlice';
export const ORDER_FLOW_STORE_KEY = 'tp_orderflow_store';
export const ORDER_FLOW_STORE_VERSION = 1;
export type OrderFlowState = SectionSlice & FootprintStyleSlice & LiquidationsSlice & TradeBubblesSlice & SweepsSlice & StopRunSlice & ClusterMagnifierSlice;
export const ORDER_FLOW_SLICES: ReadonlyArray<OrderFlowSliceDef<any>> = [
    sectionSlice,
    footprintStyleSlice,
    liquidationsSlice,
    tradeBubblesSlice,
    sweepsSlice,
    stopRunSlice,
    clusterMagnifierSlice,
];
export function composeOrderFlowSlices(set: OrderFlowSet, get: OrderFlowGet): OrderFlowState {
    const out: Record<string, unknown> = {};
    for (const slice of ORDER_FLOW_SLICES)
        Object.assign(out, slice.create(set, get));
    return out as unknown as OrderFlowState;
}
export function partializeOrderFlow(state: OrderFlowState): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    const s = state as unknown as Record<string, unknown>;
    for (const slice of ORDER_FLOW_SLICES) {
        for (const key of slice.persistKeys as ReadonlyArray<string>) {
            if (key in s)
                out[key] = s[key];
        }
    }
    return out;
}
export const useOrderFlowStore = create<OrderFlowState>()(devtools(subscribeWithSelector(persist((set, get) => composeOrderFlowSlices(set as OrderFlowSet, get as OrderFlowGet), {
    name: ORDER_FLOW_STORE_KEY,
    version: ORDER_FLOW_STORE_VERSION,
    storage: createJSONStorage(() => localStorage),
    partialize: (state) => partializeOrderFlow(state) as unknown as OrderFlowState,
    onRehydrateStorage: () => (_state, error) => {
        if (error)
            console.warn('[TradingProof] order-flow store rehydration failed:', error);
    },
})), { name: 'TpOrderFlowStore' }));
