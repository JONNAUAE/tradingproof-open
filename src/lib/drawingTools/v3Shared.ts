import type { DrawingStyle } from '@/stores/drawingStore';
import type { V3PaintCtx, V3Px } from './v3Registry';
import { estimateTextWidth } from '@/lib/drawingToolsV2';
import { positionPricePrecision } from '@/lib/positionTool';
export const V3_FONT_FAMILY = '-apple-system, sans-serif';
export interface V3Box {
    x: number;
    y: number;
    w: number;
    h: number;
}
export function v3FormatPrice(v: number, symbol?: string | null): string {
    return v3FormatPriceAt(v, v, symbol);
}
export function v3FormatPriceAt(v: number, ref: number, symbol?: string | null): string {
    if (!Number.isFinite(v))
        return '—';
    const p = positionPricePrecision(symbol ?? null);
    if (typeof p === 'number' && p >= 0 && p <= 10)
        return v.toFixed(p);
    const a = Math.abs(Number.isFinite(ref) ? ref : v);
    return a >= 1000 ? v.toFixed(2) : a >= 1 ? v.toFixed(3) : v.toFixed(6);
}
export function v3FormatDuration(ms: number): string {
    const s = Math.round(Math.abs(ms) / 1000);
    if (!Number.isFinite(s))
        return '—';
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (d > 0)
        return h > 0 ? `${d}d ${h}h` : `${d}d`;
    if (h > 0)
        return m > 0 ? `${h}h ${m}m` : `${h}h`;
    if (m > 0)
        return sec > 0 && m < 10 ? `${m}m ${sec}s` : `${m}m`;
    return `${sec}s`;
}
export function v3FormatVolume(v: number): string {
    if (!Number.isFinite(v))
        return '—';
    const a = Math.abs(v);
    if (a >= 1e9)
        return `${(v / 1e9).toFixed(a >= 1e10 ? 1 : 2)}B`;
    if (a >= 1e6)
        return `${(v / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
    if (a >= 1e3)
        return `${(v / 1e3).toFixed(a >= 1e4 ? 1 : 2)}K`;
    return a >= 100 ? v.toFixed(0) : v.toFixed(2);
}
export function v3SetStroke(ctx: V3PaintCtx, color: string, width: number, style: DrawingStyle): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.5, width);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (style === 'dashed')
        ctx.setLineDash([8, 5]);
    else if (style === 'dotted')
        ctx.setLineDash([2, 4]);
    else
        ctx.setLineDash([]);
}
export function v3TextWidth(ctx: V3PaintCtx, text: string, fontPx: number): number {
    if (typeof ctx.measureText === 'function') {
        const w = ctx.measureText(text)?.width;
        if (typeof w === 'number' && Number.isFinite(w))
            return w;
    }
    return estimateTextWidth(text, fontPx);
}
export function v3RoundRectPath(ctx: V3PaintCtx, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    if (typeof ctx.quadraticCurveTo !== 'function' || rr === 0) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        return;
    }
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
}
export function v3ClampCenter(cx: number, w: number, maxX?: number, span?: {
    left: number;
    right: number;
}): number {
    if (maxX === undefined || !(maxX > w + 4))
        return cx;
    const s = span ?? { left: cx, right: cx };
    const inside = Math.max(2 + w / 2, Math.min(maxX - 2 - w / 2, cx));
    return Math.max(s.left - w / 2, Math.min(s.right + w / 2, inside));
}
export function v3PaintLabelBox(ctx: V3PaintCtx, lines: readonly string[], cx: number, top: number, o: {
    bg: string;
    ink: string;
    fontPx?: number;
    bold?: boolean;
    family?: string;
    border?: string;
    padX?: number;
    padY?: number;
    maxX?: number;
    span?: {
        left: number;
        right: number;
    };
}): V3Box {
    const fs = o.fontPx ?? 11;
    const lh = Math.round(fs * 1.35);
    const padX = o.padX ?? 6, padY = o.padY ?? 3;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.font = `${o.bold ? 'bold ' : ''}${fs}px ${o.family ?? V3_FONT_FAMILY}`;
    const tw = Math.max(0, ...lines.map((l) => v3TextWidth(ctx, l, fs)));
    const w = tw + padX * 2;
    cx = v3ClampCenter(cx, w, o.maxX, o.span);
    const box: V3Box = { x: cx - w / 2, y: top, w, h: lines.length * lh + padY * 2 };
    v3RoundRectPath(ctx, box.x, box.y, box.w, box.h, 3);
    ctx.fillStyle = o.bg;
    ctx.fill();
    if (o.border) {
        ctx.strokeStyle = o.border;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    ctx.fillStyle = o.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, cx, box.y + padY + lh * i + lh / 2));
    ctx.restore();
    return box;
}
export function v3ArrowHead(ctx: V3PaintCtx, from: V3Px, to: V3Px, size: number, color: string): void {
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    if (!Number.isFinite(a))
        return;
    ctx.save();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x - size * Math.cos(a - Math.PI / 6), to.y - size * Math.sin(a - Math.PI / 6));
    ctx.lineTo(to.x - size * Math.cos(a + Math.PI / 6), to.y - size * Math.sin(a + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}
export function v3PaintAxisTag(ctx: V3PaintCtx, text: string, rightX: number, y: number, bg: string, ink: string): void {
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.font = '11px monospace';
    const tw = v3TextWidth(ctx, text, 11) + 8;
    v3RoundRectPath(ctx, rightX - tw, y - 8, tw, 14, 3);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, rightX - 2, y + 3);
    ctx.restore();
}
export function v3InBox(b: V3Box | undefined, p: V3Px, tol = 0): boolean {
    return !!b && p.x >= b.x - tol && p.x <= b.x + b.w + tol && p.y >= b.y - tol && p.y <= b.y + b.h + tol;
}
export function v3BoxOf(a: V3Px, b: V3Px): V3Box {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}
