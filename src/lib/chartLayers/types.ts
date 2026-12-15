import type { OHLCV, VolumeProfileData } from '@tp/types';
import type { ChartPalette } from '@/lib/chartTheme';
export interface ChartFrameLayout {
    W: number;
    H: number;
    chartW: number;
    candleAreaW: number;
    mainH: number;
    volY: number;
    volH: number;
    subStartY: number;
    subH: number;
    subPanes: ReadonlyArray<number>;
    timeY: number;
    PRICE_W: number;
    RIGHT_PAD: number;
    rightStrip?: ChartRightStrip;
    subScales?: ReadonlyArray<ChartSubScale>;
}
export interface ChartRightStrip {
    x: number;
    w: number;
    cols: number;
    colW: number;
}
export interface ChartSubScale {
    pane: number;
    y: number;
    h: number;
    min: number;
    max: number;
}
export interface ChartCross {
    cx: number;
    cy: number;
    pane: 'main' | 'vol' | number;
    ci?: number;
}
export interface ChartFrame {
    sFloat: number;
    eAdj: number;
    S: number;
    N: number;
    spacing: number;
    subFrac: number;
    minP: number;
    maxP: number;
    priceOffset: number;
    logScale: boolean;
    invertScale: boolean;
    layout: ChartFrameLayout;
    tfMs: number;
    nowMs: number;
    cross: ChartCross | null;
    replayActive: boolean;
    candles: ReadonlyArray<OHLCV>;
    maxVol: number;
    indicatorProfiles?: ReadonlyMap<string, VolumeProfileData>;
    indicatorSessionProfiles?: ReadonlyMap<string, VolumeProfileData[]>;
}
export interface ChartScales {
    pToY: (p: number) => number;
    yToP: (y: number) => number;
    xOfAbs: (absIdx: number) => number;
    xToFrac: (px: number) => number;
    timeToX: (timeMs: number) => number;
    xToTime: (px: number) => number;
    vToY: (v: number) => number;
    isVisibleIdx: (absIdx: number) => boolean;
}
export type LayerSlot = 'under' | 'over';
export type LayerClip = 'main' | 'vol' | 'full';
export interface LayerCtx {
    frame: ChartFrame;
    scales: ChartScales;
    palette: ChartPalette;
    dpr: number;
    symbol: string;
    timeframe: string;
}
export interface LayerHit {
    layerId: string;
    id?: string;
    kind?: string;
    cursor?: string;
    data?: unknown;
}
export interface HoverRow {
    label: string;
    value: string;
    color?: string;
}
export interface LayerPointerEvent {
    type: 'move' | 'leave' | 'down' | 'up' | 'dblclick' | 'contextmenu';
    px: number;
    py: number;
    clientX: number;
    clientY: number;
    button: number;
    shiftKey: boolean;
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
}
export interface ChartLayer {
    id: string;
    slot: LayerSlot;
    z: number;
    clip?: LayerClip;
    paint: (ctx: CanvasRenderingContext2D, lc: LayerCtx) => void;
    hitTest?: (px: number, py: number, lc: LayerCtx) => LayerHit | null;
    onPointer?: (ev: LayerPointerEvent, hit: LayerHit | null, lc: LayerCtx) => boolean;
    hoverRows?: (absCi: number, lc: LayerCtx) => HoverRow[];
    isActive?: (lc: LayerCtx) => boolean;
    onUnmount?: () => void;
}
