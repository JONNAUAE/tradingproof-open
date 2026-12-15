import type { FibLevel } from '@/stores/drawingStore';
import { colors } from '../designTokens';
import { FIB_BAND_ALPHA_DEFAULT } from '../fibTools';
import { gannPaintedBox, gannRect, gannVisibleLevels, insideBox, paintGannGrid } from './gannGrid';
import { drawColorOf, paintLonePoint } from './chartPatterns';
import type { V3ToolDef } from './v3Registry';
export const GANN_BOX_LEVELS: readonly FibLevel[] = Object.freeze([
    { value: 0, visible: true, color: colors.textSec, lineWidth: 1 },
    { value: 0.25, visible: true, color: colors.indOrange, lineWidth: 1 },
    { value: 0.382, visible: true, color: colors.indGold, lineWidth: 1 },
    { value: 0.5, visible: true, color: colors.green, lineWidth: 1 },
    { value: 0.618, visible: true, color: colors.cyan, lineWidth: 1 },
    { value: 0.75, visible: true, color: colors.blue, lineWidth: 1 },
    { value: 1, visible: true, color: colors.textSec, lineWidth: 1 },
]);
export function gannBoxDefaultLevels(): FibLevel[] {
    return GANN_BOX_LEVELS.map((l) => ({ ...l }));
}
export const GANN_BOX_BAND_ALPHA = FIB_BAND_ALPHA_DEFAULT;
const ICON = {
    paths: [
        { d: 'M4 4h16v16H4z' },
        { d: 'M4 10h16M4 14h16M10 4v16M14 4v16', width: 1.2, opacity: 0.7 },
        { d: 'M4 20L20 4', width: 1.2, opacity: 0.5, dash: '2 2' },
    ],
};
export const GANN_BOX_TOOL: V3ToolDef = {
    id: 'gann_box',
    icon: ICON,
    barStyle: 'swatches',
    settings: 'fib',
    fibDefaults: gannBoxDefaultLevels,
    settingsTitleKey: 'chart.drawing.gann_box.levelsTitle',
    fibBandAlphaDefault: GANN_BOX_BAND_ALPHA,
    create: () => ({ fibLevels: gannBoxDefaultLevels() }),
    handles: (_d, pts) => pts.slice(0, 2),
    hitBody: (d, pts, p, ctx) => {
        if (pts.length < 2)
            return Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= ctx.tol;
        const box = ctx.box ?? gannPaintedBox(d, gannRect(pts[0], pts[1]), gannVisibleLevels(d.fibLevels, GANN_BOX_LEVELS), ctx.yOfPrice);
        return insideBox(box, p, ctx.tol);
    },
    paint: (ctx, d, pts, opts) => {
        if (pts.length < 2) {
            paintLonePoint(ctx, pts[0], drawColorOf(d));
            return;
        }
        const rect = gannRect(pts[0], pts[1]);
        const levels = gannVisibleLevels(d.fibLevels, GANN_BOX_LEVELS);
        ctx.setLineDash(d.style === 'dashed' ? [8, 5] : d.style === 'dotted' ? [2, 4] : []);
        ctx.lineCap = 'butt';
        paintGannGrid(ctx, d, rect, levels, {
            yOfPrice: opts.yOfPrice, bands: true, bandAlphaDefault: GANN_BOX_BAND_ALPHA, labels: true,
        });
        return { box: gannPaintedBox(d, rect, levels, opts.yOfPrice) };
    },
};
