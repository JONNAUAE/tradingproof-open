import type { OfEvent } from '@tp/types';
import { colors, lightColors } from '@/lib/designTokens';
import type { CoreCandleArgs } from '@/lib/chartLayers/coreCandles';
import type { ChartFrame } from '@/lib/chartLayers/types';
import { absOfTime, xOfAbs } from './paint';
import { alphaIdx, xrayStyleFor, type XrayStyle } from './style';
import { fmtNum, fmtUsd, fmtVol, type OfLocale } from './format';
import type { DetailRow } from './detail';
export type MarkKind = 'iceberg' | 'absorption' | 'sweep' | 'wall';
export interface OfMark {
    readonly kind: MarkKind;
    readonly t: number;
    readonly endT: number | null;
    readonly price: number;
    readonly price2: number | null;
    readonly side: 'buy' | 'sell';
    readonly qty: number;
    readonly usd: number;
    readonly basis: 'book' | 'tape';
    readonly outcome: 'standing' | 'filled' | 'pulled' | null;
    readonly n: number | null;
    readonly shown: number | null;
}
export interface MarksOn {
    iceberg: boolean;
    walls: boolean;
    sweeps: boolean;
}
export interface MarkTexts {
    iceberg: string;
    absorption: string;
    sweep: string;
    wallStanding: string;
    wallFilled: string;
    wallPulled: string;
    shown: string;
    levels: string;
    fromBook: string;
    fromTape: string;
}
export const MARKS_MAX = 600;
export const MARKS_VISIBLE_MAX: Readonly<Record<MarkKind, number>> = Object.freeze({ iceberg: 24, absorption: 24, sweep: 24, wall: 18 });
export const MARK_HIT_PX = 9;
export const MARK_HIT_MAX = 2;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const wallKey = (t: number, price: number, side: string): string => `${t}|${price}|${side}`;
export function buildMarks(events: ReadonlyArray<OfEvent>): OfMark[] {
    const out: OfMark[] = [];
    const walls = new Map<string, number>();
    const standing = new Map<string, number>();
    for (const e of events) {
        if (e.side !== 'buy' && e.side !== 'sell')
            continue;
        if (e.kind === 'iceberg' || e.kind === 'absorption') {
            out.push({
                kind: e.kind, t: e.t, endT: e.endT ?? e.t, price: e.price, price2: null, side: e.side, qty: e.qty, usd: e.usd, basis: e.basis,
                outcome: null, n: num(e.meta?.refills), shown: num(e.kind === 'iceberg' ? e.meta?.maxVisibleQty : e.meta?.visibleQty),
            });
        }
        else if (e.kind === 'sweep') {
            out.push({
                kind: 'sweep', t: e.t, endT: e.endT ?? e.t, price: e.price, price2: e.price2 ?? null, side: e.side, qty: e.qty, usd: e.usd, basis: e.basis,
                outcome: null, n: num(e.meta?.levels), shown: null,
            });
        }
        else if (e.kind === 'wall_add') {
            walls.set(wallKey(e.t, e.price, e.side), out.length);
            standing.set(`${e.price}|${e.side}`, out.length);
            out.push({ kind: 'wall', t: e.t, endT: null, price: e.price, price2: null, side: e.side, qty: e.qty, usd: e.usd, basis: e.basis, outcome: 'standing', n: null, shown: null });
        }
        else if (e.kind === 'wall_pull') {
            const t0 = num(e.meta?.addedT) ?? e.t;
            const done: OfMark = {
                kind: 'wall', t: t0, endT: e.t, price: e.price, price2: null, side: e.side, qty: e.qty, usd: e.usd, basis: e.basis,
                outcome: e.meta?.reason === 'filled' ? 'filled' : 'pulled', n: null, shown: null,
            };
            const place = `${e.price}|${e.side}`;
            const last = standing.get(place);
            const at = walls.get(wallKey(t0, e.price, e.side)) ?? (last !== undefined && out[last].outcome === 'standing' && out[last].t <= e.t ? last : undefined);
            if (at !== undefined) {
                out[at] = { ...done, t: Math.min(done.t, out[at].t) };
                if (last === at)
                    standing.delete(place);
            }
            else
                out.push(done);
        }
    }
    if (out.length > MARKS_MAX) {
        out.sort((a, b) => b.usd - a.usd);
        out.length = MARKS_MAX;
    }
    return out.sort((a, b) => b.usd - a.usd);
}
export interface MarkHit {
    readonly mark: OfMark;
    readonly x0: number;
    readonly x1: number;
    readonly y0: number;
    readonly y1: number;
}
export interface MarksState {
    marks: ReadonlyArray<OfMark>;
    rev: number;
    from: number;
    to: number;
    hits: MarkHit[];
    n: number;
    rows: {
        key: string;
        locale: string;
        list: ReadonlyArray<DetailRow>;
    };
}
export function createMarksState(): MarksState {
    return { marks: [], rev: -1, from: 0, to: 0, hits: [], n: 0, rows: { key: '', locale: '', list: NO_ROWS } };
}
const NO_ROWS: ReadonlyArray<DetailRow> = Object.freeze([]);
function xOfTime(f: ChartFrame, t: number): number {
    const abs = absOfTime(f.candles, t, f.tfMs);
    if (abs < 0)
        return NaN;
    const frac = Math.min(1, Math.max(0, (t - f.candles[abs].time) / Math.max(1, f.tfMs)));
    return xOfAbs(f, abs) - f.spacing / 2 + frac * f.spacing;
}
function note(st: MarksState, mark: OfMark, x0: number, y0: number, x1: number, y1: number): void {
    st.hits[st.n++] = { mark, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) };
}
function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
}
export function paintMarks(a: CoreCandleArgs, st: MarksState, on: MarksOn): void {
    st.n = 0;
    const f = a.frame;
    if (st.marks.length === 0 || f.N <= 0)
        return;
    const ctx = a.ctx;
    const style: XrayStyle = xrayStyleFor(a.palette, a.bull, a.bear);
    const amber = style.light ? lightColors.amber : colors.amber;
    const mainH = f.layout.mainH;
    const xRight = f.layout.rightStrip && f.layout.rightStrip.w > 0 ? f.layout.rightStrip.x : f.layout.chartW;
    const tLo = f.candles[f.S]?.time ?? Infinity;
    const lastVis = f.candles[Math.min(f.candles.length - 1, f.S + f.N - 1)];
    const tHi = lastVis ? lastVis.time + f.tfMs : -Infinity;
    const xLive = Math.min(xRight, xOfAbs(f, f.S + f.N - 1) + f.spacing / 2);
    const left: Record<MarkKind, number> = { ...MARKS_VISIBLE_MAX };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < st.marks.length; i++) {
        const m = st.marks[i];
        if (m.kind === 'wall' ? !on.walls : m.kind === 'sweep' ? !on.sweeps : !on.iceberg)
            continue;
        if (left[m.kind] <= 0)
            continue;
        const end = m.endT ?? tHi;
        if (m.t >= tHi || end < tLo)
            continue;
        const y = a.pToY(m.price);
        if (m.kind === 'wall') {
            if (!(y >= 0 && y <= mainH))
                continue;
            const xs = m.t < tLo ? 0 : xOfTime(f, m.t);
            const xe = m.outcome === 'standing' ? xLive : m.endT !== null && m.endT < tHi ? xOfTime(f, m.endT) : xLive;
            if (!Number.isFinite(xs) || !Number.isFinite(xe))
                continue;
            const x1 = Math.min(xRight, Math.max(xe, xs + 2));
            ctx.globalAlpha = m.outcome === 'standing' ? 0.85 : 0.5;
            ctx.strokeStyle = amber;
            ctx.lineWidth = m.outcome === 'standing' ? 2 : 1.4;
            ctx.beginPath();
            ctx.moveTo(xs, y);
            ctx.lineTo(x1, y);
            ctx.stroke();
            if (m.outcome === 'pulled') {
                ctx.beginPath();
                ctx.moveTo(x1 - 3, y - 3);
                ctx.lineTo(x1 + 3, y + 3);
                ctx.moveTo(x1 + 3, y - 3);
                ctx.lineTo(x1 - 3, y + 3);
                ctx.stroke();
            }
            else if (m.outcome === 'filled') {
                ctx.fillStyle = amber;
                ctx.beginPath();
                ctx.arc(x1, y, 3, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
            note(st, m, xs, y, x1, y);
            left.wall--;
            continue;
        }
        const x = xOfTime(f, m.t);
        if (!Number.isFinite(x) || x < 0 || x > xRight)
            continue;
        const A = m.side === 'buy' ? style.bullA : style.bearA;
        if (m.kind === 'sweep') {
            const y2 = m.price2 === null ? y : a.pToY(m.price2);
            if (Math.max(y, y2) < 0 || Math.min(y, y2) > mainH)
                continue;
            const yHigh = m.price2 !== null && m.price2 < m.price ? y : y2;
            const yLow = yHigh === y ? y2 : y;
            const tip = m.side === 'buy' ? yHigh : yLow;
            const tail = m.side === 'buy' ? yLow : yHigh;
            const dir = tip <= tail ? -1 : 1;
            ctx.strokeStyle = A[alphaIdx(0.95)];
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, tail);
            ctx.lineTo(x, tip);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x - 3.5, tip - dir * 4.5);
            ctx.lineTo(x, tip);
            ctx.lineTo(x + 3.5, tip - dir * 4.5);
            ctx.stroke();
            note(st, m, x, tail, x, tip);
            left.sweep--;
            continue;
        }
        if (!(y >= 0 && y <= mainH))
            continue;
        const r = 5.5;
        diamond(ctx, x, y, r + 1.5);
        ctx.fillStyle = style.bgA[alphaIdx(0.7)];
        ctx.fill();
        diamond(ctx, x, y, r);
        if (m.kind === 'absorption') {
            ctx.fillStyle = A[alphaIdx(0.35)];
            ctx.fill();
        }
        ctx.strokeStyle = A[alphaIdx(1)];
        ctx.lineWidth = 1.6;
        ctx.stroke();
        if (m.kind === 'iceberg') {
            ctx.fillStyle = A[alphaIdx(1)];
            ctx.beginPath();
            ctx.arc(x, y, 1.6, 0, Math.PI * 2);
            ctx.fill();
        }
        note(st, m, x, y, x, y);
        left[m.kind]--;
    }
}
export function marksNear(st: MarksState, px: number, py: number): OfMark[] {
    const found: Array<{
        d: number;
        mark: OfMark;
    }> = [];
    for (let i = 0; i < st.n; i++) {
        const h = st.hits[i];
        const dx = px < h.x0 ? h.x0 - px : px > h.x1 ? px - h.x1 : 0;
        const dy = py < h.y0 ? h.y0 - py : py > h.y1 ? py - h.y1 : 0;
        const d = Math.hypot(dx, dy);
        if (d <= MARK_HIT_PX)
            found.push({ d, mark: h.mark });
    }
    found.sort((p, q) => p.d - q.d || q.mark.usd - p.mark.usd);
    return found.slice(0, MARK_HIT_MAX).map((x) => x.mark);
}
export function markRowsAt(st: MarksState, px: number, py: number, T: MarkTexts, unit: string, locale: OfLocale): ReadonlyArray<DetailRow> {
    const near = marksNear(st, px, py);
    if (near.length === 0)
        return NO_ROWS;
    const key = near.map((m) => `${m.kind}${m.t}${m.price}${m.side}${m.outcome}${m.qty}`).join('|');
    if (st.rows.key === key && st.rows.locale === locale)
        return st.rows.list;
    const u = unit ? ` ${unit}` : '';
    const rows: DetailRow[] = [];
    let tape = false;
    let book = false;
    for (const m of near) {
        const tone: 1 | -1 = m.side === 'buy' ? 1 : -1;
        if (m.kind === 'wall') {
            const label = m.outcome === 'filled' ? T.wallFilled : m.outcome === 'pulled' ? T.wallPulled : T.wallStanding;
            rows.push({ label, value: fmtUsd(m.usd, locale), tone });
        }
        else if (m.kind === 'sweep') {
            rows.push({ label: T.sweep, value: fmtUsd(m.usd, locale), tone });
            if (m.n !== null)
                rows.push({ label: T.levels, value: fmtNum(m.n, 0, locale), tone: 0 });
        }
        else {
            rows.push({ label: m.kind === 'iceberg' ? T.iceberg : T.absorption, value: fmtVol(m.qty, locale) + u, tone });
            if (m.shown !== null)
                rows.push({ label: T.shown, value: fmtVol(m.shown, locale) + u, tone: 0 });
        }
        if (m.basis === 'tape')
            tape = true;
        else
            book = true;
    }
    if (tape && !book)
        rows.push({ label: T.fromTape, value: '', tone: 0 });
    else if (book && !tape)
        rows.push({ label: T.fromBook, value: '', tone: 0 });
    st.rows = { key, locale, list: rows };
    return rows;
}
