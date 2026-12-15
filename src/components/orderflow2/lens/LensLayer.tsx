'use client';
import { useTier } from '@/hooks/useTier';
import { of2ChartAllows, of2ChartSpecFor, of2MountsFor, useCgPairsOn } from '@/lib/orderflow2/cgTape';
import { useEffect, useMemo, useRef } from 'react';
import { useLocale } from 'next-intl';
import { useChartStore } from '@/stores/chartStore';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { useChartLayer } from '@/lib/chartLayers/useChartLayer';
import { getLastLayerCtx, invalidateChartLayers } from '@/lib/chartLayers/registry';
import { layerZ } from '@/lib/chartLayers/zIndex';
import type { ChartLayer } from '@/lib/chartLayers/types';
import { registerActionRunner } from '@/lib/hotkeys/runners';
import { selectChartLabelZone } from '@/lib/chartTimezone';
import { ofLocaleOf, priceDigits } from '@/lib/orderflow2/render/format';
import { activeXrayBear, activeXrayBull, getActiveXrayState, lensHoldShowing, lensWanted, setLensArmed, setLensHold, } from '@/lib/orderflow2/render/shared';
import { createHoldState, createLensPaint, holdTimerFired, holdTouches, HOLD_MS, paintLens, type LensInputs } from '@/lib/orderflow2/render/lens';
import { releaseOf2LensOwner, setOf2LensOwner } from '@/lib/orderflow2/render/lensOwner';
export function toggleOf2Lens(): boolean {
    const s = useOrderFlow2Store.getState();
    s.patchSettings({ lens: s.settings.lens !== true });
    return true;
}
const OVER_CANVAS = 'canvas[data-chart-layer-slot="over"]';
export function LensLayer() {
    const symbolRaw = String(useChartStore((s) => s.symbol) ?? '');
    const key = symbolRaw.toUpperCase();
    const cgOn = useCgPairsOn();
    const spec = of2ChartSpecFor(key, cgOn);
    const planAllows = of2ChartAllows(useTier().tier, key, cgOn);
    const active = useOrderFlow2Store((s) => of2MountsFor(s.on, key, cgOn) && s.active[key] === true) && planAllows;
    const lensOn = useOrderFlow2Store((s) => s.settings.lens === true);
    const locale = ofLocaleOf(useLocale());
    const labelZone = useChartStore(selectChartLabelZone);
    const owning = active && spec !== null;
    const lp = useMemo(() => createLensPaint(), []);
    const hold = useMemo(() => createHoldState(), []);
    const holdPt = useRef({ x: 0, y: 0 });
    const owningRef = useRef(owning);
    owningRef.current = owning;
    const inputs = useRef<LensInputs>({ locale, timeZone: labelZone, priceDigits: 2, bull: '', bear: '' });
    inputs.current.locale = locale;
    inputs.current.timeZone = labelZone;
    inputs.current.priceDigits = spec ? priceDigits(spec.bin, spec.tick) : 2;
    useEffect(() => {
        const armed = owning && lensOn;
        setLensArmed(armed);
        if (armed)
            setOf2LensOwner(symbolRaw);
        invalidateChartLayers();
        return () => {
            setLensArmed(false);
            if (armed)
                releaseOf2LensOwner(symbolRaw);
            invalidateChartLayers();
        };
    }, [owning, lensOn, symbolRaw]);
    useEffect(() => {
        if (!owning)
            return;
        return registerActionRunner('view.toggleMagnifier', toggleOf2Lens);
    }, [owning]);
    useEffect(() => {
        if (!owning || typeof window === 'undefined')
            return;
        let timer: ReturnType<typeof setTimeout> | null = null;
        let idA = -1;
        let rectL = 0;
        let rectT = 0;
        const clearTimer = () => { if (timer !== null) {
            clearTimeout(timer);
            timer = null;
        } };
        const hide = () => {
            if (!lensHoldShowing())
                return;
            setLensHold(false);
            invalidateChartLayers();
        };
        const place = () => {
            holdPt.current.x = hold.mx - rectL;
            holdPt.current.y = hold.my - rectT;
            setLensHold(true);
            invalidateChartLayers();
        };
        const overCanvasAt = (x: number, y: number): boolean => {
            const list = document.querySelectorAll<HTMLCanvasElement>(OVER_CANVAS);
            for (let i = 0; i < list.length; i++) {
                const r = list[i].getBoundingClientRect();
                if (r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
                    rectL = r.left;
                    rectT = r.top;
                    return true;
                }
            }
            return false;
        };
        const onTouch = (e: TouchEvent) => {
            const tl = e.touches;
            const now = performance.now();
            if (tl.length !== 2) {
                clearTimer();
                holdTouches(hold, now, tl.length, 0, 0, 0, 0);
                hide();
                return;
            }
            let a = tl[0];
            let b = tl[1];
            const wasIdle = hold.phase === 'idle';
            if (wasIdle)
                idA = a.identifier;
            else if (a.identifier !== idA) {
                const x = a;
                a = b;
                b = x;
            }
            const phase = holdTouches(hold, now, 2, a.clientX, a.clientY, b.clientX, b.clientY);
            if (wasIdle && phase === 'pending') {
                const lay = getLastLayerCtx()?.frame.layout;
                if (!overCanvasAt(hold.mx, hold.my) || !lay || hold.my - rectT > lay.mainH || hold.mx - rectL > lay.chartW) {
                    hold.phase = 'cancelled';
                    return;
                }
                clearTimer();
                timer = setTimeout(() => {
                    timer = null;
                    if (holdTimerFired(hold) === 'showing')
                        place();
                }, HOLD_MS);
                return;
            }
            if (phase === 'showing')
                place();
            else if (phase === 'cancelled') {
                clearTimer();
                hide();
            }
        };
        const opts: AddEventListenerOptions = { capture: true, passive: true };
        window.addEventListener('touchstart', onTouch, opts);
        window.addEventListener('touchmove', onTouch, opts);
        window.addEventListener('touchend', onTouch, opts);
        window.addEventListener('touchcancel', onTouch, opts);
        return () => {
            window.removeEventListener('touchstart', onTouch, opts);
            window.removeEventListener('touchmove', onTouch, opts);
            window.removeEventListener('touchend', onTouch, opts);
            window.removeEventListener('touchcancel', onTouch, opts);
            clearTimer();
            holdTouches(hold, 0, 0, 0, 0, 0, 0);
            hide();
        };
    }, [owning, hold]);
    const layer = useMemo<ChartLayer>(() => ({
        id: 'of2_lens',
        slot: 'over',
        z: layerZ('over', 'of2_lens'),
        clip: 'main',
        isActive: (lc) => {
            if (!owningRef.current)
                return false;
            const st = getActiveXrayState();
            return st !== null && st.model !== null && st.painted.ok && lensWanted(lc);
        },
        paint: (ctx, lc) => {
            const st = getActiveXrayState();
            if (!st)
                return;
            let cx: number;
            let cy: number;
            if (lensHoldShowing()) {
                cx = holdPt.current.x;
                cy = holdPt.current.y;
            }
            else {
                const c = lc.frame.cross;
                if (!c || c.pane !== 'main')
                    return;
                cx = c.cx;
                cy = c.cy;
            }
            const inp = inputs.current;
            inp.bull = activeXrayBull();
            inp.bear = activeXrayBear();
            paintLens(ctx, lc, st, lp, cx, cy, inp);
        },
    }), [lp]);
    useChartLayer(() => layer, [layer]);
    return null;
}
export default LensLayer;
