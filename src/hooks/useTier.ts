import { TIER_LIMITS, type Tier, type TierFeatures } from '@/lib/tierLimits';
import type { UpgradeFeature } from './useUpgradeModal';
export type { Tier } from '@/lib/tierLimits';
export interface UseTierReturn {
    tier: Tier;
    isFree: boolean;
    isPro: boolean;
    isQuant: boolean;
    limits: TierFeatures;
    openUpgrade: (feature?: UpgradeFeature) => void;
    canAccessMTF: boolean;
    canAccessOptimizer: boolean;
    canAccessCustomScripting: boolean;
    isLoaded: boolean;
    isSignedIn: boolean;
    hasMinTier: (min: Tier) => boolean;
}
const OPEN_LIMITS: TierFeatures = Object.freeze({
    ...TIER_LIMITS.quant,
    optimizer: false,
    custom_scripting: false,
});
const OPEN_TIER: UseTierReturn = Object.freeze({
    tier: 'quant' as Tier,
    isFree: false,
    isPro: false,
    isQuant: true,
    limits: OPEN_LIMITS,
    openUpgrade: () => { },
    canAccessMTF: true,
    canAccessOptimizer: false,
    canAccessCustomScripting: false,
    isLoaded: true,
    isSignedIn: false,
    hasMinTier: () => true,
});
export function canAccessCustomScriptingFor(_limits: Pick<TierFeatures, 'custom_scripting'>, _openTiers: boolean): boolean {
    return false;
}
export function useTier(): UseTierReturn {
    return OPEN_TIER;
}
