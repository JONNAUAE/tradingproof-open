export interface OHLCV {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    symbol?: string;
    timeframe?: string;
    confirmed?: boolean;
}
export interface ICTZone {
    top: number;
    bottom: number;
    startIdx: number;
    endIdx: number;
    type: 'bull' | 'bear';
    mitigated?: boolean;
    filled?: boolean;
    color?: string;
    label?: string;
}
export interface VolumeProfileBin {
    price: number;
    low: number;
    high: number;
    volume: number;
    buyVol: number;
    sellVol: number;
}
export interface VolumeNode {
    kind: 'hvn' | 'lvn';
    binIdx: number;
    price: number;
    priceLow: number;
    priceHigh: number;
    volume: number;
    strength: number;
    startIdx: number;
    endIdx: number;
}
export interface VolumeProfileData {
    bins: VolumeProfileBin[];
    poc: number;
    vah: number;
    val: number;
    pocIdx: number;
    vaLowIdx: number;
    vaHighIdx: number;
    startIdx: number;
    endIdx: number;
    binWidth: number;
    nodes?: VolumeNode[];
}
export interface SdZone {
    kind: 'supply' | 'demand';
    top: number;
    bottom: number;
    origin: number;
    binLo: number;
    binHi: number;
    volume: number;
    originIdx: number;
    endIdx: number;
    mitigated: boolean;
}
export interface SdProfileData {
    bins: VolumeProfileBin[];
    poc: number;
    vah: number;
    val: number;
    pocIdx: number;
    vaLowIdx: number;
    vaHighIdx: number;
    startIdx: number;
    endIdx: number;
    binWidth: number;
    supply: SdZone | null;
    demand: SdZone | null;
    sentiment: number;
    buyTotal: number;
    sellTotal: number;
    source: 'tick_rule' | 'polarity' | 'pressure';
    mode: 'visible' | 'rolling' | 'session';
}
export type TpoSessionKind = 'utc_day' | 'asia' | 'london' | 'new_york' | 'custom';
export type TpoLayout = 'letters' | 'blocks';
export interface TpoRow {
    price: number;
    low: number;
    high: number;
    count: number;
    blocks: number[];
    singlePrint: boolean;
    tail: boolean;
}
export interface TpoProfile {
    rows: TpoRow[];
    poc: number;
    vah: number;
    val: number;
    pocIdx: number;
    vaLowIdx: number;
    vaHighIdx: number;
    ibHigh: number;
    ibLow: number;
    ibBlocks: number;
    hi: number;
    lo: number;
    binWidth: number;
    blockCount: number;
    singlePrintCount: number;
    startIdx: number;
    endIdx: number;
    session: TpoSessionKind;
    blockMs: number;
    needsIntraday: boolean;
}
export type LevelFlipRole = 'support' | 'resistance';
export type LevelFlipState = 'forming' | 'active' | 'broken' | 'retest' | 'confirmed' | 'failed' | 'expired';
export interface LevelFlipLevel {
    id: string;
    price: number;
    initialRole: LevelFlipRole;
    role: LevelFlipRole;
    state: LevelFlipState;
    createdIdx: number;
    touches: number;
    brokenIdx?: number;
    breakDir?: 1 | -1;
    retestIdx?: number;
    confirmedIdx?: number;
    lastIdx: number;
}
export interface PatternPoint {
    idx: number;
    time: number;
    price: number;
}
export interface PatternLine {
    a: PatternPoint;
    b: PatternPoint;
    kind: 'upper' | 'lower' | 'neckline';
    dashed?: boolean;
}
export type ChartPatternFamily = 'head_shoulders' | 'inv_head_shoulders' | 'double_top' | 'double_bottom' | 'triangle_asc' | 'triangle_desc' | 'triangle_sym' | 'wedge_rising' | 'wedge_falling' | 'rectangle';
export interface ChartPattern {
    id: string;
    family: ChartPatternFamily;
    name: string;
    direction: 'bull' | 'bear';
    status: 'confirmed' | 'in_progress';
    points: PatternPoint[];
    lines: PatternLine[];
    neckline?: PatternLine;
    accuracy: number;
    height: number;
    target: number;
    breakoutLevel: number;
    breakoutIdx?: number;
    startIdx: number;
    endIdx: number;
    pivotIdxs: number[];
}
export interface IndicatorResult {
    id: string;
    values: Record<string, (number | null)[]>;
    zones?: Record<string, ICTZone[]>;
    profile?: VolumeProfileData;
    profiles?: VolumeProfileData[];
    patterns?: ChartPattern[];
    sdProfile?: SdProfileData;
    tpo?: TpoProfile;
    levels?: LevelFlipLevel[];
}
export interface StrategyCondition {
    id: string;
    indicator: string;
    params: Record<string, any>;
    condition: 'crosses_above' | 'crosses_below' | 'greater_than' | 'less_than' | 'equals' | 'between';
    value?: number;
    value2?: number;
    target?: {
        indicator: string;
        params: Record<string, any>;
    };
}
export interface StrategyConfig {
    id?: string;
    name: string;
    asset_class: 'crypto' | 'stocks' | 'forex';
    timeframe: '1m' | '5m' | '15m' | '1h' | '4h' | '1D' | '1W';
    symbol?: string;
    entry_rules: {
        operator: 'AND' | 'OR';
        conditions: StrategyCondition[];
    };
    exit_rules: {
        take_profit: {
            type: 'atr_multiple' | 'percent' | 'fixed';
            value: number;
        };
        stop_loss: {
            type: 'atr_multiple' | 'percent' | 'fixed';
            value: number;
        };
        trailing?: {
            enabled: boolean;
            activate_at_atr?: number;
        };
        time_exit?: {
            max_bars: number;
        };
    };
    risk: {
        position_size_pct: number;
        max_drawdown_pct: number;
        max_daily_trades: number;
    };
    filters?: {
        adx_min?: number;
        session?: {
            start: string;
            end: string;
            tz: string;
        };
        avoid_days?: number[];
        regime?: ('trending' | 'ranging' | 'volatile')[];
    };
    ai_integration?: {
        enabled: boolean;
        endpoint?: string;
        request_confirmation: boolean;
        show_confluence: boolean;
    };
}
export interface Trade {
    id: number;
    entry_time: number;
    exit_time: number;
    entry_price: number;
    exit_price: number;
    direction: 'long' | 'short';
    size: number;
    pnl: number;
    pnl_pct: number;
    exit_reason: 'take_profit' | 'stop_loss' | 'trailing' | 'signal' | 'timeout';
}
export interface BacktestMetrics {
    total_trades: number;
    win_rate: number;
    profit_factor: number;
    net_profit_pct: number;
    max_drawdown: number;
    sharpe_ratio: number | null;
    psr?: number | null;
    sortino_ratio?: number | null;
    calmar_ratio?: number | null;
    expectancy: number;
    avg_win: number;
    avg_loss: number;
    largest_win: number;
    largest_loss: number;
    long_trades?: number;
    short_trades?: number;
    long_wins?: number;
    short_wins?: number;
    total_fees_paid?: number;
    total_slippage_paid?: number;
    total_spread_paid?: number;
    ruined?: boolean;
    ruined_at?: number;
}
export type PositionSizingMode = 'fixed_dollar' | 'fixed_pct' | 'compounding_pct';
export interface BacktestConfig {
    account_size: number;
    position_sizing_mode: PositionSizingMode;
    position_size_value: number;
    fee_pct: number;
    slippage_pct: number;
    enable_short: boolean;
    max_drawdown_stop_pct?: number;
    max_daily_trades_cap?: number;
    trailing_stop_atr_mult?: number;
    cooldown_after_loss_bars?: number;
    skip_weekends?: boolean;
    skip_news_events?: boolean;
    spread_price?: number;
    slippage_price?: number;
    cost_mode?: 'auto' | 'custom';
    cost_source?: 'market' | 'strategy' | 'request';
}
export const DEFAULT_BACKTEST_CONFIG: BacktestConfig = {
    account_size: 10000,
    position_sizing_mode: 'fixed_pct',
    position_size_value: 1,
    fee_pct: 0.001,
    slippage_pct: 0.0005,
    enable_short: false,
    cooldown_after_loss_bars: 0,
    skip_weekends: false,
    skip_news_events: false,
};
export interface MonteCarloResult {
    p5: number;
    p25: number;
    p50: number;
    p75: number;
    p95: number;
    p_ruin: number;
}
export interface BacktestResult {
    strategy_id?: string;
    metrics: BacktestMetrics;
    trades: Trade[];
    equity_curve: number[];
    monte_carlo?: MonteCarloResult;
}
export interface AIAnalysisRequest {
    symbol: string;
    timeframe: string;
    market_regime: 'trending' | 'ranging' | 'volatile';
    candles: OHLCV[];
    indicators: Record<string, (number | null)[]>;
    active_strategy?: StrategyConfig;
    backtest_summary?: Partial<BacktestMetrics>;
}
export interface AIStrategySuggestion {
    parameter: string;
    current_value?: any;
    suggested?: any;
    reason: string;
    impact: 'high' | 'medium' | 'low';
}
export interface AIIndicatorSnapshot {
    rsi?: number;
    stoch_k?: number;
    stoch_d?: number;
    macd?: number;
    macd_hist?: number;
    adx?: number;
    atr?: number;
    atr_pct?: number;
    ema21?: number;
    ema50?: number;
    bb_upper?: number;
    bb_lower?: number;
    support?: number[];
    resistance?: number[];
    volume_ratio?: number;
    [key: string]: number | number[] | undefined;
}
export interface AIAnalysisResponse {
    confluence_score: number;
    recommendation: 'strong_long' | 'long' | 'neutral' | 'short' | 'strong_short';
    confidence: number;
    strategy_suggestions: AIStrategySuggestion[];
    risk_warnings: string[];
    narrative: string;
    fallback?: boolean;
    indicators?: AIIndicatorSnapshot;
}
export interface WSCandle extends OHLCV {
    confirmed: boolean;
}
export type MarketRegime = 'trending' | 'ranging' | 'volatile';
export type TFRole = 'CONTEXT' | 'DIRECTION' | 'SETUP' | 'TRIGGER' | 'NOISE';
export interface MTFDataBundle {
    symbol: string;
    timeframes: Record<string, OHLCV[]>;
    fetchedAt: number;
}
export interface MTFTimeframeConfig {
    tf: string;
    role: TFRole;
}
export type SignalType = 'trend_alignment' | 'indicator_confirm' | 'drawing_zone_touch' | 'candle_pattern' | 'ema_cross' | 'imbalance_reach' | 'stoch_extreme' | 'trendline_touch';
export interface MTFSignal {
    type: SignalType;
    tfRole: TFRole;
    tf: string;
    strength: number;
    label?: string;
}
export interface ConfluenceResult {
    score: number;
    signals: MTFSignal[];
    breakdown: Record<string, number>;
}
export interface MTFSignalConfig {
    tf: string;
    role: TFRole;
    indicatorConfigs?: Array<{
        id: string;
        params: Record<string, unknown>;
    }>;
    drawingRoles?: Record<string, SignalType>;
}
export type TraderProfileId = 'indicator_trader' | 'price_action_trader' | 'sr_drawing_trader' | 'hybrid_trader';
export interface TraderProfile {
    id: TraderProfileId;
    description: string;
    tfRoles: Record<string, TFRole>;
    signalWeights: Partial<Record<SignalType, number>>;
    confluenceMinScore: number;
    supportsSequentialOps?: boolean;
}
export interface MTFOperation {
    id: string;
    direction: 'long' | 'short';
    role: 'counter_trend' | 'with_trend';
    entry: {
        triggerTF: string;
        confluenceMinScore?: number;
        pattern?: string;
        zone?: string;
    };
    exit: {
        target?: string | number;
        stopLoss: string | number;
        rrMin?: number;
    };
    onComplete?: {
        activates: string;
        condition: 'target_reached' | 'zone_reached' | 'manual';
    };
}
export interface MTFStrategy {
    id?: string;
    name: string;
    symbol: string;
    timeframes: MTFTimeframeConfig[];
    signalWeights: Partial<Record<SignalType, number>>;
    confluenceMinScore: number;
    operations: MTFOperation[];
    supportsSequentialOps?: boolean;
    traderProfile?: TraderProfileId;
}
export interface MTFTrade {
    tradeId: string;
    entry_time: number;
    exit_time: number;
    entry_price: number;
    exit_price: number;
    take_profit: number;
    stop_loss: number;
    direction: 'long' | 'short';
    pnl: number;
    pnl_pct: number;
    mtf_score: number;
    won: boolean;
}
export interface MTFBacktestResults {
    totalTrades: number;
    winRate: number;
    sharpeRatio: number | null;
    psr: number | null;
    maxDrawdown: number;
    netPnl: number;
    equityCurve: number[];
    ruined?: boolean;
    ruinedAt?: number;
    trades?: MTFTrade[];
    confluenceScoreDistribution: {
        byTrade: Array<{
            tradeId: string;
            score: number;
            won: boolean;
        }>;
        avgWinnerScore: number;
        avgLoserScore: number;
        optimalThreshold: number;
    };
    tfContribution: Record<string, {
        signalsFired: number;
        avgContribution: number;
        criticalForWins: number;
    }>;
    sequentialOpStats?: {
        op1CompleteRate: number;
        op2ActivationRate: number;
        combinedRR: number;
    };
    bestTFCombination: string[];
    worstSignalType: SignalType | null;
    configUsed?: BacktestConfig;
    longTrades?: number;
    shortTrades?: number;
    longWins?: number;
    shortWins?: number;
    totalFeesPaid?: number;
    totalSlippagePaid?: number;
    totalSpreadPaid?: number;
}
export type WFOMode = 'rolling' | 'anchored';
export type WFOVerdict = 'robust' | 'marginal' | 'overfit' | 'na';
export interface WFOConfig {
    windows: number;
    isRatio: number;
    mode: WFOMode;
    sl_range: number[];
    tp_range: number[];
    risk_range: number[];
}
export interface WFOWindowResult {
    window: number;
    is_start: number;
    is_end: number;
    oos_start: number;
    oos_end: number;
    chosen: {
        sl_mult: number;
        tp_mult: number;
        risk_pct: number;
    };
    is_metrics: BacktestMetrics;
    oos_metrics: BacktestMetrics;
    oos_equity: number[];
}
export interface WFOResult {
    windows: WFOWindowResult[];
    stitched_oos_equity: number[];
    walk_forward_efficiency: number | null;
    aggregate_oos_metrics: BacktestMetrics;
    verdict: WFOVerdict;
    total_combinations: number;
}
export interface StrategyRule {
    id: string;
    indicator: string;
    condition: 'crosses_above' | 'crosses_below' | 'greater_than' | 'less_than' | 'equals' | 'between';
    value: number;
    value2?: number;
}
export interface UnifiedStrategy {
    id: string;
    name: string;
    symbol: string;
    created_at: string;
    updated_at: string;
    type: 'regular' | 'mtf' | 'unified';
    entry_rules: StrategyRule[];
    exit_rules?: {
        stop_loss?: number;
        take_profit?: number;
    };
    risk?: {
        rr?: number;
        sl_pct?: number;
        position_size_pct?: number;
    };
    timeframe?: string;
    mtf_config?: {
        tf_roles: Record<string, TFRole>;
        signal_weights: Partial<Record<SignalType, number>>;
        confluence_min: number;
        operations: MTFOperation[];
    };
    nlp_description?: string;
}
export type Tier = 'free' | 'pro' | 'quant';
export type VerifiedScope = '3m' | '2y' | 'since2017';
export const VERIFIED_SCOPE_FOR_TIER: Record<Tier, VerifiedScope> = {
    free: '3m',
    pro: '2y',
    quant: 'since2017',
};
export interface CommunityProfile {
    id: string;
    user_id: string;
    handle: string;
    display_name: string | null;
    avatar_url: string | null;
    bio: string | null;
    created_at: string;
    updated_at: string;
}
export type CommunityPostType = 'strategy' | 'analysis' | 'text' | 'story' | 'composite';
export interface CommunityPost {
    id: string;
    author_id: string;
    type: CommunityPostType;
    title: string | null;
    content: string;
    strategy_ref: string | null;
    composite_ref?: string | null;
    composite_version?: number | null;
    created_at: string;
    updated_at: string;
}
export interface CommunityComment {
    id: string;
    post_id: string;
    author_id: string;
    content: string;
    created_at: string;
}
export interface CommunityFollow {
    id: string;
    follower_id: string;
    following_id: string;
    created_at: string;
}
export interface CommunityMessage {
    id: string;
    from_id: string;
    to_id: string;
    content: string;
    read: boolean;
    created_at: string;
}
export interface VerifiedScore {
    id: string;
    user_id: string;
    strategy_id: string;
    backtest_result_id: string | null;
    symbol: string;
    timeframe: string;
    scope: VerifiedScope;
    tier: Tier;
    score: number;
    metrics: BacktestMetrics;
    computed_at: string;
}
export type XpEventType = 'post_published' | 'comment_posted' | 'strategy_verified' | 'follower_gained' | 'forward_hit' | 'challenge_won' | 'weekly_highlight' | 'monthly_highlight' | 'moderation_penalty' | 'post_deleted';
export interface CommunityXpEvent {
    id: string;
    user_id: string;
    event_type: XpEventType;
    xp: number;
    ref_id: string | null;
    meta: Record<string, unknown> | null;
    created_at: string;
}
export interface CommunityReward {
    id: string;
    unlocked_at: string;
}
export interface CommunityUserLevel {
    id: string;
    user_id: string;
    xp_total: number;
    level: number;
    rewards: CommunityReward[];
    created_at: string;
    updated_at: string;
}
export type CommunityReportTargetType = 'post' | 'comment' | 'profile' | 'message';
export type CommunityReportStatus = 'open' | 'reviewed' | 'actioned' | 'dismissed';
export type CommunityReportReason = 'spam' | 'scam' | 'impersonation' | 'abuse' | 'other';
export interface CommunityReport {
    id: string;
    reporter_id: string;
    target_type: CommunityReportTargetType;
    target_id: string;
    reason: CommunityReportReason;
    details: string | null;
    status: CommunityReportStatus;
    created_at: string;
}
export interface CommunityBlock {
    id: string;
    blocker_id: string;
    blocked_id: string;
    created_at: string;
}
export type CommunityFeatureFlagName = 'sell_enabled' | 'betting_enabled' | 'real_pnl_enabled';
export const COMMUNITY_MONEY_FLAGS: readonly CommunityFeatureFlagName[] = [
    'sell_enabled',
    'betting_enabled',
    'real_pnl_enabled',
];
export interface CommunityFeatureFlag {
    flag: CommunityFeatureFlagName;
    enabled: boolean;
    note: string | null;
    updated_at: string;
}
export * from './derivatives';
export * from './symbols';
export * from './broker';
export * from './timeframes';
export * from './orderflow';
export * from './orderflow2';
export * from './orderflow2Sessions';
export type N3Origin = 'ui' | 'proof' | 'mcp' | 'import';
export type CompositeFaceKind = 'layout' | 'layers' | 'placements' | 'drawings' | 'alerts' | 'strategy' | 'appearance' | 'grid';
export type FaceStatus = 'applied' | 'already' | 'confirmation_required' | 'skipped' | 'error';
export interface PerFaceResult {
    face: CompositeFaceKind;
    status: FaceStatus;
    code?: string;
    hint?: string;
    id?: string;
    request_id?: string;
}
export interface CompositeSummary {
    id: string;
    name: string;
    description: string | null;
    symbol: string;
    timeframe: string;
    version: number;
    faces: CompositeFaceKind[];
    visibility: 'private' | 'community';
    origin: N3Origin;
    origin_model: string | null;
    author_id: string;
    forked_from: string | null;
    is_favorite: boolean;
    size_bytes: number;
    verified: null;
    created_at: string;
    updated_at: string;
}
export interface Composite extends CompositeSummary {
    layout: unknown;
    layers: unknown | null;
    placements: PlacementState | null;
    drawings: unknown[] | null;
    alert_rules: CompositeAlertRule[];
    strategy_refs: string[];
    custom_refs: string[];
}
export type CompositeAlertRule = {
    kind: 'price';
    condition: 'above' | 'below';
    price: number;
    label?: string;
} | {
    kind: 'footprint';
    condition: unknown;
    cool_down_min?: number;
};
export interface SaveCompositeInput {
    name: string;
    description?: string;
    symbol: string;
    timeframe: string;
    action_id?: string;
    faces: {
        layout?: unknown;
        layers?: unknown;
        placements?: PlacementState;
        drawings?: unknown[];
        alert_rules?: CompositeAlertRule[];
        strategy_refs?: string[];
        custom_refs?: string[];
        appearance?: unknown;
        grid?: unknown;
    };
}
export interface ApplyCompositeInput {
    id: string;
    action_id: string;
    target_symbol?: string;
    target_tf?: string;
    faces?: CompositeFaceKind[];
    mode?: 'merge' | 'replace';
}
export interface ApplyCompositeResult {
    action_id: string;
    per_face: PerFaceResult[];
    object_ids: Record<string, string[]>;
}
export interface PaneLayoutState {
    order: string[];
    heights: Record<string, number>;
    volume: {
        visible: boolean;
        heightPx: number;
        position: 'overlay' | 'bottom' | 'top';
    };
}
export interface LayerPlacement {
    pane: 'main' | 'vol' | number;
    side: 'left' | 'right';
    widthPct: number;
    zOverride?: number;
}
export interface PlacementState {
    paneLayout?: PaneLayoutState;
    layers: Record<string, LayerPlacement>;
}
export interface HumanConfirmationSummary {
    id: string;
    action: 'arm_strategy' | 'delete_strategy_force' | 'delete_custom_force' | 'apply_composite_replace' | 'publish_composite';
    status: 'pending' | 'confirmed' | 'rejected' | 'expired' | 'executed' | 'failed';
    summary: string;
    origin_channel: 'ui' | 'proof' | 'mcp_api_key' | 'mcp_oauth';
    expires_at: string;
    created_at: string;
}
export interface UsageMe {
    days: number;
    today: {
        weighted_tokens: number;
        cap: number | null;
        resets_at: string;
    };
    by_day: Array<{
        day: string;
        weighted_tokens: number;
        turns: number;
    }>;
    by_model: Array<{
        model: string;
        weighted_tokens: number;
        turns: number;
    }>;
    by_channel: Array<{
        channel: 'chat' | 'voice';
        weighted_tokens: number;
    }>;
    mcp: Array<{
        tool: string;
        credential_kind: string;
        calls: number;
        units: number;
        rejected: number;
    }>;
}
export interface BacktestCompareResult {
    rows: Array<{
        result_id: string;
        strategy_id: string;
        name: string;
        symbol: string;
        timeframe: string;
        window_start: string;
        window_end: string;
        clamped: boolean;
        metrics: Record<string, number | null>;
    }>;
    disclaimer: string;
}
export interface AlgorithmExportFile {
    kind: 'tradingproof.algorithm';
    fileVersion: 1;
    exportedAt: string;
    name: string;
    indicators: Array<{
        id: string;
        name: string;
        kind: 'formula' | 'code';
        formula?: string;
        code?: string;
        params: unknown;
        style: unknown;
    }>;
    strategy: unknown | null;
    guide_md: string;
    port_guide: string;
    disclaimers: {
        template1: string;
        template3: string;
        template11: string;
    };
}
export interface N3Capabilities {
    v: 1;
    openTiers: boolean;
    mcpOpenTiers: false;
    proofGa: boolean;
    composites: true;
    strategyTools: boolean;
    liveCustoms: boolean;
    liveArm: boolean;
    directArm: boolean;
    sandbox: boolean;
    liveBar?: boolean;
    liveBarMarkets?: {
        symbols: string[];
        timeframes: string[];
    };
    usage: boolean;
    proofTokens?: boolean;
    alertCap: boolean;
    paneLayout: boolean;
    placementTools: boolean;
    indexSymbols: boolean;
    tier: 'free' | 'pro' | 'quant';
    caps: {
        customIndicators: number | null;
        composites: number | null;
        alertsActive: number | null;
        liveArmedMax: number | null;
        pendingConfirmations: number | null;
        importSharePerHour: number | null;
    };
}
export * from './drawObjects';
export * from './proofTokens';
export * from './proofNetwork';
export * from './proofNetworkMoney';
export * from './candleContinuity';
export * from './brokerTimeframes';
export * from './executionCosts';
export * from './displayCurrency';
export * from './screener';
export * from './tradingDayGrid';
export * from './candleClientCompat';
export * from './candleCorrection';
