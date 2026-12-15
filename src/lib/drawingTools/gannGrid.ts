import type { FibLevel } from '@/stores/drawingStore';
import { FIB_LEVELS_MAX, FIB_LEVEL_FALLBACK_COLOR, FIB_LEVEL_MAX, FIB_LEVEL_MIN, isFibLevelObject } from '../fibLevelsEdit';
import { fibBandAlphaEff, fibLevelColor, type FibVisualCfg } from '../fibTools';
import { boxesOverlap, isPaintableColor, measuredTextWidth, withSaved, type LabelBox } from './chartPatterns';
import type { V3Drawing, V3PaintCtx, V3Px } from './v3Registry';
export interface GannRect {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}
export function gannRect(a: V3Px, b: V3Px): GannRect {
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
}
export type GannLevelSpace = 'price' | 'px';
function levelWidth(l: FibLevel): number {
    const w = l.lineWidth;
    return typeof w === 'number' && Number.isFinite(w) ? Math.max(1, Math.min(4, w)) : 1;
}
function cleanLevel(l: FibLevel): FibLevel {
    return {
        value: l.value,
        visible: !!l.visible,
        color: isPaintableColor(l.color) ? l.color : FIB_LEVEL_FALLBACK_COLOR,
        lineWidth: levelWidth(l),
    };
}
function isUsableLevel(l: unknown): l is FibLevel {
    return isFibLevelObject(l) && l.value >= FIB_LEVEL_MIN && l.value <= FIB_LEVEL_MAX;
}
export function gannVisibleLevels(levels: unknown, defaults: readonly FibLevel[]): FibLevel[] {
    const own = Array.isArray(levels) ? levels.filter(isUsableLevel).slice(0, FIB_LEVELS_MAX) : [];
    const src: readonly FibLevel[] = own.length > 0 ? own : defaults;
    return src
        .map(cleanLevel)
        .filter((l) => l.visible)
        .sort((a, b) => a.value - b.value);
}
export function gannVisualCfg(d: V3Drawing): FibVisualCfg {
    return {
        bandAlpha: typeof d.fibBandAlpha === 'number' && Number.isFinite(d.fibBandAlpha) ? d.fibBandAlpha : undefined,
        singleColor: isPaintableColor(d.fibSingleColor) ? d.fibSingleColor : null,
        gradient: d.fibGradient === true,
    };
}
export function gannLevelPrice(p0: number, p1: number, r: number): number {
    return p0 + (p1 - p0) * r;
}
export function gannLevelX(r: GannRect, ratio: number): number {
    return r.x0 + (r.x1 - r.x0) * ratio;
}
export function formatGannRatio(r: number): string {
    if (!Number.isFinite(r))
        return '';
    return String(Number(r.toFixed(3)));
}
export interface GannGridOpts {
    yOfPrice: (price: number) => number;
    levelSpace?: GannLevelSpace;
    bands: boolean;
    bandAlphaDefault: number;
    labels: boolean;
}
export function gannPriceLevelYs(d: V3Drawing, rect: GannRect, levels: readonly FibLevel[], yOfPrice: (p: number) => number, space: GannLevelSpace = 'price'): {
    level: FibLevel;
    y: number;
}[] {
    const out: {
        level: FibLevel;
        y: number;
    }[] = [];
    if (space === 'px') {
        for (const level of levels) {
            const y = rect.y0 + (rect.y1 - rect.y0) * level.value;
            if (Number.isFinite(y))
                out.push({ level, y });
        }
        return out;
    }
    const p0 = Number(d.points[0]?.price);
    const p1 = Number(d.points[1]?.price);
    if (!Number.isFinite(p0) || !Number.isFinite(p1))
        return out;
    for (const level of levels) {
        const y = yOfPrice(gannLevelPrice(p0, p1, level.value));
        if (Number.isFinite(y))
            out.push({ level, y });
    }
    return out;
}
export function paintGannGrid(ctx: V3PaintCtx, d: V3Drawing, rect: GannRect, levels: readonly FibLevel[], opts: GannGridOpts): void {
    const cfg = gannVisualCfg(d);
    const priceYs = gannPriceLevelYs(d, rect, levels, opts.yOfPrice, opts.levelSpace);
    const xs = levels.map((level) => ({ level, x: gannLevelX(rect, level.value) })).filter((v) => Number.isFinite(v.x));
    const xMin = Math.min(rect.x0, rect.x1, ...xs.map((v) => v.x));
    const xMax = Math.max(rect.x0, rect.x1, ...xs.map((v) => v.x));
    const yMin = Math.min(rect.y0, rect.y1, ...priceYs.map((v) => v.y));
    const yMax = Math.max(rect.y0, rect.y1, ...priceYs.map((v) => v.y));
    const alpha = cfg.bandAlpha === undefined ? opts.bandAlphaDefault : fibBandAlphaEff(cfg);
    if (opts.bands && priceYs.length > 1 && alpha > 0) {
        withSaved(ctx, () => {
            ctx.shadowBlur = 0;
            const base = ctx.globalAlpha;
            for (let i = 0; i < priceYs.length - 1; i++) {
                const a = priceYs[i], b = priceYs[i + 1];
                ctx.globalAlpha = base * alpha;
                ctx.fillStyle = fibLevelColor(a.level, cfg);
                ctx.beginPath();
                ctx.moveTo(xMin, a.y);
                ctx.lineTo(xMax, a.y);
                ctx.lineTo(xMax, b.y);
                ctx.lineTo(xMin, b.y);
                ctx.closePath();
                ctx.fill();
            }
        });
    }
    for (const { level, y } of priceYs) {
        ctx.strokeStyle = fibLevelColor(level, cfg);
        ctx.lineWidth = level.lineWidth;
        ctx.beginPath();
        ctx.moveTo(xMin, y);
        ctx.lineTo(xMax, y);
        ctx.stroke();
    }
    for (const { level, x } of xs) {
        ctx.strokeStyle = fibLevelColor(level, cfg);
        ctx.lineWidth = level.lineWidth;
        ctx.beginPath();
        ctx.moveTo(x, yMin);
        ctx.lineTo(x, yMax);
        ctx.stroke();
    }
    if (!opts.labels)
        return;
    const right = rect.x1 >= rect.x0;
    const up = rect.y1 < rect.y0;
    const fs = 10;
    withSaved(ctx, () => {
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);
        ctx.font = `${fs}px monospace`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        let last: LabelBox | null = null;
        for (const { level, y } of priceYs) {
            const text = formatGannRatio(level.value);
            const w = Math.ceil(measuredTextWidth(ctx, text, fs));
            const box: LabelBox = { x: right ? xMin - 4 - w : xMax + 4, y: y - fs / 2, w, h: fs };
            if (last && boxesOverlap(box, last))
                continue;
            last = box;
            ctx.fillStyle = fibLevelColor(level, cfg);
            ctx.fillText(text, box.x, box.y);
        }
        last = null;
        for (const { level, x } of xs) {
            const text = formatGannRatio(level.value);
            const w = Math.ceil(measuredTextWidth(ctx, text, fs));
            const box: LabelBox = { x: x - w / 2, y: up ? yMax + 3 : yMin - 3 - fs, w, h: fs };
            if (last && boxesOverlap(box, last))
                continue;
            last = box;
            ctx.fillStyle = fibLevelColor(level, cfg);
            ctx.fillText(text, box.x, box.y);
        }
    });
}
export function gannPaintedBox(d: V3Drawing, rect: GannRect, levels: readonly FibLevel[], yOfPrice: (p: number) => number, space: GannLevelSpace = 'price'): {
    x: number;
    y: number;
    w: number;
    h: number;
} {
    const ys = gannPriceLevelYs(d, rect, levels, yOfPrice, space).map((v) => v.y);
    const xs = levels.map((l) => gannLevelX(rect, l.value)).filter(Number.isFinite);
    const left = Math.min(rect.x0, rect.x1, ...xs);
    const right = Math.max(rect.x0, rect.x1, ...xs);
    const top = Math.min(rect.y0, rect.y1, ...ys);
    const bottom = Math.max(rect.y0, rect.y1, ...ys);
    return { x: left, y: top, w: right - left, h: bottom - top };
}
export function insideBox(box: {
    x: number;
    y: number;
    w: number;
    h: number;
}, p: V3Px, tol: number): boolean {
    return p.x >= box.x - tol && p.x <= box.x + box.w + tol && p.y >= box.y - tol && p.y <= box.y + box.h + tol;
}
