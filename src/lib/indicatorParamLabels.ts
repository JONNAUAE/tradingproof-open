import { AUTO_PATTERNS_ID, AUTO_PATTERNS_LABEL_KEYS, AUTO_PATTERNS_UNITS, } from '@/lib/autoPatternsParams';
import { LEVEL_FLIP_LABEL_SPEC } from '@/lib/levelFlipParams';
export type ParamLabelNamespace = 'common' | 'orderflow';
export interface IndicatorParamLabelSpec {
    ns: ParamLabelNamespace;
    prefix: string;
    keys: Record<string, string>;
    units?: Record<string, string>;
    optionKeys?: Record<string, Record<string, string>>;
}
export type NamespacedTranslate = (ns: ParamLabelNamespace, key: string) => string;
const VP_NODE_LABEL_SPEC: IndicatorParamLabelSpec = {
    ns: 'orderflow',
    prefix: 'vpNodes.param',
    keys: {
        nodes: 'nodes',
        hvn_pct: 'hvnPct',
        lvn_pct: 'lvnPct',
        max_nodes: 'maxNodes',
        node_style: 'style',
        node_labels: 'labels',
        extend_nodes: 'extend',
    },
    units: { hvn_pct: '%', lvn_pct: '%' },
    optionKeys: {
        node_style: { lines: 'optLines', bands: 'optBands' },
        extend_nodes: { profile: 'optProfile', right: 'optRight' },
    },
};
const SDVP_LABEL_SPEC: IndicatorParamLabelSpec = {
    ns: 'orderflow',
    prefix: 'sdvp.param',
    keys: {
        mode: 'mode',
        lookback: 'lookback',
        rows: 'rows',
        value_area: 'valueArea',
        sd_threshold: 'threshold',
        source: 'source',
        composition: 'composition',
        placement: 'placement',
        profile_width: 'profileWidth',
        opacity: 'opacity',
        show_zones: 'showZones',
        show_profile: 'showProfile',
        show_poc: 'showPoc',
    },
    units: { value_area: '%', sd_threshold: '%' },
    optionKeys: {
        mode: { visible: 'optVisible', rolling: 'optRolling', session: 'optSession' },
        source: { polarity: 'optPolarity', tick_rule: 'optTickRule', pressure: 'optPressure' },
        composition: { total: 'optTotal', up_down: 'optUpDown', sentiment: 'optSentiment' },
        placement: { right: 'optRight', left: 'optLeft' },
    },
};
const TPO_LABEL_SPEC: IndicatorParamLabelSpec = {
    ns: 'orderflow',
    prefix: 'tpo.param',
    keys: {
        block: 'block',
        session: 'session',
        custom_start: 'customStart',
        custom_end: 'customEnd',
        rows: 'rows',
        value_area: 'valueArea',
        ib_blocks: 'ibBlocks',
        band: 'band',
        layout: 'layout',
        show_ib: 'showIb',
        show_single_prints: 'showSinglePrints',
        show_poc: 'showPoc',
        opacity: 'opacity',
    },
    units: { value_area: '%' },
    optionKeys: {
        session: { utc_day: 'optUtcDay', asia: 'optAsia', london: 'optLondon', new_york: 'optNewYork', custom: 'optCustom' },
        band: { value_area: 'optValueArea', initial_balance: 'optInitialBalance' },
        layout: { blocks: 'optBlocks', letters: 'optLetters' },
    },
};
export const INDICATOR_PARAM_LABELS: Record<string, IndicatorParamLabelSpec> = {
    [AUTO_PATTERNS_ID]: {
        ns: 'common',
        prefix: 'chart.autoPatterns',
        keys: AUTO_PATTERNS_LABEL_KEYS,
        units: AUTO_PATTERNS_UNITS,
    },
    volume_profile: VP_NODE_LABEL_SPEC,
    session_volume_profile: VP_NODE_LABEL_SPEC,
    sd_volume_profile: SDVP_LABEL_SPEC,
    tpo: TPO_LABEL_SPEC,
    level_flip: LEVEL_FLIP_LABEL_SPEC,
};
export function registerIndicatorParamLabels(indicatorId: string, spec: IndicatorParamLabelSpec): void {
    if (INDICATOR_PARAM_LABELS[indicatorId])
        return;
    INDICATOR_PARAM_LABELS[indicatorId] = spec;
}
export function getIndicatorParamLabelSpec(indicatorId: string): IndicatorParamLabelSpec | undefined {
    return INDICATOR_PARAM_LABELS[indicatorId];
}
export function fullParamKey(spec: IndicatorParamLabelSpec, sub: string): string {
    return spec.prefix ? `${spec.prefix}.${sub}` : sub;
}
export function resolveParamLabel(spec: IndicatorParamLabelSpec | undefined, paramKey: string, fallback: string, t: NamespacedTranslate): string {
    const sub = spec?.keys[paramKey];
    if (!spec || !sub)
        return fallback;
    try {
        const out = t(spec.ns, fullParamKey(spec, sub));
        return typeof out === 'string' && out.length > 0 ? out : fallback;
    }
    catch {
        return fallback;
    }
}
export function resolveParamUnit(spec: IndicatorParamLabelSpec | undefined, paramKey: string): string {
    return spec?.units?.[paramKey] ?? '';
}
export function resolveOptionLabel(spec: IndicatorParamLabelSpec | undefined, paramKey: string, option: string, t: NamespacedTranslate): string {
    const sub = spec?.optionKeys?.[paramKey]?.[option];
    if (!spec || !sub)
        return option;
    try {
        const out = t(spec.ns, fullParamKey(spec, sub));
        return typeof out === 'string' && out.length > 0 ? out : option;
    }
    catch {
        return option;
    }
}
export function resolveOptionLabels(spec: IndicatorParamLabelSpec | undefined, paramKey: string, options: ReadonlyArray<string>, t: NamespacedTranslate): Record<string, string> | undefined {
    if (!spec?.optionKeys?.[paramKey])
        return undefined;
    const out: Record<string, string> = {};
    for (const o of options)
        out[o] = resolveOptionLabel(spec, paramKey, o, t);
    return out;
}
