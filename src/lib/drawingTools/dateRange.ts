import type { V3Candle, V3PaintCtx, V3PaintOpts, V3Px, V3ToolDef } from './v3Registry';
import { colorWithAlpha, estimateTextWidth } from '@/lib/drawingToolsV2';
import { v3ArrowHead, v3BoxOf, v3ClampCenter, v3FormatDuration, v3FormatVolume, v3InBox, v3PaintLabelBox, v3SetStroke, type V3Box, } from './v3Shared';
export function dateRangeBars(t0: number, t1: number, fracOfTime: (t: number) => number): number {
    const n = fracOfTime(t1) - fracOfTime(t0);
    return Number.isFinite(n) ? Math.round(n) : 0;
}
export function dateRangeVolume(t0: number, t1: number, candles: readonly V3Candle[]): number {
    const lo = Math.min(t0, t1), hi = Math.max(t0, t1);
    let v = 0;
    for (const c of candles) {
        if (c.time < lo)
            continue;
        if (c.time > hi)
            break;
        const cv = c.volume;
        if (typeof cv === 'number' && Number.isFinite(cv))
            v += cv;
    }
    return v;
}
export function dateRangeLabel(t0: number, t1: number, opts: Pick<V3PaintOpts, 'fracOfTime' | 'candles' | 'tr'>): string[] {
    const bars = dateRangeBars(t0, t1, opts.fracOfTime);
    const dur = v3FormatDuration(t1 - t0);
    const vol = dateRangeVolume(t0, t1, opts.candles);
    if (!opts.tr)
        return [`${bars} · ${dur}`];
    const lines = [`${opts.tr('chart.drawing.v3.dateRange.bars', { n: bars })}, ${dur}`];
    if (vol > 0)
        lines.push(opts.tr('chart.drawing.v3.dateRange.volume', { v: v3FormatVolume(vol) }));
    return lines;
}
const LABEL_GAP = 6;
const LABEL_FONT = 11;
export function rangeLabelTop(box: V3Box, labelH: number, mainH: number): number {
    const below = box.y + box.h + LABEL_GAP;
    return below + labelH <= mainH - 2 ? below : Math.max(2, box.y - LABEL_GAP - labelH);
}
function estimateLabelBox(lines: readonly string[], box: V3Box, top: number, maxX: number): V3Box {
    const lh = Math.round(LABEL_FONT * 1.35);
    const w = Math.max(0, ...lines.map((l) => estimateTextWidth(l, LABEL_FONT))) + 12;
    const c = v3ClampCenter(box.x + box.w / 2, w, maxX, { left: box.x, right: box.x + box.w });
    return { x: c - w / 2, y: top, w, h: lines.length * lh + 6 };
}
export const DATE_RANGE_TOOL: V3ToolDef = {
    id: 'date_range',
    icon: { paths: [
            { d: 'M4 5v14' },
            { d: 'M20 5v14' },
            { d: 'M7 12h10' },
            { d: 'M14 9l3 3-3 3' },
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
        const t0 = d.points[0]?.time ?? 0, t1 = d.points[1]?.time ?? 0;
        const lines = [`0000 · ${v3FormatDuration(t1 - t0)}`];
        const lbl = estimateLabelBox(lines, box, rangeLabelTop(box, Math.round(LABEL_FONT * 1.35) + 6, ctx.mainH), ctx.areaW);
        return v3InBox(lbl, p, 2);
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
        ctx.moveTo(a.x, box.y);
        ctx.lineTo(a.x, box.y + box.h);
        ctx.moveTo(b.x, box.y);
        ctx.lineTo(b.x, box.y + box.h);
        ctx.stroke();
        const midY = box.y + box.h / 2;
        v3SetStroke(ctx, d.color, d.lineWidth, d.style);
        ctx.beginPath();
        ctx.moveTo(a.x, midY);
        ctx.lineTo(b.x, midY);
        ctx.stroke();
        if (Math.abs(b.x - a.x) > 6)
            v3ArrowHead(ctx, { x: a.x, y: midY }, { x: b.x, y: midY }, 7 + d.lineWidth * 2, d.color);
        if (o.isDraft && Math.abs(b.x - a.x) < 2)
            return;
        const t0 = d.points[0]?.time ?? 0, t1 = d.points[1]?.time ?? 0;
        const lines = dateRangeLabel(t0, t1, o);
        const lh = Math.round(LABEL_FONT * 1.35);
        const top = rangeLabelTop(box, lines.length * lh + 6, o.mainH);
        const label = v3PaintLabelBox(ctx, lines, box.x + box.w / 2, top, {
            bg: colorWithAlpha(d.color, 0.9), ink: o.palette.inkOnBright, fontPx: LABEL_FONT, bold: true, family: o.fontFamily,
            maxX: o.areaW, span: { left: box.x, right: box.x + box.w },
        });
        return { box: label };
    },
};
export function dateRangeBox(a: V3Px, b: V3Px): V3Box {
    return v3BoxOf(a, b);
}
