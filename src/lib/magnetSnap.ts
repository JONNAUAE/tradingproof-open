export type MagnetMode = 'off' | 'weak' | 'strong';
export interface SnapCandle {
    open: number;
    high: number;
    low: number;
    close: number;
}
export function magnetSnapPrice(price: number, candle: SnapCandle | undefined, mode: MagnetMode, weakThreshold: number, extra?: ReadonlyArray<number>): number {
    if (mode === 'off' || !candle)
        return price;
    let best = price;
    let bestDist = mode === 'strong' ? Infinity : weakThreshold;
    for (const lvl of [candle.open, candle.high, candle.low, candle.close]) {
        const d = Math.abs(lvl - price);
        if (d < bestDist) {
            bestDist = d;
            best = lvl;
        }
    }
    if (extra) {
        for (const lvl of extra) {
            if (!Number.isFinite(lvl))
                continue;
            const d = Math.abs(lvl - price);
            if (d < bestDist) {
                bestDist = d;
                best = lvl;
            }
        }
    }
    return best;
}
export interface MagnetExtraQuery {
    symbol: string;
    timeframe: string;
    time: number;
}
export type MagnetExtraProvider = (q: MagnetExtraQuery) => ReadonlyArray<number> | undefined;
let extraProvider: MagnetExtraProvider | null = null;
export function setMagnetExtraProvider(p: MagnetExtraProvider | null): void { extraProvider = p; }
export function clearMagnetExtraProvider(p: MagnetExtraProvider): void {
    if (extraProvider === p)
        extraProvider = null;
}
let providerFailWarned = false;
export function magnetExtraTargets(q: MagnetExtraQuery): ReadonlyArray<number> | undefined {
    if (!extraProvider)
        return undefined;
    try {
        return extraProvider(q);
    }
    catch (err) {
        if (!providerFailWarned) {
            providerFailWarned = true;
            console.warn('[TradingProof] imán del order flow 2: el proveedor falló; el imán sigue con el OHLC de siempre', err);
        }
        return undefined;
    }
}
export function crosshairColumn(cx: number, spacing: number, subFrac: number, slots: number): number | null {
    if (!Number.isFinite(cx) || !(spacing > 0) || !Number.isFinite(subFrac) || !(slots > 0))
        return null;
    return Math.min(slots - 1, Math.max(0, Math.floor(cx / spacing + subFrac)));
}
export function magnetCrosshairPrice(price: number, mode: MagnetMode, threshold: number, extra: ReadonlyArray<number> | undefined): number | null {
    if (mode === 'off' || !extra || extra.length === 0 || !Number.isFinite(price) || !(threshold > 0))
        return null;
    let best: number | null = null;
    let bestDist = threshold;
    for (const lvl of extra) {
        if (!Number.isFinite(lvl))
            continue;
        const d = Math.abs(lvl - price);
        if (d < bestDist) {
            bestDist = d;
            best = lvl;
        }
    }
    return best;
}
