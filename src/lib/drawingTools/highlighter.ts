import type { V3PaintCtx, V3ToolDef } from './v3Registry';
import { brushOpacity, hitTestBrushStroke, paintBrushStroke, type BrushPaintCtx } from '@/lib/brushTool';
import { colors } from '@/lib/designTokens';
export const HIGHLIGHTER_ALPHA = 0.35;
export const HIGHLIGHTER_DEFAULT_WIDTH = 12;
export const HIGHLIGHTER_MIN_WIDTH = 6;
export function highlighterCreateWidth(lineWidth: number): number {
    return Number.isFinite(lineWidth) && lineWidth >= HIGHLIGHTER_MIN_WIDTH ? lineWidth : HIGHLIGHTER_DEFAULT_WIDTH;
}
export function highlighterPaintWidth(lineWidth: number): number {
    return Math.max(1, Number.isFinite(lineWidth) ? lineWidth : HIGHLIGHTER_DEFAULT_WIDTH);
}
export function highlighterAlpha(d: {
    opacity?: number;
}): number {
    return HIGHLIGHTER_ALPHA * brushOpacity(d);
}
export const HIGHLIGHTER_TOOL: V3ToolDef = {
    id: 'highlighter',
    icon: { paths: [
            { d: 'M4 17c3-6 6-8 9-6s5 1 7-4', width: 4.5, opacity: 0.45 },
            { d: 'M14 4l4 4-7 7-4 1 1-4z' },
        ] },
    barStyle: 'swatches',
    hintKey: 'chart.drawing.v3.hintHighlighter',
    create: (base) => ({ lineWidth: highlighterCreateWidth(base.lineWidth) }),
    handles: () => [],
    hitBody: (d, pts, p, ctx) => hitTestBrushStroke(p.x, p.y, pts, ctx.tol, highlighterPaintWidth(d.lineWidth)),
    paint: (ctx: V3PaintCtx, d, pts, o) => {
        ctx.strokeStyle = d.color;
        ctx.fillStyle = d.color;
        ctx.setLineDash([]);
        paintBrushStroke(ctx as unknown as BrushPaintCtx, pts, {
            lineWidth: highlighterPaintWidth(d.lineWidth),
            opacity: highlighterAlpha(d),
            haloColor: o.palette.accentBlue ?? colors.blue,
            haloAlpha: o.isDraft ? 0 : o.isSelected ? 0.5 : o.isActive ? 0.28 : 0,
            viewW: o.canvasW,
            viewH: o.mainH,
        });
    },
};
