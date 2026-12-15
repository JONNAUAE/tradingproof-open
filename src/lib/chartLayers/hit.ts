import type { ChartFrameLayout, ChartLayer, LayerClip, LayerCtx, LayerHit } from './types';
export interface ClipRect {
    x: number;
    y: number;
    w: number;
    h: number;
}
export function clipRect(clip: LayerClip | undefined, layout: ChartFrameLayout): ClipRect {
    switch (clip) {
        case 'vol': return { x: 0, y: layout.volY, w: layout.chartW, h: layout.volH };
        case 'full': return { x: 0, y: 0, w: layout.W, h: layout.H };
        case 'main':
        default: return { x: 0, y: 0, w: layout.chartW, h: layout.mainH };
    }
}
export function pointInRect(px: number, py: number, r: ClipRect): boolean {
    return px >= r.x && py >= r.y && px < r.x + r.w && py < r.y + r.h;
}
export function pointInLayerClip(layer: ChartLayer, px: number, py: number, layout: ChartFrameLayout): boolean {
    return pointInRect(px, py, clipRect(layer.clip, layout));
}
export function hitTopDown(layers: ReadonlyArray<ChartLayer>, px: number, py: number, lc: LayerCtx): LayerHit | null {
    for (let i = layers.length - 1; i >= 0; i--) {
        const layer = layers[i];
        if (!layer.hitTest)
            continue;
        if (!pointInLayerClip(layer, px, py, lc.frame.layout))
            continue;
        try {
            if (layer.isActive && !layer.isActive(lc))
                continue;
            const h = layer.hitTest(px, py, lc);
            if (h)
                return h.layerId === layer.id ? h : { ...h, layerId: layer.id };
        }
        catch {
        }
    }
    return null;
}
export function anyHitTestable(layers: ReadonlyArray<ChartLayer>): boolean {
    for (let i = 0; i < layers.length; i++)
        if (layers[i].hitTest)
            return true;
    return false;
}
