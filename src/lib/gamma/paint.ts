import type { ChartPalette } from '@/lib/chartTheme';
import { fmtNum, type OfLocale } from '@/lib/orderflow2/render/format';
export interface GammaData {
    underlying: 'SOL' | 'BTC';
    spot: number;
    asOf: number;
    stale: boolean;
    flip: number | null;
    callWall: {
        strike: number;
        gex: number;
    } | null;
    putWall: {
        strike: number;
        gex: number;
    } | null;
    regime: 'positive' | 'negative';
    profile: ReadonlyArray<{
        price: number;
        netGex: number;
    }>;
}
export function parseGammaData(body: unknown): GammaData | null {
    if (!body || typeof body !== 'object')
        return null;
    const b = body as Record<string, unknown>;
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    const wall = (v: unknown): GammaData['callWall'] => {
        if (!v || typeof v !== 'object')
            return null;
        const w = v as Record<string, unknown>;
        return num(w.strike) && num(w.gex) ? { strike: w.strike, gex: w.gex } : null;
    };
    if (b.underlying !== 'SOL' && b.underlying !== 'BTC')
        return null;
    if (!num(b.spot) || !num(b.asOf) || !Array.isArray(b.profile))
        return null;
    const profile = (b.profile as unknown[])
        .filter((p): p is {
        price: number;
        netGex: number;
    } => !!p && typeof p === 'object' && num((p as Record<string, unknown>).price) && num((p as Record<string, unknown>).netGex))
        .map((p) => ({ price: p.price, netGex: p.netGex }));
    return {
        underlying: b.underlying, spot: b.spot, asOf: b.asOf, stale: b.stale === true,
        flip: num(b.flip) ? b.flip : null, callWall: wall(b.callWall), putWall: wall(b.putWall),
        regime: b.regime === 'positive' ? 'positive' : 'negative', profile,
    };
}
export interface GammaTexts {
    title: string;
    callWall: string;
    putWall: string;
    flip: string;
    attribution: string;
    stale: string;
}
export interface GammaGeometry {
    W: number;
    chartW: number;
    mainH: number;
    stripW: number;
    minP: number;
    maxP: number;
    pToY: (p: number) => number;
}
export const GAMMA_COL_W = 64;
const BAR_MAX_THICK = 10;
const FONT = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
export const GAMMA_TOP_Y = 50;
export const GAMMA_TOP_Y_NARROW = 70;
export const GAMMA_NARROW_BELOW = 600;
const topY = (g: Pick<GammaGeometry, 'chartW'>): number => (g.chartW < GAMMA_NARROW_BELOW ? GAMMA_TOP_Y_NARROW : GAMMA_TOP_Y);
const FONT_BOLD = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
export function gammaPriceDigits(p: number): number {
    return Math.abs(p) >= 1000 ? 0 : 2;
}
export type WallPlace = {
    kind: 'in';
    y: number;
} | {
    kind: 'above';
} | {
    kind: 'below';
};
export function placeOf(price: number, g: Pick<GammaGeometry, 'minP' | 'maxP' | 'pToY' | 'mainH'>): WallPlace {
    if (price > g.maxP)
        return { kind: 'above' };
    if (price < g.minP)
        return { kind: 'below' };
    const y = g.pToY(price);
    if (y < 0)
        return { kind: 'above' };
    if (y > g.mainH)
        return { kind: 'below' };
    return { kind: 'in', y };
}
export function visibleBars(data: Pick<GammaData, 'profile'>, g: Pick<GammaGeometry, 'minP' | 'maxP' | 'pToY' | 'mainH'>): Array<{
    y: number;
    h: number;
    frac: number;
    positive: boolean;
}> {
    const pts = data.profile.filter((p) => p.price >= g.minP && p.price <= g.maxP);
    if (pts.length === 0)
        return [];
    const maxAbs = Math.max(...pts.map((p) => Math.abs(p.netGex)));
    if (!(maxAbs > 0))
        return [];
    const step = data.profile.length > 1 ? Math.abs(data.profile[1].price - data.profile[0].price) : 0;
    const px = step > 0 ? Math.abs(g.pToY(pts[0].price) - g.pToY(pts[0].price + step)) : 4;
    const h = Math.max(1, Math.min(BAR_MAX_THICK, px - 1));
    return pts
        .map((p) => ({ y: g.pToY(p.price), h, frac: Math.abs(p.netGex) / maxAbs, positive: p.netGex >= 0 }))
        .filter((b) => b.y >= 0 && b.y <= g.mainH);
}
export function paintGamma(ctx: CanvasRenderingContext2D, g: GammaGeometry, data: GammaData, texts: GammaTexts, palette: ChartPalette, locale: OfLocale): void {
    const right = g.chartW - g.stripW - 2;
    const colX = right - GAMMA_COL_W;
    const fmt = (p: number) => fmtNum(p, gammaPriceDigits(p), locale);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.7;
    for (const b of visibleBars(data, g)) {
        const w = Math.max(1, b.frac * (GAMMA_COL_W - 4));
        ctx.fillStyle = b.positive ? palette.accentGreen : palette.accentRed;
        ctx.fillRect(right - w, b.y - b.h / 2, w, b.h);
    }
    ctx.globalAlpha = 1;
    ctx.font = FONT_BOLD;
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(texts.title, colX + GAMMA_COL_W / 2, topY(g));
    if (data.flip !== null) {
        const at = placeOf(data.flip, g);
        if (at.kind === 'in') {
            const y = Math.round(at.y) + 0.5;
            ctx.strokeStyle = palette.accentYellow;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(g.chartW, y);
            ctx.stroke();
            const label = fmt(data.flip);
            ctx.font = FONT_BOLD;
            const pw = Math.min(g.W - g.chartW - 2, ctx.measureText(label).width + 10);
            ctx.fillStyle = palette.accentYellow;
            roundRect(ctx, g.chartW + 1, y - 8, pw, 16, 3);
            ctx.fill();
            ctx.fillStyle = palette.inkOnBright;
            ctx.textAlign = 'left';
            ctx.fillText(label, g.chartW + 6, y);
            ctx.font = FONT;
            ctx.textAlign = 'right';
            ctx.fillStyle = palette.accentYellow;
            ctx.fillText(texts.flip, colX - 4, y - 8);
        }
        else {
            edgeLabel(ctx, colX, g, at.kind, texts.flip, fmt(data.flip), palette.accentYellow, 2, palette.overlayBg85);
        }
    }
    const walls: Array<{
        w: GammaData['callWall'];
        name: string;
        color: string;
        slot: number;
    }> = [
        { w: data.callWall, name: texts.callWall, color: palette.accentGreen, slot: 0 },
        { w: data.putWall, name: texts.putWall, color: palette.accentRed, slot: 1 },
    ];
    for (const { w, name, color, slot } of walls) {
        if (!w)
            continue;
        const at = placeOf(w.strike, g);
        if (at.kind === 'in') {
            const y = Math.round(at.y) + 0.5;
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(colX, y);
            ctx.lineTo(right, y);
            ctx.stroke();
            ctx.font = FONT_BOLD;
            ctx.textAlign = 'right';
            ctx.fillStyle = color;
            ctx.fillText(`${name} ${fmt(w.strike)}`, colX - 4, y);
        }
        else {
            edgeLabel(ctx, colX, g, at.kind, name, fmt(w.strike), color, slot, palette.overlayBg85);
        }
    }
    ctx.font = FONT;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = palette.textMuted;
    const full = [texts.attribution, texts.stale].filter((x) => x !== '').join(' · ');
    const cut = full.indexOf(': ');
    if (full === '') {
    }
    else if (g.chartW < GAMMA_NARROW_BELOW && cut > 0) {
        ctx.fillText(full.slice(0, cut + 1), colX - 4, g.mainH - 18);
        ctx.fillText(full.slice(cut + 2), colX - 4, g.mainH - 6);
    }
    else {
        ctx.fillText(full, colX - 4, g.mainH - 6);
    }
    ctx.restore();
}
function edgeLabel(ctx: CanvasRenderingContext2D, colX: number, g: GammaGeometry, where: 'above' | 'below', name: string, price: string, color: string, slot: number, bg: string): void {
    ctx.font = FONT_BOLD;
    ctx.textAlign = 'center';
    const x = colX + GAMMA_COL_W / 2;
    const y = where === 'above' ? topY(g) + 16 + slot * 26 : g.mainH - 32 - slot * 26;
    ctx.fillStyle = bg;
    ctx.fillRect(colX, y - 7, GAMMA_COL_W, 26);
    ctx.fillStyle = color;
    ctx.fillText(name, x, y);
    ctx.fillText(`${price} ${where === 'above' ? '▲' : '▼'}`, x, y + 12);
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}
