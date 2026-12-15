export const FUTURES_COMMON_PATHS: ReadonlyArray<readonly string[]> = [
    ['mobile', 'symbolSheet', 'venueFutures'],
    ['drawer', 'venueFutures'],
    ['markets', 'tabs', 'stock'],
    ['markets', 'futuresNames'],
    ['chart', 'symbolGroups', 'commodities'],
    ['chart', 'symbolGroups', 'stocks'],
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
export function withoutFuturesKeys(common: unknown): unknown {
    if (!isObj(common))
        return common;
    let out: Record<string, unknown> = common;
    for (const path of FUTURES_COMMON_PATHS)
        out = withoutPath(out, path);
    return out;
}
export const FUTURES_SCREENER_PATHS: ReadonlyArray<readonly string[]> = [
    ['assetClass', 'commodity'],
    ['assetClass', 'index'],
    ['assetClass', 'stock'],
    ['soon'],
    ['soonHint'],
];
export function withoutFuturesScreenerKeys(screener: unknown): unknown {
    if (!isObj(screener))
        return screener;
    let out: Record<string, unknown> = screener;
    for (const path of FUTURES_SCREENER_PATHS)
        out = withoutPath(out, path);
    return out;
}
export function withFuturesMessagesGate(messages: Record<string, unknown>, on: boolean): Record<string, unknown> {
    if (on || (!('common' in messages) && !('screener' in messages)))
        return messages;
    const out: Record<string, unknown> = { ...messages };
    if ('common' in messages)
        out.common = withoutFuturesKeys(messages.common);
    if ('screener' in messages)
        out.screener = withoutFuturesScreenerKeys(messages.screener);
    return out;
}
