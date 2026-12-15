import type { V3PaintCtx, V3ToolDef } from './v3Registry';
import { colorWithAlpha, estimateTextWidth } from '@/lib/drawingToolsV2';
import { v3ArrowHead, v3BoxOf, v3ClampCenter, v3FormatPriceAt, v3InBox, v3PaintLabelBox, v3SetStroke, type V3Box } from './v3Shared';
export function priceRangeLabel(from: number, to: number, symbol?: string | null): string {
    const diff = to - from;
    const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
    const pct = from !== 0 && Number.isFinite(from) ? (diff / Math.abs(from)) * 100 : 0;
    return `${sign}${v3FormatPriceAt(Math.abs(diff), from, symbol)} (${sign}${Math.abs(pct).toFixed(2)}%)`;
}
const LABEL_GAP = 6;
const LABEL_FONT = 11;
export function priceRangeLabelTop(box: V3Box, up: boolean, labelH: number, mainH: number): number {
    const above = box.y - LABEL_GAP - labelH;
    const below = box.y + box.h + LABEL_GAP;
    if (up)
        return above >= 2 ? above : Math.min(below, mainH - labelH - 2);
    return below + labelH <= mainH - 2 ? below : Math.max(2, above);
}
export const PRICE_RANGE_TOOL: V3ToolDef = {
    id: 'price_range',
    icon: { paths: [
            { d: 'M5 4h14' },
            { d: 'M5 20h14' },
            { d: 'M12 17V7' },
            { d: 'M9 10l3-3 3 3' },
        ] },
    barStyle: 'line',
    hintKey: 'chart.drawing.bar.hintRange',
    handles: (_d, pts) => pts.slice(0, 2),
    hitBody: (d, pts, p, ctx) => {
        if (pts.length < 2)
            return false;
        const box = v3BoxOf(pts[0], pts[1]);
        if (v3InBox(box, p, Math.min(ctx.tol, 6)))
            return true;
        if (ctx.box)
            return v3InBox(ctx.box, p, 2);
        const text = priceRangeLabel(d.points[0]?.price ?? 0, d.points[1]?.price ?? 0, d.symbol);
        const h = Math.round(LABEL_FONT * 1.35) + 6;
        const w = estimateTextWidth(text, LABEL_FONT) + 12;
        const top = priceRangeLabelTop(box, pts[1].y < pts[0].y, h, ctx.mainH);
        const c = v3ClampCenter(box.x + box.w / 2, w, ctx.areaW, { left: box.x, right: box.x + box.w });
        return v3InBox({ x: c - w / 2, y: top, w, h }, p, 2);
    },
    paint: (ctx: V3PaintCtx, d, pts, o) => {
        if (pts.length < 2)
            return;
        const [a, b] = pts;
        const box = v3BoxOf(a, b);
        ctx.save();
        ctx.fillStyle = colorWithAlpha(d.color, 0.12);
        ctx.beginPath();
        ctx.moveTo(box.x, box.y);
        ctx.lineTo(box.x + box.w, box.y);
        ctx.lineTo(box.x + box.w, box.y + box.h);
        ctx.lineTo(box.x, box.y + box.h);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        v3SetStroke(ctx, colorWithAlpha(d.color, 0.55), 1, 'solid');
        ctx.beginPath();
        ctx.moveTo(box.x, a.y);
        ctx.lineTo(box.x + box.w, a.y);
        ctx.moveTo(box.x, b.y);
        ctx.lineTo(box.x + box.w, b.y);
        ctx.stroke();
        const midX = box.x + box.w / 2;
        v3SetStroke(ctx, d.color, d.lineWidth, d.style);
        ctx.beginPath();
        ctx.moveTo(midX, a.y);
        ctx.lineTo(midX, b.y);
        ctx.stroke();
        if (Math.abs(b.y - a.y) > 6)
            v3ArrowHead(ctx, { x: midX, y: a.y }, { x: midX, y: b.y }, 7 + d.lineWidth * 2, d.color);
        if (o.isDraft && Math.abs(b.y - a.y) < 2)
            return;
        const text = priceRangeLabel(d.points[0]?.price ?? 0, d.points[1]?.price ?? 0, d.symbol);
        const lh = Math.round(LABEL_FONT * 1.35);
        const top = priceRangeLabelTop(box, b.y < a.y, lh + 6, o.mainH);
        const label = v3PaintLabelBox(ctx, [text], midX, top, {
            bg: colorWithAlpha(d.color, 0.9), ink: o.palette.inkOnBright, fontPx: LABEL_FONT, bold: true, family: o.fontFamily,
            maxX: o.areaW, span: { left: box.x, right: box.x + box.w },
        });
        return { box: label };
    },
};
