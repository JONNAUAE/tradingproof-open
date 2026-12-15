import type { OHLCV } from '@tp/types';
import { TF_MS } from '@tp/types';
export const CANDLE_BLOCK_SIZE = 500;
export const CANDLE_BLOCK_SETTLE_MS = 10 * 60000;
const BACKEND_MAX_LIMIT = 2000;
export function blockIntervalMs(timeframe: string): number | null {
    if (timeframe === '1M' || timeframe === '1W')
        return null;
    const ms = (TF_MS as Record<string, number>)[timeframe];
    return Number.isFinite(ms) && ms >= 60000 ? ms : null;
}
export interface BlockPlan {
    ivMs: number;
    blocks: number[];
    tailLimit: number;
}
export function planBlocks(timeframe: string, limit: number, nowMs: number): BlockPlan | null {
    const ivMs = blockIntervalMs(timeframe);
    if (ivMs == null || !(limit > 0))
        return null;
    const blockMs = CANDLE_BLOCK_SIZE * ivMs;
    const newest = Math.floor((nowMs - CANDLE_BLOCK_SETTLE_MS) / blockMs) * blockMs;
    if (!(newest > 0))
        return null;
    const tailCount = Math.floor((nowMs - newest) / ivMs) + 1;
    const tailLimit = tailCount + 2;
    if (tailLimit > BACKEND_MAX_LIMIT)
        return null;
    const blocks: number[] = [];
    for (let have = tailCount, b = newest; have < limit; have += CANDLE_BLOCK_SIZE, b -= blockMs)
        blocks.push(b);
    return { ivMs, blocks, tailLimit };
}
export function blockUrl(base: string, symbol: string, timeframe: string, before: number): string {
    return `${base}/api/candles?symbol=${String(symbol).toUpperCase()}&timeframe=${timeframe}&before=${before}&limit=${CANDLE_BLOCK_SIZE}`;
}
export function isCompleteBlock(candles: unknown, before: number, ivMs: number): candles is OHLCV[] {
    if (!Array.isArray(candles) || candles.length !== CANDLE_BLOCK_SIZE)
        return false;
    const start = before - CANDLE_BLOCK_SIZE * ivMs;
    for (let i = 0; i < CANDLE_BLOCK_SIZE; i++)
        if (candles[i]?.time !== start + i * ivMs)
            return false;
    return true;
}
export function joinBlocks(plan: BlockPlan, blocks: ReadonlyArray<OHLCV[]>, tail: readonly OHLCV[]): OHLCV[] | null {
    if (blocks.length !== plan.blocks.length || tail.length === 0)
        return null;
    for (let i = 0; i < blocks.length; i++)
        if (!isCompleteBlock(blocks[i], plan.blocks[i], plan.ivMs))
            return null;
    for (let i = 1; i < tail.length; i++)
        if (!(tail[i].time > tail[i - 1].time))
            return null;
    if (plan.blocks.length === 0)
        return [...tail];
    const newest = plan.blocks[0];
    if (tail[0].time > newest)
        return null;
    const out: OHLCV[] = [];
    for (let i = blocks.length - 1; i >= 0; i--)
        for (const c of blocks[i])
            out.push(c);
    for (const c of tail)
        if (c.time >= newest)
            out.push(c);
    return out;
}
export interface BlocksPage {
    candles: OHLCV[];
    tail: Record<string, unknown>;
    oldest: Record<string, unknown>;
}
export async function fetchPageByBlocks(o: {
    base: string;
    symbol: string;
    timeframe: string;
    limit: number;
    nowMs: number;
    fetchJson: (url: string, omitCredentials: boolean) => Promise<unknown>;
}): Promise<BlocksPage | null> {
    const plan = planBlocks(o.timeframe, o.limit, o.nowMs);
    if (!plan)
        return null;
    try {
        const tailUrl = `${o.base}/api/candles?symbol=${o.symbol}&timeframe=${o.timeframe}&limit=${plan.tailLimit}`;
        const [tailJson, ...blockJsons] = await Promise.all([
            o.fetchJson(tailUrl, false),
            ...plan.blocks.map((b) => o.fetchJson(blockUrl(o.base, o.symbol, o.timeframe, b), true)),
        ]);
        const candlesOf = (j: unknown): OHLCV[] | null => {
            const c = Array.isArray(j) ? j : (j as {
                candles?: unknown;
            } | null)?.candles;
            return Array.isArray(c) ? (c as OHLCV[]) : null;
        };
        const tail = candlesOf(tailJson);
        const blocks = blockJsons.map(candlesOf);
        if (!tail || blocks.some((b) => b === null))
            return null;
        const candles = joinBlocks(plan, blocks as OHLCV[][], tail);
        if (!candles)
            return null;
        const asRecord = (j: unknown): Record<string, unknown> => (j && typeof j === 'object' && !Array.isArray(j) ? (j as Record<string, unknown>) : {});
        return { candles, tail: asRecord(tailJson), oldest: asRecord(blockJsons.length ? blockJsons[blockJsons.length - 1] : tailJson) };
    }
    catch {
        return null;
    }
}
