import { useSyncExternalStore } from 'react';
import { of2TierOf, type Of2Tier } from './plan';
let current: Of2Tier | null = null;
const listeners = new Set<() => void>();
export function getOf2PlanTier(): Of2Tier | null {
    return current;
}
export function setOf2PlanTier(tier: unknown): void {
    const next = tier === null ? null : of2TierOf(tier);
    if (next === current)
        return;
    current = next;
    for (const l of Array.from(listeners))
        l();
}
export function subscribeOf2PlanTier(cb: () => void): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
}
export function useOf2PlanTier(): Of2Tier | null {
    return useSyncExternalStore(subscribeOf2PlanTier, getOf2PlanTier, () => null);
}
export function __resetOf2PlanTierForTests(): void {
    current = null;
    listeners.clear();
}
