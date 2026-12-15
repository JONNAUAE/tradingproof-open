'use client';
import { useLayoutEffect, type RefObject } from 'react';
import { TB_COMPACT_ATTR, TB_FLUID_ATTR, TB_HIDE_ATTR, TB_LEVEL_ATTR, TB_MORE_ATTR, TB_NOFLUID_ATTR, TB_SENTINEL_ATTR, TB_TIGHT_ATTR, barWraps, fitToolbarState, toolbarCompact, toolbarHideList, toolbarTight, type FitBox, type FitChild, type FitStyle, type ToolbarFitState, } from '@/lib/frame/toolbarFit';
import { frame0212Enabled } from '@/lib/frame/frame0212';
export function applyToolbarState(bar: HTMLElement, state: ToolbarFitState): void {
    bar.setAttribute(TB_HIDE_ATTR, toolbarHideList(state.level));
    if (toolbarTight(state.level))
        bar.setAttribute(TB_TIGHT_ATTR, '');
    else
        bar.removeAttribute(TB_TIGHT_ATTR);
    if (toolbarCompact(state.level))
        bar.setAttribute(TB_COMPACT_ATTR, '');
    else
        bar.removeAttribute(TB_COMPACT_ATTR);
    if (state.noFluid)
        bar.setAttribute(TB_NOFLUID_ATTR, '');
    else
        bar.removeAttribute(TB_NOFLUID_ATTR);
    bar.setAttribute(TB_LEVEL_ATTR, String(state.level));
}
export function fitToolbar(bar: HTMLElement, more = false): ToolbarFitState {
    const styleOf = (el: FitBox | FitChild): FitStyle => getComputedStyle(el as unknown as Element);
    const level = Number(bar.getAttribute(TB_LEVEL_ATTR) ?? '0');
    const hint: ToolbarFitState = { level: Number.isFinite(level) ? level : 0, noFluid: bar.hasAttribute(TB_NOFLUID_ATTR) };
    const wasMore = bar.hasAttribute(TB_MORE_ATTR);
    const fitWith = (moreOn: boolean, h: ToolbarFitState | undefined): ToolbarFitState => {
        if (moreOn)
            bar.setAttribute(TB_MORE_ATTR, '');
        else
            bar.removeAttribute(TB_MORE_ATTR);
        const s = fitToolbarState((l, noFluid) => {
            applyToolbarState(bar, { level: l, noFluid });
            return !barWraps(bar as unknown as FitBox, styleOf);
        }, h);
        applyToolbarState(bar, s);
        return s;
    };
    const state = fitWith(false, wasMore ? undefined : hint);
    if (more && barWraps(bar as unknown as FitBox, styleOf))
        return fitWith(true, wasMore ? hint : undefined);
    return state;
}
export function useToolbarFit(ref: RefObject<HTMLElement | null>, enabled: boolean): void {
    const more = frame0212Enabled();
    useLayoutEffect(() => {
        if (!enabled || typeof window === 'undefined')
            return;
        const bar = ref.current;
        if (!bar)
            return;
        let busy = false;
        const run = () => {
            if (busy)
                return;
            busy = true;
            try {
                fitToolbar(bar, more);
            }
            finally {
                busy = false;
            }
        };
        run();
        const sentinel = bar.querySelector(`[${TB_SENTINEL_ATTR}]`);
        const ro = typeof ResizeObserver !== 'undefined' && sentinel ? new ResizeObserver(run) : null;
        if (ro && sentinel)
            ro.observe(sentinel);
        const fluidHas = (n: Node | null): boolean => {
            for (let x: Node | null = n; x && x !== bar; x = x.parentNode) {
                if (x.nodeType === 1 && (x as Element).hasAttribute(TB_FLUID_ATTR))
                    return true;
            }
            return false;
        };
        const relevant = (r: MutationRecord): boolean => r.type === 'attributes' ? !fluidHas(r.target.parentNode) : !fluidHas(r.target);
        const mo = typeof MutationObserver !== 'undefined'
            ? new MutationObserver((records) => { if (records.some(relevant))
                run(); })
            : null;
        mo?.observe(bar, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style'] });
        const fonts = (document as Document & {
            fonts?: FontFaceSet;
        }).fonts;
        let alive = true;
        fonts?.ready?.then(() => { if (alive)
            run(); }).catch(() => { });
        fonts?.addEventListener?.('loadingdone', run);
        return () => {
            alive = false;
            ro?.disconnect();
            mo?.disconnect();
            fonts?.removeEventListener?.('loadingdone', run);
            bar.removeAttribute(TB_MORE_ATTR);
        };
    }, [ref, enabled, more]);
}
