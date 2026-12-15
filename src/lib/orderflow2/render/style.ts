import type { ChartPalette } from '@/lib/chartTheme';
import { CHART_THEMES } from '@/lib/chartTheme';
import { colors, fonts, lightColors } from '@/lib/designTokens';
const STEPS = 50;
export interface XrayStyle {
    readonly palette: ChartPalette;
    readonly light: boolean;
    readonly bull: string;
    readonly bear: string;
    readonly violet: string;
    readonly text: string;
    readonly textSec: string;
    readonly textMuted: string;
    readonly inkOnAccent: string;
    readonly labelBg: string;
    readonly bullA: ReadonlyArray<string>;
    readonly bearA: ReadonlyArray<string>;
    readonly violetA: ReadonlyArray<string>;
    readonly textA: ReadonlyArray<string>;
    readonly bgA: ReadonlyArray<string>;
    readonly mono: string;
    readonly sans: string;
}
function rgbOfHex(hex: string): string | null {
    const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m)
        return null;
    const n = parseInt(m[1], 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
function steps(rgb: string): string[] {
    const out: string[] = new Array(STEPS + 1);
    for (let i = 0; i <= STEPS; i++)
        out[i] = `rgba(${rgb},${(i / STEPS).toFixed(2)})`;
    return out;
}
export function alphaIdx(a: number): number {
    return a <= 0 ? 0 : a >= 1 ? STEPS : Math.round(a * STEPS);
}
const cache: XrayStyle[] = [];
const CACHE_MAX = 4;
export function xrayStyleFor(palette: ChartPalette, bull: string, bear: string): XrayStyle {
    for (let i = 0; i < cache.length; i++) {
        const c = cache[i];
        if (c.palette === palette && c.bull === bull && c.bear === bear)
            return c;
    }
    const light = palette.bg === CHART_THEMES.light.bg;
    const violet = light ? lightColors.violet : colors.violet;
    const bullRgb = rgbOfHex(bull) ?? palette.bullRgb;
    const bearRgb = rgbOfHex(bear) ?? palette.bearRgb;
    const made: XrayStyle = {
        palette, light, bull, bear, violet,
        text: palette.text, textSec: palette.textSec, textMuted: palette.textMuted,
        inkOnAccent: palette.onAccentInk,
        labelBg: palette.overlayBg94,
        bullA: steps(bullRgb), bearA: steps(bearRgb),
        violetA: steps(rgbOfHex(violet) ?? '139,121,212'),
        textA: steps(rgbOfHex(palette.text) ?? '230,237,243'),
        bgA: steps(rgbOfHex(palette.bg) ?? '13,17,23'),
        mono: fonts.mono, sans: fonts.sans,
    };
    if (cache.length >= CACHE_MAX)
        cache.shift();
    cache.push(made);
    return made;
}
const fontCache = new Map<number, string>();
export function fontOf(family: string, sizePx: number, weight: 500 | 700): string {
    const half = Math.round(sizePx * 2);
    const key = half * 4 + (weight === 700 ? 1 : 0) + (family === fonts.mono ? 0 : 2);
    let f = fontCache.get(key);
    if (!f) {
        f = `${weight} ${half / 2}px ${family}`;
        fontCache.set(key, f);
    }
    return f;
}
