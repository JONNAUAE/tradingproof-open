export type DrawingFamily = 'line' | 'level' | 'trend' | 'fib' | 'gann' | 'pitchfork' | 'channel' | 'shape' | 'pattern' | 'annotation' | 'measure' | 'position' | 'volume' | 'freehand';
export type DrawingGen = 'classic' | 'brush' | 'trendfib' | 'v2' | 'v3';
export type FieldKind = 'color' | 'num' | 'int' | 'bool' | 'enum' | 'levels' | 'tfs' | 'extend' | 'freeText' | 'geometry' | 'state';
export type FieldLearnedBy = 'config' | 'usage' | 'levels';
export interface FieldSpec {
    readonly path: string;
    readonly kind: FieldKind;
    readonly learn: boolean;
    readonly key?: string;
    readonly by?: FieldLearnedBy;
    readonly min?: number;
    readonly max?: number;
    readonly digits?: number;
    readonly values?: readonly string[];
    readonly dflt?: string | number | boolean;
    readonly when?: {
        readonly path: string;
        readonly is: string;
        readonly dflt?: string;
    };
    readonly pairPath?: string;
    readonly inherent?: 'none' | 'right' | 'both';
}
export interface DrawingVariant {
    readonly id: string;
    readonly es: string;
    readonly en: string;
    readonly match: {
        readonly path: string;
        readonly is: string;
    };
}
export interface DrawingCatalogEntry {
    readonly id: string;
    readonly family: DrawingFamily;
    readonly gen: DrawingGen;
    readonly es: string;
    readonly en: string;
    readonly saved: boolean;
    readonly templates?: boolean;
    readonly variants?: readonly DrawingVariant[];
    readonly fields: readonly FieldSpec[];
}
const STYLE_VALUES = ['solid', 'dashed', 'dotted'] as const;
const ALIGN_H = ['left', 'center', 'right'] as const;
const ALIGN_V = ['top', 'center', 'bottom'] as const;
const COMMON: readonly FieldSpec[] = [
    { path: 'id', kind: 'state', learn: false },
    { path: 'tool', kind: 'state', learn: false },
    { path: 'points', kind: 'geometry', learn: false },
    { path: 'color', kind: 'color', learn: true, key: 'color', by: 'usage' },
    { path: 'lineWidth', kind: 'num', learn: true, key: 'line_width', by: 'usage', min: 0, max: 20, digits: 1 },
    { path: 'style', kind: 'enum', learn: true, key: 'style', by: 'usage', values: STYLE_VALUES },
    { path: 'visible', kind: 'state', learn: false },
    { path: 'locked', kind: 'state', learn: false },
    { path: 'createdAt', kind: 'state', learn: false },
    { path: 'updatedAt', kind: 'state', learn: false },
    { path: 'tf', kind: 'state', learn: false },
    { path: 'symbol', kind: 'state', learn: false },
    { path: 'name', kind: 'freeText', learn: false },
    { path: 'folderId', kind: 'state', learn: false },
    { path: 'visibleTFs', kind: 'tfs', learn: true, key: 'visible_tfs' },
];
const OPACITY: FieldSpec = { path: 'opacity', kind: 'num', learn: true, key: 'opacity', min: 0, max: 1, digits: 2 };
const FILL: FieldSpec = { path: 'zoneFillAlpha', kind: 'num', learn: true, key: 'fill_alpha', min: 0, max: 1, digits: 2 };
const TEXT: readonly FieldSpec[] = [
    { path: 'text', kind: 'freeText', learn: false },
    { path: 'textFontSize', kind: 'int', learn: true, key: 'text_size', min: 6, max: 96 },
    { path: 'textColor', kind: 'color', learn: true, key: 'text_color' },
    { path: 'textHAlign', kind: 'enum', learn: true, key: 'text_h_align', values: ALIGN_H },
    { path: 'textVAlign', kind: 'enum', learn: true, key: 'text_v_align', values: ALIGN_V },
];
const TEXT_NOTE: readonly FieldSpec[] = [
    { path: 'text', kind: 'freeText', learn: false },
    { path: 'textFontSize', kind: 'int', learn: true, key: 'text_size', min: 6, max: 96, dflt: 14 },
    { path: 'textColor', kind: 'color', learn: true, key: 'text_color' },
    { path: 'textHAlign', kind: 'enum', learn: true, key: 'text_h_align', values: ALIGN_H },
    { path: 'textVAlign', kind: 'enum', learn: true, key: 'text_v_align', values: ALIGN_V },
];
const trend = (inherent: 'none' | 'right' | 'both'): readonly FieldSpec[] => [
    { path: 'extendLeft', pairPath: 'extendRight', kind: 'extend', learn: true, key: 'extend', inherent },
    { path: 'showStats', kind: 'bool', learn: true, key: 'show_stats', dflt: false },
];
const LEVELS: readonly FieldSpec[] = [
    { path: 'fibLevels[].value', kind: 'levels', learn: true, key: 'levels', by: 'levels', digits: 4 },
    { path: 'fibLevels[].visible', kind: 'levels', learn: true, key: 'levels', by: 'levels' },
    { path: 'fibLevels[].color', kind: 'levels', learn: true, key: 'level_colors' },
    { path: 'fibLevels[].lineWidth', kind: 'levels', learn: true, key: 'level_widths', min: 0, max: 20, digits: 1 },
    { path: 'fibExtendLeft', pairPath: 'fibExtendRight', kind: 'extend', learn: true, key: 'extend', inherent: 'none' },
    { path: 'fibLogScale', kind: 'bool', learn: true, key: 'log_scale', dflt: false },
    { path: 'fibLabelAlign', kind: 'enum', learn: true, key: 'label_align', values: ALIGN_H },
    { path: 'fibGradient', kind: 'bool', learn: true, key: 'gradient', dflt: false },
    { path: 'fibSingleColor', kind: 'color', learn: true, key: 'single_color' },
    { path: 'fibBandAlpha', kind: 'num', learn: true, key: 'band_alpha', min: 0, max: 1, digits: 2 },
];
const POSITION: readonly FieldSpec[] = [
    { path: 'position.isShort', kind: 'state', learn: false },
    { path: 'position.entry', kind: 'geometry', learn: false },
    { path: 'position.stop', kind: 'geometry', learn: false },
    { path: 'position.target', kind: 'geometry', learn: false },
    { path: 'position.endTime', kind: 'geometry', learn: false },
    { path: 'position.riskMode', kind: 'enum', learn: true, key: 'risk_mode', values: ['pct', 'fixed'], dflt: 'pct' },
    { path: 'position.riskPct', kind: 'num', learn: true, key: 'risk_pct', min: 0, max: 100, digits: 2, when: { path: 'position.riskMode', is: 'pct', dflt: 'pct' } },
    { path: 'position.riskFixed', kind: 'num', learn: true, key: 'risk_fixed', min: 0, max: 1e12, digits: 2, when: { path: 'position.riskMode', is: 'fixed', dflt: 'pct' } },
    { path: 'position.accountSize', kind: 'num', learn: true, key: 'account_size', min: 0, max: 1e12, digits: 2 },
    { path: 'position.profitColor', kind: 'color', learn: true, key: 'profit_color' },
    { path: 'position.lossColor', kind: 'color', learn: true, key: 'loss_color' },
    { path: 'position.statsMode', kind: 'enum', learn: true, key: 'stats_mode', values: ['always', 'hover', 'never'] },
    { path: 'position.compactLabels', kind: 'bool', learn: true, key: 'compact_labels' },
    { path: 'position.distanceUnit', kind: 'enum', learn: true, key: 'distance_unit', values: ['pct', 'pips', 'both'] },
    { path: 'position.sizeUnit', kind: 'enum', learn: true, key: 'size_unit', values: ['units', 'lots', 'both'] },
];
const VP_AUTO_RULES = ['auto', 'session', 'week', 'month', 'quarter', 'year', 'decade', 'century', 'highest_high', 'lowest_low', 'highest_volume'] as const;
const VP: readonly FieldSpec[] = [
    { path: 'vp.anchor', kind: 'enum', learn: true, key: 'anchor', values: ['fixed', 'anchored', 'auto'], dflt: 'fixed' },
    { path: 'vp.rowsMode', kind: 'enum', learn: true, key: 'rows_mode', values: ['rows', 'ticks'], dflt: 'rows' },
    { path: 'vp.rows', kind: 'int', learn: true, key: 'rows', min: 1, max: 10000, when: { path: 'vp.rowsMode', is: 'rows', dflt: 'rows' } },
    { path: 'vp.ticksPerRow', kind: 'num', learn: true, key: 'ticks_per_row', min: 0, max: 1e9, digits: 2, when: { path: 'vp.rowsMode', is: 'ticks', dflt: 'rows' } },
    { path: 'vp.valueArea', kind: 'num', learn: true, key: 'value_area', min: 0, max: 100, digits: 1 },
    { path: 'vp.composition', kind: 'enum', learn: true, key: 'composition', values: ['total', 'up_down'] },
    { path: 'vp.placement', kind: 'enum', learn: true, key: 'placement', values: ['right', 'left'] },
    { path: 'vp.opacity', kind: 'num', learn: true, key: 'opacity', min: 0, max: 1, digits: 2 },
    { path: 'vp.devPoc', kind: 'bool', learn: true, key: 'dev_poc', dflt: false },
    { path: 'vp.devVa', kind: 'bool', learn: true, key: 'dev_va', dflt: false },
    { path: 'vp.showValues', kind: 'bool', learn: true, key: 'show_values', dflt: false },
    { path: 'vp.autoRule', kind: 'enum', learn: true, key: 'auto_rule', values: VP_AUTO_RULES, dflt: 'auto', when: { path: 'vp.anchor', is: 'auto', dflt: 'fixed' } },
    { path: 'vp.autoLength', kind: 'int', learn: true, key: 'auto_length', min: 1, max: 10000, when: { path: 'vp.anchor', is: 'auto', dflt: 'fixed' } },
];
const ZONE_TYPES = ['support', 'resistance', 'entry', 'target', 'stop', 'supply', 'demand', 'custom'] as const;
const f = (...groups: ReadonlyArray<FieldSpec | readonly FieldSpec[]>): readonly FieldSpec[] => Object.freeze([...COMMON, ...groups.flatMap((g) => (Array.isArray(g) ? (g as readonly FieldSpec[]) : [g as FieldSpec]))]);
export const DRAWING_CATALOG: readonly DrawingCatalogEntry[] = Object.freeze([
    { id: 'hline', family: 'level', gen: 'classic', es: 'Línea horizontal', en: 'Horizontal Line', saved: true, fields: f(OPACITY) },
    { id: 'vline', family: 'line', gen: 'classic', es: 'Línea vertical', en: 'Vertical Line', saved: true, fields: f(OPACITY) },
    { id: 'crossline', family: 'line', gen: 'classic', es: 'Línea en cruz', en: 'Cross Line', saved: false, fields: Object.freeze([]) },
    { id: 'trendline', family: 'trend', gen: 'classic', es: 'Línea de tendencia', en: 'Trend Line', saved: true, fields: f(trend('none'), TEXT) },
    { id: 'ray', family: 'trend', gen: 'classic', es: 'Rayo', en: 'Ray', saved: true, fields: f(trend('right'), TEXT) },
    { id: 'extended', family: 'trend', gen: 'classic', es: 'Línea extendida', en: 'Extended Line', saved: true, fields: f(trend('both'), TEXT) },
    { id: 'rectangle', family: 'shape', gen: 'classic', es: 'Rectángulo', en: 'Rectangle', saved: true, fields: f() },
    { id: 'fibonacci', family: 'fib', gen: 'classic', es: 'Retroceso de Fibonacci', en: 'Fibonacci Retracement', saved: true, templates: true, fields: f(LEVELS) },
    { id: 'arrow', family: 'shape', gen: 'classic', es: 'Flecha', en: 'Arrow', saved: true, fields: f(TEXT) },
    { id: 'measure', family: 'measure', gen: 'classic', es: 'Medición de precio/tiempo', en: 'Price/Time Measure', saved: true, fields: f() },
    {
        id: 'zone', family: 'level', gen: 'classic', es: 'Zona', en: 'Zone', saved: true,
        fields: f({ path: 'zoneType', kind: 'enum', learn: true, key: 'zone_type', values: ZONE_TYPES }, { path: 'zoneLabel', kind: 'freeText', learn: false }, FILL),
    },
    { id: 'long_position', family: 'position', gen: 'classic', es: 'Posición larga', en: 'Long Position', saved: true, fields: f(POSITION) },
    { id: 'short_position', family: 'position', gen: 'classic', es: 'Posición corta', en: 'Short Position', saved: true, fields: f(POSITION) },
    {
        id: 'vp_fixed_range', family: 'volume', gen: 'classic', es: 'Perfil de volumen de rango fijo', en: 'Fixed Range Volume Profile', saved: true,
        variants: Object.freeze([
            { id: 'vp_anchored', es: 'Perfil de volumen anclado', en: 'Anchored Volume Profile', match: { path: 'vp.anchor', is: 'anchored' } },
            { id: 'vp_auto_anchored', es: 'Perfil de volumen automático', en: 'Auto Anchored Volume Profile', match: { path: 'vp.anchor', is: 'auto' } },
        ]),
        fields: f(VP),
    },
    { id: 'parallel_channel', family: 'channel', gen: 'classic', es: 'Canal paralelo', en: 'Parallel Channel', saved: true, fields: f(FILL) },
    {
        id: 'pitchfork', family: 'pitchfork', gen: 'classic', es: 'Pitchfork de Andrews', en: 'Andrews Pitchfork', saved: true,
        fields: f({ path: 'pitchforkVariant', kind: 'enum', learn: true, key: 'variant', values: ['original', 'schiff', 'modified', 'inside'], dflt: 'original' }),
    },
    { id: 'pitchfan', family: 'pitchfork', gen: 'classic', es: 'Abanico pitchfork', en: 'Pitchfork Fan', saved: true, fields: f() },
    {
        id: 'anchored_vwap', family: 'volume', gen: 'classic', es: 'VWAP anclado', en: 'Anchored VWAP', saved: true,
        fields: f({ path: 'avwap.source', kind: 'enum', learn: true, key: 'source', values: ['hlc3', 'close'], dflt: 'hlc3' }),
    },
    { id: 'brush', family: 'freehand', gen: 'brush', es: 'Pincel', en: 'Brush', saved: true, fields: f(OPACITY) },
    { id: 'fib_extension', family: 'fib', gen: 'trendfib', es: 'Extensión de Fibonacci por tendencia', en: 'Trend-Based Fib Extension', saved: true, templates: true, fields: f(LEVELS) },
    { id: 'text', family: 'annotation', gen: 'v2', es: 'Nota de texto', en: 'Text Note', saved: true, fields: f(TEXT_NOTE) },
    { id: 'triangle', family: 'shape', gen: 'v2', es: 'Triángulo', en: 'Triangle', saved: true, fields: f(FILL) },
    { id: 'ellipse', family: 'shape', gen: 'v2', es: 'Elipse', en: 'Ellipse', saved: true, fields: f(FILL) },
    { id: 'polygon', family: 'shape', gen: 'v2', es: 'Polígono', en: 'Polygon', saved: true, fields: f(FILL) },
    { id: 'fib_fan', family: 'fib', gen: 'v2', es: 'Abanico de Fibonacci', en: 'Fibonacci Fan', saved: true, fields: f(LEVELS) },
    { id: 'elliott_impulse', family: 'pattern', gen: 'v2', es: 'Onda de impulso de Elliott (1-2-3-4-5)', en: 'Elliott Impulse Wave (1-2-3-4-5)', saved: true, fields: f() },
    { id: 'elliott_correction', family: 'pattern', gen: 'v2', es: 'Onda correctiva de Elliott (A-B-C)', en: 'Elliott Correction Wave (A-B-C)', saved: true, fields: f() },
    { id: 'horizontal_ray', family: 'level', gen: 'v3', es: 'Rayo horizontal', en: 'Horizontal Ray', saved: true, fields: f() },
    { id: 'date_range', family: 'measure', gen: 'v3', es: 'Rango de fechas', en: 'Date Range', saved: true, fields: f() },
    { id: 'price_range', family: 'measure', gen: 'v3', es: 'Rango de precios', en: 'Price Range', saved: true, fields: f() },
    { id: 'note', family: 'annotation', gen: 'v3', es: 'Nota', en: 'Note', saved: true, fields: f(TEXT_NOTE) },
    { id: 'price_label', family: 'annotation', gen: 'v3', es: 'Etiqueta de precio', en: 'Price Label', saved: true, fields: f() },
    { id: 'highlighter', family: 'freehand', gen: 'v3', es: 'Resaltador', en: 'Highlighter', saved: true, fields: f(OPACITY) },
    { id: 'info_line', family: 'trend', gen: 'v3', es: 'Línea de información', en: 'Info Line', saved: true, fields: f(trend('none')) },
    { id: 'trend_angle', family: 'trend', gen: 'v3', es: 'Ángulo de tendencia', en: 'Trend Angle', saved: true, fields: f(trend('none')) },
    { id: 'regression_channel', family: 'channel', gen: 'v3', es: 'Canal de regresión', en: 'Regression Channel', saved: true, fields: f() },
    { id: 'fib_time_zone', family: 'fib', gen: 'v3', es: 'Zonas de tiempo de Fibonacci', en: 'Fib Time Zone', saved: true, fields: f(LEVELS) },
    { id: 'fib_channel', family: 'fib', gen: 'v3', es: 'Canal de Fibonacci', en: 'Fib Channel', saved: true, fields: f(LEVELS) },
    { id: 'fib_circles', family: 'fib', gen: 'v3', es: 'Círculos de Fibonacci', en: 'Fib Circles', saved: true, fields: f(LEVELS) },
    { id: 'gann_box', family: 'gann', gen: 'v3', es: 'Caja de Gann', en: 'Gann Box', saved: true, fields: f(LEVELS) },
    { id: 'gann_square', family: 'gann', gen: 'v3', es: 'Cuadrado de Gann', en: 'Gann Square', saved: true, fields: f(LEVELS) },
    { id: 'xabcd_pattern', family: 'pattern', gen: 'v3', es: 'Patrón XABCD', en: 'XABCD Pattern', saved: true, fields: f(FILL) },
    { id: 'head_shoulders', family: 'pattern', gen: 'v3', es: 'Cabeza y hombros', en: 'Head and Shoulders', saved: true, fields: f(FILL) },
    {
        id: 'icon', family: 'annotation', gen: 'v3', es: 'Ícono', en: 'Icon', saved: true,
        fields: f({ path: 'icon.glyph', kind: 'enum', learn: true, key: 'glyph' }, { path: 'icon.size', kind: 'int', learn: true, key: 'icon_size', min: 12, max: 96 }),
    },
] satisfies readonly DrawingCatalogEntry[]);
export const DRAWING_CATALOG_IDS: readonly string[] = Object.freeze(DRAWING_CATALOG.map((e) => e.id));
const BY_ID: ReadonlyMap<string, DrawingCatalogEntry> = new Map(DRAWING_CATALOG.map((e) => [e.id, e]));
export function drawingCatalogEntry(id: string): DrawingCatalogEntry | undefined {
    return BY_ID.get(id);
}
export function drawingToolsOfFamily(...families: readonly DrawingFamily[]): readonly string[] {
    return Object.freeze(DRAWING_CATALOG.filter((e) => families.includes(e.family)).map((e) => e.id));
}
export function drawingConfigFields(id: string): readonly FieldSpec[] {
    const e = BY_ID.get(id);
    return e ? e.fields.filter((x) => x.learn && (x.by === undefined || x.by === 'config')) : [];
}
export function drawingCatalogKeys(): readonly string[] {
    const out: string[] = [];
    for (const e of DRAWING_CATALOG)
        for (const x of e.fields)
            if (x.learn && x.key && !out.includes(x.key))
                out.push(x.key);
    return Object.freeze(out);
}
