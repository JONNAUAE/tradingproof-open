import type { ActiveDrawingTool, DrawingStyle, ZoneType } from '@/stores/drawingStore';
import { V3_DRAWING_TOOLS, v3ToolLabelKey, type V3DrawingTool } from './drawingTools/v3Types';
import { v3ToolHintKey } from './drawingTools/v3Registry';
export const DRAWING_BAR_NS = 'chart.drawing.bar' as const;
export const DRAWING_TOOLS_WITH_LABEL: readonly ActiveDrawingTool[] = [
    'none', 'hline', 'vline', 'crossline', 'trendline', 'ray', 'extended',
    'rectangle', 'fibonacci', 'arrow', 'measure', 'zone',
    'long_position', 'short_position', 'vp_fixed_range',
    'parallel_channel', 'pitchfork', 'pitchfan', 'anchored_vwap',
    'brush', 'fib_extension', 'vp_anchored', 'vp_auto_anchored',
    'text', 'triangle', 'ellipse', 'polygon', 'fib_fan', 'elliott_impulse', 'elliott_correction',
    ...V3_DRAWING_TOOLS,
];
const V3_TOOL_KEY = Object.fromEntries(V3_DRAWING_TOOLS.map((t) => [t, v3ToolLabelKey(t)])) as Record<V3DrawingTool, string>;
const TOOL_KEY: Readonly<Record<ActiveDrawingTool, string>> = {
    none: 'chart.drawing.tools.select',
    hline: 'chart.drawing.tools.hline',
    vline: 'chart.drawing.tools.vline',
    crossline: 'chart.drawing.tools.crossline',
    trendline: 'chart.drawing.tools.trendline',
    ray: 'chart.drawing.tools.ray',
    extended: 'chart.drawing.tools.extended',
    rectangle: 'chart.drawing.tools.rectangle',
    fibonacci: 'chart.drawing.tools.fibonacci',
    arrow: 'chart.drawing.tools.arrow',
    measure: 'chart.drawing.tools.measure',
    zone: 'chart.drawing.tools.zone',
    long_position: 'chart.drawing.tools.long_position',
    short_position: 'chart.drawing.tools.short_position',
    vp_fixed_range: 'chart.drawing.tools.vp_fixed_range',
    parallel_channel: 'chart.drawing.tools.parallel_channel',
    pitchfork: 'chart.drawing.tools.pitchfork',
    pitchfan: 'chart.drawing.tools.pitchfan',
    anchored_vwap: 'chart.drawing.tools.anchored_vwap',
    brush: 'chart.drawing.toolBrush',
    fib_extension: 'chart.drawing.toolFibExtension',
    vp_anchored: 'chart.vp.toolAnchored',
    vp_auto_anchored: 'chart.vp.toolAutoAnchored',
    text: 'chart.drawing.tools.text',
    triangle: 'chart.drawing.tools.triangle',
    ellipse: 'chart.drawing.tools.ellipse',
    polygon: 'chart.drawing.tools.polygon',
    fib_fan: 'chart.drawing.tools.fib_fan',
    elliott_impulse: 'chart.drawing.tools.elliott_impulse',
    elliott_correction: 'chart.drawing.tools.elliott_correction',
    ...V3_TOOL_KEY,
};
export function drawingToolLabelKey(tool: string): string | null {
    return Object.prototype.hasOwnProperty.call(TOOL_KEY, tool)
        ? TOOL_KEY[tool as ActiveDrawingTool]
        : null;
}
export function drawingToolShortLabelKey(tool: string): string | null {
    return Object.prototype.hasOwnProperty.call(TOOL_KEY, tool)
        ? `chart.drawing.toolsShort.${tool}`
        : null;
}
export function drawingTreeGroupLabelKey(tool: string): string | null {
    if (tool === 'fib_extension')
        return TOOL_KEY.fib_extension;
    return drawingToolShortLabelKey(tool);
}
export function drawingToolClickHintKey(tool: string): string | null {
    if (tool === 'long_position' || tool === 'short_position')
        return `${DRAWING_BAR_NS}.hintPosition`;
    if (tool === 'vp_fixed_range')
        return `${DRAWING_BAR_NS}.hintRange`;
    if (tool === 'text')
        return `${DRAWING_BAR_NS}.hintText`;
    if (tool === 'triangle')
        return `${DRAWING_BAR_NS}.hintTriangle`;
    if (tool === 'polygon')
        return `${DRAWING_BAR_NS}.hintPolygon`;
    if (tool === 'elliott_impulse')
        return `${DRAWING_BAR_NS}.hintElliottImpulse`;
    if (tool === 'elliott_correction')
        return `${DRAWING_BAR_NS}.hintElliottCorrection`;
    return v3ToolHintKey(tool);
}
export const TOOLBAR_ZONE_TYPES: readonly Exclude<ZoneType, 'custom'>[] = [
    'support', 'resistance', 'entry', 'target', 'stop', 'supply', 'demand',
];
export function zoneTypeLabelKey(type: unknown): string | null {
    return typeof type === 'string' && (TOOLBAR_ZONE_TYPES as readonly string[]).includes(type)
        ? `chart.drawing.zones.${type}`
        : null;
}
export const DRAWING_STYLE_KEY: Readonly<Record<DrawingStyle, string>> = {
    solid: 'chart.drawing.styleSolid',
    dashed: 'chart.drawing.styleDashed',
    dotted: 'chart.drawing.styleDotted',
};
export const DRAWING_BAR_KEYS: readonly {
    key: string;
    params?: Record<string, string | number>;
}[] = [
    { key: 'title' },
    { key: 'select' },
    { key: 'sectionLines' },
    { key: 'sectionShapes' },
    { key: 'sectionPosition' },
    { key: 'sectionStrategy' },
    { key: 'sectionStyle' },
    { key: 'zone', params: { type: 'Support' } },
    { key: 'zoneType' },
    { key: 'lineColor' },
    { key: 'lineWidth', params: { n: 2 } },
    { key: 'undo' },
    { key: 'redo' },
    { key: 'undoTv' },
    { key: 'redoTv' },
    { key: 'tfAll' },
    { key: 'tfCurrent' },
    { key: 'clearAll' },
    { key: 'clearConfirmCount', params: { count: 12, symbol: 'BTCUSDT' } },
    { key: 'clearNothing', params: { symbol: 'BTCUSDT' } },
    { key: 'move' },
    { key: 'moveHint' },
    { key: 'close' },
    { key: 'hintPosition' },
    { key: 'hintRange' },
    { key: 'lineWidthUp' },
    { key: 'lineWidthDown' },
];
export const OBJECT_TREE_KEYS: readonly {
    key: string;
    params?: Record<string, string | number>;
}[] = [
    { key: 'title' },
    { key: 'openAria', params: { count: 3 } },
    { key: 'newFolder' },
    { key: 'newFolderHint' },
    { key: 'clearAll' },
    { key: 'clearConfirm', params: { count: 3 } },
    { key: 'close' },
    { key: 'empty' },
    { key: 'emptyHint' },
    { key: 'show' },
    { key: 'hide' },
    { key: 'lock' },
    { key: 'unlock' },
    { key: 'delete' },
    { key: 'showAll' },
    { key: 'hideAll' },
    { key: 'lockAll' },
    { key: 'unlockAll' },
    { key: 'deleteFolder' },
    { key: 'deleteFolderConfirm', params: { name: 'A', count: 2 } },
    { key: 'dropHere' },
    { key: 'entry', params: { price: '1.2345' } },
    { key: 'folderDefault' },
];
export const FIB_BOX_KEYS: readonly string[] = [
    'title', 'logScale', 'reset', 'close',
    'levels', 'levelsHint', 'addLevel', 'minLevels',
];
export const FIB_BOX_PARAM_KEYS: readonly {
    key: string;
    params: Record<string, string | number>;
}[] = [
    { key: 'levelValue', params: { n: 2 } },
    { key: 'levelVisible', params: { value: '0.618' } },
    { key: 'levelColor', params: { value: '0.618' } },
    { key: 'levelWidth', params: { value: '0.618' } },
    { key: 'removeLevel', params: { value: '0.618' } },
    { key: 'maxLevels', params: { max: 24 } },
    { key: 'levelInvalid', params: { min: -10, max: 10 } },
];
