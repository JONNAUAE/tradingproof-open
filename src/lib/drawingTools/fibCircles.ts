import type { Drawing, FibLevel } from '@/stores/drawingStore';
import type { V3Drawing, V3HitCtx, V3PaintCtx, V3PaintOpts, V3PaintResult, V3Px, V3ToolDef } from './v3Registry';
import { colors } from '../designTokens';
import { colorWithAlpha } from '../drawingToolsV2';
import { fibBandAlphaEff } from '../fibTools';
import { formatFibLevelValue } from '../fibLevelsEdit';
import { KIT_FONT, circlePath, copyLevels, fibCfgOf, isFinitePx, levelColorOf, levelWidthOf, paintGuide, segDist, visibleLevelsSorted, } from './v3KitB';
export const DEFAULT_FIB_CIRCLES_LEVELS: readonly FibLevel[] = Object.freeze([
    { value: 0.236, visible: false, color: colors.red, lineWidth: 1 },
    { value: 0.382, visible: true, color: '#F0B90B', lineWidth: 1 },
    { value: 0.5, visible: true, color: colors.green, lineWidth: 1 },
    { value: 0.618, visible: true, color: colors.green, lineWidth: 2 },
    { value: 0.786, visible: false, color: colors.indLime, lineWidth: 1 },
    { value: 1, visible: true, color: colors.blue, lineWidth: 1 },
    { value: 1.618, visible: true, color: colors.purple, lineWidth: 1 },
    { value: 2.618, visible: false, color: '#DB61A2', lineWidth: 1 },
    { value: 3.618, visible: false, color: '#8B949E', lineWidth: 1 },
    { value: 4.236, visible: false, color: colors.cyan, lineWidth: 1 },
].map((l) => Object.freeze(l))) as readonly FibLevel[];
const MIN_RADIUS_PX = 0.5;
export interface FibCircle {
    level: FibLevel;
    r: number;
}
export function fibCircles(a: V3Px, b: V3Px, levels: readonly FibLevel[]): FibCircle[] {
    const r1 = Math.hypot(b.x - a.x, b.y - a.y);
    if (!Number.isFinite(r1))
        return [];
    return levels
        .map((level) => ({ level, r: level.value * r1 }))
        .filter((c) => Number.isFinite(c.r) && c.r >= MIN_RADIUS_PX);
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
    paintGuide(ctx, a, b, d.color);
    const cfg = fibCfgOf(d);
    const circles = fibCircles(a, b, visibleLevelsSorted(d, DEFAULT_FIB_CIRCLES_LEVELS));
    const bandA = fibBandAlphaEff(cfg);
    if (bandA > 0 && circles.length > 1) {
        ctx.save();
        ctx.shadowBlur = 0;
        for (let i = 0; i < circles.length - 1; i++) {
            ctx.beginPath();
            circlePath(ctx, a.x, a.y, circles[i + 1].r);
            circlePath(ctx, a.x, a.y, circles[i].r);
            ctx.fillStyle = colorWithAlpha(levelColorOf(circles[i].level, cfg), bandA);
            ctx.fill('evenodd');
        }
        ctx.restore();
    }
    for (const c of circles) {
        ctx.strokeStyle = levelColorOf(c.level, cfg);
        ctx.lineWidth = levelWidthOf(c.level);
        ctx.beginPath();
        circlePath(ctx, a.x, a.y, c.r);
        ctx.stroke();
    }
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.font = `10px ${o.fontFamily ?? KIT_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const c of circles) {
        ctx.fillStyle = levelColorOf(c.level, cfg);
        ctx.fillText(formatFibLevelValue(c.level.value), a.x, a.y - c.r - 2);
    }
    ctx.restore();
}
function hitBody(d: V3Drawing, pts: readonly V3Px[], p: V3Px, ctx: V3HitCtx): boolean {
    const a = pts[0], b = pts[1];
    if (!isFinitePx(a))
        return false;
    if (!isFinitePx(b))
        return Math.hypot(p.x - a.x, p.y - a.y) <= ctx.tol;
    if (segDist(p, a, b) <= ctx.tol)
        return true;
    const dist = Math.hypot(p.x - a.x, p.y - a.y);
    return fibCircles(a, b, visibleLevelsSorted(d, DEFAULT_FIB_CIRCLES_LEVELS)).some((c) => Math.abs(dist - c.r) <= ctx.tol);
}
function create(): Partial<Drawing> {
    return { fibLevels: copyLevels(DEFAULT_FIB_CIRCLES_LEVELS) };
}
export const FIB_CIRCLES_TOOL: V3ToolDef = {
    id: 'fib_circles',
    icon: {
        paths: [
            { d: 'M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0' },
            { d: 'M18 12a6 6 0 1 1-12 0a6 6 0 1 1 12 0', width: 1.4 },
            { d: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0' },
            { d: 'M12 12L18.4 5.6', dash: '1.5 1.5', width: 1.2 },
        ],
    },
    barStyle: 'swatches',
    create,
    handles: (_d, pts) => pts.slice(0, 2),
    hitBody,
    paint,
    settings: 'fib',
    fibDefaults: () => copyLevels(DEFAULT_FIB_CIRCLES_LEVELS),
};
