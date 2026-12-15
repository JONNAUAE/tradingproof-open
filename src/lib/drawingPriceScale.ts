import { LOG_PRICE_FLOOR } from './logPriceScale';
export function priceToYScaled(price: number, minP: number, maxP: number, mainH: number, log: boolean, invert: boolean): number {
    let y: number;
    if (log && minP > 0) {
        const lMin = Math.log10(Math.max(minP, LOG_PRICE_FLOOR));
        const lMax = Math.log10(Math.max(maxP, LOG_PRICE_FLOOR));
        const lRange = lMax - lMin;
        if (lRange <= 0)
            return mainH / 2;
        y = mainH - ((Math.log10(Math.max(price, LOG_PRICE_FLOOR)) - lMin) / lRange) * mainH;
    }
    else {
        const range = maxP - minP;
        if (range <= 0)
            return mainH / 2;
        y = mainH * (1 - (price - minP) / range);
    }
    return invert ? mainH - y : y;
}
export function yToPriceScaled(py: number, minP: number, maxP: number, mainH: number, log: boolean, invert: boolean): number {
    const pyEff = invert ? mainH - py : py;
    if (log && minP > 0) {
        const lMin = Math.log10(Math.max(minP, LOG_PRICE_FLOOR));
        const lMax = Math.log10(Math.max(maxP, LOG_PRICE_FLOOR));
        return Math.pow(10, lMax - (pyEff / mainH) * (lMax - lMin));
    }
    const range = maxP - minP;
    return minP + (1 - pyEff / mainH) * range;
}
function logUsable(minP: number, maxP: number): boolean {
    return minP > 0 && Math.max(maxP, LOG_PRICE_FLOOR) > Math.max(minP, LOG_PRICE_FLOOR);
}
export function shiftPriceByPx(price: number, dpy: number, minP: number, maxP: number, mainH: number, log: boolean, invert: boolean): number {
    if (log && logUsable(minP, maxP) && price >= LOG_PRICE_FLOOR) {
        const y = priceToYScaled(price, minP, maxP, mainH, log, invert);
        const p = yToPriceScaled(y + dpy, minP, maxP, mainH, log, invert);
        if (Number.isFinite(p))
            return p;
    }
    const dPrice = -(dpy / mainH) * (maxP - minP);
    return invert ? price - dPrice : price + dPrice;
}
export function priceSpanAroundY(py: number, halfPx: number, minP: number, maxP: number, mainH: number, log: boolean, invert: boolean): number {
    if (log && logUsable(minP, maxP)) {
        const a = yToPriceScaled(py - halfPx, minP, maxP, mainH, log, invert);
        const b = yToPriceScaled(py + halfPx, minP, maxP, mainH, log, invert);
        const w = Math.abs(a - b) / 2;
        if (w > 0 && Number.isFinite(w))
            return w;
    }
    return (maxP - minP) * (halfPx / Math.max(1, mainH));
}
