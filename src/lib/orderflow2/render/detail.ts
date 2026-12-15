import type { OfHeatColumn } from '@tp/types';
import type { LayerCtx } from '@/lib/chartLayers/types';
import { alphaIdx, fontOf, xrayStyleFor } from './style';
import { fmtClock, fmtNum, fmtSigned, fmtVol, type OfLocale } from './format';
import { xOfAbs, xrayHitAt, type XrayHit, type XrayPaintState } from './paint';
export interface XrayDetailTexts {
    price: string;
    bought: string;
    sold: string;
    delta: string;
    ofCandle: string;
    candle: string;
    cumulative: string;
    resting: string;
}
export interface DetailRow {
    label: string;
    value: string;
    tone: 0 | 1 | -1;
}
export interface XrayDetailState {
    rev: number;
    mi: number;
    li: number;
    first: number;
    locale: string;
    rows: DetailRow[];
    extra: ReadonlyArray<DetailRow>;
    w: number;
    hit: XrayHit;
}
const NO_EXTRA: ReadonlyArray<DetailRow> = Object.freeze([]);
export function createXrayDetailState(): XrayDetailState {
    return { rev: -1, mi: -1, li: -2, first: -1, locale: '', rows: [], extra: NO_EXTRA, w: 0, hit: { mi: -1, abs: -1, li: -1 } };
}
export function restingAt(cols: ReadonlyArray<OfHeatColumn>, t: number, price: number, span?: number): number | null {
    for (let i = cols.length - 1; i >= 0; i--) {
        const c = cols[i];
        if (t >= c.t && t < c.t + Math.max(1, c.dtMs)) {
            const k = Math.floor((price - c.p0) / c.step + 1e-9);
            const n = span !== undefined && span > c.step ? Math.max(1, Math.round(span / c.step)) : 1;
            let sum = 0;
            let seen = 0;
            for (let j = k; j < k + n; j++) {
                if (j < 0 || j >= c.sizes.length)
                    continue;
                const v = c.sizes[j];
                if (typeof v === 'number' && Number.isFinite(v)) {
                    sum += v;
                    seen++;
                }
            }
            return seen > 0 ? sum : null;
        }
    }
    return null;
}
export interface DetailInputs {
    st: XrayPaintState;
    texts: XrayDetailTexts;
    unit: string;
    priceDigits: number;
    timeZone: string;
    locale: OfLocale;
    heatAt: (t: number) => ReadonlyArray<OfHeatColumn>;
    marksAt?: (x: number, y: number) => ReadonlyArray<DetailRow>;
}
export function crossCandleIndex(f: LayerCtx['frame']): number {
    const cross = f.cross;
    if (!cross)
        return -1;
    if (cross.ci != null)
        return cross.ci;
    if (!(f.spacing > 0))
        return -1;
    return Math.floor(cross.cx / f.spacing + f.sFloat);
}
export function paintXrayDetail(ctx: CanvasRenderingContext2D, lc: LayerCtx, d: XrayDetailState, inp: DetailInputs): void {
    const f = lc.frame;
    const cross = f.cross;
    const st = inp.st;
    const model = st.model;
    if (!cross || cross.pane !== 'main' || !model || !st.painted.ok)
        return;
    const ci = crossCandleIndex(f);
    if (ci < 0 || !xrayHitAt(st, f, lc.scales.yToP, ci, cross.cy, d.hit))
        return;
    const c = model.candles[d.hit.mi];
    const li = d.hit.li;
    const extra = inp.marksAt?.(cross.cx, cross.cy) ?? NO_EXTRA;
    if (d.rev !== model.rev || d.mi !== d.hit.mi || d.li !== li || d.locale !== inp.locale || d.first !== st.view.first || d.extra !== extra) {
        d.rev = model.rev;
        d.mi = d.hit.mi;
        d.li = li;
        d.locale = inp.locale;
        d.first = st.view.first;
        d.extra = extra;
        d.rows = extra.length > 0 ? [...buildRows(c, li, d.hit.mi, inp), ...extra] : buildRows(c, li, d.hit.mi, inp);
        d.w = 0;
    }
    const style = xrayStyleFor(lc.palette, lc.palette.candleBull, lc.palette.candleBear);
    const spacing = f.spacing;
    const cx = xOfAbs(f, ci);
    ctx.fillStyle = style.textA[alphaIdx(0.045)];
    ctx.fillRect(cx - spacing / 2, 0, spacing, f.layout.mainH);
    if (li >= 0) {
        const l = c.levels[li];
        const y1 = lc.scales.pToY(l.p + c.bin);
        const y2 = lc.scales.pToY(l.p);
        const half = Math.max(4, spacing / 2 - 5);
        ctx.strokeStyle = style.text;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(cx - half, Math.min(y1, y2) + 0.5, half * 2, Math.max(1, Math.abs(y2 - y1) - 1), 4);
        ctx.stroke();
    }
    const font = fontOf(style.mono, 12, 500);
    const bold = fontOf(style.mono, 12, 700);
    if (d.w === 0) {
        let lw = 0;
        let vw = 0;
        ctx.font = font;
        for (const r of d.rows)
            lw = Math.max(lw, ctx.measureText(r.label).width);
        ctx.font = bold;
        for (const r of d.rows)
            vw = Math.max(vw, ctx.measureText(r.value).width);
        d.w = Math.max(178, lw + vw + 16 + 28);
    }
    const lineH = 18.6;
    const bw = d.w;
    const bh = d.rows.length * lineH + 22;
    const W = f.layout.chartW;
    const H = f.layout.mainH;
    let bx = cross.cx + 18;
    if (bx + bw > W - 6)
        bx = cross.cx - bw - 18;
    bx = Math.max(6, Math.min(W - bw - 6, bx));
    const by = Math.max(6, Math.min(H - bh - 6, cross.cy - bh / 2));
    ctx.save();
    ctx.shadowColor = style.bgA[alphaIdx(0.5)];
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = style.labelBg;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = style.textA[alphaIdx(0.16)];
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx + 0.5, by + 0.5, bw - 1, bh - 1, 12);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    for (let i = 0; i < d.rows.length; i++) {
        const r = d.rows[i];
        const y = by + 11 + lineH * (i + 0.5);
        ctx.font = font;
        ctx.textAlign = 'left';
        ctx.fillStyle = style.textSec;
        ctx.fillText(r.label, bx + 14, y);
        ctx.font = bold;
        ctx.textAlign = 'right';
        ctx.fillStyle = r.tone > 0 ? style.bull : r.tone < 0 ? style.bear : style.text;
        ctx.fillText(r.value, bx + bw - 14, y);
    }
}
function buildRows(c: {
    t: number;
    levels: ReadonlyArray<{
        p: number;
        sell: number;
        buy: number;
    }>;
    buy: number;
    sell: number;
    delta: number;
    bin: number;
    tfMs: number;
}, li: number, mi: number, inp: DetailInputs): DetailRow[] {
    const { texts: T, unit, locale } = inp;
    const u = unit ? ` ${unit}` : '';
    if (li >= 0) {
        const l = c.levels[li];
        const tot = c.buy + c.sell;
        const rows: DetailRow[] = [
            { label: T.price, value: fmtNum(l.p, inp.priceDigits, locale), tone: 0 },
            { label: T.bought, value: fmtVol(l.buy, locale) + u, tone: 1 },
            { label: T.sold, value: fmtVol(l.sell, locale) + u, tone: -1 },
            { label: T.delta, value: fmtSigned(l.buy - l.sell, locale), tone: 0 },
            { label: T.ofCandle, value: tot > 0 ? fmtNum(((l.buy + l.sell) / tot) * 100, 0, locale) + ' %' : '—', tone: 0 },
        ];
        const rest = restingAt(inp.heatAt(c.t), c.t + c.tfMs - 1, l.p, c.bin);
        if (rest !== null)
            rows.push({ label: T.resting, value: fmtVol(rest, locale) + u, tone: 0 });
        return rows;
    }
    const st = inp.st;
    const v = st.view;
    const k = mi - v.first;
    const cvd = k >= 0 && mi <= v.last ? v.cvd[k] : NaN;
    return [
        { label: T.candle, value: fmtClock(c.t, locale, inp.timeZone), tone: 0 },
        { label: T.bought, value: fmtVol(c.buy, locale) + u, tone: 1 },
        { label: T.sold, value: fmtVol(c.sell, locale) + u, tone: -1 },
        { label: T.delta, value: fmtSigned(c.delta, locale), tone: 0 },
        { label: T.cumulative, value: Number.isFinite(cvd) ? fmtSigned(cvd, locale) : '—', tone: 0 },
    ];
}
