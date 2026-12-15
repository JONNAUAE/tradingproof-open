import { getSymbolMeta, categoryFor } from '@tp/types';
import { ticketPriceValue } from './tradingPanel';
import { autoQuotePrecisionFor } from './symbolFormat';
export interface PxPoint {
    x: number;
    y: number;
}
export const POSITION_HANDLE_X = 10;
export type PositionHit = {
    zone: 'point';
    pointIndex: number;
} | {
    zone: 'body';
};
export function getPositionHandlePoints(pts: PxPoint[], xEntry: number, xEnd: number): PxPoint[] {
    const out: PxPoint[] = [];
    if (pts[0])
        out.push({ x: xEntry, y: pts[0].y });
    if (pts[1])
        out.push({ x: xEnd, y: pts[1].y });
    if (pts[2])
        out.push({ x: xEnd, y: pts[2].y });
    if (pts[0])
        out.push({ x: xEnd, y: pts[0].y });
    return out;
}
export function hitTestPosition(pts: PxPoint[], xEntry: number, xEnd: number, px: number, py: number, hitPoint: number, hitBody: number): PositionHit | null {
    const handles = getPositionHandlePoints(pts, xEntry, xEnd);
    const order = [3, 0, 1, 2];
    for (const i of order) {
        const h = handles[i];
        if (h && Math.hypot(px - h.x, py - h.y) < hitPoint) {
            return { zone: 'point', pointIndex: i };
        }
    }
    const xa = Math.min(xEntry, xEnd), xb = Math.max(xEntry, xEnd);
    if (px >= xa - hitBody && px <= xb + hitBody) {
        for (const pt of pts) {
            if (Math.abs(py - pt.y) < hitBody)
                return { zone: 'body' };
        }
    }
    return null;
}
export function defaultPositionPrices(entry: number, isShort: boolean): {
    stop: number;
    target: number;
} {
    const stop = isShort ? entry * 1.01 : entry * 0.99;
    const target = entry + 2 * (entry - stop);
    return { stop, target };
}
export type RiskMode = 'pct' | 'fixed';
export interface PositionMetricsInput {
    entry: number;
    stop: number;
    target: number;
    accountSize: number;
    riskPct: number;
    riskMode?: RiskMode;
    riskFixed?: number;
}
export interface PositionMetrics {
    rr: number;
    riskUSD: number;
    posUnits: number;
    profitUSD: number;
    lossUSD: number;
}
export function computePositionMetrics(inp: PositionMetricsInput): PositionMetrics {
    const riskPerUnit = Math.abs(inp.entry - inp.stop);
    const rewardPerUnit = Math.abs(inp.target - inp.entry);
    const rr = riskPerUnit > 0 ? rewardPerUnit / riskPerUnit : 0;
    const riskUSD = inp.riskMode === 'fixed'
        ? Math.max(0, inp.riskFixed ?? 0)
        : Math.max(0, inp.accountSize * (inp.riskPct / 100));
    const posUnits = riskPerUnit > 0 ? riskUSD / riskPerUnit : 0;
    return {
        rr,
        riskUSD,
        posUnits,
        profitUSD: posUnits * rewardPerUnit,
        lossUSD: posUnits * riskPerUnit,
    };
}
export function formatPositionSize(units: number): string {
    if (!Number.isFinite(units) || units <= 0)
        return '0';
    if (units >= 100)
        return units.toFixed(0);
    if (units >= 1)
        return units.toFixed(2);
    return units.toFixed(4);
}
export type PositionStatsMode = 'always' | 'hover' | 'never';
export type PositionDistanceUnit = 'pct' | 'pips' | 'both';
export type PositionSizeUnit = 'units' | 'lots' | 'both';
export interface PositionLabelPrefs {
    statsMode?: PositionStatsMode;
    compactLabels?: boolean;
    distanceUnit?: PositionDistanceUnit;
    sizeUnit?: PositionSizeUnit;
}
export function positionStatsVisible(mode: PositionStatsMode | undefined, active: boolean): boolean {
    if (mode === 'never')
        return false;
    if (mode === 'hover')
        return active;
    return true;
}
const METAL_CONTRACT: Record<string, number> = { XAU: 100, XAG: 5000, XPT: 50, XPD: 100 };
export interface PositionUnitSupport {
    pipSize: number | null;
    lotSize: number | null;
    pipWord?: 'pts';
}
export function positionUnitSupport(symbol: string | null | undefined): PositionUnitSupport {
    const none = { pipSize: null, lotSize: null };
    if (!symbol)
        return none;
    const meta = getSymbolMeta(symbol);
    if (!meta || meta.assetClass === 'crypto')
        return none;
    const pipSize = Number.isFinite(meta.pipSize) && meta.pipSize > 0 ? meta.pipSize : null;
    const category = categoryFor(symbol);
    const base = (meta.display.split('/')[0] ?? '').toUpperCase();
    let lotSize: number | null = null;
    if (category === 'fx_major' || category === 'fx_minor' || category === 'fx_exotic')
        lotSize = 100000;
    else if (category === 'metal')
        lotSize = METAL_CONTRACT[base] ?? null;
    else if (category === 'energy')
        lotSize = 1000;
    return meta.assetClass === 'index' ? { pipSize, lotSize, pipWord: 'pts' } : { pipSize, lotSize };
}
export function positionPipsOptionKey(units: Pick<PositionUnitSupport, 'pipWord'>): 'chart.position.unitPips' | 'chart.position.unitPoints' {
    return units.pipWord === 'pts' ? 'chart.position.unitPoints' : 'chart.position.unitPips';
}
export function positionBoxContains(ys: number[], xEntry: number, xEnd: number, px: number, py: number): boolean {
    const fin = ys.filter(Number.isFinite);
    if (fin.length === 0 || !Number.isFinite(xEntry) || !Number.isFinite(xEnd))
        return false;
    const xa = Math.min(xEntry, xEnd), xb = Math.max(xEntry, xEnd);
    return px >= xa && px <= xb && py >= Math.min(...fin) && py <= Math.max(...fin);
}
export interface PositionLabelCtx {
    prefs?: PositionLabelPrefs;
    units?: PositionUnitSupport;
    fmtPrice: (v: number) => string;
    lotsWord?: string;
}
function fmtPips(p: number): string {
    return p >= 100 ? p.toFixed(0) : p.toFixed(1);
}
function fmtLots(lots: number): string {
    if (!Number.isFinite(lots) || lots <= 0)
        return '0';
    if (lots >= 100)
        return lots.toFixed(0);
    if (lots >= 0.01)
        return lots.toFixed(2);
    return lots.toFixed(4);
}
export function positionLineLabel(kind: 'entry' | 'target' | 'stop', price: number, entry: number, isShort: boolean, c: PositionLabelCtx): string {
    const compact = !!c.prefs?.compactLabels;
    const priceTxt = c.fmtPrice(price);
    if (kind === 'entry')
        return compact ? priceTxt : `Entry ${priceTxt}`;
    const sign = isShort ? -1 : 1;
    const pctMove = ((price - entry) / entry) * 100;
    const pctTxt = kind === 'target'
        ? `+${(pctMove * sign).toFixed(2)}%`
        : `-${Math.abs(-pctMove * sign).toFixed(2)}%`;
    const unit = c.prefs?.distanceUnit ?? 'pct';
    const pip = c.units?.pipSize ?? null;
    const parts: string[] = [];
    if (unit !== 'pips' || pip == null)
        parts.push(pctTxt);
    if (unit !== 'pct' && pip != null) {
        const pips = fmtPips(Math.abs(price - entry) / pip);
        const pipsTxt = `${kind === 'target' ? '+' : '-'}${pips}`;
        parts.push(compact ? pipsTxt : `${pipsTxt} ${c.units?.pipWord ?? 'pips'}`);
    }
    const head = compact ? priceTxt : `${kind === 'target' ? 'TP' : 'SL'} ${priceTxt}`;
    return [head, ...parts].join('  ');
}
export function positionCenterLines(m: PositionMetrics, c: PositionLabelCtx): string[] {
    const compact = !!c.prefs?.compactLabels;
    const rr = m.rr.toFixed(2);
    const out: string[] = [compact ? rr : `R:R = ${rr}`];
    if (m.riskUSD > 0) {
        const unit = c.prefs?.sizeUnit ?? 'units';
        const lot = c.units?.lotSize ?? null;
        const size: string[] = [];
        if (unit !== 'lots' || lot == null)
            size.push(compact ? formatPositionSize(m.posUnits) : `Qty ${formatPositionSize(m.posUnits)}`);
        if (unit !== 'units' && lot != null) {
            const lots = fmtLots(m.posUnits / lot);
            size.push(compact ? lots : `${lots} ${c.lotsWord ?? 'lots'}`);
        }
        out.push(size.join(' · '));
        out.push(`+$${m.profitUSD.toFixed(0)} / -$${m.lossUSD.toFixed(0)}`);
    }
    return compact ? [out.join(' · ')] : out;
}
export function positionRRText(rr: number, compact: boolean | undefined): string {
    return compact ? rr.toFixed(2) : `R:R = ${rr.toFixed(2)}`;
}
export function positionBadgeRect(cx: number, cy: number, w: number, h: number, box: {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
}, areaW: number, mainH: number, pad = 4): {
    x: number;
    y: number;
    w: number;
    h: number;
} {
    let x = cx - w / 2;
    let y = cy - h / 2;
    const vals = [cx, cy, w, h, box.x0, box.x1, box.y0, box.y1, areaW, mainH];
    if (!vals.every(Number.isFinite))
        return { x, y, w, h };
    const bx0 = Math.min(box.x0, box.x1), bx1 = Math.max(box.x0, box.x1);
    const by0 = Math.min(box.y0, box.y1), by1 = Math.max(box.y0, box.y1);
    const boxVisible = bx1 >= 0 && bx0 <= areaW && by1 >= 0 && by0 <= mainH;
    if (boxVisible) {
        x = clampInside(x, w, areaW, pad);
        y = clampInside(y, h, mainH, pad);
    }
    return { x, y, w, h };
}
function clampInside(start: number, size: number, extent: number, pad: number): number {
    const max = extent - pad - size;
    if (max < pad)
        return pad;
    return Math.min(max, Math.max(pad, start));
}
export function positionPricePrecision(drawingSymbol: string | undefined | null, chartSymbol?: string | null): number | null {
    return autoQuotePrecisionFor(drawingSymbol || chartSymbol || '');
}
export function positionPriceText(price: number, autoPrecision: number | null): string {
    return ticketPriceValue(price, autoPrecision) || String(price);
}
export type PositionPriceEdit = {
    kind: 'none';
} | {
    kind: 'commit';
    value: number;
} | {
    kind: 'revert';
};
export function positionPriceEdit(txt: string, edited: boolean, saved: number): PositionPriceEdit {
    if (!edited)
        return { kind: 'none' };
    const v = parseFloat(txt);
    if (!Number.isFinite(v) || v <= 0)
        return { kind: 'revert' };
    return v === saved ? { kind: 'none' } : { kind: 'commit', value: v };
}
function hexToRgbaLocal(hex: string, alpha: number): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}
export function boostRgbaAlpha(rgba: string, mult: number, cap = 0.45): string {
    const m = rgba.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/);
    if (!m)
        return rgba;
    const a = Math.round(Math.min(cap, parseFloat(m[4]) * mult) * 1000) / 1000;
    return `rgba(${m[1]},${m[2]},${m[3]},${a})`;
}
export function positionZoneFill(customHex: string | undefined, paletteRgba: string, boosted: boolean): string {
    if (typeof customHex === 'string' && customHex)
        return hexToRgbaLocal(customHex, boosted ? 0.34 : 0.18);
    return boosted ? boostRgbaAlpha(paletteRgba, 1.9, 0.45) : paletteRgba;
}
export function positionZoneStroke(customHex: string | undefined, paletteRgba: string): string {
    return typeof customHex === 'string' && customHex ? hexToRgbaLocal(customHex, 0.55) : paletteRgba;
}
