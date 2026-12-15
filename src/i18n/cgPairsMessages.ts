export function cgPairsMessagesSwitchOn(env: {
    CG_PAIRS_ENABLED?: string | undefined;
}): boolean {
    return env.CG_PAIRS_ENABLED === 'true';
}
export const CG_PAIRS_COMMON_PATHS: ReadonlyArray<readonly string[]> = [
    ['mobile', 'symbolSheet', 'venueCoinGecko'],
    ['drawer', 'venueCoinGecko'],
    ['markets', 'attributionCoinGecko'],
    ['markets', 'attributionPhoenix'],
    ['markets', 'attributionGamma'],
];
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function withoutPath(obj: Record<string, unknown>, path: readonly string[]): Record<string, unknown> {
    const [head, ...rest] = path;
    if (head === undefined || !(head in obj))
        return obj;
    const out: Record<string, unknown> = { ...obj };
    if (rest.length === 0) {
        delete out[head];
        return out;
    }
    const child = obj[head];
    if (!isObj(child))
        return obj;
    out[head] = withoutPath(child, rest);
    return out;
}
export function withoutCgPairsKeys(common: unknown): unknown {
    if (!isObj(common))
        return common;
    let out: Record<string, unknown> = common;
    for (const path of CG_PAIRS_COMMON_PATHS)
        out = withoutPath(out, path);
    return out;
}
export function withCgPairsMessagesGate(messages: Record<string, unknown>, on: boolean): Record<string, unknown> {
    if (on || !('common' in messages))
        return messages;
    return { ...messages, common: withoutCgPairsKeys(messages.common) };
}
