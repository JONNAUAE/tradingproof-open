import { LOG_PRICE_FLOOR } from '../../lib/logPriceScale';
let ALERT_LOG = false;
let ALERT_INVERT = false;
export function setAlertScaleMode(log: boolean, invert: boolean) {
    ALERT_LOG = log;
    ALERT_INVERT = invert;
}
export function priceToPy(price: number, minPrice: number, maxPrice: number, mainH: number): number {
    let y: number;
    if (ALERT_LOG && minPrice > 0) {
        const lMin = Math.log10(Math.max(minPrice, LOG_PRICE_FLOOR));
        const lMax = Math.log10(Math.max(maxPrice, LOG_PRICE_FLOOR));
        const lRange = lMax - lMin;
        if (lRange <= 0)
            return mainH / 2;
        y = mainH - ((Math.log10(Math.max(price, LOG_PRICE_FLOOR)) - lMin) / lRange) * mainH;
    }
    else {
        const priceRange = maxPrice - minPrice;
        const frac = (price - minPrice) / priceRange;
        y = mainH * (1 - frac);
    }
    return ALERT_INVERT ? mainH - y : y;
}
export function pyToPrice(py: number, minPrice: number, maxPrice: number, mainH: number): number {
    const pyEff = ALERT_INVERT ? mainH - py : py;
    if (ALERT_LOG && minPrice > 0) {
        const lMin = Math.log10(Math.max(minPrice, LOG_PRICE_FLOOR));
        const lMax = Math.log10(Math.max(maxPrice, LOG_PRICE_FLOOR));
        return Math.pow(10, lMax - (pyEff / mainH) * (lMax - lMin));
    }
    const priceRange = maxPrice - minPrice;
    const frac = (mainH - pyEff) / mainH;
    return minPrice + frac * priceRange;
}
