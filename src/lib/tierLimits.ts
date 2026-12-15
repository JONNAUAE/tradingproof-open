export type Tier = 'free' | 'pro' | 'quant';
export interface TierFeatures {
    watchlist_symbols: number;
    alerts_active: number;
    indicators_chart: number;
    strategy_conditions: number;
    strategy_builds_monthly: number;
    backtest_days: number;
    multi_chart_panes: number;
    sync_windows: number;
    mtf_per_month: number;
    optimizer: boolean;
    custom_scripting: boolean;
    device_cap: number;
    live_armed_max: number;
    live_alerts_per_month: number;
    live_alerts_per_day: number;
    live_alerts_per_hour: number;
    live_cooldown_min: number;
    alert_emails_per_day: number;
}
export const TIER_LIMITS: Record<Tier, TierFeatures> = {
    free: {
        watchlist_symbols: Infinity,
        alerts_active: 20,
        indicators_chart: 3,
        strategy_conditions: 3,
        strategy_builds_monthly: 5,
        backtest_days: 92,
        multi_chart_panes: 1,
        sync_windows: 1,
        mtf_per_month: 0,
        optimizer: false,
        custom_scripting: false,
        device_cap: 1,
        live_armed_max: 1,
        live_alerts_per_month: 10,
        live_alerts_per_day: Infinity,
        live_alerts_per_hour: Infinity,
        live_cooldown_min: 60,
        alert_emails_per_day: 0,
    },
    pro: {
        watchlist_symbols: Infinity,
        alerts_active: 50,
        indicators_chart: Infinity,
        strategy_conditions: Infinity,
        strategy_builds_monthly: Infinity,
        backtest_days: 740,
        multi_chart_panes: 2,
        sync_windows: 2,
        mtf_per_month: Infinity,
        optimizer: false,
        custom_scripting: false,
        device_cap: 2,
        live_armed_max: 5,
        live_alerts_per_month: Infinity,
        live_alerts_per_day: 50,
        live_alerts_per_hour: Infinity,
        live_cooldown_min: 5,
        alert_emails_per_day: 50,
    },
    quant: {
        watchlist_symbols: Infinity,
        alerts_active: Infinity,
        indicators_chart: Infinity,
        strategy_conditions: Infinity,
        strategy_builds_monthly: Infinity,
        backtest_days: Infinity,
        multi_chart_panes: 16,
        sync_windows: 4,
        mtf_per_month: Infinity,
        optimizer: true,
        custom_scripting: true,
        device_cap: 4,
        live_armed_max: Infinity,
        live_alerts_per_month: Infinity,
        live_alerts_per_day: 500,
        live_alerts_per_hour: 100,
        live_cooldown_min: 1,
        alert_emails_per_day: 100,
    },
};
export const MODAL_FEATURE_FOR: Record<keyof TierFeatures, string> = {
    watchlist_symbols: 'default',
    alerts_active: 'alerts_cap',
    indicators_chart: 'more_indicators',
    strategy_conditions: 'more_indicators',
    strategy_builds_monthly: 'builder_quota',
    backtest_days: 'backtest_extended',
    multi_chart_panes: 'multi_chart_custom',
    sync_windows: 'multi_chart_custom',
    mtf_per_month: 'multi_timeframe',
    optimizer: 'optimizer',
    custom_scripting: 'custom_indicator',
    device_cap: 'device_cap',
    live_armed_max: 'live_strategy_alert',
    live_alerts_per_month: 'live_strategy_alert',
    live_alerts_per_day: 'live_strategy_alert',
    live_alerts_per_hour: 'live_strategy_alert',
    live_cooldown_min: 'live_strategy_alert',
    alert_emails_per_day: 'live_strategy_alert',
};
export function formatLimit(value: number | boolean): string {
    if (value === false || value === 0)
        return '—';
    if (value === true)
        return '✓';
    if (typeof value === 'number' && !isFinite(value))
        return '∞';
    return String(value);
}
export function hasFeatureAccess(tier: Tier, feature: keyof TierFeatures): boolean {
    const v = TIER_LIMITS[tier][feature];
    if (typeof v === 'boolean')
        return v;
    return v > 0;
}
export function isUnderCap(tier: Tier, feature: keyof TierFeatures, currentCount: number): boolean {
    const cap = TIER_LIMITS[tier][feature];
    if (typeof cap === 'boolean')
        return cap;
    return currentCount < cap;
}
export const BROKER_ACCOUNTS_BY_TIER: Readonly<Record<Tier, number>> = Object.freeze({ free: 0, pro: 1, quant: 2 });
