import type { ICTZone, IndicatorResult, OfCandle, OfLevel, OHLCV } from '@tp/types';
import { ofImbalances, ofValueArea } from '@tp/types';
import { INDICATOR_BY_ID, type IndicatorMeta } from './registry';
export type OfAligned = ReadonlyArray<OfCandle | null | undefined>;
type Num = number | null;
export const OF_SESSION_MS = 86400000;
export const OF_STACK_MAX_ZONES = 300;
export const ORDERFLOW_INDICATOR_IDS = [
    'of_delta', 'of_cvd', 'of_volume', 'of_ratio', 'of_poc', 'of_value_area', 'of_stacked_imbalance',
] as const;
export type OrderflowIndicatorId = typeof ORDERFLOW_INDICATOR_IDS[number];
const OF_IDS = new Set<string>(ORDERFLOW_INDICATOR_IDS);
export function isOrderflowIndicatorId(id: unknown): id is OrderflowIndicatorId {
    return typeof id === 'string' && OF_IDS.has(id);
}
export const ORDERFLOW_PRICE_PANE_IDS: readonly string[] = Object.freeze(['of_poc', 'of_value_area', 'of_stacked_imbalance']);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function hasVolumes(c: OfCandle | null | undefined): c is OfCandle {
    return !!c && typeof c === 'object' && fin(c.buy) && fin(c.sell);
}
function hasLevels(c: OfCandle | null | undefined): c is OfCandle {
    return hasVolumes(c) && Array.isArray(c.levels) && c.levels.length > 0;
}
const nulls = (n: number): Num[] => new Array<Num>(n).fill(null);
export function ofDeltaSeries(of: OfAligned): Num[] {
    const out = nulls(of.length);
    for (let i = 0; i < of.length; i++) {
        const c = of[i];
        if (hasVolumes(c))
            out[i] = c.buy - c.sell;
    }
    return out;
}
export function ofBuySellSeries(of: OfAligned): {
    buy: Num[];
    sell: Num[];
} {
    const buy = nulls(of.length), sell = nulls(of.length);
    for (let i = 0; i < of.length; i++) {
        const c = of[i];
        if (hasVolumes(c)) {
            buy[i] = c.buy;
            sell[i] = c.sell;
        }
    }
    return { buy, sell };
}
export function ofRatioSeries(of: OfAligned): Num[] {
    const out = nulls(of.length);
    for (let i = 0; i < of.length; i++) {
        const c = of[i];
        if (hasVolumes(c) && c.sell > 0)
            out[i] = c.buy / c.sell;
    }
    return out;
}
export function ofCandleValueArea(of: OfAligned, pct = 0.7): {
    poc: Num[];
    vah: Num[];
    val: Num[];
} {
    const poc = nulls(of.length), vah = nulls(of.length), val = nulls(of.length);
    for (let i = 0; i < of.length; i++) {
        const c = of[i];
        if (!hasLevels(c))
            continue;
        const va = ofValueArea(c.levels, pct);
        if (va) {
            poc[i] = va.poc;
            vah[i] = va.vah;
            val[i] = va.val;
        }
    }
    return { poc, vah, val };
}
type SessionMode = 'day' | 'continuous' | 'candle';
function planSessions(of: OfAligned, times: ReadonlyArray<number>, tfMs: number, mode: SessionMode): {
    ok: Uint8Array;
    start: Uint8Array;
} {
    const n = of.length;
    const ok = new Uint8Array(n), start = new Uint8Array(n);
    let key = NaN;
    let alive = false;
    let begun = false;
    for (let i = 0; i < n; i++) {
        const t = times[i];
        const has = hasVolumes(of[i]) && fin(t);
        if (mode === 'continuous') {
            if (!begun) {
                if (has) {
                    begun = true;
                    alive = true;
                    start[i] = 1;
                }
            }
            else if (!has)
                alive = false;
            ok[i] = alive ? 1 : 0;
            continue;
        }
        if (mode === 'candle') {
            if (has) {
                start[i] = 1;
                ok[i] = 1;
            }
            continue;
        }
        const k = fin(t) ? Math.floor(t / OF_SESSION_MS) : NaN;
        if (k !== key) {
            key = k;
            alive = has && t - k * OF_SESSION_MS < tfMs;
            if (alive)
                start[i] = 1;
        }
        else if (!has)
            alive = false;
        ok[i] = alive ? 1 : 0;
    }
    return { ok, start };
}
function tfOf(of: OfAligned): number {
    for (const c of of)
        if (hasVolumes(c) && fin(c.tfMs) && c.tfMs > 0)
            return c.tfMs;
    return 0;
}
export function ofCvdSeries(of: OfAligned, times: ReadonlyArray<number>, anchor: 'session' | 'continuous' = 'session', tfMs = tfOf(of)): Num[] {
    const n = of.length;
    const out = nulls(n);
    if (!(tfMs > 0))
        return out;
    const mode: SessionMode = anchor === 'continuous' || tfMs >= OF_SESSION_MS ? 'continuous' : 'day';
    const { ok, start } = planSessions(of, times, tfMs, mode);
    let acc = 0;
    for (let i = 0; i < n; i++) {
        if (start[i])
            acc = 0;
        const c = of[i];
        if (ok[i] && hasVolumes(c)) {
            acc += c.buy - c.sell;
            out[i] = acc;
        }
    }
    return out;
}
function insertLevel(levels: OfLevel[], l: OfLevel): void {
    let lo = 0, hi = levels.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (levels[mid].p < l.p)
            lo = mid + 1;
        else
            hi = mid;
    }
    levels.splice(lo, 0, l);
}
export function ofSessionValueArea(of: OfAligned, times: ReadonlyArray<number>, pct = 0.7, tfMs = tfOf(of)): {
    poc: Num[];
    vah: Num[];
    val: Num[];
} {
    const n = of.length;
    const poc = nulls(n), vah = nulls(n), val = nulls(n);
    if (!(tfMs > 0))
        return { poc, vah, val };
    const { ok, start } = planSessions(of, times, tfMs, tfMs >= OF_SESSION_MS ? 'candle' : 'day');
    let profile: OfLevel[] = [];
    let byPrice = new Map<number, OfLevel>();
    let sessionBin = 0;
    let mixedBins = false;
    for (let i = 0; i < n; i++) {
        if (start[i]) {
            profile = [];
            byPrice = new Map();
            sessionBin = 0;
            mixedBins = false;
        }
        const c = of[i];
        if (!ok[i] || !hasVolumes(c))
            continue;
        const bin = fin(c.bin) && c.bin > 0 ? c.bin : 0;
        if (sessionBin === 0)
            sessionBin = bin;
        else if (bin !== sessionBin)
            mixedBins = true;
        if (mixedBins)
            continue;
        for (const l of Array.isArray(c.levels) ? c.levels : []) {
            if (!l || !fin(l.p) || !fin(l.buy) || !fin(l.sell))
                continue;
            let acc = byPrice.get(l.p);
            if (!acc) {
                acc = { p: l.p, sell: 0, buy: 0 };
                byPrice.set(l.p, acc);
                insertLevel(profile, acc);
            }
            acc.sell += l.sell;
            acc.buy += l.buy;
        }
        const va = ofValueArea(profile, pct);
        if (va) {
            poc[i] = va.poc;
            vah[i] = va.vah;
            val[i] = va.val;
        }
    }
    return { poc, vah, val };
}
export interface OfStackParams {
    ratio: number;
    minStack: number;
    minVolume: number;
}
export const OF_STACK_DEFAULTS: Readonly<OfStackParams> = Object.freeze({ ratio: 3, minStack: 3, minVolume: 0 });
const roundPrice = (p: number): number => Math.round(p * 1e8) / 1e8;
export function ofStackedImbalances(of: OfAligned, closes: ReadonlyArray<number>, params: OfStackParams = OF_STACK_DEFAULTS): {
    bull: Num[];
    bear: Num[];
    zones: {
        bull_stack: ICTZone[];
        bear_stack: ICTZone[];
    };
} {
    const n = of.length;
    const bull = nulls(n), bear = nulls(n);
    const bullZones: ICTZone[] = [], bearZones: ICTZone[] = [];
    const active = new Set<ICTZone>();
    const keep = (list: ICTZone[], z: ICTZone) => {
        list.push(z);
        active.add(z);
        if (list.length > OF_STACK_MAX_ZONES) {
            const old = list.shift();
            if (old)
                active.delete(old);
        }
    };
    for (let i = 0; i < n; i++) {
        const close = closes[i];
        if (fin(close) && active.size > 0) {
            for (const z of active) {
                const broken = z.type === 'bull' ? close < z.bottom : close > z.top;
                if (broken) {
                    z.mitigated = true;
                    z.endIdx = i;
                    active.delete(z);
                }
            }
        }
        const c = of[i];
        if (!hasLevels(c) || !fin(c.bin) || !(c.bin > 0) || c.levels.length < params.minStack)
            continue;
        const levels = c.levels;
        const imb = ofImbalances(levels, params.ratio, params.minVolume);
        const eps = c.bin * 1e-6;
        let j = 0;
        while (j < levels.length) {
            const s = imb[j];
            if (s === 0) {
                j++;
                continue;
            }
            let k = j;
            while (k + 1 < levels.length && imb[k + 1] === s && Math.abs(levels[k + 1].p - levels[k].p - c.bin) <= eps)
                k++;
            if (k - j + 1 >= params.minStack) {
                const zone: ICTZone = {
                    bottom: levels[j].p,
                    top: roundPrice(levels[k].p + c.bin),
                    startIdx: i,
                    endIdx: n - 1,
                    type: s > 0 ? 'bull' : 'bear',
                    mitigated: false,
                };
                if (s > 0) {
                    if (bull[i] === null)
                        bull[i] = zone.bottom;
                    keep(bullZones, zone);
                }
                else {
                    bear[i] = zone.top;
                    keep(bearZones, zone);
                }
            }
            j = k + 1;
        }
    }
    return { bull, bear, zones: { bull_stack: bullZones, bear_stack: bearZones } };
}
const GREEN = '#3FB950';
const RED = '#F85149';
const VIOLET = '#8B79D4';
const METAS: IndicatorMeta[] = [
    {
        id: 'of_delta', name: 'Order Flow Delta', category: 'volume',
        description: 'Real aggressive buy volume minus aggressive sell volume of each candle, from trades',
        outputs: ['delta'], defaultVisible: false, params: [],
        render: { histogram: { key: 'delta', mode: 'sign' }, paneLevels: [{ value: 0 }] },
    },
    {
        id: 'of_cvd', name: 'Order Flow CVD', category: 'volume',
        description: 'Running sum of the real delta — resets at 00:00 UTC (session) or keeps going (continuous)',
        outputs: ['cvd'], defaultVisible: false,
        params: [{ key: 'anchor', label: 'Anchor', type: 'select', default: 'session', options: ['session', 'continuous'] }],
        render: { paneLevels: [{ value: 0 }] },
    },
    {
        id: 'of_volume', name: 'Order Flow Buy/Sell Volume', category: 'volume',
        description: 'Real aggressive buy and sell volume of each candle, from trades',
        outputs: ['buy', 'sell'], defaultVisible: false, params: [],
        render: { seriesColors: { buy: GREEN, sell: RED } },
    },
    {
        id: 'of_ratio', name: 'Order Flow Buy/Sell Ratio', category: 'volume',
        description: 'Aggressive buy volume divided by aggressive sell volume of each candle (above 1 = buyers dominate)',
        outputs: ['ratio'], defaultVisible: false, params: [],
        render: { paneLevels: [{ value: 1 }] },
    },
    {
        id: 'of_poc', name: 'Order Flow POC', category: 'volume',
        description: 'Most traded price of each candle and of the developing UTC-day session, from trades',
        outputs: ['poc', 'session_poc'], defaultVisible: false, params: [],
        render: { dots: ['poc'], seriesColors: { poc: VIOLET, session_poc: VIOLET }, levelLabels: [{ key: 'session_poc', label: 'POC' }] },
    },
    {
        id: 'of_value_area', name: 'Order Flow Value Area', category: 'volume',
        description: 'Value area high and low of each candle and of the developing UTC-day session, from trades',
        outputs: ['vah', 'val', 'session_vah', 'session_val'], defaultVisible: false,
        params: [{ key: 'value_area', label: 'Value Area %', type: 'number', default: 70, min: 1, max: 100 }],
        render: {
            dots: ['vah', 'val'],
            bands: [{ upper: 'session_vah', lower: 'session_val', alpha: 0.06 }],
            seriesColors: { vah: VIOLET, val: VIOLET, session_vah: VIOLET, session_val: VIOLET },
            levelLabels: [{ key: 'session_vah', label: 'VAH' }, { key: 'session_val', label: 'VAL' }],
        },
    },
    {
        id: 'of_stacked_imbalance', name: 'Stacked Imbalances', category: 'volume',
        description: 'Zones of 3+ consecutive diagonal imbalances on the same side, projected right until a later candle closes through them',
        outputs: ['bull_stack', 'bear_stack'], defaultVisible: false,
        params: [
            { key: 'ratio', label: 'Imbalance Ratio', type: 'number', default: 3, min: 1.5, max: 10, step: 0.5 },
            { key: 'min_stack', label: 'Min Stack', type: 'number', default: 3, min: 2, max: 10, step: 1 },
            { key: 'min_volume', label: 'Min Level Volume', type: 'number', default: 0, min: 0, max: 1000000 },
        ],
        render: { series: { bull_stack: { hidden: true }, bear_stack: { hidden: true } } },
    },
];
export const ORDERFLOW_INDICATOR_METAS: readonly IndicatorMeta[] = Object.freeze(METAS);
const OUTPUTS: ReadonlyMap<string, readonly string[]> = new Map(ORDERFLOW_INDICATOR_METAS.map((m) => [m.id, m.outputs]));
const numParam = (v: unknown, def: number, min: number, max: number): number => {
    const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : def;
};
export function calculateOrderflowIndicator(id: string, candles: ReadonlyArray<OHLCV>, params: Readonly<Record<string, unknown>> | null | undefined, of: OfAligned | null | undefined): IndicatorResult {
    if (!isOrderflowIndicatorId(id))
        return { id, values: {} };
    const n = Array.isArray(candles) ? candles.length : 0;
    const p = params ?? {};
    const src: OfAligned = Array.isArray(of) && of.length === n ? of : Array.from({ length: n }, (_, i) => (Array.isArray(of) ? of[i] ?? null : null));
    const times = Array.from({ length: n }, (_, i) => candles[i]?.time ?? NaN);
    switch (id) {
        case 'of_delta':
            return { id, values: { delta: ofDeltaSeries(src) } };
        case 'of_cvd':
            return { id, values: { cvd: ofCvdSeries(src, times, p.anchor === 'continuous' ? 'continuous' : 'session') } };
        case 'of_volume': {
            const { buy, sell } = ofBuySellSeries(src);
            return { id, values: { buy, sell } };
        }
        case 'of_ratio':
            return { id, values: { ratio: ofRatioSeries(src) } };
        case 'of_poc':
            return { id, values: { poc: ofCandleValueArea(src).poc, session_poc: ofSessionValueArea(src, times).poc } };
        case 'of_value_area': {
            const pct = numParam(p.value_area, 70, 1, 100) / 100;
            const own = ofCandleValueArea(src, pct);
            const ses = ofSessionValueArea(src, times, pct);
            return { id, values: { vah: own.vah, val: own.val, session_vah: ses.vah, session_val: ses.val } };
        }
        case 'of_stacked_imbalance': {
            const closes = Array.from({ length: n }, (_, i) => candles[i]?.close ?? NaN);
            const r = ofStackedImbalances(src, closes, {
                ratio: numParam(p.ratio, OF_STACK_DEFAULTS.ratio, 1, 100),
                minStack: Math.round(numParam(p.min_stack, OF_STACK_DEFAULTS.minStack, 2, 50)),
                minVolume: numParam(p.min_volume, OF_STACK_DEFAULTS.minVolume, 0, Number.MAX_SAFE_INTEGER),
            });
            return { id, values: { bull_stack: r.bull, bear_stack: r.bear }, zones: r.zones };
        }
    }
    return { id, values: {} };
}
export function orderflowOutputsOf(id: string): readonly string[] {
    return isOrderflowIndicatorId(id) ? OUTPUTS.get(id) ?? [] : [];
}
for (const m of ORDERFLOW_INDICATOR_METAS)
    INDICATOR_BY_ID[m.id] = m;
