import type { OrderFlowState } from '../orderFlowStore';
export type OrderFlowSet = (partial: Partial<OrderFlowState> | ((state: OrderFlowState) => Partial<OrderFlowState>)) => void;
export type OrderFlowGet = () => OrderFlowState;
export interface OrderFlowSliceDef<S extends object> {
    id: string;
    create: (set: OrderFlowSet, get: OrderFlowGet) => S;
    persistKeys: ReadonlyArray<keyof S & string>;
}
export function defineOrderFlowSlice<S extends object>(def: OrderFlowSliceDef<S>): OrderFlowSliceDef<S> {
    return def;
}
