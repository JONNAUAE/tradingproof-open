import type { Drawing } from '@/stores/drawingStore';
import { hasV3ToolDef, v3AlertPrice, v3AlertableTools } from './drawingTools/v3Registry';
export const ALERTABLE_TOOLS = new Set<Drawing['tool']>(['hline', 'trendline', 'ray', 'extended', ...v3AlertableTools()]);
export interface LineAlertProjection {
    toX: (time: number) => number;
    toY: (price: number) => number;
    toPrice: (y: number) => number;
}
export function lineAlertPrice(d: Drawing, atTime: number, proj?: LineAlertProjection): number | null {
    if (!ALERTABLE_TOOLS.has(d.tool))
        return null;
    if (hasV3ToolDef(d.tool))
        return v3AlertPrice(d);
    const pts = d.points;
    if (!pts || pts.length === 0)
        return null;
    if (d.tool === 'hline')
        return pts[0].price;
    if (pts.length < 2)
        return null;
    const [a, b] = pts[0].time <= pts[1].time ? [pts[0], pts[1]] : [pts[1], pts[0]];
    if (b.time === a.time)
        return b.price;
    if (proj) {
        const xa = proj.toX(a.time), xb = proj.toX(b.time), x = proj.toX(atTime);
        const ya = proj.toY(a.price), yb = proj.toY(b.price);
        const roundTrips = (y: number, p: number) => Math.abs(proj.toPrice(y) - p) <= 1e-9 * Math.abs(p);
        if (xb !== xa && [xa, xb, x, ya, yb].every(Number.isFinite)
            && roundTrips(ya, a.price) && roundTrips(yb, b.price)) {
            const p = proj.toPrice(ya + (yb - ya) * ((x - xa) / (xb - xa)));
            if (Number.isFinite(p))
                return p;
        }
    }
    const slope = (b.price - a.price) / (b.time - a.time);
    return a.price + slope * (atTime - a.time);
}
export function lineAlertReferenceTime(rendered: ReadonlyArray<{
    time: number;
}>, storeCandles: ReadonlyArray<{
    time: number;
}>, now: number): number {
    const fromRendered = Number(rendered[rendered.length - 1]?.time);
    if (Number.isFinite(fromRendered) && fromRendered > 0)
        return fromRendered;
    const fromStore = Number(storeCandles[storeCandles.length - 1]?.time);
    if (Number.isFinite(fromStore) && fromStore > 0)
        return fromStore;
    return now;
}
