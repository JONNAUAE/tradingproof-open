import type { V3Drawing, V3HitCtx, V3PaintCtx, V3PaintOpts, V3PaintResult, V3Px, V3ToolDef } from './v3Registry';
import { KIT_FONT, fmtAngle, inBox, isFinitePx, segDist, shortArcPath, slopeAngleDeg, textWidth, type LabelBox } from './v3KitB';
const FONT_SIZE = 11;
export function trendAngleDeg(a: V3Px, b: V3Px): number {
    return slopeAngleDeg(a, b);
}
export function trendAngleLabel(deg: number): string {
    return fmtAngle(deg);
}
export interface TrendAngleGeom {
    refEnd: V3Px;
    radius: number;
    refAngle: number;
    lineAngle: number;
}
export function trendAngleGeom(a: V3Px, b: V3Px): TrendAngleGeom | null {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (!(len >= 4))
        return null;
    const radius = Math.max(16, Math.min(48, len * 0.3));
    const dir = dx >= 0 ? 1 : -1;
    const refLen = Math.max(radius + 14, Math.abs(dx));
    return {
        refEnd: { x: a.x + dir * refLen, y: a.y },
        radius,
        refAngle: dir > 0 ? 0 : Math.PI,
        lineAngle: Math.atan2(dy, dx),
    };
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
    const g = trendAngleGeom(a, b);
    if (!g)
        return;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(g.refEnd.x, g.refEnd.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    const arc = shortArcPath(ctx, a, g.radius, g.refAngle, g.lineAngle);
    ctx.stroke();
    const label = trendAngleLabel(trendAngleDeg(a, b));
    const mid = (arc.from + arc.to) / 2;
    const fs = FONT_SIZE;
    ctx.font = `${fs}px ${o.fontFamily ?? KIT_FONT}`;
    const w = Math.ceil(textWidth(ctx, label, fs));
    const h = Math.round(fs * 1.35);
    const r = g.radius + 6 + w / 2;
    const cx = a.x + r * Math.cos(mid);
    const cy = a.y + r * Math.sin(mid);
    const box: LabelBox = { x: cx - w / 2 - 2, y: cy - h / 2, w: w + 4, h };
    ctx.fillStyle = d.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy);
    ctx.restore();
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
export const TREND_ANGLE_TOOL: V3ToolDef = {
    id: 'trend_angle',
    icon: { paths: [{ d: 'M4 18L19 6' }, { d: 'M4 18h16', dash: '2 2.5', width: 1.4 }, { d: 'M11 18A7 7 0 0 0 9.47 13.63', width: 1.4 }] },
    barStyle: 'line',
    handles: (_d, pts) => pts.slice(0, 2),
    hitBody,
    paint,
};
