import type { Drawing, FibLevel } from '@/stores/drawingStore';
import type { V3CreateBase, V3Drawing, V3HitCtx, V3PaintCtx, V3PaintOpts, V3PaintResult, V3Px, V3ToolDef } from './v3Registry';
import { colors } from '../designTokens';
import { colorWithAlpha, pointInPolygon } from '../drawingToolsV2';
import { fibBandAlphaEff } from '../fibTools';
import { formatFibLevelValue } from '../fibLevelsEdit';
import { KIT_FONT, copyLevels, createPoints, fibCfgOf, isFinitePx, levelColorOf, levelWidthOf, segDist, synthThirdPoint, visibleLevelsSorted, } from './v3KitB';
export const DEFAULT_FIB_CHANNEL_LEVELS: readonly FibLevel[] = Object.freeze([
    { value: 0, visible: true, color: '#8B949E', lineWidth: 1 },
    { value: 0.236, visible: false, color: colors.red, lineWidth: 1 },
    { value: 0.382, visible: true, color: '#F0B90B', lineWidth: 1 },
    { value: 0.5, visible: true, color: colors.green, lineWidth: 1 },
    { value: 0.618, visible: true, color: colors.green, lineWidth: 2 },
    { value: 0.786, visible: false, color: colors.indLime, lineWidth: 1 },
    { value: 1, visible: true, color: colors.blue, lineWidth: 1 },
    { value: 1.618, visible: false, color: colors.purple, lineWidth: 1 },
    { value: 2.618, visible: false, color: '#DB61A2', lineWidth: 1 },
].map((l) => Object.freeze(l))) as readonly FibLevel[];
const LABEL_GAP_PX = 10;
export function fibChannelAnchors(d: V3Drawing, pts: readonly V3Px[], yOfPrice: (p: number) => number): {
    a: V3Px;
    b: V3Px;
    c: V3Px;
} | null {
    const a = pts[0], b = pts[1];
    if (!isFinitePx(a) || !isFinitePx(b))
        return null;
    if (isFinitePx(pts[2]))
        return { a, b, c: pts[2] };
    const pa = d.points[0], pb = d.points[1];
    if (pa && pb) {
        const cy = yOfPrice(synthThirdPoint(pa, pb).price);
        if (Number.isFinite(cy))
            return { a, b, c: { x: b.x, y: cy } };
    }
    return { a, b, c: { x: b.x, y: b.y + (b.y - a.y || 20) } };
}
function sameTimeBase(d: V3Drawing): boolean {
    const pa = d.points[0], pb = d.points[1];
    return !!pa && !!pb && pa.time === pb.time;
}
export interface FibChannelLine {
    level: FibLevel;
    from: V3Px;
    to: V3Px;
}
export function fibChannelLines(a: V3Px, b: V3Px, c: V3Px, levels: readonly FibLevel[], verticalBase: boolean = Math.abs(b.x - a.x) < 1e-9): FibChannelLine[] {
    const dx = b.x - a.x;
    if (verticalBase || Math.abs(dx) < 1e-9) {
        const ox = c.x - a.x;
        return levels.map((level) => ({
            level,
            from: { x: a.x + level.value * ox, y: a.y },
            to: { x: b.x + level.value * ox, y: b.y },
        }));
    }
    const oy = c.y - (a.y + ((c.x - a.x) * (b.y - a.y)) / dx);
    return levels.map((level) => ({
        level,
        from: { x: a.x, y: a.y + level.value * oy },
        to: { x: b.x, y: b.y + level.value * oy },
    }));
}
function paint(ctx: V3PaintCtx, d: V3Drawing, pts: readonly V3Px[], o: V3PaintOpts): V3PaintResult | void {
    const anchors = fibChannelAnchors(d, pts, o.yOfPrice);
    if (!anchors) {
        const a = pts[0];
        if (!isFinitePx(a))
            return;
        ctx.beginPath();
        ctx.moveTo(a.x - 4, a.y);
        ctx.lineTo(a.x + 4, a.y);
        ctx.stroke();
        return;
    }
    const { a, b, c } = anchors;
    const cfg = fibCfgOf(d);
    const lines = fibChannelLines(a, b, c, visibleLevelsSorted(d, DEFAULT_FIB_CHANNEL_LEVELS), sameTimeBase(d));
    if (lines.length === 0) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        return;
    }
    const bandA = fibBandAlphaEff(cfg);
    if (bandA > 0) {
        ctx.save();
        ctx.shadowBlur = 0;
        for (let i = 0; i < lines.length - 1; i++) {
            const p = lines[i], q = lines[i + 1];
            ctx.beginPath();
            ctx.moveTo(p.from.x, p.from.y);
            ctx.lineTo(p.to.x, p.to.y);
            ctx.lineTo(q.to.x, q.to.y);
            ctx.lineTo(q.from.x, q.from.y);
            ctx.closePath();
            ctx.fillStyle = colorWithAlpha(levelColorOf(p.level, cfg), bandA);
            ctx.fill();
        }
        ctx.restore();
    }
    for (const l of lines) {
        ctx.strokeStyle = levelColorOf(l.level, cfg);
        ctx.lineWidth = levelWidthOf(l.level);
        ctx.beginPath();
        ctx.moveTo(l.from.x, l.from.y);
        ctx.lineTo(l.to.x, l.to.y);
        ctx.stroke();
    }
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.font = `10px ${o.fontFamily ?? KIT_FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const l of lines) {
        const left = l.from.x <= l.to.x ? l.from : l.to;
        ctx.fillStyle = levelColorOf(l.level, cfg);
        ctx.fillText(formatFibLevelValue(l.level.value), left.x - LABEL_GAP_PX, left.y);
    }
    ctx.restore();
}
function hitBody(d: V3Drawing, pts: readonly V3Px[], p: V3Px, ctx: V3HitCtx): boolean {
    const anchors = fibChannelAnchors(d, pts, ctx.yOfPrice);
    if (!anchors) {
        const a = pts[0];
        return isFinitePx(a) && Math.hypot(p.x - a.x, p.y - a.y) <= ctx.tol;
    }
    const { a, b, c } = anchors;
    const lines = fibChannelLines(a, b, c, visibleLevelsSorted(d, DEFAULT_FIB_CHANNEL_LEVELS), sameTimeBase(d));
    if (lines.length === 0)
        return segDist(p, a, b) <= ctx.tol;
    if (lines.some((l) => segDist(p, l.from, l.to) <= ctx.tol))
        return true;
    const lo = lines[0], hi = lines[lines.length - 1];
    return lines.length > 1 && pointInPolygon([lo.from, lo.to, hi.to, hi.from], p);
}
function create(base: V3CreateBase): Partial<Drawing> {
    const pts = createPoints(base);
    return {
        fibLevels: copyLevels(DEFAULT_FIB_CHANNEL_LEVELS),
        ...(pts && pts.length === 2 ? { points: [pts[0], pts[1], synthThirdPoint(pts[0], pts[1])] } : {}),
    };
}
export const FIB_CHANNEL_TOOL: V3ToolDef = {
    id: 'fib_channel',
    icon: { paths: [{ d: 'M3 13L13 3' }, { d: 'M3 17L17 3', width: 1.4 }, { d: 'M3 21L21 3' }, { d: 'M9 21L21 9', width: 1.4 }] },
    barStyle: 'swatches',
    create,
    handles: (_d, pts) => pts.slice(0, 3),
    hitBody,
    paint,
    settings: 'fib',
    fibDefaults: () => copyLevels(DEFAULT_FIB_CHANNEL_LEVELS),
};
