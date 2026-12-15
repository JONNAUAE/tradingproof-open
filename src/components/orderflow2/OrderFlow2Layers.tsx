'use client';
import { useEffect, useRef, useState } from 'react';
import { useChartStore } from '@/stores/chartStore';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { XrayLayer } from './xray/XrayLayer';
import { LensLayer } from './lens/LensLayer';
import { GammaLayer } from './gamma/GammaLayer';
import { OrderFlow2SettingsPanel, OF2_SETTINGS_EVENT } from './settings/OrderFlow2Settings';
import { useTier } from '@/hooks/useTier';
import { cgPairsOnNow, of2ChartAllows, of2ChartSpecFor } from '@/lib/orderflow2/cgTape';
function typingTarget(t: EventTarget | null): boolean {
    const el = t as HTMLElement | null;
    if (!el || typeof el.closest !== 'function')
        return false;
    if (el.isContentEditable)
        return true;
    return el.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]') !== null;
}
export function toggleOrderFlow2ForChart(plan?: {
    allows: (symbol: string) => boolean;
    locked: () => void;
}): boolean {
    const symbol = String(useChartStore.getState().symbol ?? '').toUpperCase();
    if (!of2ChartSpecFor(symbol, cgPairsOnNow()))
        return false;
    if (plan && !plan.allows(symbol)) {
        plan.locked();
        return true;
    }
    const s = useOrderFlow2Store.getState();
    s.setActive(symbol, s.active[symbol] !== true);
    return true;
}
export function OrderFlow2Layers() {
    const [sheet, setSheet] = useState(false);
    const { tier, openUpgrade } = useTier();
    const planRef = useRef({ tier, openUpgrade });
    planRef.current = { tier, openUpgrade };
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyO' || e.repeat)
                return;
            if (typingTarget(e.target))
                return;
            e.preventDefault();
            const p = planRef.current;
            if (!toggleOrderFlow2ForChart({ allows: (s) => of2ChartAllows(p.tier, s, cgPairsOnNow()), locked: () => p.openUpgrade('orderflow_pairs') }))
                setSheet(true);
        };
        const onOpen = () => setSheet(true);
        window.addEventListener('keydown', onKey);
        window.addEventListener(OF2_SETTINGS_EVENT, onOpen);
        return () => {
            window.removeEventListener('keydown', onKey);
            window.removeEventListener(OF2_SETTINGS_EVENT, onOpen);
        };
    }, []);
    return (<>
      <XrayLayer />
      <LensLayer />
      <GammaLayer />
      {sheet && <OrderFlow2SettingsPanel mode="sheet" anchor={null} onClose={() => setSheet(false)}/>}
    </>);
}
export default OrderFlow2Layers;
