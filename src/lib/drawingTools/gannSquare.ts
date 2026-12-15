import type { FibLevel } from '@/stores/drawingStore';
import { colors } from '../designTokens';
import { gannPaintedBox, gannRect, gannVisibleLevels, insideBox, paintGannGrid, type GannRect } from './gannGrid';
import { avoidOverlap, boxesOverlap, drawColorOf, isPaintableColor, measuredTextWidth, paintLonePoint, withSaved, type LabelBox, } from './chartPatterns';
import type { V3Drawing, V3PaintCtx, V3Px, V3ToolDef } from './v3Registry';
export const GANN_SQUARE_LEVELS: readonly FibLevel[] = Object.freeze([
    { value: 0, visible: true, color: colors.textSec, lineWidth: 1 },
    { value: 0.25, visible: true, color: colors.indOrange, lineWidth: 1 },
    { value: 0.382, visible: false, color: colors.indGold, lineWidth: 1 },
    { value: 0.5, visible: true, color: colors.green, lineWidth: 1 },
    { value: 0.618, visible: false, color: colors.cyan, lineWidth: 1 },
    { value: 0.75, visible: true, color: colors.blue, lineWidth: 1 },
    { value: 1, visible: true, color: colors.textSec, lineWidth: 1 },
]);
export function gannSquareDefaultLevels(): FibLevel[] {
    return GANN_SQUARE_LEVELS.map((l) => ({ ...l }));
}
export const GANN_SQUARE_BAND_ALPHA = 0;
export const GANN_FAN_ANGLES: readonly (readonly [
    number,
    number
])[] = Object.freeze([
    [1, 8], [1, 4], [1, 3], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [8, 1],
] as const);
export const GANN_ARC_RADII: readonly number[] = Object.freeze([0.25, 0.5, 0.75, 1]);
const ARC_STEPS = 24;
export function gannFanEnd(r: GannRect, price: number, time: number): V3Px {
    const k = price / time;
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    return k >= 1 ? { x: r.x0 + w / k, y: r.y1 } : { x: r.x1, y: r.y0 + h * k };
}
export function gannFanLabel(price: number, time: number): string {
    return `${price}/${time}`;
}
export function gannArcPoints(r: GannRect, f: number, steps = ARC_STEPS): V3Px[] {
    const rx = (r.x1 - r.x0) * f, ry = (r.y1 - r.y0) * f;
    const out: V3Px[] = [];
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * (Math.PI / 2);
        out.push({ x: r.x0 + rx * Math.cos(a), y: r.y0 + ry * Math.sin(a) });
    }
    return out;
}
const FAN_LABEL_PX = 10;
export function gannFanLabelBoxes(r: GannRect, width: (text: string) => number): {
    text: string;
    box: LabelBox;
}[] {
    const right = r.x1 >= r.x0;
    const down = r.y1 >= r.y0;
    const h = FAN_LABEL_PX;
    const placed: LabelBox[] = [];
    const out: {
        text: string;
        box: LabelBox;
    }[] = [];
    for (const [pr, tm] of GANN_FAN_ANGLES) {
        const end = gannFanEnd(r, pr, tm);
        const text = gannFanLabel(pr, tm);
        const w = Math.ceil(width(text));
        const onTimeEdge = pr / tm < 1;
        const first: LabelBox = onTimeEdge
            ? { x: right ? end.x + 4 : end.x - 4 - w, y: end.y - h / 2, w, h }
            : { x: end.x - w / 2, y: down ? end.y + 3 : end.y - 3 - h, w, h };
        const box = onTimeEdge
            ? avoidOverlap(first, placed, right ? w + 4 : -(w + 4), 0)
            : avoidOverlap(first, placed, 0, down ? h + 2 : -(h + 2));
        if (placed.some((p) => boxesOverlap(box, p)))
            continue;
        placed.push(box);
        out.push({ text, box });
    }
    return out;
}
function accent(d: V3Drawing): string {
    return isPaintableColor(d.fibSingleColor) ? d.fibSingleColor : drawColorOf(d);
}
function strokeWidthOf(d: V3Drawing): number {
    return typeof d.lineWidth === 'number' && Number.isFinite(d.lineWidth) ? Math.max(1, Math.min(12, d.lineWidth)) : 2;
}
function strokePolyline(ctx: V3PaintCtx, pts: readonly V3Px[]): void {
    if (pts.length < 2)
        return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++)
        ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
}
const ICON = {
    paths: [
        { d: 'M4 4h16v16H4z' },
        { d: 'M4 20L20 4M4 20L12 4M4 20L20 12', width: 1.3, opacity: 0.8 },
        { d: 'M4 12a8 8 0 0 1 8 8', width: 1.2, opacity: 0.6 },
    ],
};
export const GANN_SQUARE_TOOL: V3ToolDef = {
    id: 'gann_square',
    icon: ICON,
    barStyle: 'swatches',
    settings: 'fib',
    fibDefaults: gannSquareDefaultLevels,
    settingsTitleKey: 'chart.drawing.gann_square.levelsTitle',
    fibBandAlphaDefault: GANN_SQUARE_BAND_ALPHA,
    create: () => ({ fibLevels: gannSquareDefaultLevels(), fibBandAlpha: GANN_SQUARE_BAND_ALPHA }),
    handles: (_d, pts) => pts.slice(0, 2),
    hitBody: (d, pts, p, ctx) => {
        if (pts.length < 2)
            return Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= ctx.tol;
        const box = ctx.box ?? gannPaintedBox(d, gannRect(pts[0], pts[1]), gannVisibleLevels(d.fibLevels, GANN_SQUARE_LEVELS), ctx.yOfPrice, 'px');
        return insideBox(box, p, ctx.tol);
    },
    paint: (ctx, d, pts, opts) => {
        if (pts.length < 2) {
            paintLonePoint(ctx, pts[0], drawColorOf(d));
            return;
        }
        const rect = gannRect(pts[0], pts[1]);
        const levels = gannVisibleLevels(d.fibLevels, GANN_SQUARE_LEVELS);
        const dash = d.style === 'dashed' ? [8, 5] : d.style === 'dotted' ? [2, 4] : [];
        ctx.setLineDash(dash);
        ctx.lineCap = 'butt';
        paintGannGrid(ctx, d, rect, levels, {
            yOfPrice: opts.yOfPrice, levelSpace: 'px', bands: true, bandAlphaDefault: GANN_SQUARE_BAND_ALPHA, labels: true,
        });
        const color = accent(d);
        const width = strokeWidthOf(d);
        withSaved(ctx, () => {
            const base = ctx.globalAlpha;
            ctx.strokeStyle = color;
            ctx.globalAlpha = base * 0.55;
            ctx.lineWidth = Math.max(1, width - 1);
            for (const f of GANN_ARC_RADII)
                strokePolyline(ctx, gannArcPoints(rect, f));
            for (const [pr, tm] of GANN_FAN_ANGLES) {
                const end = gannFanEnd(rect, pr, tm);
                ctx.globalAlpha = pr === tm ? base : base * 0.8;
                ctx.lineWidth = pr === tm ? width : Math.max(1, width - 1);
                ctx.beginPath();
                ctx.moveTo(rect.x0, rect.y0);
                ctx.lineTo(end.x, end.y);
                ctx.stroke();
            }
        });
        withSaved(ctx, () => {
            ctx.shadowBlur = 0;
            ctx.setLineDash([]);
            ctx.font = `${FAN_LABEL_PX}px monospace`;
            ctx.fillStyle = color;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            for (const l of gannFanLabelBoxes(rect, (t) => measuredTextWidth(ctx, t, FAN_LABEL_PX))) {
                ctx.fillText(l.text, l.box.x, l.box.y);
            }
        });
        return { box: gannPaintedBox(d, rect, levels, opts.yOfPrice, 'px') };
    },
};
