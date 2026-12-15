import type { MarketRegime } from '@tp/types';
export const CHART_TOOLBAR_NS = 'chart.toolbar' as const;
export type DataSourceKind = 'sio' | 'binanceWs' | 'backend' | 'binanceRest' | 'demo';
export const DATA_SOURCE_KINDS: readonly DataSourceKind[] = ['sio', 'binanceWs', 'backend', 'binanceRest', 'demo'];
export function dataSourceKind(liveSource: string | null | undefined, dataSource: string | null | undefined): DataSourceKind {
    if (liveSource === 'sio')
        return 'sio';
    if (liveSource === 'binance')
        return 'binanceWs';
    if (dataSource === 'backend')
        return 'backend';
    if (dataSource === 'binance')
        return 'binanceRest';
    return 'demo';
}
export type DataSourceTag = 'liveWs' | 'liveDb' | 'live' | 'demo';
export const DATA_SOURCE_TAG: Readonly<Record<DataSourceKind, DataSourceTag>> = {
    sio: 'liveWs',
    binanceWs: 'liveWs',
    backend: 'liveDb',
    binanceRest: 'live',
    demo: 'demo',
};
export function dataSourceTone(kind: DataSourceKind): 'green' | 'amber' {
    const tag = DATA_SOURCE_TAG[kind];
    return tag === 'liveWs' || tag === 'live' ? 'green' : 'amber';
}
export const dataSourceTagKey = (kind: DataSourceKind): string => `${CHART_TOOLBAR_NS}.source.tag.${DATA_SOURCE_TAG[kind]}`;
export const dataSourceTooltipKey = (kind: DataSourceKind): string => `${CHART_TOOLBAR_NS}.source.tooltip.${kind}`;
export const MARKET_REGIMES: readonly MarketRegime[] = ['trending', 'ranging', 'volatile'];
export function regimeLabelKey(regime: unknown): string | null {
    return typeof regime === 'string' && (MARKET_REGIMES as readonly string[]).includes(regime)
        ? `${CHART_TOOLBAR_NS}.regime.${regime}`
        : null;
}
export type ToolbarDrawingTool = 'line' | 'ray' | 'fib' | 'rect';
export const TOOLBAR_DRAWING_TOOLS: readonly (ToolbarDrawingTool | null)[] = [null, 'line', 'ray', 'fib', 'rect'];
const DRAWING_LABEL: Readonly<Record<ToolbarDrawingTool | 'select', string>> = {
    select: 'select',
    line: 'trendLine',
    ray: 'ray',
    fib: 'fibonacci',
    rect: 'rectangle',
};
export const drawingToolLabelKey = (tool: ToolbarDrawingTool | null): string => `${CHART_TOOLBAR_NS}.drawing.${DRAWING_LABEL[tool ?? 'select']}`;
