export type InverseBehavior = 'mirror_threshold' | 'flip_compare' | 'flip_geometric' | 'flip_zero_state' | 'flip_signal' | 'neutral';
export const INVERSE_BEHAVIOR: Record<string, InverseBehavior> = {
    rsi: 'mirror_threshold',
    stoch: 'mirror_threshold',
    stoch_rsi: 'mirror_threshold',
    cci: 'mirror_threshold',
    williams_r: 'mirror_threshold',
    mfi: 'mirror_threshold',
    cmo: 'mirror_threshold',
    ultimate_osc: 'mirror_threshold',
    awesome_osc: 'mirror_threshold',
    fisher: 'mirror_threshold',
    connors_rsi: 'mirror_threshold',
    rvi: 'mirror_threshold',
    rvi_vol: 'mirror_threshold',
    volume_rsi: 'mirror_threshold',
    sma: 'flip_compare',
    ema: 'flip_compare',
    wma: 'flip_compare',
    hma: 'flip_compare',
    dema: 'flip_compare',
    tema: 'flip_compare',
    kama: 'flip_compare',
    zlema: 'flip_compare',
    vwma: 'flip_compare',
    macd: 'flip_zero_state',
    ppo: 'flip_zero_state',
    bb: 'flip_geometric',
    keltner: 'flip_geometric',
    donchian: 'flip_geometric',
    vwap: 'flip_geometric',
    fibonacci: 'flip_geometric',
    auto_sr: 'flip_geometric',
    swing_hl: 'flip_geometric',
    equal_hl: 'flip_geometric',
    weekly_monthly_hl: 'flip_geometric',
    camarilla_pivots: 'flip_geometric',
    prev_hl: 'flip_geometric',
    round_numbers: 'flip_geometric',
    pivot_points: 'flip_geometric',
    gap_levels: 'flip_geometric',
    fractal_chaos: 'flip_geometric',
    ichimoku: 'flip_compare',
    parabolic_sar: 'flip_compare',
    supertrend: 'flip_compare',
    adx: 'flip_compare',
    aroon: 'flip_compare',
    linear_reg: 'flip_compare',
    alligator: 'flip_compare',
    bulls_bears: 'flip_compare',
    elder_ray: 'flip_compare',
    balance_power: 'flip_compare',
    eri: 'flip_compare',
    klinger: 'flip_compare',
    dpo: 'flip_compare',
    schaff: 'flip_compare',
    squeeze_mom: 'flip_compare',
    didi_index: 'flip_compare',
    heikin_ashi_osc: 'flip_compare',
    momentum_osc: 'flip_compare',
    roc: 'flip_compare',
    tsi: 'flip_compare',
    dmi_adx: 'flip_compare',
    obv: 'flip_compare',
    cmf: 'flip_compare',
    ad_line: 'flip_compare',
    volume_osc: 'flip_compare',
    rvol: 'flip_compare',
    volume_ma: 'flip_compare',
    pvt: 'flip_compare',
    eom: 'flip_compare',
    nvi: 'flip_compare',
    pvi: 'flip_compare',
    tpv: 'flip_compare',
    wad: 'flip_compare',
    vzo: 'flip_compare',
    atr: 'neutral',
    natr: 'neutral',
    stddev: 'neutral',
    historical_vol: 'neutral',
    bb_width: 'neutral',
    choppiness: 'neutral',
    true_range: 'neutral',
    vix_proxy: 'neutral',
    chaikin_vol: 'neutral',
    ulcer_index: 'neutral',
    mass_index: 'neutral',
    garman_klass: 'neutral',
    yang_zhang: 'neutral',
    volatility_regime: 'neutral',
    hv_ratio: 'neutral',
    pkr: 'neutral',
    vol_stop: 'flip_geometric',
    pat_engulfing: 'flip_signal',
    pat_doji: 'neutral',
    pat_hammer: 'flip_signal',
    pat_pin_bar: 'flip_signal',
    pat_morning_star: 'flip_signal',
    pat_three_ws: 'flip_signal',
    pat_harami: 'flip_signal',
    pat_marubozu: 'flip_signal',
    pat_tweezer: 'flip_signal',
    pat_inside_bar: 'neutral',
    pat_outside_bar: 'flip_signal',
    pat_dark_cloud: 'flip_signal',
    pat_piercing: 'flip_signal',
    pat_spinning_top: 'neutral',
    pat_abandoned_baby: 'flip_signal',
    pat_rising_falling_three: 'flip_signal',
    pat_heikin_trend: 'flip_compare',
    pat_three_line_strike: 'flip_signal',
    pat_kicker: 'flip_signal',
    pat_tasuki_gap: 'flip_signal',
    z_score: 'mirror_threshold',
    percentile_rank: 'mirror_threshold',
    hurst: 'neutral',
    rolling_sharpe: 'neutral',
    correlation: 'neutral',
    beta: 'neutral',
    entropy: 'neutral',
    skewness: 'flip_compare',
    kurtosis: 'neutral',
    fractal_dimension: 'neutral',
    rolling_sortino: 'neutral',
    var_cvar: 'neutral',
    kelly_criterion: 'flip_compare',
    div_rsi: 'flip_signal',
    div_macd: 'flip_signal',
    div_stoch: 'flip_signal',
    div_obv: 'flip_signal',
    div_cci: 'flip_signal',
    div_mfi: 'flip_signal',
    div_rvi: 'flip_signal',
    div_composite: 'flip_signal',
    mtf_trend: 'flip_compare',
    mtf_rsi: 'mirror_threshold',
    mtf_ema: 'flip_compare',
    mtf_structure: 'flip_compare',
    mtf_sr: 'flip_geometric',
    mtf_confluence: 'flip_compare',
    ai_confluence: 'flip_compare',
    level_flip: 'flip_signal',
};
export const DEFAULT_MIRROR_PIVOT = 50;
export const MIRROR_PIVOT: Record<string, number> = {
    cci: 0,
    cmo: 0,
    awesome_osc: 0,
    fisher: 0,
    rvi: 0,
    z_score: 0,
    williams_r: -50,
};
export function mirrorThreshold(indicator: string, value: number): number {
    const pivot = MIRROR_PIVOT[indicator.toLowerCase()] ?? DEFAULT_MIRROR_PIVOT;
    return 2 * pivot - value;
}
const FLIP_PAIRS: Record<string, string> = {
    greater_than: 'less_than',
    less_than: 'greater_than',
    crosses_above: 'crosses_below',
    crosses_below: 'crosses_above',
    above: 'below',
    below: 'above',
    above_zero: 'below_zero',
    below_zero: 'above_zero',
    histogram_positive: 'histogram_negative',
    histogram_negative: 'histogram_positive',
    crosses_above_signal: 'crosses_below_signal',
    crosses_below_signal: 'crosses_above_signal',
    above_upper: 'below_lower',
    below_lower: 'above_upper',
    price_above_upper: 'price_below_lower',
    price_below_lower: 'price_above_upper',
    oversold: 'overbought',
    overbought: 'oversold',
    bullish_signal: 'bearish_signal',
    bearish_signal: 'bullish_signal',
};
const NEUTRAL_CONDITIONS = new Set(['inside_bands', 'squeeze']);
const DIVERGENCE_CONDITIONS = new Set([
    'bull_divergence', 'bear_divergence', 'bullish_divergence', 'bearish_divergence',
]);
const VALUE_MIRRORED = new Set([
    'greater_than', 'less_than', 'crosses_above', 'crosses_below', 'oversold', 'overbought',
]);
export interface InvertedCondition {
    condition: string;
    value: number;
    confident: boolean;
    behavior: InverseBehavior;
}
export function invertCondition(indicator: string, condition: string, value: number): InvertedCondition {
    const ind = indicator.toLowerCase();
    const behavior = INVERSE_BEHAVIOR[ind] ?? 'neutral';
    if (behavior === 'neutral') {
        return { condition, value, confident: false, behavior };
    }
    if (NEUTRAL_CONDITIONS.has(condition)) {
        return { condition, value, confident: false, behavior };
    }
    if (DIVERGENCE_CONDITIONS.has(condition)) {
        return { condition, value, confident: false, behavior };
    }
    const flipped = FLIP_PAIRS[condition];
    if (!flipped) {
        return { condition, value, confident: false, behavior };
    }
    const newValue = behavior === 'mirror_threshold' && VALUE_MIRRORED.has(condition)
        ? mirrorThreshold(ind, value)
        : value;
    return { condition: flipped, value: newValue, confident: true, behavior };
}
