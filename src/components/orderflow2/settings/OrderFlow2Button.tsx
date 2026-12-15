'use client';
import { useCallback, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { SlidersHorizontal } from 'lucide-react';
import { useChartStore } from '@/stores/chartStore';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { ofLocaleOf } from '@/lib/orderflow2/render/format';
import { OrderFlow2SettingsPanel } from './OrderFlow2Settings';
import { useTier } from '@/hooks/useTier';
import { of2ChartAllows, of2ChartSpecFor, useCgPairsOn } from '@/lib/orderflow2/cgTape';
import { useLegacyOrderFlowOnCount } from '@/components/orderflow/LegacyLayersSection';
export function OpenCandleIcon({ size = 14 }: {
    size?: number;
}) {
    return (<svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden focusable="false">
      <line x1="8" y1="1.5" x2="8" y2="14.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
      <rect x="3" y="4" width="4" height="2.2" rx="1" fill="currentColor" opacity="0.75"/>
      <rect x="1.5" y="7" width="5.5" height="2.2" rx="1" fill="currentColor" opacity="0.75"/>
      <rect x="9" y="5.5" width="5.5" height="2.2" rx="1" fill="currentColor"/>
      <rect x="9" y="8.5" width="3.5" height="2.2" rx="1" fill="currentColor"/>
    </svg>);
}
export function LensIcon({ size = 14 }: {
    size?: number;
}) {
    return (<svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden focusable="false">
      <circle cx="6.8" cy="6.8" r="4.9" stroke="currentColor" strokeWidth="1.4"/>
      <line x1="10.5" y1="10.5" x2="14.3" y2="14.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
      <line x1="6.8" y1="3.7" x2="6.8" y2="9.9" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" opacity="0.7"/>
      <rect x="5.5" y="5.4" width="2.6" height="2.9" rx="0.7" fill="currentColor"/>
    </svg>);
}
export function OrderFlow2Button() {
    const t = useTranslations('orderflow2');
    const locale = ofLocaleOf(useLocale());
    const symbol = String(useChartStore((s) => s.symbol) ?? '').toUpperCase();
    const cgOn = useCgPairsOn();
    const spec = of2ChartSpecFor(symbol, cgOn);
    const { tier, openUpgrade } = useTier();
    const allowed = of2ChartAllows(tier, symbol, cgOn);
    const active = useOrderFlow2Store((s) => s.active[symbol] === true) && allowed;
    const lensOn = useOrderFlow2Store((s) => s.settings.lens === true);
    const [open, setOpen] = useState(false);
    const [anchor, setAnchor] = useState<{
        top: number;
        right: number;
    } | null>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const settingsBtnRef = useRef<HTMLButtonElement>(null);
    const name = spec ? spec.name[locale] : symbol;
    const tof = useTranslations('orderflow');
    const legacyOn = useLegacyOrderFlowOnCount();
    const settingsLabel = legacyOn > 0 ? `${t('button.settings')} · ${tof('of2Door.dotLabel', { count: legacyOn })}` : t('button.settings');
    const openSettings = useCallback(() => {
        const r = wrapRef.current?.getBoundingClientRect();
        setAnchor(r ? { top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) } : null);
        setOpen(true);
    }, []);
    const onMain = () => {
        if (!spec) {
            openSettings();
            return;
        }
        if (!allowed) {
            openUpgrade('orderflow_pairs');
            return;
        }
        useOrderFlow2Store.getState().setActive(symbol, !active);
    };
    const label = !spec ? t('button.unavailable', { symbol }) : !allowed ? t('plan.pairLocked', { symbol: name }) : active ? t('button.turnOff', { symbol: name }) : t('button.turnOn', { symbol: name });
    return (<div ref={wrapRef} data-ui="top.orderflow2" className="relative flex items-center gap-0.5 flex-shrink-0">
      <button type="button" onClick={onMain} aria-pressed={spec ? active : undefined} aria-label={`${label} (${t('button.shortcut')})`} title={`${label} · ${t('button.shortcut')}`} className={`flex items-center gap-1.5 px-2 py-1.5 rounded text-xs font-semibold transition-colors ${active ? 'bg-[var(--nx-accent-blue)] text-[var(--nx-on-accent)]'
            : spec ? 'bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
                : 'bg-[var(--nx-glass-bg)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text-secondary)]'}`}>
        <OpenCandleIcon size={14}/>
        <span>{t('button.label')}</span>
      </button>
      {spec && active && (<button type="button" data-ui="top.orderflow2.lens" onClick={() => useOrderFlow2Store.getState().patchSettings({ lens: !lensOn })} aria-pressed={lensOn} aria-label={`${lensOn ? t('lens.turnOff') : t('lens.turnOn')} (${t('lens.shortcut')})`} title={`${lensOn ? t('lens.turnOff') : t('lens.turnOn')} · ${t('lens.shortcut')}`} className={`flex items-center justify-center w-7 h-7 rounded transition-colors ${lensOn ? 'bg-[var(--nx-accent-blue)] text-[var(--nx-on-accent)]'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]'}`}>
          <LensIcon size={14}/>
        </button>)}
      <button ref={settingsBtnRef} type="button" onClick={openSettings} aria-label={settingsLabel} title={settingsLabel} aria-haspopup="dialog" aria-expanded={open} className={`${legacyOn > 0 ? 'relative ' : ''}flex items-center justify-center w-7 h-7 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)] transition-colors`}>
        <SlidersHorizontal size={13}/>
        {legacyOn > 0 && (<span data-of-door-dot aria-hidden className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--nx-accent-orange)]"/>)}
      </button>
      {open && <OrderFlow2SettingsPanel mode="anchored" anchor={anchor} onClose={() => setOpen(false)} returnFocus={() => settingsBtnRef.current}/>}
    </div>);
}
export default OrderFlow2Button;
