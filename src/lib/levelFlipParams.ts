import type { IndicatorParamLabelSpec } from '@/lib/indicatorParamLabels';
export const LEVEL_FLIP_LABEL_SPEC: IndicatorParamLabelSpec = {
    ns: 'orderflow',
    prefix: 'levelFlip.param',
    keys: {
        tolerance_pct: 'tolerancePct',
        pivot_arm: 'pivotArm',
        lookback: 'lookback',
        min_break_pct: 'minBreakPct',
        min_break_volume: 'minBreakVolume',
        max_pullback: 'maxPullback',
        confirm_bars: 'confirmBars',
        max_levels: 'maxLevels',
        show_markers: 'showMarkers',
        show_pills: 'showPills',
        opacity: 'opacity',
    },
    units: { tolerance_pct: '%', min_break_pct: '%' },
};
