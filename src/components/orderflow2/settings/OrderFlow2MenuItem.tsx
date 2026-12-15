'use client';
import { useLocale, useTranslations } from 'next-intl';
import { Check, SlidersHorizontal } from 'lucide-react';
import { useChartStore } from '@/stores/chartStore';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { ofLocaleOf } from '@/lib/orderflow2/render/format';
import { OpenCandleIcon } from './OrderFlow2Button';
import { OF2_SETTINGS_EVENT } from './OrderFlow2Settings';
import { useTier } from '@/hooks/useTier';
import { of2ChartAllows, of2ChartSpecFor, useCgPairsOn } from '@/lib/orderflow2/cgTape';
import { useLegacyOrderFlowOnCount } from '@/components/orderflow/LegacyLayersSection';
const ROW = 'flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] text-xs text-left text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)] transition-colors';
export function OrderFlow2MenuItem({ onDone }: {
    onDone?: () => void;
}) {
    const t = useTranslations('orderflow2');
    const locale = ofLocaleOf(useLocale());
    const symbol = String(useChartStore((s) => s.symbol) ?? '').toUpperCase();
    const cgOn = useCgPairsOn();
    const spec = of2ChartSpecFor(symbol, cgOn);
    const { tier, openUpgrade } = useTier();
    const allowed = of2ChartAllows(tier, symbol, cgOn);
    const active = useOrderFlow2Store((s) => s.active[symbol] === true) && allowed;
    const name = spec ? spec.name[locale] : symbol;
    const tof = useTranslations('orderflow');
    const legacyOn = useLegacyOrderFlowOnCount();
    return (<>
      <button type="button" role="menuitemcheckbox" aria-checked={spec ? active : false} data-of2-menu onClick={() => {
            if (spec && !allowed)
                openUpgrade('orderflow_pairs');
            else if (spec)
                useOrderFlow2Store.getState().setActive(symbol, !active);
            else
                window.dispatchEvent(new Event(OF2_SETTINGS_EVENT));
            onDone?.();
        }} className={ROW}>
        <OpenCandleIcon size={15}/>
        <span className="truncate flex-1">{t('button.label')}</span>
        {active && <Check size={14} className="shrink-0 text-[var(--nx-accent-blue)]" aria-hidden/>}
        <span className="sr-only">{spec && !allowed ? t('plan.pairLocked', { symbol: name }) : spec ? (active ? t('button.turnOff', { symbol: name }) : t('button.turnOn', { symbol: name })) : t('button.unavailable', { symbol })}</span>
      </button>
      <button type="button" role="menuitem" onClick={() => { window.dispatchEvent(new Event(OF2_SETTINGS_EVENT)); onDone?.(); }} className={ROW}>
        <SlidersHorizontal size={15} className="shrink-0"/>
        <span className="truncate">{t('button.settings')}</span>
        {legacyOn > 0 && (<>
            <span data-of-door-dot aria-hidden className="shrink-0 w-1.5 h-1.5 rounded-full bg-[var(--nx-accent-orange)]"/>
            <span className="sr-only">{tof('of2Door.dotLabel', { count: legacyOn })}</span>
          </>)}
      </button>
    </>);
}
export default OrderFlow2MenuItem;
