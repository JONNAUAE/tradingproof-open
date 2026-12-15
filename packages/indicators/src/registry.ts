export interface IndicatorMeta {
    id: string;
    name: string;
    category: IndicatorCategory;
    description: string;
    outputs: string[];
    params: IndicatorParam[];
    defaultVisible: boolean;
    render?: IndicatorRenderMeta;
}
export interface IndicatorRenderMeta {
    bands?: Array<{
        upper: string;
        lower: string;
        alpha?: number;
        bullColor?: string;
        bearColor?: string;
    }>;
    series?: Record<string, {
        width?: number;
        dash?: number[];
        alpha?: number;
        hidden?: boolean;
    }>;
    shift?: Record<string, number | {
        param: string;
        negate?: boolean;
    }>;
    directional?: Array<{
        key: string;
        dirKey: string;
        upColor?: string;
        downColor?: string;
        flipMarkers?: boolean;
    }>;
    levelLabels?: Array<{
        key: string;
        label?: string;
    }>;
    histogram?: {
        key: string;
        mode?: 'sign' | 'delta';
    };
    paneLevels?: Array<{
        value: number;
        label?: string;
    }>;
    dots?: string[];
    seriesColors?: Record<string, string>;
    styleTab?: {
        params?: string[];
    };
}
export interface IndicatorParam {
    key: string;
    label: string;
    type: 'number' | 'boolean' | 'select';
    default: number | boolean | string;
    min?: number;
    max?: number;
    step?: number;
    options?: string[];
}
export type IndicatorCategory = 'trend' | 'momentum' | 'volatility' | 'volume' | 'levels' | 'patterns' | 'statistical' | 'divergence' | 'mtf' | 'ai' | 'custom';
const TREND: IndicatorMeta[] = [
    {
        id: 'sma', name: 'Simple Moving Average', category: 'trend',
        description: 'Arithmetic mean of closing prices over N periods',
        outputs: ['sma'], defaultVisible: true,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 500 }]
    },
    {
        id: 'ema', name: 'Exponential Moving Average', category: 'trend',
        description: 'Weighted average giving more weight to recent prices',
        outputs: ['ema'], defaultVisible: true,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 21, min: 2, max: 500 }]
    },
    {
        id: 'wma', name: 'Weighted Moving Average', category: 'trend',
        description: 'Linear weighted MA — recent bars have higher weight',
        outputs: ['wma'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 500 }]
    },
    {
        id: 'hma', name: 'Hull Moving Average', category: 'trend',
        description: 'Alan Hull MA — reduces lag significantly vs SMA/EMA',
        outputs: ['hma'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 500 }]
    },
    {
        id: 'dema', name: 'Double EMA', category: 'trend',
        description: 'DEMA = 2*EMA - EMA(EMA) — reduced lag',
        outputs: ['dema'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 21, min: 2, max: 500 }]
    },
    {
        id: 'tema', name: 'Triple EMA', category: 'trend',
        description: 'TEMA = 3*EMA - 3*EMA(EMA) + EMA(EMA(EMA))',
        outputs: ['tema'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 21, min: 2, max: 500 }]
    },
    {
        id: 'kama', name: 'Kaufman Adaptive MA', category: 'trend',
        description: 'Adapts speed based on market noise (Efficiency Ratio)',
        outputs: ['kama'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 10, min: 2, max: 500 },
            { key: 'fast', label: 'Fast EMA', type: 'number', default: 2, min: 2, max: 50 },
            { key: 'slow', label: 'Slow EMA', type: 'number', default: 30, min: 5, max: 200 }
        ]
    },
    {
        id: 'zlema', name: 'Zero-Lag EMA', category: 'trend',
        description: 'EMA with zero-lag correction using double-smoothed difference',
        outputs: ['zlema'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 21, min: 2, max: 500 }]
    },
    {
        id: 'vwma', name: 'Volume Weighted MA', category: 'trend',
        description: 'Moving average weighted by volume',
        outputs: ['vwma'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 500 }]
    },
    {
        id: 'vwap', name: 'VWAP', category: 'trend',
        description: 'Volume Weighted Average Price — intraday reference average',
        outputs: ['vwap', 'upper1', 'lower1', 'upper2', 'lower2', 'upper3', 'lower3'], defaultVisible: true,
        params: [
            { key: 'anchor_period', label: 'Anchor', type: 'select', default: 'session', options: ['session', 'week', 'month'] },
            { key: 'source', label: 'Source', type: 'select', default: 'hlc3', options: ['hlc3', 'close', 'hl2'] },
            { key: 'bands', label: 'Show Bands', type: 'boolean', default: true },
            { key: 'multiplier', label: 'Band Mult', type: 'number', default: 1, min: 0.5, max: 3, step: 0.1 }
        ],
        render: {
            bands: [
                { upper: 'upper1', lower: 'lower1', alpha: 0.06 },
                { upper: 'upper2', lower: 'lower2', alpha: 0.04 },
                { upper: 'upper3', lower: 'lower3', alpha: 0.03 },
            ],
            series: {
                upper1: { width: 0.8, dash: [4, 3] }, lower1: { width: 0.8, dash: [4, 3] },
                upper2: { width: 0.8, dash: [2, 3], alpha: 0.6 }, lower2: { width: 0.8, dash: [2, 3], alpha: 0.6 },
                upper3: { width: 0.8, dash: [2, 3], alpha: 0.4 }, lower3: { width: 0.8, dash: [2, 3], alpha: 0.4 },
            },
        }
    },
    {
        id: 'bb', name: 'Bollinger Bands', category: 'trend',
        description: 'Volatility envelope: middle SMA ± N standard deviations',
        outputs: ['upper', 'middle', 'lower', 'width', 'pct_b'], defaultVisible: true,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 500 },
            { key: 'stddev', label: 'Std Dev', type: 'number', default: 2, min: 0.5, max: 5, step: 0.1 }
        ],
        render: {
            bands: [{ upper: 'upper', lower: 'lower', alpha: 0.06 }],
            series: {
                upper: { width: 0.8, dash: [4, 3] }, lower: { width: 0.8, dash: [4, 3] },
                middle: { width: 1 },
                width: { hidden: true }, pct_b: { hidden: true },
            },
        }
    },
    {
        id: 'keltner', name: 'Keltner Channels', category: 'trend',
        description: 'ATR-based channel around an EMA',
        outputs: ['upper', 'middle', 'lower'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 500 },
            { key: 'atr_mult', label: 'ATR Mult', type: 'number', default: 2, min: 0.5, max: 5, step: 0.1 },
            { key: 'atr_period', label: 'ATR Period', type: 'number', default: 10, min: 2, max: 50 }
        ],
        render: {
            bands: [{ upper: 'upper', lower: 'lower', alpha: 0.05 }],
            series: { upper: { width: 0.8, dash: [4, 3] }, lower: { width: 0.8, dash: [4, 3] }, middle: { width: 1 } },
        }
    },
    {
        id: 'donchian', name: 'Donchian Channels', category: 'trend',
        description: 'N-period high and low channel — original turtle trading system',
        outputs: ['upper', 'middle', 'lower'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 500 }],
        render: {
            bands: [{ upper: 'upper', lower: 'lower', alpha: 0.05 }],
            series: { upper: { width: 0.8 }, lower: { width: 0.8 }, middle: { width: 1, dash: [4, 3] } },
        }
    },
    {
        id: 'ichimoku', name: 'Ichimoku Cloud', category: 'trend',
        description: 'Japanese system: Tenkan, Kijun, Senkou A/B, Chikou — the drawing can change as new candles arrive (the Chikou of the last Kijun candles fills in); strategies use the value known on each candle',
        outputs: ['tenkan', 'kijun', 'senkou_a', 'senkou_b', 'chikou'], defaultVisible: false,
        params: [
            { key: 'tenkan', label: 'Tenkan', type: 'number', default: 9, min: 2, max: 50 },
            { key: 'kijun', label: 'Kijun', type: 'number', default: 26, min: 5, max: 100 },
            { key: 'senkou', label: 'Senkou B', type: 'number', default: 52, min: 10, max: 200 }
        ],
        render: {
            bands: [{
                    upper: 'senkou_a', lower: 'senkou_b', alpha: 0.08,
                    bullColor: '#3FB950', bearColor: '#F85149',
                }],
            shift: {
                senkou_a: { param: 'kijun' },
                senkou_b: { param: 'kijun' },
                chikou: { param: 'kijun', negate: true },
            },
            seriesColors: {
                tenkan: '#58A6FF', kijun: '#F85149',
                senkou_a: '#F0B90B', senkou_b: '#A371F7', chikou: '#3FB950',
            },
            series: {
                tenkan: { width: 1 }, kijun: { width: 1 },
                senkou_a: { width: 0.8, alpha: 0.7 }, senkou_b: { width: 0.8, alpha: 0.7 },
                chikou: { width: 1, dash: [3, 3], alpha: 0.8 },
            },
        }
    },
    {
        id: 'parabolic_sar', name: 'Parabolic SAR', category: 'trend',
        description: 'Stop-and-reverse dots — trailing stop system by Wilder',
        outputs: ['sar'], defaultVisible: false,
        params: [
            { key: 'step', label: 'Step', type: 'number', default: 0.02, min: 0.001, max: 0.1, step: 0.001 },
            { key: 'max', label: 'Max AF', type: 'number', default: 0.2, min: 0.05, max: 0.5, step: 0.01 }
        ],
        render: { dots: ['sar'] }
    },
    {
        id: 'supertrend', name: 'SuperTrend', category: 'trend',
        description: 'ATR-based trend follower — popular in crypto markets 2024-2026',
        outputs: ['supertrend', 'direction'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 7, min: 1, max: 50 },
            { key: 'multiplier', label: 'Multiplier', type: 'number', default: 3, min: 1, max: 10, step: 0.1 }
        ],
        render: {
            directional: [{
                    key: 'supertrend', dirKey: 'direction',
                    upColor: '#3FB950', downColor: '#F85149', flipMarkers: true,
                }],
            series: { supertrend: { hidden: true }, direction: { hidden: true } },
        }
    },
    {
        id: 'adx', name: 'ADX / DMI', category: 'trend',
        description: 'Directional Movement Index — trend strength (ADX) + direction (+DI/-DI)',
        outputs: ['adx', 'di_plus', 'di_minus'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 100 }]
    },
    {
        id: 'aroon', name: 'Aroon', category: 'trend',
        description: 'Measures bars since recent N-period high/low — trend detection',
        outputs: ['aroon_up', 'aroon_down', 'aroon_osc'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 25, min: 2, max: 200 }]
    },
    {
        id: 'linear_reg', name: 'Linear Regression', category: 'trend',
        description: 'Least-squares line through closing prices over N periods',
        outputs: ['value', 'upper', 'lower', 'r2'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 200 },
            { key: 'source', label: 'Source', type: 'select', default: 'close', options: ['close', 'hl2', 'hlc3'] },
            { key: 'stddev_mult', label: 'σ Mult', type: 'number', default: 2, min: 0.5, max: 5, step: 0.1 }
        ],
        render: { bands: [{ upper: 'upper', lower: 'lower', alpha: 0.05 }], series: { upper: { width: 0.8, dash: [4, 3] }, lower: { width: 0.8, dash: [4, 3] }, value: { width: 1.2 }, r2: { hidden: true } } }
    },
    {
        id: 'alligator', name: "Williams Alligator", category: 'trend',
        description: 'Bill Williams 3-SMMA system: Jaw(13), Teeth(8), Lips(5)',
        outputs: ['jaw', 'teeth', 'lips'], defaultVisible: false,
        params: [
            { key: 'jaw_period', label: 'Jaw', type: 'number', default: 13, min: 2, max: 50 },
            { key: 'teeth_period', label: 'Teeth', type: 'number', default: 8, min: 2, max: 50 },
            { key: 'lips_period', label: 'Lips', type: 'number', default: 5, min: 2, max: 50 }
        ]
    },
    {
        id: 'fractal_chaos', name: 'Fractal Chaos Bands', category: 'trend',
        description: "Bands at the last Bill Williams fractals (high and low) within the period; the period's high or low when there is none",
        outputs: ['upper', 'lower'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 3, max: 100 }]
    },
    {
        id: 'pivot_points', name: 'Pivot Points', category: 'trend',
        description: 'Classic, Fibonacci, Camarilla, Woodie or DeMark pivot levels — from the previous day (UTC; strategies, alerts and the API use the New York trading day for Forex and metals; the previous bar on 1D and higher charts)',
        outputs: ['pp', 'r1', 'r2', 'r3', 's1', 's2', 's3'], defaultVisible: false,
        params: [
            { key: 'type', label: 'Type', type: 'select', default: 'classic',
                options: ['classic', 'fibonacci', 'camarilla', 'woodie', 'demark'] }
        ]
    }
];
const MOMENTUM: IndicatorMeta[] = [
    {
        id: 'rsi', name: 'RSI', category: 'momentum',
        description: 'Relative Strength Index — overbought/oversold oscillator by Wilder',
        outputs: ['rsi'], defaultVisible: true,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 200 }]
    },
    {
        id: 'stoch', name: 'Stochastic', category: 'momentum',
        description: '%K and %D oscillator — position within recent range',
        outputs: ['k', 'd'], defaultVisible: false,
        params: [
            { key: 'k_period', label: '%K Period', type: 'number', default: 14, min: 1, max: 100 },
            { key: 'd_period', label: '%D Period', type: 'number', default: 3, min: 1, max: 50 },
            { key: 'slowing', label: 'Slowing', type: 'number', default: 3, min: 1, max: 20 }
        ]
    },
    {
        id: 'stoch_rsi', name: 'Stochastic RSI', category: 'momentum',
        description: 'Stochastic of RSI values — higher sensitivity oscillator',
        outputs: ['k', 'd', 'kd_hist'], defaultVisible: false,
        params: [
            { key: 'rsi_period', label: 'RSI Period', type: 'number', default: 14, min: 2, max: 100 },
            { key: 'stoch_period', label: 'Stoch Period', type: 'number', default: 14, min: 2, max: 100 },
            { key: 'k_period', label: '%K', type: 'number', default: 3, min: 1, max: 20 },
            { key: 'd_period', label: '%D', type: 'number', default: 3, min: 1, max: 20 }
        ],
        render: {
            seriesColors: { k: '#3FB950', d: '#F85149' },
            histogram: { key: 'kd_hist', mode: 'sign' },
            paneLevels: [{ value: 20 }, { value: 80 }]
        }
    },
    {
        id: 'macd', name: 'MACD', category: 'momentum',
        description: 'Moving Average Convergence Divergence — trend + momentum hybrid',
        outputs: ['macd', 'signal', 'histogram'], defaultVisible: true,
        params: [
            { key: 'fast', label: 'Fast', type: 'number', default: 12, min: 2, max: 100 },
            { key: 'slow', label: 'Slow', type: 'number', default: 26, min: 5, max: 200 },
            { key: 'signal', label: 'Signal', type: 'number', default: 9, min: 2, max: 50 }
        ]
    },
    {
        id: 'cci', name: 'CCI', category: 'momentum',
        description: 'Commodity Channel Index — deviation from mean price',
        outputs: ['cci'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 200 }]
    },
    {
        id: 'williams_r', name: "Williams %R", category: 'momentum',
        description: 'Momentum oscillator — inverse of stochastic',
        outputs: ['wr'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 200 }]
    },
    {
        id: 'roc', name: 'Rate of Change', category: 'momentum',
        description: 'Price change % over N periods',
        outputs: ['roc'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 12, min: 1, max: 200 }]
    },
    {
        id: 'momentum_osc', name: 'Momentum', category: 'momentum',
        description: 'Raw price momentum: Close - Close[n]',
        outputs: ['momentum'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 10, min: 1, max: 200 }]
    },
    {
        id: 'mfi', name: 'Money Flow Index', category: 'momentum',
        description: 'Volume-weighted RSI — detects buying/selling pressure',
        outputs: ['mfi'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 100 }]
    },
    {
        id: 'awesome_osc', name: 'Awesome Oscillator', category: 'momentum',
        description: 'Bill Williams: 5-SMA minus 34-SMA of midpoints',
        outputs: ['ao'], defaultVisible: false,
        params: [
            { key: 'fast', label: 'Fast', type: 'number', default: 5, min: 2, max: 50 },
            { key: 'slow', label: 'Slow', type: 'number', default: 34, min: 5, max: 200 }
        ],
        render: { histogram: { key: 'ao', mode: 'delta' }, paneLevels: [{ value: 0 }], seriesColors: { ao: '#3FB950' } }
    },
    {
        id: 'tsi', name: 'True Strength Index', category: 'momentum',
        description: 'Double-smoothed price change — momentum oscillator',
        outputs: ['tsi', 'signal'], defaultVisible: false,
        params: [
            { key: 'long', label: 'Long', type: 'number', default: 25, min: 5, max: 100 },
            { key: 'short', label: 'Short', type: 'number', default: 13, min: 2, max: 50 },
            { key: 'signal', label: 'Signal', type: 'number', default: 7, min: 2, max: 30 }
        ]
    },
    {
        id: 'ppo', name: 'Price Oscillator %', category: 'momentum',
        description: 'MACD expressed as percentage — cross-asset comparable',
        outputs: ['ppo', 'signal', 'histogram'], defaultVisible: false,
        params: [
            { key: 'fast', label: 'Fast', type: 'number', default: 12, min: 2, max: 100 },
            { key: 'slow', label: 'Slow', type: 'number', default: 26, min: 5, max: 200 },
            { key: 'signal', label: 'Signal', type: 'number', default: 9, min: 2, max: 50 }
        ]
    },
    {
        id: 'dpo', name: 'Detrended Price Osc', category: 'momentum',
        description: 'Removes trend to identify cycle lengths',
        outputs: ['dpo'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 200 }]
    },
    {
        id: 'ultimate_osc', name: 'Ultimate Oscillator', category: 'momentum',
        description: 'Combines 7, 14, 28 period buying pressure — Larry Williams',
        outputs: ['uo'], defaultVisible: false,
        params: [
            { key: 'period1', label: 'Short', type: 'number', default: 7, min: 2, max: 50 },
            { key: 'period2', label: 'Mid', type: 'number', default: 14, min: 5, max: 100 },
            { key: 'period3', label: 'Long', type: 'number', default: 28, min: 10, max: 200 }
        ],
        render: { paneLevels: [{ value: 30 }, { value: 50 }, { value: 70 }], seriesColors: { uo: '#A371F7' }, series: { uo: { width: 1.4 } } }
    },
    {
        id: 'cmo', name: 'Chande Momentum Osc', category: 'momentum',
        description: 'Sum of ups minus downs / sum of all moves × 100',
        outputs: ['cmo'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 200 }]
    },
    {
        id: 'rvi', name: 'Relative Vigor Index', category: 'momentum',
        description: 'Measures vigor of price move: close vs open, smoothed',
        outputs: ['rvi', 'signal'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 10, min: 2, max: 100 }]
    },
    {
        id: 'fisher', name: 'Fisher Transform', category: 'momentum',
        description: 'Converts prices to Gaussian distribution — sharp turning points',
        outputs: ['fisher', 'trigger'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 9, min: 2, max: 100 }]
    },
    {
        id: 'bulls_bears', name: 'Bulls Bears Power', category: 'momentum',
        description: 'Alexander Elder: Bull Power (high-EMA) + Bear Power (low-EMA)',
        outputs: ['bull', 'bear'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 13, min: 2, max: 100 }]
    },
    {
        id: 'elder_ray', name: 'Elder Ray Index', category: 'momentum',
        description: 'Measures power of buyers and sellers relative to EMA',
        outputs: ['bull_power', 'bear_power'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 13, min: 2, max: 100 }]
    },
    {
        id: 'klinger', name: 'Klinger Volume Osc', category: 'momentum',
        description: 'Long-term money flow vs short-term using volume forces',
        outputs: ['kvo', 'signal'], defaultVisible: false,
        params: [
            { key: 'fast', label: 'Fast', type: 'number', default: 34, min: 5, max: 100 },
            { key: 'slow', label: 'Slow', type: 'number', default: 55, min: 10, max: 200 },
            { key: 'signal', label: 'Signal', type: 'number', default: 13, min: 2, max: 50 }
        ]
    },
    {
        id: 'balance_power', name: 'Balance of Power', category: 'momentum',
        description: '(Close - Open) / (High - Low) — bull vs bear control',
        outputs: ['bop'], defaultVisible: false,
        params: [{ key: 'smooth', label: 'Smooth', type: 'number', default: 1, min: 1, max: 50 }]
    },
    {
        id: 'connors_rsi', name: 'ConnorsRSI', category: 'momentum',
        description: 'Composite: RSI(3) + RSI(Streak) + ROC% rank — Larry Connors 2012',
        outputs: ['crsi'], defaultVisible: false,
        params: [
            { key: 'rsi_period', label: 'RSI Period', type: 'number', default: 3, min: 2, max: 20 },
            { key: 'streak', label: 'Streak', type: 'number', default: 2, min: 2, max: 20 },
            { key: 'rank', label: 'Rank', type: 'number', default: 100, min: 10, max: 500 }
        ]
    },
    {
        id: 'eri', name: 'Elder Force Index', category: 'momentum',
        description: 'Force = direction × magnitude × volume — Alexander Elder',
        outputs: ['efi'], defaultVisible: false,
        params: [{ key: 'period', label: 'Smooth', type: 'number', default: 13, min: 1, max: 100 }]
    },
    {
        id: 'schaff', name: 'Schaff Trend Cycle', category: 'momentum',
        description: 'MACD cycle smoothed with Stochastic — Doug Schaff 2008',
        outputs: ['stc'], defaultVisible: false,
        params: [
            { key: 'fast', label: 'Fast', type: 'number', default: 23, min: 5, max: 100 },
            { key: 'slow', label: 'Slow', type: 'number', default: 50, min: 10, max: 200 },
            { key: 'cycle', label: 'Cycle', type: 'number', default: 10, min: 2, max: 50 }
        ]
    },
    {
        id: 'squeeze_mom', name: 'Squeeze Momentum', category: 'momentum',
        description: 'Lazybear: BB inside KC = squeeze. Histogram = momentum',
        outputs: ['squeeze', 'histogram'], defaultVisible: false,
        params: [
            { key: 'length', label: 'Length', type: 'number', default: 20, min: 2, max: 200 },
            { key: 'bb_mult', label: 'BB Mult', type: 'number', default: 2, min: 1, max: 5, step: 0.1 },
            { key: 'kc_mult', label: 'KC Mult', type: 'number', default: 1.5, min: 0.5, max: 5, step: 0.1 }
        ]
    },
    {
        id: 'dmi_adx', name: 'ADX Strength Filter', category: 'momentum',
        description: 'ADX threshold filter — 1 while ADX is above the threshold, 0 otherwise',
        outputs: ['filtered_signal'], defaultVisible: false,
        params: [
            { key: 'adx_period', label: 'ADX Period', type: 'number', default: 14, min: 2, max: 100 },
            { key: 'threshold', label: 'ADX Min', type: 'number', default: 25, min: 10, max: 60 }
        ]
    },
    {
        id: 'didi_index', name: 'Didi Index', category: 'momentum',
        description: 'Brazilian short/long MA ratio — Didi Aguiar method',
        outputs: ['short_ratio', 'long_ratio'], defaultVisible: false,
        params: [
            { key: 'short', label: 'Short', type: 'number', default: 3, min: 2, max: 20 },
            { key: 'medium', label: 'Medium', type: 'number', default: 8, min: 2, max: 50 },
            { key: 'long', label: 'Long', type: 'number', default: 20, min: 5, max: 200 }
        ]
    },
    {
        id: 'heikin_ashi_osc', name: 'Heikin-Ashi Oscillator', category: 'momentum',
        description: 'HA close - HA open — smooth trend momentum without noise',
        outputs: ['ha_momentum'], defaultVisible: false,
        params: [{ key: 'smooth', label: 'Smooth', type: 'number', default: 1, min: 1, max: 50 }]
    }
];
const VOLATILITY: IndicatorMeta[] = [
    {
        id: 'atr', name: 'ATR', category: 'volatility',
        description: 'Average True Range (Wilder/RMA smoothing) — volatility in price units',
        outputs: ['atr'], defaultVisible: true,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 1, max: 200 }]
    },
    {
        id: 'natr', name: 'Normalized ATR', category: 'volatility',
        description: 'ATR as % of closing price — cross-asset comparable',
        outputs: ['natr'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 1, max: 200 }]
    },
    {
        id: 'stddev', name: 'Standard Deviation', category: 'volatility',
        description: 'Statistical dispersion of closing prices over N periods',
        outputs: ['stddev'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 200 }]
    },
    {
        id: 'historical_vol', name: 'Historical Volatility', category: 'volatility',
        description: 'Annualized standard deviation of log returns',
        outputs: ['hv'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 21, min: 5, max: 200 },
            { key: 'annual', label: 'Annual Factor', type: 'number', default: 365, min: 252, max: 365 }
        ]
    },
    {
        id: 'vix_proxy', name: 'VIX Proxy', category: 'volatility',
        description: 'Local implied volatility estimate from price movement',
        outputs: ['vix_proxy'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 21, min: 5, max: 200 }]
    },
    {
        id: 'bb_width', name: 'Bollinger Band Width', category: 'volatility',
        description: '(Upper - Lower) / Middle — volatility squeeze detector',
        outputs: ['width'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 200 },
            { key: 'stddev', label: 'Std Dev', type: 'number', default: 2, min: 0.5, max: 5, step: 0.1 }
        ]
    },
    {
        id: 'chaikin_vol', name: 'Chaikin Volatility', category: 'volatility',
        description: 'Rate of change of H-L range EMA — Chaikin 1980',
        outputs: ['cv'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 10, min: 2, max: 100 },
            { key: 'roc', label: 'ROC Period', type: 'number', default: 10, min: 1, max: 100 }
        ]
    },
    {
        id: 'ulcer_index', name: 'Ulcer Index', category: 'volatility',
        description: 'RMS of drawdown % — measures downside volatility risk',
        outputs: ['ui'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 200 }]
    },
    {
        id: 'mass_index', name: 'Mass Index', category: 'volatility',
        description: 'Measures the expansion and contraction of the high-low range',
        outputs: ['mi'], defaultVisible: false,
        params: [
            { key: 'fast', label: 'Fast', type: 'number', default: 9, min: 2, max: 50 },
            { key: 'slow', label: 'Slow', type: 'number', default: 25, min: 5, max: 200 }
        ]
    },
    {
        id: 'rvi_vol', name: 'Relative Volatility Index', category: 'volatility',
        description: 'RSI of standard deviation — direction of volatility',
        outputs: ['rvi'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 100 },
            { key: 'smooth', label: 'EMA Smooth', type: 'number', default: 14, min: 2, max: 50 }
        ]
    },
    {
        id: 'garman_klass', name: 'Garman-Klass Vol', category: 'volatility',
        description: 'OHLC volatility estimator — more efficient than close-to-close',
        outputs: ['gk'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 21, min: 2, max: 200 }]
    },
    {
        id: 'yang_zhang', name: 'Yang-Zhang Vol', category: 'volatility',
        description: 'OHLC volatility estimator that handles opening gaps and drift',
        outputs: ['yz'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 21, min: 2, max: 200 }]
    },
    {
        id: 'volatility_regime', name: 'Volatility Regime', category: 'volatility',
        description: 'Classifies market as low/normal/high volatility using ATR percentile',
        outputs: ['regime', 'percentile'], defaultVisible: false,
        params: [
            { key: 'period', label: 'ATR Period', type: 'number', default: 14, min: 2, max: 100 },
            { key: 'lookback', label: 'Percentile Lookback', type: 'number', default: 100, min: 20, max: 500 }
        ]
    },
    {
        id: 'choppiness', name: 'Choppiness Index', category: 'volatility',
        description: 'Measures choppiness vs trendiness (0-100): >61.8=choppy, <38.2=trend',
        outputs: ['chop'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 200 }],
        render: { paneLevels: [{ value: 38.2, label: 'trend' }, { value: 61.8, label: 'chop' }] }
    },
    {
        id: 'hv_ratio', name: 'HV Cone', category: 'volatility',
        description: 'Current volatility vs historical distribution bands',
        outputs: ['hv', 'p10', 'p25', 'p50', 'p75', 'p90'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 21, min: 5, max: 200 }]
    },
    {
        id: 'true_range', name: 'True Range', category: 'volatility',
        description: 'max(H-L, |H-Prev.C|, |L-Prev.C|) — raw ATR input',
        outputs: ['tr'], defaultVisible: false,
        params: []
    },
    {
        id: 'pkr', name: 'Parkinson Range', category: 'volatility',
        description: 'Volatility from H-L only — Parkinson 1980 estimator',
        outputs: ['pkr'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 21, min: 2, max: 200 }]
    },
    {
        id: 'vol_stop', name: 'Volatility Stop', category: 'volatility',
        description: 'ATR-based dynamic stop-loss levels',
        outputs: ['long_stop', 'short_stop'], defaultVisible: false,
        params: [
            { key: 'period', label: 'ATR Period', type: 'number', default: 14, min: 2, max: 100 },
            { key: 'multiplier', label: 'ATR Mult', type: 'number', default: 2, min: 0.5, max: 10, step: 0.1 }
        ]
    }
];
const VOLUME: IndicatorMeta[] = [
    {
        id: 'obv', name: 'On Balance Volume', category: 'volume',
        description: 'Cumulative volume based on price direction — Granville 1963',
        outputs: ['obv'], defaultVisible: false,
        params: []
    },
    {
        id: 'cmf', name: 'Chaikin Money Flow', category: 'volume',
        description: 'Volume-weighted average of accumulation/distribution over N periods',
        outputs: ['cmf'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 200 }]
    },
    {
        id: 'ad_line', name: 'Accumulation/Distribution', category: 'volume',
        description: 'Marc Chaikin: cumulative A/D using money flow multiplier',
        outputs: ['ad'], defaultVisible: false,
        params: []
    },
    {
        id: 'volume_osc', name: 'Volume Oscillator', category: 'volume',
        description: '(Fast Vol MA - Slow Vol MA) / Slow Vol MA × 100',
        outputs: ['vo'], defaultVisible: false,
        params: [
            { key: 'fast', label: 'Fast', type: 'number', default: 5, min: 2, max: 50 },
            { key: 'slow', label: 'Slow', type: 'number', default: 10, min: 5, max: 200 }
        ]
    },
    {
        id: 'pvt', name: 'Price Volume Trend', category: 'volume',
        description: 'Cumulative: (change%/prev.close) × volume',
        outputs: ['pvt'], defaultVisible: false,
        params: []
    },
    {
        id: 'eom', name: 'Ease of Movement', category: 'volume',
        description: 'Midpoint move per unit volume — identifies effortless trends',
        outputs: ['eom'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 200 }]
    },
    {
        id: 'nvi', name: 'Negative Volume Index', category: 'volume',
        description: 'Cumulative price change on days when volume falls',
        outputs: ['nvi'], defaultVisible: false,
        params: []
    },
    {
        id: 'pvi', name: 'Positive Volume Index', category: 'volume',
        description: 'Cumulative price change on days when volume rises',
        outputs: ['pvi'], defaultVisible: false,
        params: []
    },
    {
        id: 'volume_profile', name: 'Volume Profile', category: 'volume',
        description: 'Volume at price levels — POC, VAH, VAL identification — the drawing covers the whole range (or the visible candles with Range visible) and can change as new candles arrive; strategies use, on each candle, the profile of the last 200 candles up to it',
        outputs: ['poc', 'vah', 'val', 'hvn_touch', 'lvn_touch'], defaultVisible: false,
        params: [
            { key: 'rows', label: 'Row Size', type: 'number', default: 24, min: 10, max: 400 },
            { key: 'value_area', label: 'Value Area %', type: 'number', default: 70, min: 1, max: 100 },
            { key: 'range', label: 'Range', type: 'select', default: 'full', options: ['full', 'visible'] },
            { key: 'composition', label: 'Volume', type: 'select', default: 'total', options: ['total', 'up_down'] },
            { key: 'placement', label: 'Placement', type: 'select', default: 'right', options: ['right', 'left'] },
            { key: 'opacity', label: 'Opacity', type: 'number', default: 0.55, min: 0.05, max: 1, step: 0.05 },
            { key: 'nodes', label: 'HVN/LVN Nodes', type: 'boolean', default: false },
            { key: 'hvn_pct', label: 'HVN Threshold %', type: 'number', default: 70, min: 50, max: 100, step: 1 },
            { key: 'lvn_pct', label: 'LVN Threshold %', type: 'number', default: 30, min: 1, max: 50, step: 1 },
            { key: 'max_nodes', label: 'Max Nodes', type: 'number', default: 6, min: 1, max: 20, step: 1 },
            { key: 'node_style', label: 'Node Style', type: 'select', default: 'lines', options: ['lines', 'bands'] },
            { key: 'node_labels', label: 'Node Labels', type: 'boolean', default: true },
            { key: 'extend_nodes', label: 'Extend Nodes', type: 'select', default: 'profile', options: ['profile', 'right'] }
        ],
        render: {
            series: { hvn_touch: { hidden: true }, lvn_touch: { hidden: true } },
            styleTab: { params: ['composition', 'placement', 'opacity', 'node_style', 'node_labels', 'extend_nodes'] },
        }
    },
    {
        id: 'session_volume_profile', name: 'Session Volume Profile HD', category: 'volume',
        description: 'Per-session (UTC-day) volume profile — POC/VAH/VAL per day, one histogram per session — the drawing of the current day can change as new candles arrive; strategies use, on each candle, the profile of its day up to it (at most the last 200 candles)',
        outputs: ['poc', 'vah', 'val', 'hvn_touch', 'lvn_touch'], defaultVisible: false,
        params: [
            { key: 'rows', label: 'Row Size', type: 'number', default: 24, min: 10, max: 400 },
            { key: 'value_area', label: 'Value Area %', type: 'number', default: 70, min: 1, max: 100 },
            { key: 'composition', label: 'Volume', type: 'select', default: 'total', options: ['total', 'up_down'] },
            { key: 'placement', label: 'Placement', type: 'select', default: 'right', options: ['right', 'left'] },
            { key: 'opacity', label: 'Opacity', type: 'number', default: 0.5, min: 0.05, max: 1, step: 0.05 },
            { key: 'nodes', label: 'HVN/LVN Nodes', type: 'boolean', default: false },
            { key: 'hvn_pct', label: 'HVN Threshold %', type: 'number', default: 70, min: 50, max: 100, step: 1 },
            { key: 'lvn_pct', label: 'LVN Threshold %', type: 'number', default: 30, min: 1, max: 50, step: 1 },
            { key: 'max_nodes', label: 'Max Nodes', type: 'number', default: 6, min: 1, max: 20, step: 1 },
            { key: 'node_style', label: 'Node Style', type: 'select', default: 'lines', options: ['lines', 'bands'] },
            { key: 'node_labels', label: 'Node Labels', type: 'boolean', default: true },
            { key: 'extend_nodes', label: 'Extend Nodes', type: 'select', default: 'profile', options: ['profile', 'right'] }
        ],
        render: {
            series: { hvn_touch: { hidden: true }, lvn_touch: { hidden: true } },
            styleTab: { params: ['composition', 'placement', 'opacity', 'node_style', 'node_labels', 'extend_nodes'] },
        }
    },
    {
        id: 'sd_volume_profile', name: 'S/D Volume Profile', category: 'volume',
        description: 'Auto supply/demand zones from a volume profile + estimated buy/sell sentiment — with Scope Visible (the default) the drawing covers the whole range and can change as new candles arrive, and strategies use, on each candle, the last 200 candles up to it; Rolling (the Lookback candles before) and Session (the previous UTC day) already use only past candles',
        outputs: ['supply_top', 'supply_bottom', 'demand_top', 'demand_bottom', 'poc', 'vah', 'val', 'sentiment', 'in_supply', 'in_demand'],
        defaultVisible: false,
        params: [
            { key: 'mode', label: 'Scope', type: 'select', default: 'visible', options: ['visible', 'rolling', 'session'] },
            { key: 'lookback', label: 'Lookback', type: 'number', default: 200, min: 20, max: 1000 },
            { key: 'rows', label: 'Row Size', type: 'number', default: 24, min: 10, max: 400 },
            { key: 'value_area', label: 'Value Area %', type: 'number', default: 70, min: 1, max: 100 },
            { key: 'sd_threshold', label: 'S/D Threshold %', type: 'number', default: 15, min: 1, max: 50, step: 1 },
            { key: 'source', label: 'Volume Source', type: 'select', default: 'polarity', options: ['polarity', 'tick_rule', 'pressure'] },
            { key: 'composition', label: 'Composition', type: 'select', default: 'sentiment', options: ['total', 'up_down', 'sentiment'] },
            { key: 'placement', label: 'Placement', type: 'select', default: 'right', options: ['right', 'left'] },
            { key: 'profile_width', label: 'Profile Width', type: 'number', default: 0.32, min: 0.1, max: 0.6, step: 0.02 },
            { key: 'opacity', label: 'Opacity', type: 'number', default: 0.55, min: 0.05, max: 1, step: 0.05 },
            { key: 'show_zones', label: 'Show Zones', type: 'boolean', default: true },
            { key: 'show_profile', label: 'Show Profile', type: 'boolean', default: true },
            { key: 'show_poc', label: 'Show POC / VA', type: 'boolean', default: true },
        ],
        render: {
            series: {
                supply_top: { hidden: true }, supply_bottom: { hidden: true },
                demand_top: { hidden: true }, demand_bottom: { hidden: true },
                poc: { hidden: true }, vah: { hidden: true }, val: { hidden: true },
                sentiment: { hidden: true }, in_supply: { hidden: true }, in_demand: { hidden: true },
            },
            styleTab: { params: ['composition', 'placement', 'profile_width', 'opacity', 'show_zones', 'show_profile', 'show_poc'] },
        },
    },
    {
        id: 'tpo', name: 'TPO / Market Profile', category: 'volume',
        description: 'Time Price Opportunity — per-session time-at-price profile, POC/Value Area, Initial Balance, single prints & tails',
        outputs: ['poc', 'vah', 'val', 'ib_high', 'ib_low', 'single_print', 'upper', 'lower'],
        defaultVisible: false,
        params: [
            { key: 'block', label: 'Block Size', type: 'select', default: '30m', options: ['5m', '15m', '30m', '1h', '2h', '4h'] },
            { key: 'session', label: 'Session', type: 'select', default: 'utc_day', options: ['utc_day', 'asia', 'london', 'new_york', 'custom'] },
            { key: 'custom_start', label: 'Custom Start (UTC h)', type: 'number', default: 0, min: 0, max: 24, step: 1 },
            { key: 'custom_end', label: 'Custom End (UTC h)', type: 'number', default: 24, min: 0, max: 24, step: 1 },
            { key: 'rows', label: 'Row Size', type: 'number', default: 30, min: 10, max: 400 },
            { key: 'value_area', label: 'Value Area %', type: 'number', default: 70, min: 1, max: 100 },
            { key: 'ib_blocks', label: 'IB Blocks', type: 'number', default: 2, min: 1, max: 16, step: 1 },
            { key: 'band', label: 'Alert Band', type: 'select', default: 'value_area', options: ['value_area', 'initial_balance'] },
            { key: 'layout', label: 'Layout', type: 'select', default: 'blocks', options: ['blocks', 'letters'] },
            { key: 'show_ib', label: 'Show Initial Balance', type: 'boolean', default: true },
            { key: 'show_single_prints', label: 'Show Single Prints', type: 'boolean', default: true },
            { key: 'show_poc', label: 'Show POC / VA', type: 'boolean', default: true },
            { key: 'opacity', label: 'Opacity', type: 'number', default: 0.55, min: 0.05, max: 1, step: 0.05 },
        ],
        render: {
            series: {
                poc: { hidden: true }, vah: { hidden: true }, val: { hidden: true },
                ib_high: { hidden: true }, ib_low: { hidden: true }, single_print: { hidden: true },
                upper: { hidden: true }, lower: { hidden: true },
            },
            styleTab: { params: ['layout', 'show_ib', 'show_single_prints', 'show_poc', 'opacity'] },
        },
    },
    {
        id: 'tpv', name: 'Typical Price Volume', category: 'volume',
        description: '(H+L+C)/3 × Volume — alternative to standard VWAP',
        outputs: ['tpv'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 200 }]
    },
    {
        id: 'wad', name: 'Williams A/D', category: 'volume',
        description: "Larry Williams Accumulation/Distribution — closes relative to range",
        outputs: ['wad'], defaultVisible: false,
        params: []
    },
    {
        id: 'rvol', name: 'Relative Volume', category: 'volume',
        description: 'Current volume / average volume — detects abnormal activity',
        outputs: ['rvol'], defaultVisible: false,
        params: [{ key: 'period', label: 'Avg Period', type: 'number', default: 20, min: 5, max: 200 }]
    },
    {
        id: 'delta_volume', name: 'Delta Volume', category: 'volume',
        description: 'Estimated buy volume minus sell volume per candle',
        outputs: ['delta', 'cumulative_delta'], defaultVisible: false,
        params: [
            { key: 'anchor', label: 'Anchor', type: 'select', default: 'none', options: ['none', 'daily', 'weekly', 'monthly'] }
        ]
    },
    {
        id: 'vpoc', name: 'Volume POC Moving', category: 'volume',
        description: 'Sliding window Volume Point of Control — dynamic support/resistance',
        outputs: ['vpoc'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 50, min: 10, max: 500 }]
    },
    {
        id: 'volume_ma', name: 'Volume MA', category: 'volume',
        description: 'Simple moving average of volume — baseline reference',
        outputs: ['vol_ma'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 200 }]
    },
    {
        id: 'cvd', name: 'Cumulative Volume Delta', category: 'volume',
        description: 'Running sum of estimated buy-sell volume imbalance',
        outputs: ['cvd'], defaultVisible: false,
        params: [
            { key: 'anchor', label: 'Anchor', type: 'select', default: 'none', options: ['none', 'daily', 'weekly', 'monthly'] }
        ]
    },
    {
        id: 'volume_rsi', name: 'Volume RSI', category: 'volume',
        description: 'RSI applied to volume changes — oversold/overbought volume',
        outputs: ['vrsi'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 100 }]
    },
    {
        id: 'vzo', name: 'Volume Zone Oscillator', category: 'volume',
        description: 'Volume above/below EMA classified as bull/bear zones',
        outputs: ['vzo'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 14, min: 2, max: 100 }]
    }
];
const LEVELS: IndicatorMeta[] = [
    {
        id: 'fibonacci', name: 'Fibonacci Retracement', category: 'levels',
        description: 'Auto-detected swing high/low with 0.236/0.382/0.5/0.618/0.786/1.0 (and 1.272/1.618 with Extensions)',
        outputs: ['fib0', 'fib236', 'fib382', 'fib500', 'fib618', 'fib786', 'fib100', 'fib1272', 'fib1618'], defaultVisible: false,
        params: [
            { key: 'swing_period', label: 'Swing Period', type: 'number', default: 20, min: 5, max: 500 },
            { key: 'show_ext', label: 'Extensions', type: 'boolean', default: false }
        ],
        render: { seriesColors: { fib0: '#F85149', fib236: '#F0B90B', fib382: '#3FB950', fib500: '#3FB950', fib618: '#F0B90B', fib786: '#A371F7', fib100: '#F85149', fib1272: '#A371F7', fib1618: '#F0B90B' }, levelLabels: [{ key: 'fib0', label: '0%' }, { key: 'fib236', label: '23.6%' }, { key: 'fib382', label: '38.2%' }, { key: 'fib500', label: '50%' }, { key: 'fib618', label: '61.8%' }, { key: 'fib786', label: '78.6%' }, { key: 'fib100', label: '100%' }, { key: 'fib1272', label: '127.2%' }, { key: 'fib1618', label: '161.8%' }], series: { fib0: { width: 1 }, fib236: { width: 0.8, dash: [4, 3] }, fib382: { width: 0.8, dash: [4, 3] }, fib500: { width: 1 }, fib618: { width: 1.4 }, fib786: { width: 0.8, dash: [4, 3] }, fib100: { width: 1 }, fib1272: { width: 0.8, dash: [4, 3] }, fib1618: { width: 1.4, dash: [4, 3] } } }
    },
    {
        id: 'auto_sr', name: 'Auto Support/Resistance', category: 'levels',
        description: 'Machine-detected S/R zones from price clusters and swing pivots',
        outputs: ['resistance', 'support'], defaultVisible: false,
        params: [
            { key: 'lookback', label: 'Lookback', type: 'number', default: 50, min: 10, max: 500 },
            { key: 'strength', label: 'Min Touches', type: 'number', default: 2, min: 2, max: 10 }
        ]
    },
    {
        id: 'round_numbers', name: 'Round Number Levels', category: 'levels',
        description: 'Psychological price levels at round number increments',
        outputs: ['levels'], defaultVisible: false,
        params: [
            { key: 'increment', label: 'Increment %', type: 'number', default: 1, min: 0.1, max: 10, step: 0.1 }
        ]
    },
    {
        id: 'gap_levels', name: 'Gap Fill Levels', category: 'levels',
        description: 'Previous close as a level when the open gaps more than N% away from it',
        outputs: ['gap_up', 'gap_down'], defaultVisible: false,
        params: [
            { key: 'min_gap_pct', label: 'Min Gap %', type: 'number', default: 0.5, min: 0.1, max: 5, step: 0.1 }
        ]
    },
    {
        id: 'swing_hl', name: 'Swing High/Low', category: 'levels',
        description: 'Marks local swing highs and lows — structure analysis — the drawing marks each pivot on its candle once Right Bars more candles close, so it can change as new candles arrive; strategies use the value from the candle that confirms the pivot',
        outputs: ['swing_high', 'swing_low'], defaultVisible: false,
        params: [
            { key: 'left_bars', label: 'Left Bars', type: 'number', default: 5, min: 2, max: 50 },
            { key: 'right_bars', label: 'Right Bars', type: 'number', default: 5, min: 2, max: 50 }
        ]
    },
    {
        id: 'market_structure', name: 'Market Structure', category: 'levels',
        description: 'HH/HL/LH/LL detection — BOS/CHoCH break-of-structure events — the drawing labels HH/HL/LH/LL on the pivot candle, so it can change as new candles arrive; strategies use the structure from the candle that confirms the pivot, Swing Period candles later',
        outputs: ['structure', 'bos', 'choch'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Swing Period', type: 'number', default: 10, min: 3, max: 100 }
        ]
    },
    {
        id: 'order_blocks', name: 'Order Blocks', category: 'levels',
        description: 'ICT order blocks: last bearish/bullish candle before impulse move — Lookback only limits the zones drawn; bull_ob and bear_ob take their value on the candle that confirms the impulse, 3 candles after the block',
        outputs: ['bull_ob', 'bear_ob'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Lookback', type: 'number', default: 50, min: 10, max: 500 },
            { key: 'min_move', label: 'Min Move %', type: 'number', default: 0.5, min: 0.1, max: 5, step: 0.1 }
        ]
    },
    {
        id: 'fair_value_gaps', name: 'Fair Value Gaps', category: 'levels',
        description: 'ICT FVGs: 3-candle imbalance zones',
        outputs: ['bull_fvg', 'bear_fvg'], defaultVisible: false,
        params: [
            { key: 'min_size', label: 'Min Size %', type: 'number', default: 0.1, min: 0.01, max: 2, step: 0.01 }
        ]
    },
    {
        id: 'prev_hl', name: 'Previous High/Low', category: 'levels',
        description: 'High, low, open and close of the previous day, week or month (UTC; strategies, alerts and the API use the New York trading day for Forex and metals)',
        outputs: ['prev_high', 'prev_low', 'prev_open', 'prev_close'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'select', default: 'D', options: ['D', 'W', 'M'] }
        ]
    },
    {
        id: 'equal_hl', name: 'Equal Highs/Lows', category: 'levels',
        description: 'Detects liquidity pools at double tops/bottoms',
        outputs: ['equal_high', 'equal_low'], defaultVisible: false,
        params: [
            { key: 'tolerance', label: 'Tolerance %', type: 'number', default: 0.1, min: 0.01, max: 1, step: 0.01 }
        ]
    },
    {
        id: 'weekly_monthly_hl', name: 'Weekly/Monthly HL', category: 'levels',
        description: 'High and low of the previous week and the previous month (UTC; strategies, alerts and the API use the New York trading day for Forex and metals)',
        outputs: ['wk_high', 'wk_low', 'mo_high', 'mo_low'], defaultVisible: false,
        params: []
    },
    {
        id: 'camarilla_pivots', name: 'Camarilla Pivots', category: 'levels',
        description: 'Nick Scott pivots R1-R4, S1-S4 from the previous day (UTC; strategies, alerts and the API use the New York trading day for Forex and metals; the previous bar on 1D and higher charts)',
        outputs: ['r4', 'r3', 'r2', 'r1', 'pp', 's1', 's2', 's3', 's4'], defaultVisible: false,
        params: []
    },
    {
        id: 'level_flip', name: 'Level Flip', category: 'levels',
        description: 'Support/resistance role change — a broken, retested & held level flips (R→S / S→R)',
        outputs: ['signal', 'level', 'role'],
        defaultVisible: false,
        params: [
            { key: 'tolerance_pct', label: 'Tolerance %', type: 'number', default: 0.25, min: 0.01, max: 5, step: 0.01 },
            { key: 'pivot_arm', label: 'Pivot Arm', type: 'number', default: 3, min: 1, max: 20, step: 1 },
            { key: 'lookback', label: 'Lookback', type: 'number', default: 150, min: 20, max: 1000, step: 10 },
            { key: 'min_break_pct', label: 'Min Break %', type: 'number', default: 0.05, min: 0, max: 5, step: 0.01 },
            { key: 'min_break_volume', label: 'Min Break Volume ×', type: 'number', default: 0, min: 0, max: 10, step: 0.1 },
            { key: 'max_pullback', label: 'Max Pullback Bars', type: 'number', default: 30, min: 1, max: 500, step: 1 },
            { key: 'confirm_bars', label: 'Confirm Bars', type: 'number', default: 1, min: 1, max: 10, step: 1 },
            { key: 'max_levels', label: 'Max Levels', type: 'number', default: 6, min: 1, max: 50, step: 1 },
            { key: 'show_markers', label: 'Show Flip Markers', type: 'boolean', default: true },
            { key: 'show_pills', label: 'Show Axis Pills', type: 'boolean', default: true },
            { key: 'opacity', label: 'Opacity', type: 'number', default: 0.9, min: 0.05, max: 1, step: 0.05 },
        ],
        render: {
            series: { signal: { hidden: true }, level: { hidden: true }, role: { hidden: true } },
            styleTab: { params: ['show_markers', 'show_pills', 'opacity'] },
        },
    }
];
const PATTERNS: IndicatorMeta[] = [
    {
        id: 'pat_engulfing', name: 'Engulfing Pattern', category: 'patterns',
        description: 'Bullish/bearish engulfing — the second body covers the first',
        outputs: ['signal'], defaultVisible: false, params: []
    },
    {
        id: 'pat_doji', name: 'Doji Variants', category: 'patterns',
        description: 'Standard, Dragonfly, Gravestone, Long-legged Doji',
        outputs: ['signal', 'type'], defaultVisible: false,
        params: [{ key: 'body_pct', label: 'Max Body %', type: 'number', default: 5, min: 1, max: 15 }]
    },
    {
        id: 'pat_hammer', name: 'Hammer / Shooting Star', category: 'patterns',
        description: 'Hammer (bull) and Shooting Star (bear) reversal patterns',
        outputs: ['signal', 'direction'], defaultVisible: false,
        params: [{ key: 'shadow_ratio', label: 'Shadow Ratio', type: 'number', default: 2, min: 1.5, max: 5 }]
    },
    {
        id: 'pat_pin_bar', name: 'Pin Bar', category: 'patterns',
        description: 'Long-wick bars: the wick covers most of the range',
        outputs: ['signal', 'direction'], defaultVisible: false,
        params: [{ key: 'wick_pct', label: 'Min Wick %', type: 'number', default: 66, min: 50, max: 90 }]
    },
    {
        id: 'pat_morning_star', name: 'Morning/Evening Star', category: 'patterns',
        description: '3-candle pattern: large candle + small body + opposite candle closing past the midpoint of the first',
        outputs: ['signal', 'direction'], defaultVisible: false, params: []
    },
    {
        id: 'pat_three_ws', name: 'Three White Soldiers / Black Crows', category: 'patterns',
        description: 'Three consecutive bull/bear candles, each opening inside the previous body',
        outputs: ['signal', 'direction'], defaultVisible: false, params: []
    },
    {
        id: 'pat_harami', name: 'Harami Pattern', category: 'patterns',
        description: 'Inside candle reversal — bullish/bearish harami',
        outputs: ['signal', 'direction'], defaultVisible: false, params: []
    },
    {
        id: 'pat_marubozu', name: 'Marubozu', category: 'patterns',
        description: 'Full-body candle with no or minimal wicks',
        outputs: ['signal', 'direction'], defaultVisible: false,
        params: [{ key: 'wick_pct', label: 'Max Wick %', type: 'number', default: 5, min: 0, max: 15 }]
    },
    {
        id: 'pat_tweezer', name: 'Tweezer Tops/Bottoms', category: 'patterns',
        description: 'Two candles with identical highs (top) or lows (bottom)',
        outputs: ['signal', 'direction'], defaultVisible: false,
        params: [{ key: 'tolerance', label: 'Tolerance %', type: 'number', default: 0.1, min: 0.01, max: 1 }]
    },
    {
        id: 'pat_inside_bar', name: 'Inside Bar', category: 'patterns',
        description: 'Candle contained within the prior bar high-low range',
        outputs: ['signal'], defaultVisible: false, params: []
    },
    {
        id: 'pat_outside_bar', name: 'Outside Bar', category: 'patterns',
        description: 'Candle outside prior bar H-L — engulfs previous range',
        outputs: ['signal', 'direction'], defaultVisible: false, params: []
    },
    {
        id: 'pat_dark_cloud', name: 'Dark Cloud Cover', category: 'patterns',
        description: 'Bearish 2-candle reversal: bull day followed by gap-up bear close mid',
        outputs: ['signal'], defaultVisible: false, params: []
    },
    {
        id: 'pat_piercing', name: 'Piercing Line', category: 'patterns',
        description: 'Bullish 2-candle reversal opposite of dark cloud',
        outputs: ['signal'], defaultVisible: false, params: []
    },
    {
        id: 'pat_spinning_top', name: 'Spinning Top', category: 'patterns',
        description: 'Small body with long wicks — indecision / exhaustion',
        outputs: ['signal'], defaultVisible: false, params: []
    },
    {
        id: 'pat_abandoned_baby', name: 'Abandoned Baby', category: 'patterns',
        description: 'Doji with gaps on both sides, between two opposite candles',
        outputs: ['signal', 'direction'], defaultVisible: false, params: []
    },
    {
        id: 'pat_rising_falling_three', name: 'Rising/Falling Three Methods', category: 'patterns',
        description: '5-candle continuation: large candle + 3 small + large',
        outputs: ['signal', 'direction'], defaultVisible: false, params: []
    },
    {
        id: 'pat_heikin_trend', name: 'Heikin-Ashi Trend', category: 'patterns',
        description: 'Consecutive same-color HA candles with no lower/upper wicks',
        outputs: ['trend', 'strength'], defaultVisible: false,
        params: [{ key: 'min_candles', label: 'Min Candles', type: 'number', default: 3, min: 2, max: 10 }]
    },
    {
        id: 'pat_three_line_strike', name: 'Three-Line Strike', category: 'patterns',
        description: '3 trend candles followed by opposing engulfing bar',
        outputs: ['signal', 'direction'], defaultVisible: false, params: []
    },
    {
        id: 'pat_kicker', name: 'Kicker Pattern', category: 'patterns',
        description: 'Opposite candle that opens beyond the previous open (outside its body)',
        outputs: ['signal', 'direction'], defaultVisible: false, params: []
    },
    {
        id: 'pat_tasuki_gap', name: 'Tasuki Gap', category: 'patterns',
        description: 'Two same-direction candles with gap, third partially fills gap',
        outputs: ['signal', 'direction'], defaultVisible: false, params: []
    },
    {
        id: 'auto_patterns', name: 'Auto Chart Patterns', category: 'patterns',
        description: 'Automatic geometric pattern detection over zigzag pivots: Head & Shoulders (+inverted), Double Top/Bottom, Triangles, Wedges, Rectangles, with a geometric fit score (0-100) and the measured height projection — the drawing can change as new candles arrive, past patterns included; strategies use, on each candle, the patterns of the last 200 candles up to it',
        outputs: ['signal'], defaultVisible: false,
        params: [
            { key: 'mode', label: 'ZigZag Mode', type: 'select', default: 'atr', options: ['atr', 'percent'] },
            { key: 'sensitivity', label: 'ZigZag Sensitivity', type: 'number', default: 2, min: 0.1, max: 10, step: 0.1 },
            { key: 'pivot_arm', label: 'Pivot Strength', type: 'number', default: 3, min: 1, max: 10 },
            { key: 'min_accuracy', label: 'Min Fit Score %', type: 'number', default: 60, min: 0, max: 100 },
            { key: 'show_in_progress', label: 'In-Progress Patterns', type: 'boolean', default: false },
            { key: 'show_targets', label: 'Height Projections', type: 'boolean', default: true },
            { key: 'show_labels', label: 'Pattern Labels', type: 'boolean', default: true },
            { key: 'fam_hs', label: 'Head & Shoulders', type: 'boolean', default: true },
            { key: 'fam_inv_hs', label: 'Inverted Head & Shoulders', type: 'boolean', default: true },
            { key: 'fam_double', label: 'Double Top/Bottom', type: 'boolean', default: true },
            { key: 'fam_triangle', label: 'Triangles', type: 'boolean', default: true },
            { key: 'fam_wedge', label: 'Wedges', type: 'boolean', default: true },
            { key: 'fam_rectangle', label: 'Rectangles', type: 'boolean', default: true }
        ],
        render: { styleTab: { params: ['show_targets', 'show_labels'] } }
    },
    {
        id: 'pat_all', name: 'All Candlestick Patterns', category: 'patterns',
        description: 'Aggregate scan of every pattern detector — net bull/bear count per bar with directional markers',
        outputs: ['bull_count', 'bear_count', 'signal'], defaultVisible: false,
        params: [
            { key: 'reversal', label: 'Reversal Patterns', type: 'boolean', default: true },
            { key: 'continuation', label: 'Continuation Patterns', type: 'boolean', default: true },
            { key: 'indecision', label: 'Indecision Patterns', type: 'boolean', default: true }
        ]
    }
];
const STATISTICAL: IndicatorMeta[] = [
    {
        id: 'z_score', name: 'Z-Score', category: 'statistical',
        description: 'Standard deviations from N-period mean — mean reversion measure',
        outputs: ['z'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 5, max: 500 }]
    },
    {
        id: 'percentile_rank', name: 'Percentile Rank', category: 'statistical',
        description: 'Current value vs N-period distribution — 0-100 ranking',
        outputs: ['rank'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 100, min: 10, max: 1000 }]
    },
    {
        id: 'correlation', name: 'Correlation', category: 'statistical',
        description: 'Price autocorrelation — Pearson correlation with its own value one candle earlier (no reference asset)',
        outputs: ['r'], defaultVisible: false,
        params: [
            { key: 'period', label: 'Period', type: 'number', default: 20, min: 5, max: 200 },
            { key: 'source', label: 'Source', type: 'select', default: 'close', options: ['close', 'hl2', 'hlc3'] }
        ]
    },
    {
        id: 'beta', name: 'Beta', category: 'statistical',
        description: "Slope of returns against the previous candle's return (no market reference)",
        outputs: ['beta'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 60, min: 10, max: 500 }]
    },
    {
        id: 'entropy', name: 'Shannon Entropy', category: 'statistical',
        description: 'Randomness measure of return distribution — regime detection',
        outputs: ['entropy'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 5, max: 200 }]
    },
    {
        id: 'hurst', name: 'Hurst Exponent', category: 'statistical',
        description: 'H>0.5=trending, H=0.5=random, H<0.5=mean-reverting',
        outputs: ['hurst'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 100, min: 20, max: 500 }]
    },
    {
        id: 'skewness', name: 'Skewness', category: 'statistical',
        description: 'Return distribution asymmetry — positive or negative tail bias',
        outputs: ['skew'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 5, max: 200 }]
    },
    {
        id: 'kurtosis', name: 'Kurtosis', category: 'statistical',
        description: 'Fat-tail measurement — excess kurtosis: above 0, fatter tails than a normal distribution',
        outputs: ['kurtosis'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 5, max: 200 }]
    },
    {
        id: 'fractal_dimension', name: 'Fractal Dimension', category: 'statistical',
        description: 'Roughness/smoothness of price path — Mandelbrot-based',
        outputs: ['fd'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 30, min: 10, max: 200 }]
    },
    {
        id: 'rolling_sharpe', name: 'Rolling Sharpe', category: 'statistical',
        description: 'N-period annualized Sharpe ratio of returns',
        outputs: ['sharpe'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 60, min: 10, max: 500 }]
    },
    {
        id: 'rolling_sortino', name: 'Rolling Sortino', category: 'statistical',
        description: 'N-period Sortino ratio — penalizes only downside volatility',
        outputs: ['sortino'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 60, min: 10, max: 500 }]
    },
    {
        id: 'var_cvar', name: 'VaR / CVaR', category: 'statistical',
        description: 'Value at Risk and Conditional VaR at 95% confidence',
        outputs: ['var95', 'cvar95'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 100, min: 20, max: 500 }]
    },
    {
        id: 'kelly_criterion', name: 'Kelly Criterion', category: 'statistical',
        description: 'Kelly fraction computed from win rate and average R',
        outputs: ['kelly_pct'], defaultVisible: false,
        params: [{ key: 'period', label: 'Period', type: 'number', default: 50, min: 10, max: 500 }]
    }
];
const DIVERGENCE: IndicatorMeta[] = [
    {
        id: 'div_rsi', name: 'RSI Divergence', category: 'divergence',
        description: 'Price vs RSI divergence — bullish (LL price, HL RSI) / bearish reverse — the drawing marks the divergence on the pivot candle, so it can change as new candles arrive; strategies use the value from the candle that confirms the pivot',
        outputs: ['bull_div', 'bear_div', 'hidden_bull_div', 'hidden_bear_div'], defaultVisible: false,
        params: [
            { key: 'rsi_period', label: 'RSI Period', type: 'number', default: 14, min: 2, max: 100 },
            { key: 'lookback', label: 'Lookback (pivot arm)', type: 'number', default: 5, min: 2, max: 10 }
        ],
        render: {
            dots: ['bull_div', 'bear_div', 'hidden_bull_div', 'hidden_bear_div'],
            seriesColors: { bull_div: '#3FB950', bear_div: '#F85149', hidden_bull_div: '#56D364', hidden_bear_div: '#F0B90B' },
        },
    },
    {
        id: 'div_macd', name: 'MACD Divergence', category: 'divergence',
        description: 'Price vs MACD histogram divergence detection',
        outputs: ['bull_div', 'bear_div'], defaultVisible: false,
        params: [
            { key: 'fast', label: 'Fast', type: 'number', default: 12, min: 2, max: 50 },
            { key: 'slow', label: 'Slow', type: 'number', default: 26, min: 5, max: 100 },
            { key: 'signal', label: 'Signal', type: 'number', default: 9, min: 2, max: 50 }
        ]
    },
    {
        id: 'div_stoch', name: 'Stochastic Divergence', category: 'divergence',
        description: 'Price vs Stochastic %K divergence',
        outputs: ['bull_div', 'bear_div'], defaultVisible: false,
        params: [{ key: 'period', label: 'Stoch Period', type: 'number', default: 14, min: 2, max: 100 }]
    },
    {
        id: 'div_obv', name: 'OBV Divergence', category: 'divergence',
        description: 'Price vs OBV divergence — volume divergence',
        outputs: ['bull_div', 'bear_div'], defaultVisible: false,
        params: [{ key: 'lookback', label: 'Lookback', type: 'number', default: 20, min: 5, max: 100 }]
    },
    {
        id: 'div_cci', name: 'CCI Divergence', category: 'divergence',
        description: 'Price vs CCI divergence detection',
        outputs: ['bull_div', 'bear_div'], defaultVisible: false,
        params: [{ key: 'period', label: 'CCI Period', type: 'number', default: 20, min: 2, max: 100 }]
    },
    {
        id: 'div_mfi', name: 'MFI Divergence', category: 'divergence',
        description: 'Price vs Money Flow Index divergence',
        outputs: ['bull_div', 'bear_div'], defaultVisible: false,
        params: [{ key: 'period', label: 'MFI Period', type: 'number', default: 14, min: 2, max: 100 }]
    },
    {
        id: 'div_rvi', name: 'RVI Divergence', category: 'divergence',
        description: 'Price vs Relative Vigor Index divergence',
        outputs: ['bull_div', 'bear_div'], defaultVisible: false,
        params: [{ key: 'period', label: 'RVI Period', type: 'number', default: 10, min: 2, max: 100 }]
    },
    {
        id: 'div_composite', name: 'Composite Divergence', category: 'divergence',
        description: 'Scores 0-5 based on simultaneous divergences across multiple oscillators — it counts the RSI divergence, so the drawing can change as new candles arrive; strategies count it from the candle that confirms its pivot',
        outputs: ['bull_div', 'bear_div'], defaultVisible: false,
        params: [{ key: 'lookback', label: 'Lookback', type: 'number', default: 14, min: 5, max: 100 }]
    },
    {
        id: 'div_pvt', name: 'PVT Divergence', category: 'divergence',
        description: 'Price vs PVT (Price Volume Trend) divergence — bullish (LL price, HL PVT) / bearish reverse — the drawing marks the divergence on the pivot candle, so it can change as new candles arrive; strategies use the value from the candle that confirms the pivot',
        outputs: ['bull_div', 'bear_div', 'hidden_bull_div', 'hidden_bear_div'], defaultVisible: false,
        params: [
            { key: 'lookback', label: 'Lookback (pivot arm)', type: 'number', default: 5, min: 2, max: 10 }
        ],
        render: {
            dots: ['bull_div', 'bear_div', 'hidden_bull_div', 'hidden_bear_div'],
            seriesColors: { bull_div: '#3FB950', bear_div: '#F85149', hidden_bull_div: '#56D364', hidden_bear_div: '#F0B90B' },
        },
    }
];
const MTF: IndicatorMeta[] = [
    {
        id: 'mtf_trend', name: 'MTF Trend Alignment', category: 'mtf',
        description: 'Checks trend direction on 3 timeframes — alignment score 0-3',
        outputs: ['score'], defaultVisible: false,
        params: [
            { key: 'tf1', label: 'TF1', type: 'select', default: '1h', options: ['5m', '15m', '1h', '4h', '1D'] },
            { key: 'tf2', label: 'TF2', type: 'select', default: '4h', options: ['5m', '15m', '1h', '4h', '1D'] },
            { key: 'tf3', label: 'TF3', type: 'select', default: '1D', options: ['5m', '15m', '1h', '4h', '1D'] }
        ]
    },
    {
        id: 'mtf_rsi', name: 'MTF RSI', category: 'mtf',
        description: 'RSI across multiple timeframes overlaid on one panel',
        outputs: ['score'], defaultVisible: false,
        params: [
            { key: 'period', label: 'RSI Period', type: 'number', default: 14, min: 2, max: 100 },
            { key: 'tf1', label: 'TF1', type: 'select', default: '1h', options: ['5m', '15m', '1h', '4h', '1D'] },
            { key: 'tf2', label: 'TF2', type: 'select', default: '4h', options: ['5m', '15m', '1h', '4h', '1D'] },
            { key: 'tf3', label: 'TF3', type: 'select', default: '1D', options: ['5m', '15m', '1h', '4h', '1D'] }
        ]
    },
    {
        id: 'mtf_ema', name: 'MTF EMA Cloud', category: 'mtf',
        description: 'Higher timeframe EMA displayed on lower timeframe chart',
        outputs: ['score'], defaultVisible: false,
        params: [
            { key: 'period', label: 'EMA Period', type: 'number', default: 21, min: 2, max: 200 },
            { key: 'htf', label: 'HTF', type: 'select', default: '4h', options: ['15m', '1h', '4h', '1D', '1W'] }
        ]
    },
    {
        id: 'mtf_structure', name: 'MTF Structure', category: 'mtf',
        description: 'Swing highs/lows from higher timeframe mapped to current chart',
        outputs: ['score'], defaultVisible: false,
        params: [
            { key: 'htf', label: 'HTF', type: 'select', default: '4h', options: ['15m', '1h', '4h', '1D', '1W'] }
        ]
    },
    {
        id: 'mtf_sr', name: 'MTF S/R Levels', category: 'mtf',
        description: 'Support/resistance from a higher timeframe — key levels for current TF',
        outputs: ['score'], defaultVisible: false,
        params: [
            { key: 'htf', label: 'HTF', type: 'select', default: '1D', options: ['1h', '4h', '1D', '1W'] }
        ]
    },
    {
        id: 'mtf_confluence', name: 'MTF Confluence Score', category: 'mtf',
        description: 'Score 0-10 based on agreement across trend/momentum/S&R on multiple TFs',
        outputs: ['score'], defaultVisible: false,
        params: []
    },
    {
        id: 'ma_ribbon', name: 'MA Ribbon', category: 'trend',
        description: 'Abanico de N medias móviles — la cinta se colorea por dirección',
        outputs: ['ma0', 'ma1', 'ma2', 'ma3', 'ma4', 'ma5', 'ma6', 'ma7', 'ma8', 'ma9', 'ma10', 'ma11', 'ribbon_dir'],
        defaultVisible: false,
        params: [
            { key: 'count', label: 'MAs', type: 'number', default: 6, min: 2, max: 12 },
            { key: 'base_period', label: 'Base', type: 'number', default: 10, min: 2, max: 200 },
            { key: 'step', label: 'Step', type: 'number', default: 10, min: 1, max: 50 },
            { key: 'ma_type', label: 'Type', type: 'select', default: 'ema', options: ['ema', 'sma', 'wma'] },
        ],
        render: {
            seriesColors: {
                ma0: '#3FB950', ma1: '#56D364', ma2: '#7EE787', ma3: '#79C0FF', ma4: '#58A6FF', ma5: '#388BFD',
                ma6: '#1F6FEB', ma7: '#A371F7', ma8: '#BC8CFF', ma9: '#D2A8FF', ma10: '#E3B341', ma11: '#F0B90B',
            },
            series: {
                ribbon_dir: { hidden: true },
                ma0: { width: 1 }, ma1: { width: 1 }, ma2: { width: 1 }, ma3: { width: 1 }, ma4: { width: 1 }, ma5: { width: 1 },
                ma6: { width: 1 }, ma7: { width: 1 }, ma8: { width: 1 }, ma9: { width: 1 }, ma10: { width: 1 }, ma11: { width: 1 },
            },
        },
    },
    {
        id: 'bbtrend', name: 'BB Trend', category: 'volatility',
        description: 'Fuerza de tendencia entre dos Bandas de Bollinger (corta vs larga)',
        outputs: ['bbtrend'], defaultVisible: false,
        params: [
            { key: 'short_period', label: 'Short', type: 'number', default: 20, min: 2, max: 200 },
            { key: 'long_period', label: 'Long', type: 'number', default: 50, min: 5, max: 400 },
            { key: 'stddev', label: 'Std Dev', type: 'number', default: 2, min: 0.5, max: 5, step: 0.1 },
        ],
        render: { histogram: { key: 'bbtrend', mode: 'sign' }, paneLevels: [{ value: 0 }] },
    },
    {
        id: 'technical_rating', name: 'Technical Ratings', category: 'momentum',
        description: 'Aggregate rating from moving averages and oscillators — from −1 (bearish) to +1 (bullish)',
        outputs: ['rating', 'rating_ma', 'rating_osc'], defaultVisible: false,
        params: [],
        render: {
            histogram: { key: 'rating', mode: 'sign' },
            paneLevels: [{ value: 0.5, label: '+0.5' }, { value: 0 }, { value: -0.5, label: '−0.5' }],
            series: { rating_ma: { width: 0.8, dash: [3, 3] }, rating_osc: { width: 0.8, dash: [3, 3], alpha: 0.7 } },
        },
    }
];
const AI_INDICATORS: IndicatorMeta[] = [
    {
        id: 'ai_confluence', name: 'AI Confluence Score', category: 'ai',
        description: 'No values for now: AI confluence score of the active indicators — the chart engine returns no values for it (empty series)',
        outputs: ['score', 'recommendation', 'confidence'], defaultVisible: false,
        params: [
            { key: 'enabled', label: 'AI Enabled', type: 'boolean', default: true },
            { key: 'refresh_bars', label: 'Refresh (bars)', type: 'number', default: 1, min: 1, max: 10 }
        ]
    }
];
export const INDICATOR_BY_ID: Record<string, IndicatorMeta> = {};
export const INDICATOR_REGISTRY: IndicatorMeta[] = [
    ...TREND,
    ...MOMENTUM,
    ...VOLATILITY,
    ...VOLUME,
    ...LEVELS,
    ...PATTERNS,
    ...STATISTICAL,
    ...DIVERGENCE,
    ...MTF,
    ...AI_INDICATORS
];
export const INDICATOR_COUNT = INDICATOR_REGISTRY.length;
export function getIndicator(id: string): IndicatorMeta | undefined {
    return INDICATOR_REGISTRY.find(i => i.id === id);
}
export function getByCategory(category: IndicatorCategory): IndicatorMeta[] {
    return INDICATOR_REGISTRY.filter(i => i.category === category);
}
export function searchIndicators(query: string): IndicatorMeta[] {
    const q = query.toLowerCase();
    return INDICATOR_REGISTRY.filter(i => i.id.includes(q) || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q));
}
export const CHART_IMPLEMENTED_IDS: readonly string[] = [
    'sma', 'ema', 'wma', 'hma', 'dema', 'tema', 'kama', 'zlema', 'vwma', 'vwap',
    'bb', 'keltner', 'donchian', 'ichimoku', 'parabolic_sar', 'supertrend', 'adx',
    'ma_ribbon', 'bbtrend', 'technical_rating',
    'aroon', 'linear_reg', 'pivot_points', 'alligator', 'fractal_chaos',
    'rsi', 'stoch', 'stoch_rsi', 'macd', 'cci', 'williams_r', 'roc', 'momentum_osc', 'mfi',
    'awesome_osc', 'ppo', 'cmo', 'ultimate_osc',
    'tsi', 'dpo', 'rvi', 'fisher', 'bulls_bears', 'elder_ray', 'balance_power', 'heikin_ashi_osc',
    'klinger', 'schaff', 'squeeze_mom', 'dmi_adx', 'didi_index', 'connors_rsi', 'eri',
    'atr', 'natr', 'stddev', 'historical_vol', 'bb_width', 'choppiness', 'true_range',
    'vix_proxy', 'chaikin_vol', 'ulcer_index', 'mass_index', 'rvi_vol', 'garman_klass',
    'yang_zhang', 'volatility_regime', 'hv_ratio', 'pkr', 'vol_stop',
    'obv', 'cmf', 'ad_line', 'volume_osc', 'rvol', 'volume_ma',
    'pvt', 'eom', 'nvi', 'pvi', 'tpv', 'wad', 'volume_rsi', 'vzo',
    'volume_profile', 'vpoc', 'delta_volume', 'cvd', 'session_volume_profile',
    'sd_volume_profile',
    'tpo',
    'prev_hl', 'round_numbers',
    'fibonacci', 'auto_sr', 'gap_levels', 'swing_hl', 'equal_hl', 'weekly_monthly_hl', 'camarilla_pivots',
    'market_structure', 'order_blocks', 'fair_value_gaps',
    'level_flip',
    'pat_engulfing', 'pat_doji', 'pat_hammer', 'pat_pin_bar', 'pat_morning_star',
    'pat_three_ws', 'pat_harami', 'pat_marubozu', 'pat_tweezer', 'pat_inside_bar',
    'pat_outside_bar', 'pat_dark_cloud', 'pat_piercing', 'pat_spinning_top',
    'pat_abandoned_baby', 'pat_rising_falling_three', 'pat_heikin_trend',
    'pat_three_line_strike', 'pat_kicker', 'pat_tasuki_gap', 'pat_all', 'auto_patterns',
    'z_score', 'percentile_rank', 'hurst', 'rolling_sharpe',
    'correlation', 'beta', 'entropy', 'skewness', 'kurtosis', 'fractal_dimension',
    'rolling_sortino', 'var_cvar', 'kelly_criterion',
    'div_rsi', 'div_macd', 'div_stoch', 'div_obv', 'div_cci', 'div_mfi', 'div_rvi', 'div_composite', 'div_pvt',
    'ai_confluence',
] as const;
export const RULE_READY_IDS: readonly string[] = [
    'rsi',
    'ema',
    'sma',
    'macd',
    'bb',
    'stoch',
] as const;
export const PUBLIC_REGISTRY: IndicatorMeta[] = INDICATOR_REGISTRY.filter(i => CHART_IMPLEMENTED_IDS.includes(i.id));
export const RULE_READY_REGISTRY: IndicatorMeta[] = INDICATOR_REGISTRY.filter(i => RULE_READY_IDS.includes(i.id));
export function isChartImplemented(id: string): boolean {
    return CHART_IMPLEMENTED_IDS.includes(id);
}
export function isRuleReady(id: string): boolean {
    return RULE_READY_IDS.includes(id);
}
export const PUBLIC_INDICATOR_COUNT = PUBLIC_REGISTRY.length;
export const RULE_READY_INDICATOR_COUNT = RULE_READY_REGISTRY.length;
for (const m of INDICATOR_REGISTRY)
    INDICATOR_BY_ID[m.id] = m;
