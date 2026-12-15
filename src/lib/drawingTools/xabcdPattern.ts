import { applyPatternStroke, dashedLink, drawColorOf, fillPolygon, formatLegRatio, hitPattern, legRatio, paintRatioLabel, paintVertexLabel, patternFillAlpha, strokePath, vertexLabelAbove, type LabelBox, } from './chartPatterns';
import type { V3Drawing, V3Px, V3ToolDef } from './v3Registry';
export const XABCD_LABELS = ['X', 'A', 'B', 'C', 'D'] as const;
const LINKS: readonly {
    from: number;
    to: number;
    ratio: (p: readonly number[]) => number | null;
}[] = [
    { from: 0, to: 2, ratio: (p) => legRatio(p[0], p[1], p[2]) },
    { from: 1, to: 3, ratio: (p) => legRatio(p[1], p[2], p[3]) },
    { from: 2, to: 4, ratio: (p) => legRatio(p[2], p[3], p[4]) },
    { from: 0, to: 4, ratio: (p) => legRatio(p[0], p[1], p[4]) },
];
export function xabcdRatios(prices: readonly number[]): {
    xb: number | null;
    ac: number | null;
    bd: number | null;
    xd: number | null;
} {
    const r = (i: number) => (prices.length > LINKS[i].to ? LINKS[i].ratio(prices) : null);
    return { xb: r(0), ac: r(1), bd: r(2), xd: r(3) };
}
function fills(pts: readonly V3Px[]): V3Px[][] {
    const out: V3Px[][] = [];
    if (pts.length >= 3)
        out.push([pts[0], pts[1], pts[2]]);
    if (pts.length >= 5)
        out.push([pts[2], pts[3], pts[4]]);
    return out;
}
const ICON = {
    paths: [
        { d: 'M3 18L8 6l4 9 5-7 4 10' },
        { d: 'M3 18L12 15M8 6L17 8', width: 1.2, opacity: 0.6, dash: '2 2' },
    ],
};
function links(v: readonly V3Px[]): [
    V3Px,
    V3Px
][] {
    return LINKS.filter((l) => v.length > l.to).map((l) => [v[l.from], v[l.to]]);
}
export const XABCD_PATTERN_TOOL: V3ToolDef = {
    id: 'xabcd_pattern',
    icon: ICON,
    barStyle: 'line',
    hintKey: 'chart.drawing.xabcd_pattern.hint',
    handles: (_d, pts) => pts.slice(0, 5),
    hitBody: (d, pts, p, ctx) => {
        const v = pts.slice(0, 5);
        return hitPattern(v, patternFillAlpha(d) > 0 ? fills(v) : [], p, ctx.tol, links(v));
    },
    paint: (ctx, d: V3Drawing, pts, opts) => {
        const v = pts.slice(0, 5);
        const color = drawColorOf(d);
        const prices = d.points.slice(0, v.length).map((q) => Number(q?.price));
        const alpha = patternFillAlpha(d);
        for (const tri of fills(v))
            fillPolygon(ctx, tri, color, alpha);
        applyPatternStroke(ctx, d);
        strokePath(ctx, v);
        for (const [a, b] of links(v))
            dashedLink(ctx, a, b, color);
        const label = { palette: opts.palette, fontFamily: opts.fontFamily, placed: [] as LabelBox[] };
        for (const l of LINKS) {
            if (v.length <= l.to)
                continue;
            paintRatioLabel(ctx, formatLegRatio(l.ratio(prices)), v[l.from], v[l.to], label);
        }
        for (let i = 0; i < v.length; i++) {
            paintVertexLabel(ctx, XABCD_LABELS[i], v[i], vertexLabelAbove(v, i), color, label);
        }
    },
};
