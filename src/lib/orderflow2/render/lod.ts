export type XrayLod = 'candles' | 'blocks' | 'bars' | 'numbers';
export const LOD_BLOCKS_MIN_SLOT = 14;
export const LOD_BARS_MIN_SLOT = 30;
export const LOD_NUMBERS_MIN_SLOT = 78;
export const MIN_ROW_PX = 9;
export const NUMBERS_MIN_ROW_PX = 10.5;
export const STACK_MIN_ROW_PX = 24;
export function xrayLod(spacing: number, rowPx: number, portrait = false): XrayLod {
    if (!(spacing >= LOD_BLOCKS_MIN_SLOT) || !(rowPx >= 2))
        return 'candles';
    if (spacing < LOD_BARS_MIN_SLOT || rowPx < 4)
        return 'blocks';
    if (spacing >= LOD_NUMBERS_MIN_SLOT && rowPx >= NUMBERS_MIN_ROW_PX)
        return 'numbers';
    if (portrait && rowPx >= STACK_MIN_ROW_PX)
        return 'numbers';
    return 'bars';
}
export function stackedNumbers(spacing: number): boolean {
    return spacing < LOD_NUMBERS_MIN_SLOT;
}
const NICE = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000, 100000];
export function binTimes(nativeBin: number, k: number): number {
    return Math.round(nativeBin * k * 1e8) / 1e8;
}
export function autoBinK(nativeBin: number, pxPerPrice: number, prevK = 0, minRowPx = MIN_ROW_PX): number {
    if (!(nativeBin > 0) || !(pxPerPrice > 0) || !Number.isFinite(pxPerPrice))
        return 1;
    if (prevK > 0) {
        const row = nativeBin * prevK * pxPerPrice;
        const idx = NICE.indexOf(prevK);
        const smaller = idx > 0 ? NICE[idx - 1] : 0;
        const smallerFits = smaller > 0 && nativeBin * smaller * pxPerPrice >= minRowPx * 1.15;
        if (row >= minRowPx * 0.85 && !smallerFits)
            return prevK;
    }
    for (const k of NICE)
        if (nativeBin * k * pxPerPrice >= minRowPx)
            return k;
    return NICE[NICE.length - 1];
}
export function userBin(nativeBin: number, chosen: number): number {
    if (!(chosen > 0) || !(nativeBin > 0))
        return nativeBin;
    const k = Math.max(1, Math.ceil(chosen / nativeBin - 1e-9));
    return binTimes(nativeBin, k);
}
