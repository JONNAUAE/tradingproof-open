export const V3_DRAWING_TOOLS = [
    'horizontal_ray',
    'date_range',
    'price_range',
    'note',
    'price_label',
    'highlighter',
    'info_line',
    'trend_angle',
    'regression_channel',
    'fib_time_zone',
    'fib_channel',
    'fib_circles',
    'gann_box',
    'gann_square',
    'xabcd_pattern',
    'head_shoulders',
    'icon',
] as const;
export type V3DrawingTool = (typeof V3_DRAWING_TOOLS)[number];
export function isV3DrawingTool(tool: unknown): tool is V3DrawingTool {
    return typeof tool === 'string' && (V3_DRAWING_TOOLS as readonly string[]).includes(tool);
}
export type V3RailGroup = 'lines' | 'fib' | 'shapes' | 'positions' | 'volume' | 'zones' | 'measure' | 'patterns' | 'annotations';
export type V3Placement = 'one-click' | 'two-point' | 'multi-click' | 'freehand';
export interface V3ToolMeta {
    group: V3RailGroup;
    placement: V3Placement;
    clicks?: {
        min: number;
        max: number;
    };
    magnet?: boolean;
    textNote?: boolean;
    railAfter?: string;
    railBefore?: string;
}
export const V3_TOOL_META: Readonly<Record<V3DrawingTool, V3ToolMeta>> = {
    horizontal_ray: { group: 'lines', placement: 'one-click', railAfter: 'hline' },
    date_range: { group: 'measure', placement: 'two-point', railAfter: 'measure' },
    price_range: { group: 'measure', placement: 'two-point', railAfter: 'measure' },
    note: { group: 'annotations', placement: 'one-click', magnet: false, textNote: true, railAfter: 'text' },
    price_label: { group: 'annotations', placement: 'one-click', railAfter: 'note' },
    highlighter: { group: 'shapes', placement: 'freehand', magnet: false, railAfter: 'brush' },
    info_line: { group: 'lines', placement: 'two-point', railAfter: 'ray' },
    trend_angle: { group: 'lines', placement: 'two-point', railAfter: 'extended' },
    regression_channel: { group: 'fib', placement: 'two-point', railAfter: 'parallel_channel' },
    fib_time_zone: { group: 'fib', placement: 'two-point', railAfter: 'fib_channel' },
    fib_channel: { group: 'fib', placement: 'two-point', railAfter: 'fib_extension' },
    fib_circles: { group: 'fib', placement: 'two-point', railAfter: 'fib_fan' },
    gann_box: { group: 'fib', placement: 'two-point', railAfter: 'pitchfan' },
    gann_square: { group: 'fib', placement: 'two-point', railAfter: 'gann_box' },
    xabcd_pattern: { group: 'patterns', placement: 'multi-click', clicks: { min: 5, max: 5 }, railBefore: 'elliott_impulse' },
    head_shoulders: { group: 'patterns', placement: 'multi-click', clicks: { min: 7, max: 7 }, railAfter: 'xabcd_pattern' },
    icon: { group: 'annotations', placement: 'one-click', magnet: false, railAfter: 'price_label' },
};
export function v3ToolMeta(tool: unknown): V3ToolMeta | null {
    return isV3DrawingTool(tool) ? V3_TOOL_META[tool] : null;
}
export function isV3OneClickTool(tool: unknown): tool is V3DrawingTool {
    return v3ToolMeta(tool)?.placement === 'one-click';
}
export function isV3MultiClickTool(tool: unknown): boolean {
    return v3ToolMeta(tool)?.placement === 'multi-click';
}
export function v3MultiClickSpec(tool: unknown): {
    min: number;
    max: number;
} | null {
    const m = v3ToolMeta(tool);
    return m?.placement === 'multi-click' && m.clicks ? m.clicks : null;
}
export function isFreehandDrawingTool(tool: unknown): boolean {
    return tool === 'brush' || v3ToolMeta(tool)?.placement === 'freehand';
}
export function isV3NoMagnetTool(tool: unknown): boolean {
    return v3ToolMeta(tool)?.magnet === false;
}
export function isV3TextNoteTool(tool: unknown): boolean {
    return v3ToolMeta(tool)?.textNote === true;
}
export function v3ToolLabelKey(tool: V3DrawingTool): string {
    return `chart.drawing.tools.${tool}`;
}
