import type { V3PaintCtx, V3Px, V3ToolDef } from './v3Registry';
import { v3FormatPrice, v3PaintAxisTag, v3SetStroke } from './v3Shared';
export function horizontalRayHit(anchor: V3Px, p: V3Px, rightX: number, tol: number): boolean {
    return Math.abs(p.y - anchor.y) <= tol && p.x >= anchor.x - tol && p.x <= Math.max(anchor.x, rightX) + tol;
}
export const HORIZONTAL_RAY_TOOL: V3ToolDef = {
    id: 'horizontal_ray',
    icon: { paths: [
            { d: 'M5 12H21' },
            { d: 'M18 9l3 3-3 3' },
            { d: 'M3.2 12a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0', fill: true },
        ] },
    barStyle: 'line',
    hintKey: 'chart.drawing.v3.hintOneClick',
    handles: (_d, pts) => pts.slice(0, 1),
    hitBody: (_d, pts, p, ctx) => pts.length > 0 && horizontalRayHit(pts[0], p, ctx.canvasW, ctx.tol),
    paint: (ctx: V3PaintCtx, d, pts, o) => {
        const a = pts[0];
        const price = d.points[0]?.price;
        if (!a || !Number.isFinite(a.y))
            return;
        v3SetStroke(ctx, d.color, d.lineWidth, d.style);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(Math.max(a.x, o.canvasW), a.y);
        ctx.stroke();
        if (typeof price === 'number' && Number.isFinite(price)) {
            const text = v3FormatPrice(price, d.symbol);
            o.axisLabel(() => v3PaintAxisTag(ctx, text, o.canvasW - 2, a.y, d.color, o.palette.inkOnBright), { y: a.y - 1, h: 14, text, anchor: a.y });
        }
    },
    alertPrice: (d) => {
        const p = d.points[0]?.price;
        return typeof p === 'number' && Number.isFinite(p) && p > 0 ? p : null;
    },
};
