import { ofCgSpecFor, ofSpecFor, type OfCandle, type OfLevel, type OfSymbolSpec } from '@tp/types';
import { useCgPairsPreviewStore } from '@/lib/cgPairsPreview';
import { of2PlanAllowsSymbol } from './plan';
export function isOfTapeOnlySymbol(symbol: unknown): boolean {
    return typeof symbol === 'string' && ofCgSpecFor(symbol) !== null;
}
export function of2ChartSpecFor(symbol: string, cgOn: boolean): OfSymbolSpec | null {
    return ofSpecFor(symbol) ?? (cgOn ? ofCgSpecFor(symbol) : null);
}
export function of2ChartAllows(tier: unknown, symbol: string, cgOn: boolean): boolean {
    if (isOfTapeOnlySymbol(symbol))
        return cgOn;
    return of2PlanAllowsSymbol(tier, symbol);
}
export function of2MountsFor(of2On: boolean, symbol: string, cgOn: boolean): boolean {
    return of2On || (cgOn && isOfTapeOnlySymbol(symbol));
}
export function cgPairsOnNow(): boolean { return useCgPairsPreviewStore.getState().on === true; }
export function phoenixBookOnNow(): boolean { const s = useCgPairsPreviewStore.getState(); return s.on === true && s.phoenixBook === true; }
export function usePhoenixBookOn(): boolean { return useCgPairsPreviewStore((s) => s.on === true && s.phoenixBook === true); }
export function of2HasBook(symbol: string, phoenixOn: boolean): boolean {
    return isOfTapeOnlySymbol(symbol) ? phoenixOn : true;
}
export function of2HeatSpecFor(symbol: string, phoenixOn: boolean): OfSymbolSpec | null {
    return ofSpecFor(symbol) ?? (phoenixOn ? ofCgSpecFor(symbol) : null);
}
export function useCgPairsOn(): boolean { return useCgPairsPreviewStore((s) => s.on === true); }
const r8 = (x: number) => Math.round(x * 1e8) / 1e8;
export function mergeTapeCandles(minutes: ReadonlyArray<OfCandle>, tfMs: number): OfCandle[] {
    if (!(tfMs > 60000))
        return minutes.slice();
    const out: OfCandle[] = [];
    let cur: {
        c: OfCandle;
        lv: Map<number, OfLevel>;
    } | null = null;
    const seal = () => {
        if (!cur)
            return;
        const levels = [...cur.lv.values()].sort((a, b) => a.p - b.p);
        let poc = levels.length ? levels[0].p : cur.c.poc;
        let best = -1;
        for (const l of levels) {
            const v = l.buy + l.sell;
            if (v > best) {
                best = v;
                poc = l.p;
            }
        }
        out.push({ ...cur.c, levels, poc, delta: r8(cur.c.buy - cur.c.sell) });
        cur = null;
    };
    for (const m of minutes) {
        const t = Math.floor(m.t / tfMs) * tfMs;
        if (cur && cur.c.t !== t)
            seal();
        if (!cur) {
            cur = { c: { ...m, t, tfMs, levels: [], buy: 0, sell: 0, delta: 0, trades: 0, live: false, h: m.h, l: m.l }, lv: new Map() };
        }
        else {
            if (Number.isFinite(m.h) && !(m.h <= cur.c.h))
                cur.c.h = m.h;
            if (Number.isFinite(m.l) && !(m.l >= cur.c.l))
                cur.c.l = m.l;
            if (Number.isFinite(m.c))
                cur.c.c = m.c;
            if (!Number.isFinite(cur.c.o) && Number.isFinite(m.o))
                cur.c.o = m.o;
        }
        cur.c.buy = r8(cur.c.buy + m.buy);
        cur.c.sell = r8(cur.c.sell + m.sell);
        cur.c.trades += m.trades;
        if (m.live)
            cur.c.live = true;
        if (m.partial)
            cur.c.partial = true;
        for (const l of m.levels) {
            const k = cur.lv.get(l.p);
            if (k) {
                k.buy = r8(k.buy + l.buy);
                k.sell = r8(k.sell + l.sell);
            }
            else
                cur.lv.set(l.p, { p: l.p, buy: l.buy, sell: l.sell });
        }
    }
    seal();
    return out;
}
