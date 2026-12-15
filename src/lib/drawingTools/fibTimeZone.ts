import type { V3Drawing, V3HitCtx, V3PaintCtx, V3PaintOpts, V3PaintResult, V3Px, V3ToolDef } from './v3Registry';
import { KIT_FONT, isFinitePx, paintGuide, segDist } from './v3KitB';
export const FIB_TIME_ZONE_SEQUENCE: readonly number[] = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
const MIN_UNIT_PX = 0.5;
export interface FibTimeZoneLine {
    n: number;
    x: number;
}
export function fibTimeZoneLines(a: V3Px, b: V3Px, canvasW: number): FibTimeZoneLine[] {
    const u = b.x - a.x;
    const seq = Math.abs(u) < MIN_UNIT_PX ? [0] : FIB_TIME_ZONE_SEQUENCE;
    const out: FibTimeZoneLine[] = [];
    for (const n of seq) {
        const x = a.x + n * u;
        if (!Number.isFinite(x))
            continue;
        if (x < -1 || x > canvasW + 1)
            continue;
        out.push({ n, x });
    }
    return out;
}
function paint(ctx: V3PaintCtx, d: V3Drawing, pts: readonly V3Px[], o: V3PaintOpts): V3PaintResult | void {
    const a = pts[0], b = pts[1];
    if (!isFinitePx(a))
        return;
    const lines = isFinitePx(b) ? fibTimeZoneLines(a, b, o.canvasW) : [{ n: 0, x: a.x }];
    if (isFinitePx(b))
        paintGuide(ctx, a, b, d.color);
    for (const l of lines) {
        ctx.beginPath();
        ctx.moveTo(l.x, 0);
        ctx.lineTo(l.x, o.mainH);
        ctx.stroke();
    }
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.font = `10px ${o.fontFamily ?? KIT_FONT}`;
    ctx.fillStyle = d.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (const l of lines)
        ctx.fillText(String(l.n), l.x + 3, o.mainH - 4);
    ctx.restore();
}
function hitBody(_d: V3Drawing, pts: readonly V3Px[], p: V3Px, ctx: V3HitCtx): boolean {
    const a = pts[0], b = pts[1];
    if (!isFinitePx(a))
        return false;
    if (p.y < -ctx.tol || p.y > ctx.mainH + ctx.tol)
        return false;
    if (!isFinitePx(b))
        return Math.abs(p.x - a.x) <= ctx.tol;
    if (segDist(p, a, b) <= ctx.tol)
        return true;
    return fibTimeZoneLines(a, b, ctx.canvasW).some((l) => Math.abs(p.x - l.x) <= ctx.tol);
}
export const FIB_TIME_ZONE_TOOL: V3ToolDef = {
    id: 'fib_time_zone',
    icon: { paths: [{ d: 'M3 4v16M6 4v16M9 4v16M12 4v16M18 4v16' }, { d: 'M3 20L6 16', dash: '1.5 1.5', width: 1.2 }] },
    barStyle: 'line',
    handles: (_d, pts) => pts.slice(0, 2),
    hitBody,
    paint,
};
