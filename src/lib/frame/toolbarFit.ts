export const TOOLBAR_LABEL_TIERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] as const;
export type ToolbarLabelTier = (typeof TOOLBAR_LABEL_TIERS)[number];
export const TOOLBAR_LABEL_TIER_OF = {
    language: 'a',
    backtest: 'b',
    ai: 'c',
    alert: 'd',
    strategy: 'e',
    chartType: 'f',
    composites: 'g',
    compare: 'h',
    replay: 'h',
    signIn: 'h',
    indicators: 'i',
} as const satisfies Record<string, ToolbarLabelTier>;
export const TOOLBAR_FIT_TIGHT = TOOLBAR_LABEL_TIERS.length + 1;
export const TOOLBAR_FIT_COMPACT = TOOLBAR_FIT_TIGHT + 1;
export const TOOLBAR_FIT_MAX = TOOLBAR_FIT_COMPACT;
export const TOOLBAR_FIT_FLUID_MAX = TOOLBAR_FIT_COMPACT;
export interface ToolbarFitState {
    level: number;
    noFluid: boolean;
}
export const TB_HIDE_ATTR = 'data-tb-hide';
export const TB_TIGHT_ATTR = 'data-tb-tight';
export const TB_COMPACT_ATTR = 'data-tb-compact';
export const TB_NOFLUID_ATTR = 'data-tb-nofluid';
export const TB_LEVEL_ATTR = 'data-tb-level';
export const TB_FLUID_ATTR = 'data-tb-fluid';
export const TB_SENTINEL_ATTR = 'data-tb-sentinel';
export const TB_RIGHT_ATTR = 'data-tb-right';
export const TB_MORE_ATTR = 'data-tb-more';
const clampLevel = (level: number): number => Math.max(0, Math.min(TOOLBAR_FIT_MAX, Math.floor(Number.isFinite(level) ? level : 0)));
export function toolbarHideList(level: number): string {
    return TOOLBAR_LABEL_TIERS.slice(0, Math.min(clampLevel(level), TOOLBAR_LABEL_TIERS.length)).join(' ');
}
export function toolbarTight(level: number): boolean {
    return clampLevel(level) >= TOOLBAR_FIT_TIGHT;
}
export function toolbarCompact(level: number): boolean {
    return clampLevel(level) >= TOOLBAR_FIT_COMPACT;
}
export function toolbarLabelShown(tier: ToolbarLabelTier, level: number): boolean {
    return TOOLBAR_LABEL_TIERS.indexOf(tier) >= Math.min(clampLevel(level), TOOLBAR_LABEL_TIERS.length);
}
export function smallestFittingLevel(fits: (level: number) => boolean, hint?: number, max: number = TOOLBAR_FIT_MAX): number {
    const top = clampLevel(max);
    if (hint !== undefined) {
        const h = clampLevel(hint);
        if (h <= top && fits(h) && (h === 0 || !fits(h - 1)))
            return h;
    }
    if (!fits(top))
        return top;
    let lo = 0;
    let hi = top;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (fits(mid))
            hi = mid;
        else
            lo = mid + 1;
    }
    return lo;
}
export function fitToolbarState(fits: (level: number, noFluid: boolean) => boolean, hint?: ToolbarFitState): ToolbarFitState {
    if (hint) {
        const h = clampLevel(hint.level);
        const ok = (hint.noFluid || h <= TOOLBAR_FIT_FLUID_MAX) && fits(h, hint.noFluid) && (h === 0 || !fits(h - 1, hint.noFluid));
        if (ok && (!hint.noFluid || !fits(TOOLBAR_FIT_FLUID_MAX, false)))
            return { level: h, noFluid: hint.noFluid };
    }
    if (fits(TOOLBAR_FIT_FLUID_MAX, false)) {
        return { level: smallestFittingLevel((l) => fits(l, false), undefined, TOOLBAR_FIT_FLUID_MAX), noFluid: false };
    }
    return { level: smallestFittingLevel((l) => fits(l, true)), noFluid: true };
}
export interface FitBox {
    clientHeight: number;
    children: ArrayLike<FitChild>;
}
export interface FitChild {
    offsetHeight: number;
}
export interface FitStyle {
    display: string;
    position: string;
    paddingTop: string;
    paddingBottom: string;
}
export function barWraps(bar: FitBox, styleOf: (el: FitBox | FitChild) => FitStyle): boolean {
    const own = styleOf(bar);
    const inner = bar.clientHeight - (parseFloat(own.paddingTop) || 0) - (parseFloat(own.paddingBottom) || 0);
    if (!Number.isFinite(inner) || inner <= 0)
        return false;
    let tallest = 0;
    for (let i = 0; i < bar.children.length; i++) {
        const c = bar.children[i];
        const s = styleOf(c);
        if (s.display === 'none' || s.position === 'absolute' || s.position === 'fixed')
            continue;
        const h = c.offsetHeight;
        if (Number.isFinite(h) && h > tallest)
            tallest = h;
    }
    if (tallest <= 0)
        return false;
    return inner > tallest + 1;
}
