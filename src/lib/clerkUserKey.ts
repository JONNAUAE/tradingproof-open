import { TIER_GIFT_UI_ENABLED, effectiveTierFor } from './tierGift';
export function clerkUserKey(user: unknown, nowMs?: number): string | null {
    const u = user as {
        id?: unknown;
        publicMetadata?: {
            tier?: unknown;
        } | null;
    } | null | undefined;
    if (!u || typeof u.id !== 'string' || u.id.length === 0)
        return null;
    const tier = typeof u.publicMetadata?.tier === 'string' ? u.publicMetadata.tier : '';
    if (!TIER_GIFT_UI_ENABLED)
        return `${u.id}|${tier}`;
    const paid = tier === 'pro' || tier === 'quant' ? tier : 'free';
    return `${u.id}|${tier}|${effectiveTierFor(paid, u.publicMetadata, nowMs ?? Date.now(), true)}`;
}
