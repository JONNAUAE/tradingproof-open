import { applyPatternStroke, drawColorOf, fillPolygon, hitPattern, paintLonePoint, paintVertexLabel, patternFillAlpha, strokePath, vertexLabelAbove, type LabelBox, } from './chartPatterns';
import type { V3Px, V3ToolDef } from './v3Registry';
export const HEAD_SHOULDERS_LABEL_KEYS: Readonly<Record<number, string>> = Object.freeze({
    1: 'chart.drawing.head_shoulders.leftShoulder',
    3: 'chart.drawing.head_shoulders.head',
    5: 'chart.drawing.head_shoulders.rightShoulder',
});
export function necklineAt(a: V3Px, b: V3Px, x: number): V3Px | null {
    if (Math.abs(b.x - a.x) < 1e-9)
        return null;
    return { x, y: a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) };
}
export function crossNeckline(p: V3Px, q: V3Px, a: V3Px, b: V3Px): V3Px | null {
    const dx = q.x - p.x, dy = q.y - p.y;
    const ex = b.x - a.x, ey = b.y - a.y;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9)
        return null;
    const t = ((a.x - p.x) * ey - (a.y - p.y) * ex) / den;
    if (t < 0 || t > 1)
        return null;
    return { x: p.x + dx * t, y: p.y + dy * t };
}
export function necklineSegment(pts: readonly V3Px[]): [
    V3Px,
    V3Px
] | null {
    if (pts.length < 5)
        return null;
    const a = pts[2], b = pts[4];
    const x0 = pts[0].x, x1 = pts[pts.length - 1].x;
    const s = necklineAt(a, b, Math.min(x0, a.x, b.x, x1));
    const e = necklineAt(a, b, Math.max(x0, a.x, b.x, x1));
    return s && e ? [s, e] : [a, b];
}
export function headShouldersFill(pts: readonly V3Px[]): V3Px[] {
    if (pts.length < 7)
        return [];
    const a = pts[2], b = pts[4];
    const start = crossNeckline(pts[0], pts[1], a, b) ?? pts[0];
    const end = crossNeckline(pts[5], pts[6], a, b) ?? pts[6];
    return [start, pts[1], pts[2], pts[3], pts[4], pts[5], end];
}
const ICON = {
    paths: [
        { d: 'M2 18l4-8 3 4 3-10 3 10 3-4 4 8' },
        { d: 'M3 14h18', width: 1.2, opacity: 0.6 },
    ],
};
export const HEAD_SHOULDERS_TOOL: V3ToolDef = {
    id: 'head_shoulders',
    icon: ICON,
    barStyle: 'line',
    hintKey: 'chart.drawing.head_shoulders.hint',
    handles: (_d, pts) => pts.slice(0, 7),
    hitBody: (d, pts, p, ctx) => {
        const v = pts.slice(0, 7);
        const neck = necklineSegment(v);
        return hitPattern(v, patternFillAlpha(d) > 0 ? [headShouldersFill(v)] : [], p, ctx.tol, neck ? [neck] : []);
    },
    paint: (ctx, d, pts, opts) => {
        const v = pts.slice(0, 7);
        const color = drawColorOf(d);
        if (v.length === 1) {
            paintLonePoint(ctx, v[0], color);
            return;
        }
        fillPolygon(ctx, headShouldersFill(v), color, patternFillAlpha(d));
        applyPatternStroke(ctx, d);
        strokePath(ctx, v);
        const neck = necklineSegment(v);
        if (neck) {
            ctx.beginPath();
            ctx.moveTo(neck[0].x, neck[0].y);
            ctx.lineTo(neck[1].x, neck[1].y);
            ctx.stroke();
        }
        if (!opts.tr)
            return;
        const label = { palette: opts.palette, fontFamily: opts.fontFamily, placed: [] as LabelBox[] };
        for (const [i, key] of Object.entries(HEAD_SHOULDERS_LABEL_KEYS)) {
            const n = Number(i);
            if (n >= v.length)
                continue;
            const text = opts.tr(key);
            if (!text || text === key)
                continue;
            paintVertexLabel(ctx, text, v[n], vertexLabelAbove(v, n), color, label);
        }
    },
};
