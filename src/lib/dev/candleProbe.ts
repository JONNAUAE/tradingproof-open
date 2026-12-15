import { CHART_TF_MS, NY_GRID_ANCHORED_TIMEFRAMES, isOnNyGrid, nyGridBucketEnd, tfIntervalMsAt } from '@tp/types';
import { useChartStore } from '@/stores/chartStore';
import { getChartDayGrid } from '@/lib/chartTimezone';
export const PROBE_CANDLES = 50;
const FIELDS = ['open', 'high', 'low', 'close'] as const;
type Bar = {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
};
export interface CandleProbe {
    symbol: string;
    timeframe: string;
    candles: Bar[];
}
export interface ProbeDiff {
    time: number;
    field: 'missing' | (typeof FIELDS)[number];
    a: number | null;
    b: number | null;
}
const NY_ANCHORED: ReadonlySet<string> = new Set(NY_GRID_ANCHORED_TIMEFRAMES);
export function candleEndMs(time: number, timeframe: string, dayGrid: string | null = null): number {
    if (dayGrid === 'ny17' && NY_ANCHORED.has(timeframe) && isOnNyGrid(time, timeframe)) {
        const end = nyGridBucketEnd(time, timeframe);
        if (Number.isFinite(end))
            return end;
    }
    return time + (tfIntervalMsAt(timeframe, time) || (CHART_TF_MS as Record<string, number>)[timeframe] || 60000);
}
export function closedTail(candles: readonly Bar[], timeframe: string, nowMs: number, n = PROBE_CANDLES, dayGrid: string | null = null): Bar[] {
    return candles.filter((c) => candleEndMs(c.time, timeframe, dayGrid) <= nowMs).sort((x, y) => x.time - y.time).slice(-n)
        .map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));
}
export function compareProbes(a: CandleProbe, b: CandleProbe): {
    ok: boolean;
    compared: number;
    diffs: ProbeDiff[];
} {
    if (a.symbol.toLowerCase() !== b.symbol.toLowerCase() || a.timeframe !== b.timeframe)
        throw new Error('otra serie');
    const from = Math.max(a.candles[0]?.time ?? Infinity, b.candles[0]?.time ?? Infinity);
    const to = Math.min(a.candles.at(-1)?.time ?? -Infinity, b.candles.at(-1)?.time ?? -Infinity);
    const inA = new Map(a.candles.map((c) => [c.time, c]));
    const inB = new Map(b.candles.map((c) => [c.time, c]));
    const times = [...new Set([...inA.keys(), ...inB.keys()])].filter((t) => t >= from && t <= to).sort((x, y) => x - y);
    const diffs: ProbeDiff[] = [];
    for (const t of times) {
        const ca = inA.get(t), cb = inB.get(t);
        if (!ca || !cb) {
            diffs.push({ time: t, field: 'missing', a: ca ? t : null, b: cb ? t : null });
            continue;
        }
        for (const f of FIELDS)
            if (ca[f] !== cb[f])
                diffs.push({ time: t, field: f, a: ca[f], b: cb[f] });
    }
    return { ok: times.length > 0 && diffs.length === 0, compared: times.length, diffs };
}
function takeProbe(nowMs = Date.now()): CandleProbe {
    const { symbol, timeframe, candles } = useChartStore.getState();
    return { symbol, timeframe, candles: closedTail(candles as Bar[], timeframe, nowMs, PROBE_CANDLES, getChartDayGrid()) };
}
export function installCandleProbe(): void {
    if (process.env.NODE_ENV === 'production' || typeof window === 'undefined')
        return;
    (window as unknown as Record<string, unknown>).__tpCandleProbe = {
        take: () => JSON.stringify(takeProbe()),
        compare: (other: string | CandleProbe) => compareProbes(takeProbe(), typeof other === 'string' ? JSON.parse(other) : other),
    };
}
