import type { Tier } from '@/lib/tierLimits';
const enabled = (v: string | undefined): boolean => v === 'true' || v === '1' || v === 'on';
const COMPILED = enabled(process.env.NEXT_PUBLIC_TIER_GIFT_ENABLED);
export let TIER_GIFT_UI_ENABLED = COMPILED;
export function _setTierGiftUiForTests(on: boolean | null): void {
    TIER_GIFT_UI_ENABLED = on === null ? COMPILED : on;
}
const RANK: Readonly<Record<Tier, number>> = Object.freeze({ free: 0, pro: 1, quant: 2 });
export interface ActiveTierGift {
    tier: 'pro' | 'quant';
    expiresAt: string;
}
export function activeGiftFromMetadata(publicMetadata: unknown, nowMs: number): ActiveTierGift | null {
    if (typeof publicMetadata !== 'object' || publicMetadata === null)
        return null;
    const m = publicMetadata as Record<string, unknown>;
    const tier = m.giftTier;
    const expiresAt = m.giftExpiresAt;
    if (tier !== 'pro' && tier !== 'quant')
        return null;
    if (typeof expiresAt !== 'string')
        return null;
    const exp = Date.parse(expiresAt);
    if (!Number.isFinite(exp) || exp <= nowMs)
        return null;
    return { tier, expiresAt };
}
export function effectiveTierFor(paid: Tier, publicMetadata: unknown, nowMs: number, on: boolean = TIER_GIFT_UI_ENABLED): Tier {
    if (!on)
        return paid;
    const gift = activeGiftFromMetadata(publicMetadata, nowMs);
    return gift && RANK[gift.tier] > RANK[paid] ? gift.tier : paid;
}
