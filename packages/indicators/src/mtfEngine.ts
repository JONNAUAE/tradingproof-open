import type { OHLCV, MTFDataBundle, MTFSignal, ConfluenceResult, TFRole, SignalType, MTFSignalConfig, TraderProfile, TraderProfileId, } from '@tp/types';
export const BASE_WEIGHTS: Record<SignalType, number> = {
    trend_alignment: 0.30,
    drawing_zone_touch: 0.25,
    candle_pattern: 0.20,
    indicator_confirm: 0.15,
    ema_cross: 0.10,
    imbalance_reach: 0.25,
    stoch_extreme: 0.15,
    trendline_touch: 0.20,
};
export const ROLE_MULTIPLIERS: Record<TFRole, number> = {
    CONTEXT: 1.5,
    DIRECTION: 1.2,
    SETUP: 1.0,
    TRIGGER: 0.8,
    NOISE: 0.0,
};
const MAX_SIGNAL_WEIGHT = Math.max(...Object.values(BASE_WEIGHTS)) * Math.max(...Object.values(ROLE_MULTIPLIERS));
export const TRADER_PROFILES: Record<TraderProfileId, TraderProfile> = {
    indicator_trader: {
        id: 'indicator_trader',
        description: 'Solo indicadores, sin drawings',
        tfRoles: { '4h': 'CONTEXT', '1h': 'DIRECTION', '15m': 'TRIGGER' },
        signalWeights: {
            indicator_confirm: 0.40,
            trend_alignment: 0.35,
            candle_pattern: 0.15,
            drawing_zone_touch: 0.10,
        },
        confluenceMinScore: 60,
    },
    price_action_trader: {
        id: 'price_action_trader',
        description: 'Patrones de vela y estructura, mínimos indicadores',
        tfRoles: { '1D': 'CONTEXT', '4h': 'DIRECTION', '1h': 'SETUP', '15m': 'TRIGGER' },
        signalWeights: {
            candle_pattern: 0.35,
            drawing_zone_touch: 0.30,
            trend_alignment: 0.25,
            indicator_confirm: 0.10,
        },
        confluenceMinScore: 65,
    },
    sr_drawing_trader: {
        id: 'sr_drawing_trader',
        description: 'S/R, fibonacci, imbalances como análisis principal',
        tfRoles: { '1D': 'CONTEXT', '4h': 'DIRECTION', '1h': 'SETUP', '15m': 'SETUP', '5m': 'TRIGGER' },
        signalWeights: {
            drawing_zone_touch: 0.35,
            imbalance_reach: 0.25,
            trend_alignment: 0.20,
            candle_pattern: 0.15,
            indicator_confirm: 0.05,
        },
        confluenceMinScore: 70,
    },
    hybrid_trader: {
        id: 'hybrid_trader',
        description: 'Todo según el contexto — confluencia multi-señal adaptativa',
        tfRoles: {
            '1D': 'CONTEXT', '4h': 'CONTEXT', '1h': 'DIRECTION',
            '15m': 'SETUP', '5m': 'TRIGGER', '1m': 'NOISE',
        },
        signalWeights: {
            trend_alignment: 0.25,
            drawing_zone_touch: 0.25,
            imbalance_reach: 0.20,
            candle_pattern: 0.15,
            indicator_confirm: 0.10,
            stoch_extreme: 0.05,
        },
        confluenceMinScore: 65,
        supportsSequentialOps: true,
    },
};
export function calculateConfluenceScore(signals: MTFSignal[], customWeights?: Partial<Record<SignalType, number>>): number {
    if (!signals || signals.length === 0)
        return 0;
    const weights = { ...BASE_WEIGHTS, ...customWeights };
    let totalContribution = 0;
    let maxPossible = 0;
    for (const signal of signals) {
        const baseWeight = weights[signal.type] ?? 0;
        const roleMultiplier = ROLE_MULTIPLIERS[signal.tfRole];
        const contribution = baseWeight * roleMultiplier * Math.max(0, Math.min(1, signal.strength));
        totalContribution += contribution;
        maxPossible += baseWeight * roleMultiplier;
    }
    if (maxPossible === 0)
        return 0;
    const normalized = (totalContribution / maxPossible) * 100;
    return Math.min(100, Math.max(0, normalized));
}
export function calculateConfluenceWithBreakdown(signals: MTFSignal[], customWeights?: Partial<Record<SignalType, number>>): ConfluenceResult {
    if (!signals || signals.length === 0) {
        return { score: 0, signals: [], breakdown: {} };
    }
    const weights = { ...BASE_WEIGHTS, ...customWeights };
    const breakdown: Record<string, number> = {};
    let totalContribution = 0;
    let maxPossible = 0;
    for (const signal of signals) {
        const baseWeight = weights[signal.type] ?? 0;
        const roleMultiplier = ROLE_MULTIPLIERS[signal.tfRole];
        const contribution = baseWeight * roleMultiplier * Math.max(0, Math.min(1, signal.strength));
        totalContribution += contribution;
        maxPossible += baseWeight * roleMultiplier;
        breakdown[signal.tf] = (breakdown[signal.tf] ?? 0) + contribution;
    }
    const score = maxPossible > 0
        ? Math.min(100, Math.max(0, (totalContribution / maxPossible) * 100))
        : 0;
    return { score, signals, breakdown };
}
export function getCandleAtTime(bundle: MTFDataBundle, tf: string, timestamp: number): OHLCV | undefined {
    const candles = bundle.timeframes[tf];
    if (!candles || candles.length === 0)
        return undefined;
    let lo = 0, hi = candles.length - 1, result = -1;
    while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (candles[mid].time + tfDurationMs(tf) <= timestamp) {
            result = mid;
            lo = mid + 1;
        }
        else {
            hi = mid - 1;
        }
    }
    return result >= 0 ? candles[result] : undefined;
}
export function tfDurationMs(tf: string): number {
    const MS: Record<string, number> = {
        '1m': 60000, '3m': 180000, '5m': 300000, '15m': 900000, '30m': 1800000,
        '1h': 3600000, '2h': 7200000, '4h': 14400000, '6h': 21600000, '12h': 43200000,
        '1d': 86400000, '1D': 86400000, '1w': 604800000, '1W': 604800000,
    };
    return MS[tf] ?? 60000;
}
export function getCandlesAtTime(bundle: MTFDataBundle, timestamp: number): Record<string, OHLCV | undefined> {
    const result: Record<string, OHLCV | undefined> = {};
    for (const tf of Object.keys(bundle.timeframes)) {
        result[tf] = getCandleAtTime(bundle, tf, timestamp);
    }
    return result;
}
function detectTrend(candles: OHLCV[]): {
    direction: 1 | -1 | 0;
    strength: number;
} {
    if (candles.length < 20)
        return { direction: 0, strength: 0 };
    function ema(arr: number[], period: number): number[] {
        if (arr.length < period)
            return [];
        const k = 2 / (period + 1);
        const result: number[] = [arr.slice(0, period).reduce((a, b) => a + b, 0) / period];
        for (let i = period; i < arr.length; i++) {
            result.push(arr[i] * k + result[result.length - 1] * (1 - k));
        }
        return result;
    }
    const closes = candles.map(c => c.close);
    const fastPeriod = Math.min(9, Math.floor(candles.length / 3));
    const slowPeriod = Math.min(21, Math.floor(candles.length / 2));
    const fast = ema(closes, fastPeriod);
    const slow = ema(closes, slowPeriod);
    if (fast.length === 0 || slow.length === 0)
        return { direction: 0, strength: 0 };
    const lastFast = fast[fast.length - 1];
    const lastSlow = slow[slow.length - 1];
    const spread = (lastFast - lastSlow) / lastSlow;
    const absSpread = Math.abs(spread);
    const strength = Math.min(1.0, absSpread / 0.02);
    if (lastFast > lastSlow)
        return { direction: 1, strength };
    if (lastFast < lastSlow)
        return { direction: -1, strength };
    return { direction: 0, strength: 0 };
}
function calcRSI(candles: OHLCV[], period = 14): number | null {
    if (candles.length < period + 1)
        return null;
    const closes = candles.map(c => c.close);
    let gains = 0, losses = 0;
    for (let i = 1; i <= period; i++) {
        const diff = closes[i] - closes[i - 1];
        if (diff >= 0)
            gains += diff;
        else
            losses -= diff;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    for (let i = period + 1; i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        avgGain = (avgGain * (period - 1) + Math.max(0, diff)) / period;
        avgLoss = (avgLoss * (period - 1) + Math.max(0, -diff)) / period;
    }
    if (avgLoss === 0)
        return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
}
function detectCandlePattern(candles: OHLCV[]): {
    name: string;
    strength: number;
} | null {
    if (candles.length < 3)
        return null;
    const c = candles[candles.length - 1];
    const p = candles[candles.length - 2];
    const body = Math.abs(c.close - c.open);
    const prevBody = Math.abs(p.close - p.open);
    const range = c.high - c.low;
    const prevRange = p.high - p.low;
    if (range === 0)
        return null;
    const bodyRatio = body / range;
    const prevBodyRatio = prevBody / prevRange;
    if (bodyRatio < 0.1) {
        return { name: 'doji', strength: 0.6 };
    }
    const lowerShadow = Math.min(c.open, c.close) - c.low;
    const upperShadow = c.high - Math.max(c.open, c.close);
    if (lowerShadow > body * 2 && upperShadow < body * 0.5 && c.close > c.open) {
        return { name: 'hammer', strength: 0.75 };
    }
    if (upperShadow > body * 2 && lowerShadow < body * 0.5 && c.close < c.open) {
        return { name: 'shooting_star', strength: 0.75 };
    }
    if (p.close < p.open &&
        c.close > c.open &&
        c.open <= p.close && c.close >= p.open) {
        const engulfStrength = Math.min(1.0, body / Math.max(0.001, prevBody));
        return { name: 'engulfing_bullish', strength: engulfStrength };
    }
    if (p.close > p.open &&
        c.close < c.open &&
        c.open >= p.close && c.close <= p.open) {
        const engulfStrength = Math.min(1.0, body / Math.max(0.001, prevBody));
        return { name: 'engulfing_bearish', strength: engulfStrength };
    }
    if (bodyRatio > 0.9) {
        return {
            name: c.close > c.open ? 'marubozu_bullish' : 'marubozu_bearish',
            strength: bodyRatio,
        };
    }
    return null;
}
export function evaluateTFSignals(config: MTFSignalConfig, candles: OHLCV[], currentIdx: number, direction: 'long' | 'short' | 'any' = 'any'): MTFSignal[] {
    const { tf, role } = config;
    if (role === 'NOISE')
        return [];
    if (!candles || currentIdx < 0 || currentIdx >= candles.length)
        return [];
    const slice = candles.slice(0, currentIdx + 1);
    if (slice.length < 3)
        return [];
    const signals: MTFSignal[] = [];
    const addSignal = (type: SignalType, strength: number, label?: string) => {
        signals.push({ type, tfRole: role, tf, strength: Math.max(0, Math.min(1, strength)), label });
    };
    const trend = detectTrend(slice);
    if (trend.direction !== 0) {
        const aligned = direction === 'any' ||
            (direction === 'long' && trend.direction === 1) ||
            (direction === 'short' && trend.direction === -1);
        if (aligned) {
            addSignal('trend_alignment', trend.strength, `${tf} trend ${trend.direction > 0 ? '↑' : '↓'}`);
        }
    }
    const rsi = calcRSI(slice);
    if (rsi !== null) {
        if (direction !== 'short' && rsi < 35) {
            const strength = Math.min(1.0, (35 - rsi) / 15);
            addSignal('indicator_confirm', strength, `${tf} RSI ${rsi.toFixed(0)} oversold`);
        }
        else if (direction !== 'long' && rsi > 65) {
            const strength = Math.min(1.0, (rsi - 65) / 15);
            addSignal('indicator_confirm', strength, `${tf} RSI ${rsi.toFixed(0)} overbought`);
        }
        if (rsi < 20) {
            addSignal('stoch_extreme', Math.min(1.0, (20 - rsi) / 10), `${tf} RSI extreme oversold`);
        }
        else if (rsi > 80) {
            addSignal('stoch_extreme', Math.min(1.0, (rsi - 80) / 10), `${tf} RSI extreme overbought`);
        }
    }
    if (slice.length >= 22) {
        function emaVal(arr: number[], period: number): number {
            const k = 2 / (period + 1);
            let val = arr.slice(0, period).reduce((a, b) => a + b, 0) / period;
            for (let i = period; i < arr.length; i++)
                val = arr[i] * k + val * (1 - k);
            return val;
        }
        const closes = slice.map(c => c.close);
        const ema9 = emaVal(closes, 9);
        const ema21 = emaVal(closes, 21);
        const prevCloses = slice.slice(0, -1).map(c => c.close);
        const prevEma9 = prevCloses.length >= 9 ? emaVal(prevCloses, 9) : ema9;
        const prevEma21 = prevCloses.length >= 21 ? emaVal(prevCloses, 21) : ema21;
        const justCrossedAbove = prevEma9 <= prevEma21 && ema9 > ema21;
        const justCrossedBelow = prevEma9 >= prevEma21 && ema9 < ema21;
        if (justCrossedAbove && direction !== 'short') {
            addSignal('ema_cross', 0.85, `${tf} EMA9 crossed above EMA21`);
        }
        else if (justCrossedBelow && direction !== 'long') {
            addSignal('ema_cross', 0.85, `${tf} EMA9 crossed below EMA21`);
        }
    }
    const pattern = detectCandlePattern(slice);
    if (pattern) {
        const isBullish = pattern.name.includes('bullish') || pattern.name === 'hammer';
        const isBearish = pattern.name.includes('bearish') || pattern.name === 'shooting_star';
        const isNeutral = !isBullish && !isBearish;
        const relevant = isNeutral ||
            (isBullish && direction !== 'short') ||
            (isBearish && direction !== 'long');
        if (relevant) {
            addSignal('candle_pattern', pattern.strength, `${tf} ${pattern.name}`);
        }
    }
    return signals;
}
export function evaluateMTFConfluence(bundle: MTFDataBundle, configs: MTFSignalConfig[], timestamp: number, direction: 'long' | 'short' | 'any' = 'any', customWeights?: Partial<Record<SignalType, number>>): ConfluenceResult {
    const allSignals: MTFSignal[] = [];
    for (const config of configs) {
        const candles = bundle.timeframes[config.tf];
        if (!candles || candles.length === 0)
            continue;
        let currentIdx = -1;
        for (let i = candles.length - 1; i >= 0; i--) {
            if (candles[i].time + tfDurationMs(config.tf) <= timestamp) {
                currentIdx = i;
                break;
            }
        }
        if (currentIdx < 0)
            continue;
        const tfSignals = evaluateTFSignals(config, candles, currentIdx, direction);
        allSignals.push(...tfSignals);
    }
    return calculateConfluenceWithBreakdown(allSignals, customWeights);
}
export type { MTFSignal, ConfluenceResult, MTFSignalConfig, TFRole, SignalType };
