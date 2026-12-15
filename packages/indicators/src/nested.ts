import type { IndicatorResult, OHLCV } from '@tp/types';
import { calculateIndicator, type CalcParams } from './engine';
import { INDICATOR_BY_ID } from './registry';
export const NESTABLE_INDICATOR_IDS: readonly string[] = Object.freeze([
    'sma', 'ema', 'wma', 'hma', 'dema', 'tema', 'kama', 'zlema', 'vwma',
    'bb', 'rsi', 'macd', 'roc', 'momentum_osc', 'stddev', 'z_score',
    'percentile_rank', 'ppo', 'cmo', 'tsi', 'dpo', 'cci', 'stoch_rsi',
]);
const NESTABLE = new Set(NESTABLE_INDICATOR_IDS);
export const MAX_SOURCE_DEPTH = 4;
export const SOURCE_OUTPUT_RE = /^[A-Za-z0-9_]{1,64}$/;
export interface IndicatorSourceRef {
    instanceId: string;
    output: string;
}
export interface IndicatorSourceNode {
    instanceId: string;
    id: string;
    params?: CalcParams | Record<string, number | boolean | string>;
    source?: IndicatorSourceRef | null;
}
export type SourceRefProblem = 'not_nestable' | 'self' | 'missing' | 'bad_output' | 'cycle' | 'too_deep';
export function isNestableIndicator(id: string): boolean {
    return NESTABLE.has(id);
}
export const SOURCE_SCALE_NESTED_IDS: readonly string[] = Object.freeze([
    'sma', 'ema', 'wma', 'hma', 'dema', 'tema', 'kama', 'zlema', 'vwma', 'bb',
]);
const SOURCE_SCALE = new Set(SOURCE_SCALE_NESTED_IDS);
export function keepsSourceScale(id: string): boolean {
    return SOURCE_SCALE.has(id);
}
const NON_SERIES_IDS = new Set([
    'auto_patterns', 'market_structure', 'order_blocks', 'fair_value_gaps',
    'volume_profile', 'session_volume_profile', 'sd_volume_profile', 'tpo', 'pat_all',
]);
export function sourceOutputsOf(id: string): string[] {
    const meta = INDICATOR_BY_ID[id];
    if (!meta)
        return [];
    if (NON_SERIES_IDS.has(id) || id.startsWith('pat_'))
        return [];
    if (meta.category === 'patterns' || meta.category === 'divergence')
        return [];
    return (meta.outputs ?? []).filter(o => SOURCE_OUTPUT_RE.test(o) && !meta.render?.series?.[o]?.hidden);
}
export function parseSourceRef(raw: unknown): IndicatorSourceRef | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.instanceId !== 'string' || r.instanceId.length === 0 || r.instanceId.length > 80)
        return null;
    if (typeof r.output !== 'string' || !SOURCE_OUTPUT_RE.test(r.output))
        return null;
    return { instanceId: r.instanceId, output: r.output };
}
function byInstance<T extends IndicatorSourceNode>(list: readonly T[]): Map<string, T> {
    const m = new Map<string, T>();
    for (const n of list)
        if (n && typeof n.instanceId === 'string')
            m.set(n.instanceId, n);
    return m;
}
export function sourceRefProblem(list: readonly IndicatorSourceNode[], target: {
    instanceId: string;
    id: string;
}, ref: IndicatorSourceRef): SourceRefProblem | null {
    return chainProblem(byInstance(list), target, ref);
}
function chainProblem(nodes: ReadonlyMap<string, IndicatorSourceNode>, target: {
    instanceId: string;
    id: string;
}, firstRef: IndicatorSourceRef): SourceRefProblem | null {
    const seen = new Set<string>([target.instanceId]);
    let cur: {
        instanceId: string;
        id: string;
    } = target;
    let ref: IndicatorSourceRef | null = firstRef;
    let depth = 0;
    while (ref) {
        if (!isNestableIndicator(cur.id))
            return 'not_nestable';
        if (ref.instanceId === cur.instanceId)
            return 'self';
        if (seen.has(ref.instanceId))
            return 'cycle';
        depth++;
        if (depth > MAX_SOURCE_DEPTH)
            return 'too_deep';
        const src = nodes.get(ref.instanceId);
        if (!src)
            return 'missing';
        if (!sourceOutputsOf(src.id).includes(ref.output))
            return 'bad_output';
        seen.add(src.instanceId);
        if (src.source === undefined || src.source === null)
            return null;
        ref = parseSourceRef(src.source);
        if (!ref)
            return 'missing';
        cur = src;
    }
    return null;
}
export function resolveSourceGraph(list: readonly IndicatorSourceNode[]): Map<string, IndicatorSourceRef> {
    const out = new Map<string, IndicatorSourceRef>();
    const nodes = byInstance(list);
    for (const n of nodes.values()) {
        if (n.source === undefined || n.source === null)
            continue;
        const ref = parseSourceRef(n.source);
        if (!ref)
            continue;
        if (chainProblem(nodes, n, ref) === null)
            out.set(n.instanceId, ref);
    }
    return out;
}
export function hasIndicatorSource(n: Pick<IndicatorSourceNode, 'source'>): boolean {
    return n.source !== undefined && n.source !== null;
}
const WINDOW_PARAM_KEYS = ['period', 'fast', 'slow', 'signal', 'long', 'short', 'rsi_period', 'stoch_period', 'k_period', 'd_period'];
export function minSegmentLength(params: CalcParams): number {
    let m = 1;
    for (const k of WINDOW_PARAM_KEYS) {
        const v = params[k];
        if (typeof v === 'number' && Number.isFinite(v) && v > m)
            m = Math.floor(v);
    }
    return m + 1;
}
export function calculateIndicatorOnSeries(id: string, base: readonly OHLCV[], series: readonly (number | null | undefined)[], params: CalcParams): IndicatorResult {
    const n = Array.isArray(base) ? base.length : 0;
    const values: Record<string, (number | null)[]> = {};
    const ensure = (key: string) => (values[key] ??= new Array<number | null>(n).fill(null));
    const minLen = minSegmentLength(params);
    let i = 0;
    while (i < n) {
        const v0 = series[i];
        if (typeof v0 !== 'number' || !Number.isFinite(v0)) {
            i++;
            continue;
        }
        let j = i;
        while (j < n) {
            const v = series[j];
            if (typeof v !== 'number' || !Number.isFinite(v))
                break;
            j++;
        }
        const segLen = j - i;
        if (segLen < minLen) {
            i = j;
            continue;
        }
        const synthetic: OHLCV[] = new Array(segLen);
        for (let k = 0; k < segLen; k++) {
            const c = base[i + k];
            const v = series[i + k] as number;
            synthetic[k] = { time: c.time, open: v, high: v, low: v, close: v, volume: Number.isFinite(c.volume) ? c.volume : 0 };
        }
        let r: IndicatorResult | null = null;
        try {
            r = calculateIndicator(id, synthetic, params);
        }
        catch {
            r = null;
        }
        if (r && r.values && typeof r.values === 'object') {
            for (const [key, vals] of Object.entries(r.values)) {
                if (!Array.isArray(vals))
                    continue;
                const out = ensure(key);
                const offset = segLen - vals.length;
                for (let k = 0; k < vals.length; k++) {
                    const idx = i + offset + k;
                    if (idx < i || idx >= j)
                        continue;
                    const v = vals[k];
                    out[idx] = typeof v === 'number' && Number.isFinite(v) ? v : null;
                }
            }
        }
        i = j;
    }
    return { id, values };
}
export function createSourceResolver<T extends IndicatorSourceNode>(list: readonly T[], candles: readonly OHLCV[], calc: (id: string, candles: OHLCV[], params: CalcParams) => IndicatorResult = calculateIndicator): {
    result(inst: T): IndicatorResult | null;
    sources: Map<string, IndicatorSourceRef>;
} {
    const sources = resolveSourceGraph(list);
    const nodes = byInstance(list);
    const memo = new Map<string, IndicatorResult | null>();
    const inProgress = new Set<string>();
    const result = (inst: T): IndicatorResult | null => {
        const key = inst.instanceId;
        if (memo.has(key))
            return memo.get(key) ?? null;
        if (inProgress.has(key))
            return null;
        inProgress.add(key);
        let r: IndicatorResult | null = null;
        try {
            const params = (inst.params ?? {}) as CalcParams;
            if (!hasIndicatorSource(inst)) {
                r = calc(inst.id, candles as OHLCV[], params);
            }
            else {
                const ref = sources.get(key);
                const src = ref ? nodes.get(ref.instanceId) : undefined;
                const srcResult = src ? result(src) : null;
                const series = ref && srcResult?.values?.[ref.output];
                r = Array.isArray(series) ? calculateIndicatorOnSeries(inst.id, candles, series, params) : null;
            }
        }
        catch {
            r = null;
        }
        inProgress.delete(key);
        memo.set(key, r);
        return r;
    };
    return { result, sources };
}
export function dependentsOf(list: readonly IndicatorSourceNode[], instanceId: string): string[] {
    const out: string[] = [];
    const seen = new Set<string>([instanceId]);
    let frontier = [instanceId];
    while (frontier.length > 0) {
        const next: string[] = [];
        for (const n of list) {
            if (!n || seen.has(n.instanceId))
                continue;
            const ref = n.source ? parseSourceRef(n.source) : null;
            if (ref && frontier.includes(ref.instanceId)) {
                seen.add(n.instanceId);
                out.push(n.instanceId);
                next.push(n.instanceId);
            }
        }
        frontier = next;
    }
    return out;
}
