import type { V3PaintCtx, V3Px, V3ToolDef } from './v3Registry';
import { estimateTextWidth } from '@/lib/drawingToolsV2';
import { V3_FONT_FAMILY, v3ClampCenter, v3FormatPrice, v3InBox, v3RoundRectPath, v3TextWidth, type V3Box } from './v3Shared';
const FONT = 11;
const PAD_X = 7;
const H = 20;
const TAIL = 6;
export function priceLabelBox(anchor: V3Px, textW: number, maxX?: number): {
    box: V3Box;
    above: boolean;
} {
    const w = Math.ceil(textW) + PAD_X * 2;
    const top = anchor.y - TAIL - H;
    const above = top >= 2;
    const cx = v3ClampCenter(anchor.x, w, maxX);
    return { box: { x: cx - w / 2, y: above ? top : anchor.y + TAIL, w, h: H }, above };
}
export const PRICE_LABEL_TOOL: V3ToolDef = {
    id: 'price_label',
    icon: { paths: [
            { d: 'M5 5h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-5l-2 4-2-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z' },
            { d: 'M8 10h8' },
        ] },
    barStyle: 'swatches',
    hintKey: 'chart.drawing.v3.hintOneClick',
    handles: (_d, pts) => pts.slice(0, 1),
    hitBody: (d, pts, p, ctx) => {
        if (pts.length === 0)
            return false;
        if (ctx.box)
            return v3InBox(ctx.box, p, 2);
        const text = v3FormatPrice(d.points[0]?.price ?? 0, d.symbol);
        return v3InBox(priceLabelBox(pts[0], estimateTextWidth(text, FONT), ctx.areaW).box, p, 2);
    },
    paint: (ctx: V3PaintCtx, d, pts, o) => {
        const a = pts[0];
        const price = d.points[0]?.price;
        if (!a || !Number.isFinite(a.y) || typeof price !== 'number' || !Number.isFinite(price))
            return;
        const text = v3FormatPrice(price, d.symbol);
        ctx.save();
        ctx.setLineDash([]);
        ctx.font = `bold ${FONT}px ${o.fontFamily ?? V3_FONT_FAMILY}`;
        const { box, above } = priceLabelBox(a, v3TextWidth(ctx, text, FONT), o.areaW);
        v3RoundRectPath(ctx, box.x, box.y, box.w, box.h, 4);
        ctx.fillStyle = d.color;
        ctx.fill();
        const tx = Math.max(box.x + 6, Math.min(box.x + box.w - 6, a.x));
        ctx.beginPath();
        if (above) {
            ctx.moveTo(tx - 5, box.y + box.h - 0.5);
            ctx.lineTo(tx + 5, box.y + box.h - 0.5);
        }
        else {
            ctx.moveTo(tx - 5, box.y + 0.5);
            ctx.lineTo(tx + 5, box.y + 0.5);
        }
        ctx.lineTo(a.x, a.y);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = o.palette.inkOnBright;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, box.x + box.w / 2, box.y + box.h / 2 + 0.5);
        ctx.restore();
        return { box };
    },
};
