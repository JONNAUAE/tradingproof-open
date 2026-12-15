import type { V3Drawing, V3HitCtx, V3PaintCtx, V3PaintOpts, V3PaintResult, V3Px, V3ToolDef } from './v3Registry';
import { computeLineStats } from '../trendlineTools';
import { colorWithAlpha } from '../drawingToolsV2';
import { KIT_FONT, clipSegmentToRect, fmtAngle, fmtPriceAt, fmtSpan, inBox, isFinitePx, labelBoxSize, paintLabelBox, placeBox, segDist, signOf, slopeAngleDeg, type LabelBox, } from './v3KitB';
export const INFO_LINE_BARS_KEY = 'chart.drawing.info_line.bars';
const FONT_SIZE = 11;
export interface InfoLineStats {
    price0: number;
    priceChange: number;
    pricePct: number;
    bars: number;
    timeSpanMs: number;
    angleDeg: number;
}
export function infoLineStats(d: V3Drawing, pts: readonly V3Px[], fracOfTime: (t: number) => number): InfoLineStats | null {
    if (pts.length < 2 || d.points.length < 2 || !isFinitePx(pts[0]) || !isFinitePx(pts[1]))
        return null;
    const p0 = d.points[0], p1 = d.points[1];
    const f0 = fracOfTime(p0.time), f1 = fracOfTime(p1.time);
    const s = computeLineStats({
        frac0: Number.isFinite(f0) ? f0 : 0,
        frac1: Number.isFinite(f1) ? f1 : 0,
        price0: p0.price, price1: p1.price,
        x0: pts[0].x, y0: pts[0].y, x1: pts[1].x, y1: pts[1].y,
    });
    return {
        price0: p0.price,
        priceChange: s.priceChange,
        pricePct: s.pricePct,
        bars: Number.isFinite(f0) && Number.isFinite(f1) ? s.bars : NaN,
        timeSpanMs: p1.time - p0.time,
        angleDeg: slopeAngleDeg(pts[0], pts[1]),
    };
}
export function infoLineLabelLines(s: InfoLineStats, barsText: ((n: number) => string) | null, symbol?: string | null): string[] {
    const sg = signOf(s.priceChange);
    const lines = [`${sg}${fmtPriceAt(Math.abs(s.priceChange), s.price0, symbol)} (${sg}${Math.abs(s.pricePct).toFixed(2)}%)`];
    const span = fmtSpan(s.timeSpanMs);
    lines.push(barsText && Number.isFinite(s.bars) ? `${barsText(Math.abs(s.bars))}, ${span}` : span);
    lines.push(fmtAngle(s.angleDeg));
    return lines;
}
export function infoLineBoxAnchor(a: V3Px, b: V3Px, areaW: number, mainH: number): V3Px | null {
    const vis = clipSegmentToRect(a, b, { x0: 0, y0: 0, x1: areaW, y1: mainH });
    return vis ? vis[1] : null;
}
function paint(ctx: V3PaintCtx, d: V3Drawing, pts: readonly V3Px[], o: V3PaintOpts): V3PaintResult | void {
    const a = pts[0], b = pts[1];
    if (!isFinitePx(a))
        return;
    if (!isFinitePx(b)) {
        ctx.beginPath();
        ctx.moveTo(a.x - 4, a.y);
        ctx.lineTo(a.x + 4, a.y);
        ctx.stroke();
        return;
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    const s = infoLineStats(d, pts, o.fracOfTime);
    const anchor = infoLineBoxAnchor(a, b, o.areaW, o.mainH);
    if (!s || !anchor)
        return;
    const tr = o.tr;
    const lines = infoLineLabelLines(s, tr ? (n) => tr(INFO_LINE_BARS_KEY, { n }) : null, d.symbol);
    const style = {
        bg: o.palette.overlayBg85,
        ink: o.palette.text,
        border: colorWithAlpha(d.color, 0.55),
        fontSize: FONT_SIZE,
        fontFamily: o.fontFamily ?? KIT_FONT,
    };
    const size = labelBoxSize(ctx, lines, style);
    const box: LabelBox = paintLabelBox(ctx, lines, placeBox(anchor, size.w, size.h, o.areaW, o.mainH), style);
    return { box };
}
function hitBody(_d: V3Drawing, pts: readonly V3Px[], p: V3Px, ctx: V3HitCtx & {
    box?: LabelBox;
}): boolean {
    const a = pts[0], b = pts[1];
    if (!isFinitePx(a))
        return false;
    if (!isFinitePx(b))
        return Math.hypot(p.x - a.x, p.y - a.y) <= ctx.tol;
    return segDist(p, a, b) <= ctx.tol || inBox(ctx.box, p, 2);
}
export const INFO_LINE_TOOL: V3ToolDef = {
    id: 'info_line',
    icon: { paths: [{ d: 'M4 20L13 11' }, { d: 'M13 3h8v7h-8z' }, { d: 'M15 5.5h4M15 7.5h3', width: 1.4 }] },
    barStyle: 'line',
    handles: (_d, pts) => pts.slice(0, 2),
    hitBody,
    paint,
};
