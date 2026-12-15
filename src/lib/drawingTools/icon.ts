import type { Drawing } from '@/stores/drawingStore';
import { ICON_DEFAULT_GLYPH, iconGlyphPaths, isIconGlyphId, type IconGlyphId } from './iconGlyphs';
import { drawColorOf, withSaved } from './chartPatterns';
import type { V3Drawing, V3PaintCtx, V3Px, V3ToolDef } from './v3Registry';
export const ICON_SIZE_DEFAULT = 32;
export const ICON_SIZE_MIN = 12;
export const ICON_SIZE_MAX = 96;
const LUCIDE_BOX = 24;
const LUCIDE_STROKE = 2;
export function clampIconSize(v: unknown): number {
    if (typeof v !== 'number' || !Number.isFinite(v))
        return ICON_SIZE_DEFAULT;
    return Math.round(Math.max(ICON_SIZE_MIN, Math.min(ICON_SIZE_MAX, v)));
}
export function iconOf(d: Pick<Drawing, 'icon'> | Partial<Drawing> | null | undefined): {
    glyph: IconGlyphId;
    size: number;
} {
    const raw = d?.icon;
    const glyph = raw && isIconGlyphId(raw.glyph) ? raw.glyph : ICON_DEFAULT_GLYPH;
    return { glyph, size: clampIconSize(raw?.size) };
}
export function iconBox(at: V3Px, size: number): {
    x: number;
    y: number;
    w: number;
    h: number;
} {
    return { x: at.x - size / 2, y: at.y - size / 2, w: size, h: size };
}
const PATH_CACHE = new Map<string, Path2D[]>();
function glyphPaths2D(glyph: IconGlyphId): Path2D[] | null {
    if (typeof Path2D !== 'function')
        return null;
    let paths = PATH_CACHE.get(glyph);
    if (!paths) {
        try {
            paths = iconGlyphPaths(glyph).map((d) => new Path2D(d));
        }
        catch {
            return null;
        }
        PATH_CACHE.set(glyph, paths);
    }
    return paths;
}
type IconCtx = V3PaintCtx & Partial<Pick<CanvasRenderingContext2D, 'translate' | 'scale'>>;
export function paintIconGlyph(ctx: V3PaintCtx, glyph: IconGlyphId, at: V3Px, size: number, color: string): {
    x: number;
    y: number;
    w: number;
    h: number;
} {
    const box = iconBox(at, size);
    const c = ctx as IconCtx;
    const paths = glyphPaths2D(glyph);
    withSaved(ctx, () => {
        ctx.strokeStyle = color;
        ctx.setLineDash([]);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (paths && typeof c.translate === 'function' && typeof c.scale === 'function') {
            const k = size / LUCIDE_BOX;
            c.translate(box.x, box.y);
            c.scale(k, k);
            ctx.lineWidth = LUCIDE_STROKE;
            for (const p of paths)
                ctx.stroke(p);
        }
        else {
            ctx.lineWidth = Math.max(1, (LUCIDE_STROKE * size) / LUCIDE_BOX);
            ctx.beginPath();
            if (typeof ctx.arc === 'function')
                ctx.arc(at.x, at.y, size * 0.42, 0, Math.PI * 2);
            else {
                const r = size * 0.42;
                for (let i = 0; i <= 24; i++) {
                    const a = (i / 24) * Math.PI * 2;
                    if (i === 0)
                        ctx.moveTo(at.x + r, at.y);
                    else
                        ctx.lineTo(at.x + r * Math.cos(a), at.y + r * Math.sin(a));
                }
            }
            ctx.stroke();
        }
    });
    return box;
}
function paintFrame(ctx: V3PaintCtx, box: {
    x: number;
    y: number;
    w: number;
    h: number;
}, color: string): void {
    const pad = 4;
    withSaved(ctx, () => {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = color;
        ctx.globalAlpha = ctx.globalAlpha * 0.6;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(box.x - pad, box.y - pad);
        ctx.lineTo(box.x + box.w + pad, box.y - pad);
        ctx.lineTo(box.x + box.w + pad, box.y + box.h + pad);
        ctx.lineTo(box.x - pad, box.y + box.h + pad);
        ctx.closePath();
        ctx.stroke();
    });
}
const ICON = { paths: iconGlyphPaths('star').map((d) => ({ d })) };
export const ICON_TOOL: V3ToolDef = {
    id: 'icon',
    icon: ICON,
    barStyle: 'swatches',
    create: () => ({ icon: { glyph: ICON_DEFAULT_GLYPH, size: ICON_SIZE_DEFAULT } }),
    handles: () => [],
    hitBody: (d, pts, p, ctx) => {
        if (pts.length === 0)
            return false;
        const box = ctx.box ?? iconBox(pts[0], iconOf(d).size);
        const pad = Math.min(ctx.tol, 6);
        return p.x >= box.x - pad && p.x <= box.x + box.w + pad && p.y >= box.y - pad && p.y <= box.y + box.h + pad;
    },
    paint: (ctx, d: V3Drawing, pts, opts) => {
        if (pts.length === 0)
            return;
        const { glyph, size } = iconOf(d);
        const color = drawColorOf(d);
        const box = paintIconGlyph(ctx, glyph, pts[0], size, color);
        if (opts.isActive && !opts.isDraft)
            paintFrame(ctx, box, color);
        return { box };
    },
};
