import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { TF_MS, ofCgSpecFor, ofSpecFor, type IndicatorResult, type OHLCV } from '@tp/types';
import { MAX_SOURCE_DEPTH, type CalcParams } from '@tp/indicators';
import { useOrderFlow2Store, selectOrderFlow2On } from '@/stores/orderFlow2Store';
import { getOrderFlowEngine, subscribeOrderFlowEngine } from './engine';
import { of2PlanAllowsSymbol } from './plan';
import { useOf2PlanTier } from './planTier';
import { isOfTapeOnlySymbol, useCgPairsOn } from './cgTape';
import { ensureOrderFlowEngine } from './session/load';
import type { FeedIndicatorNode, OrderflowFeedHandle, OrderflowIndicatorFeed } from './indicatorFeed';
type FeedModule = typeof import('./indicatorFeed');
export type IndicatorCalc = (id: string, candles: OHLCV[], params: CalcParams) => IndicatorResult;
export type OrderflowCalcWrap = (base: IndicatorCalc) => IndicatorCalc;
export const OF_INDICATOR_PREFIX = 'of_';
export const OF_GATE_OPEN_RETRIES = 15;
export const OF_GATE_RETRY_MS = 1000;
const normSymbol = (s: unknown): string => String(s ?? '').trim().toUpperCase();
export function gateTfMs(timeframe: string): number {
    const v = (TF_MS as Readonly<Record<string, number>>)[timeframe];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}
export function wantsOrderflowIndicators(list: ReadonlyArray<FeedIndicatorNode> | null | undefined, symbol: string, anySymbol = false): boolean {
    if (!Array.isArray(list) || list.length === 0)
        return false;
    const sym = normSymbol(symbol);
    const mine = list.filter((n) => n && typeof n.instanceId === 'string' && (anySymbol || !n.symbol || normSymbol(n.symbol) === sym));
    if (!mine.some((n) => typeof n.id === 'string' && n.id.startsWith(OF_INDICATOR_PREFIX)))
        return false;
    const byId = new Map(mine.map((n) => [n.instanceId, n]));
    for (const n of mine) {
        if (!n.visible)
            continue;
        let cur: FeedIndicatorNode | undefined = n;
        for (let d = 0; cur && d <= MAX_SOURCE_DEPTH; d++) {
            if (typeof cur.id === 'string' && cur.id.startsWith(OF_INDICATOR_PREFIX))
                return true;
            const ref: string | undefined = cur.source && typeof cur.source.instanceId === 'string' ? cur.source.instanceId : undefined;
            cur = ref ? byId.get(ref) : undefined;
        }
    }
    return false;
}
export function orderflowGateWanted(on: boolean, symbol: string, tfMs: number, list: ReadonlyArray<FeedIndicatorNode> | null | undefined, anySymbol = false, cgOn = false): boolean {
    const pairOk = ofSpecFor(symbol) !== null || (cgOn && ofCgSpecFor(symbol) !== null);
    return on === true && tfMs > 0 && pairOk && wantsOrderflowIndicators(list, symbol, anySymbol);
}
export interface OrderflowGateOptions {
    door?: 'chart' | 'pane';
    anySymbol?: boolean;
}
const engineReadyNow = (): boolean => getOrderFlowEngine() !== null;
const engineReadyOnServer = (): boolean => false;
export function useOfEngineReady(needed: boolean): boolean {
    const ready = useSyncExternalStore(subscribeOrderFlowEngine, engineReadyNow, engineReadyOnServer);
    useEffect(() => { if (needed && !ready)
        ensureOrderFlowEngine(); }, [needed, ready]);
    return ready;
}
let modPromise: Promise<FeedModule> | null = null;
export function loadOrderflowFeedModule(): Promise<FeedModule> {
    if (!modPromise) {
        modPromise = import('./indicatorFeed').catch((err: unknown) => {
            modPromise = null;
            throw err;
        });
    }
    return modPromise;
}
export function useOrderflowIndicatorCalc(symbol: string, timeframe: string, activeIndicators: ReadonlyArray<FeedIndicatorNode> | null | undefined, range?: {
    from: number | undefined;
    to: number | undefined;
}, opts: OrderflowGateOptions = {}): OrderflowCalcWrap | null {
    const switchOn = useOrderFlow2Store(selectOrderFlow2On);
    const sym = normSymbol(symbol);
    const tier = useOf2PlanTier();
    const cgOn = useCgPairsOn();
    const on = (switchOn && tier !== null && of2PlanAllowsSymbol(tier, sym)) || (cgOn && isOfTapeOnlySymbol(sym));
    const tfMs = gateTfMs(timeframe);
    const door = opts.door === 'pane' ? 'pane' : 'chart';
    const wantedIfEngine = orderflowGateWanted(on, sym, tfMs, activeIndicators, opts.anySymbol === true, cgOn);
    const engineReady = useOfEngineReady(wantedIfEngine);
    const wanted = engineReady && wantedIfEngine;
    const [state, setState] = useState<{
        mod: FeedModule;
        feed: OrderflowIndicatorFeed;
    } | null>(null);
    const handleRef = useRef<OrderflowFeedHandle | null>(null);
    const from = range?.from, to = range?.to;
    const rangeRef = useRef<{
        from: number | undefined;
        to: number | undefined;
    }>({ from, to });
    rangeRef.current = { from, to };
    useEffect(() => {
        if (!wanted) {
            setState(null);
            return;
        }
        let alive = true;
        const box: {
            handle: OrderflowFeedHandle | null;
            retry: ReturnType<typeof setTimeout> | null;
            tries: number;
        } = { handle: null, retry: null, tries: 0 };
        const tryOpen = (mod: FeedModule) => {
            box.retry = null;
            if (!alive)
                return;
            const handle = mod.openOrderflowFeed(sym, tfMs, (feed) => { if (alive)
                setState({ mod, feed }); }, mod.feedDepsFor(door));
            if (handle) {
                box.handle = handle;
                handleRef.current = handle;
                const r = rangeRef.current;
                if (typeof r.from === 'number' && typeof r.to === 'number')
                    handle.ensure(r.from, r.to);
                return;
            }
            box.tries++;
            if (box.tries < OF_GATE_OPEN_RETRIES)
                box.retry = setTimeout(() => tryOpen(mod), OF_GATE_RETRY_MS);
        };
        loadOrderflowFeedModule().then((mod) => { if (alive)
            tryOpen(mod); }, (err: unknown) => { if (alive)
            console.warn('[TradingProof] orderFlow2: no se pudo cargar la alimentación de indicadores', err); });
        return () => {
            alive = false;
            if (box.retry !== null)
                clearTimeout(box.retry);
            box.retry = null;
            if (box.handle) {
                box.handle.close();
                if (handleRef.current === box.handle)
                    handleRef.current = null;
                box.handle = null;
            }
            setState(null);
        };
    }, [wanted, sym, tfMs, door]);
    useEffect(() => {
        if (typeof from === 'number' && typeof to === 'number')
            handleRef.current?.ensure(from, to);
    }, [from, to]);
    return useMemo<OrderflowCalcWrap | null>(() => {
        if (!wanted || !state)
            return null;
        const { mod, feed } = state;
        return (base) => mod.withOrderflowCalc(base, feed);
    }, [wanted, state]);
}
