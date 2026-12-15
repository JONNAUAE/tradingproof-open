'use client';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocale, useTranslations } from 'next-intl';
import { sourceFor } from '@tp/types';
import { useChartStore, type Timeframe } from '@/stores/chartStore';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { useTouchMenuDismiss } from '@/hooks/useTouchMenuDismiss';
import { useTier } from '@/hooks/useTier';
import { TimeframePickerTrigger, TimeframePickerMenu } from '@/components/timeframes/TimeframePicker';
import { CandlestickChart } from 'lucide-react';
import { OF2_SETTINGS_EVENT } from '@/components/orderflow2/settings/OrderFlow2Settings';
import { ofLocaleOf } from '@/lib/orderflow2/render/format';
import { of2ChartAllows, of2ChartSpecFor, of2MountsFor, useCgPairsOn } from '@/lib/orderflow2/cgTape';
const MENU_W = 320;
export function PhoneTimeframePicker() {
    const t = useTranslations('common');
    const timeframe = useChartStore((s) => s.timeframe);
    const setTimeframe = useChartStore((s) => s.setTimeframe);
    const favorites = useChartStore((s) => s.tfFavorites);
    const toggleFav = useChartStore((s) => s.toggleTfFavorite);
    const symbol = useChartStore((s) => s.symbol);
    const [open, setOpen] = useState(false);
    const btnRef = useRef<HTMLButtonElement>(null);
    const [anchor, setAnchor] = useState<{
        top: number;
        left: number;
    } | null>(null);
    useLayoutEffect(() => {
        if (!open) {
            setAnchor(null);
            return;
        }
        const r = btnRef.current?.getBoundingClientRect();
        if (r)
            setAnchor({ top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - MENU_W - 8)) });
    }, [open]);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') {
            setOpen(false);
            btnRef.current?.focus();
        } };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);
    useTouchMenuDismiss({ active: open, triggerRef: btnRef, onDismiss: () => setOpen(false) });
    return (<div className="flex items-center shrink-0" data-ui="bar.tf" data-tf-picker-row>
      <TimeframePickerTrigger ref={btnRef} timeframe={timeframe} open={open} variant="mobile" onToggle={() => setOpen((o) => !o)}/>
      {open && anchor && (createPortal(<>
          <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => setOpen(false)} aria-hidden/>
          <TimeframePickerMenu timeframe={timeframe} source={sourceFor(symbol)} favorites={favorites} seconds={[]} secondsHint={t('chart.tf.secondsHint')} secondsUnserved={() => false} anchor={anchor} onSelect={(tf: Timeframe) => { if (tf !== timeframe)
            setTimeframe(tf); setOpen(false); }} onToggleFavorite={toggleFav} onClose={() => { setOpen(false); btnRef.current?.focus(); }}/>
        </>, document.body) as unknown as ReactNode)}
    </div>);
}
export function PhoneOrderFlowButton() {
    const t = useTranslations('orderflow2');
    const locale = ofLocaleOf(useLocale());
    const symbol = String(useChartStore((s) => s.symbol) ?? '').toUpperCase();
    const of2On = useOrderFlow2Store((s) => s.on);
    const cgOn = useCgPairsOn();
    const spec = of2ChartSpecFor(symbol, cgOn);
    const { tier, openUpgrade } = useTier();
    const allowed = of2ChartAllows(tier, symbol, cgOn);
    const active = useOrderFlow2Store((s) => s.active[symbol] === true) && allowed;
    if (!of2MountsFor(of2On, symbol, cgOn))
        return null;
    const name = spec ? spec.name[locale] : symbol;
    const label = spec && !allowed
        ? t('plan.pairLocked', { symbol: name })
        : spec ? (active ? t('button.turnOff', { symbol: name }) : t('button.turnOn', { symbol: name })) : t('button.unavailable', { symbol });
    return (<button type="button" data-ui="bar.of" aria-pressed={active} aria-label={label} title={label} onClick={() => {
            if (spec && !allowed)
                openUpgrade('orderflow_pairs');
            else if (spec)
                useOrderFlow2Store.getState().setActive(symbol, !active);
            else
                window.dispatchEvent(new Event(OF2_SETTINGS_EVENT));
        }} className={`shrink-0 flex items-center gap-1 px-1.5 py-1.5 rounded text-xs font-bold font-mono transition-colors ${active
            ? 'text-[var(--nx-accent-blue)] bg-[var(--nx-glass-bg-strong)] ring-1 ring-inset ring-[var(--nx-accent-blue)]'
            : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg)]'}`}>
      <CandlestickChart size={14} aria-hidden/>
      <span>OF</span>
    </button>);
}
