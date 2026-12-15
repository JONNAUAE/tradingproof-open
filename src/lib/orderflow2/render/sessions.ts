import { ofBuildSessions, type OfSessionId, type OfSessionLevels, type OfSessionMode, type OfSessionProfileCache } from '@tp/types';
import type { CoreCandleArgs } from '@/lib/chartLayers/coreCandles';
import type { ChartFrame } from '@/lib/chartLayers/types';
import type { XrayModel } from './model';
import { alphaIdx, fontOf, type XrayStyle } from './style';
export interface SessionTexts {
    untouchedPoc: string;
    hvn: string;
    lvn: string;
    names: Record<OfSessionId, string>;
}
export interface SessionsState {
    mode: OfSessionMode;
    texts: SessionTexts;
    rev: number;
    builtMode: OfSessionMode | null;
    list: OfSessionLevels[];
    cache: OfSessionProfileCache;
    now: () => number;
}
export function createSessionsState(): SessionsState {
    return {
        mode: 'sessions',
        texts: { untouchedPoc: '', hvn: 'HVN', lvn: 'LVN', names: { asia: '', london: '', new_york: '', close: '', day: '' } },
        rev: -1, builtMode: null, list: [], cache: new Map(), now: () => Date.now(),
    };
}
const HOUR = 3600000;
const DAY = 86400000;
export function sessionsFitTf(tfMs: number, mode: OfSessionMode): boolean {
    return tfMs > 0 && (mode === 'day' ? tfMs < DAY : tfMs <= HOUR);
}
export function modelSessions(model: XrayModel | null, s: SessionsState): ReadonlyArray<OfSessionLevels> {
    if (!model) {
        s.list = [];
        s.rev = -1;
        return s.list;
    }
    if (s.rev === model.rev && s.builtMode === s.mode)
        return s.list;
    if (s.builtMode !== s.mode)
        s.cache.clear();
    s.rev = model.rev;
    s.builtMode = s.mode;
    s.list = ofBuildSessions(model.candles, s.mode, s.now(), s.cache);
    return s.list;
}
function lowerBound(f: ChartFrame, t: number): number {
    let lo = 0;
    let hi = f.candles.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (f.candles[mid].time < t)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo;
}
function xLeftOf(f: ChartFrame, abs: number): number {
    return (abs - f.sFloat) * f.spacing;
}
export function sessionSpanPx(f: ChartFrame, s: OfSessionLevels): {
    x0: number;
    x1: number;
} | null {
    const a = lowerBound(f, s.firstT);
    const b = lowerBound(f, s.lastT + 1) - 1;
    if (a >= f.candles.length || b < a)
        return null;
    return { x0: xLeftOf(f, a), x1: xLeftOf(f, b) + f.spacing };
}
const SOLID: number[] = [];
const DASH: number[] = [4, 4];
const DOT: number[] = [1, 3];
export const SESSION_HIST_FRAC = 0.45;
export function paintSessionsBack(a: CoreCandleArgs, s: SessionsState, model: XrayModel, style: XrayStyle, xR: number, rowPx: number): number {
    const f = a.frame;
    const ctx = a.ctx;
    const mainH = f.layout.mainH;
    if (!sessionsFitTf(f.tfMs, s.mode))
        return 0;
    const list = modelSessions(model, s);
    const bin = model.bin;
    const rowH = Math.max(1, rowPx - 1);
    let drawn = 0;
    for (const ss of list) {
        const span = sessionSpanPx(f, ss);
        if (!span)
            continue;
        const { x0, x1 } = span;
        const st = ss.stats;
        const naked = ss.pocUntouched === true;
        if (x0 > xR || (x1 < 0 && !naked))
            continue;
        drawn++;
        const right = Math.min(x1, xR);
        if (x1 > 0 && st.maxLevel > 0) {
            const wMax = Math.max(0, (x1 - x0) * SESSION_HIST_FRAC);
            const inVa = style.violetA[alphaIdx(0.34)];
            const outVa = style.textA[alphaIdx(style.light ? 0.13 : 0.15)];
            const pocFill = style.violetA[alphaIdx(0.8)];
            for (const l of ss.levels) {
                const v = l.buy + l.sell;
                if (!(v > 0))
                    continue;
                const yTop = Math.min(a.pToY(l.p + bin), a.pToY(l.p));
                if (yTop > mainH || yTop + rowH < 0)
                    continue;
                const w = (v / st.maxLevel) * wMax;
                const isPoc = Math.abs(l.p - st.poc) < bin * 1e-6;
                ctx.fillStyle = isPoc ? pocFill : l.p >= st.val - bin * 1e-6 && l.p < st.vah - bin * 1e-6 ? inVa : outVa;
                ctx.fillRect(x0, yTop + 0.5, Math.max(0.5, Math.min(w, xR - x0)), rowH);
            }
        }
        ctx.lineWidth = 1;
        if (right > x0) {
            ctx.strokeStyle = style.violetA[alphaIdx(0.6)];
            ctx.setLineDash(DASH);
            const yH = a.pToY(st.vah);
            const yL = a.pToY(st.val);
            ctx.beginPath();
            ctx.moveTo(x0, yH);
            ctx.lineTo(right, yH);
            ctx.moveTo(x0, yL);
            ctx.lineTo(right, yL);
            ctx.stroke();
            if (st.lvn !== null) {
                const y = a.pToY(st.lvn);
                ctx.strokeStyle = style.textA[alphaIdx(0.55)];
                ctx.setLineDash(DOT);
                ctx.beginPath();
                ctx.moveTo(x0, y);
                ctx.lineTo(right, y);
                ctx.stroke();
            }
        }
        const yP = a.pToY(st.pocMid);
        const pocEnd = naked ? xR : right;
        if (pocEnd > Math.max(0, x0)) {
            ctx.setLineDash(SOLID);
            ctx.strokeStyle = naked ? style.violetA[alphaIdx(0.95)] : style.violetA[alphaIdx(0.85)];
            ctx.lineWidth = naked ? 1.25 : 1.5;
            ctx.beginPath();
            ctx.moveTo(Math.max(x0, -1), yP);
            ctx.lineTo(pocEnd, yP);
            ctx.stroke();
        }
    }
    ctx.setLineDash(SOLID);
    return drawn;
}
function pill(ctx: CanvasRenderingContext2D, style: XrayStyle, text: string, font: string, x: number, y: number, w: number, color: string): void {
    ctx.fillStyle = style.bgA[alphaIdx(0.82)];
    ctx.beginPath();
    ctx.roundRect(x, y - 7.5, w, 15, 5);
    ctx.fill();
    ctx.strokeStyle = style.violetA[alphaIdx(0.55)];
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 5, y + 0.5);
}
export function paintSessionsLabels(a: CoreCandleArgs, s: SessionsState, style: XrayStyle, xR: number, measure: (text: string, font: string) => number): void {
    const f = a.frame;
    const ctx = a.ctx;
    const mainH = f.layout.mainH;
    if (!sessionsFitTf(f.tfMs, s.mode))
        return;
    const font = fontOf(style.sans, 10, 700);
    const nameFont = fontOf(style.sans, 10.5, 500);
    const small = f.layout.chartW < 600;
    for (const ss of s.list) {
        const span = sessionSpanPx(f, ss);
        if (!span)
            continue;
        const { x0, x1 } = span;
        const st = ss.stats;
        const right = Math.min(x1, xR);
        const wide = right - Math.max(0, x0);
        if (x1 > 0 && x0 < xR && wide > 34) {
            for (const [p, tx] of [[st.hvn, s.texts.hvn], [st.lvn, s.texts.lvn]] as const) {
                if (p === null || !tx)
                    continue;
                const y = a.pToY(p);
                if (y < 8 || y > mainH - 8)
                    continue;
                const w = measure(tx, font) + 10;
                pill(ctx, style, tx, font, right - w - 3, y, w, tx === s.texts.hvn ? style.violet : style.textSec);
            }
            const name = s.texts.names[ss.id];
            if (!small && name && wide > measure(name, nameFont) + 16) {
                ctx.font = nameFont;
                ctx.fillStyle = style.textA[alphaIdx(0.55)];
                ctx.textAlign = 'left';
                ctx.textBaseline = 'alphabetic';
                ctx.fillText(name, Math.max(0, x0) + 6, mainH - 8);
            }
        }
        if (ss.pocUntouched === true && s.texts.untouchedPoc && x1 < xR - 40) {
            const y = a.pToY(st.pocMid);
            if (y < 8 || y > mainH - 8)
                continue;
            const w = measure(s.texts.untouchedPoc, font) + 10;
            pill(ctx, style, s.texts.untouchedPoc, font, xR - w - 4, y, w, style.violet);
        }
    }
}
