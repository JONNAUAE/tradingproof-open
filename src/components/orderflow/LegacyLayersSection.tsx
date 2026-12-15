'use client';
import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useShallow } from 'zustand/react/shallow';
import { ChevronDown, ChevronRight, Lock, Settings2 } from 'lucide-react';
import { hasOrderFlow, TF_MS } from '@tp/types';
import { useTier } from '@/hooks/useTier';
import { useChartStore, type ChartType } from '@/stores/chartStore';
import { useOrderFlowStore, type OrderFlowState } from '@/stores/orderFlowStore';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { legacyOrderFlowDoorOn } from '@/lib/orderflow2/legacyDoor';
import { isFootprintTfFactor } from '@/lib/footprint/mergeCandles';
import { isMagnifierSymbol, isMagnifierTf } from '@/lib/orderflow/clusterMagnifier/gate';
import { countShownOrderFlowChips, ORDER_FLOW_CHIPS } from '@/components/chartLayers/OrderFlowChips';
import './registerOrderFlowPieces';
import { ORDER_FLOW_FEATURES } from './OrderFlowSection';
const chipSettings = (id: string) => ORDER_FLOW_CHIPS.find((d) => d.id === id)?.Settings;
const FOOTPRINT_FLAG = () => process.env.NEXT_PUBLIC_FOOTPRINT_STYLE_ENABLED === 'true';
const CLUSTER_FLAG = () => process.env.NEXT_PUBLIC_FOOTPRINT_CLUSTER_ENABLED === 'true';
let chartTypeBeforeFootprint: ChartType | null = null;
export function useLegacyOrderFlowOnCount(): number {
    const of2On = useOrderFlow2Store((s) => s.on);
    const pro = useTier().hasMinTier('pro');
    const symbol = useChartStore((s) => s.symbol);
    const timeframe = useChartStore((s) => s.timeframe);
    const chartType = useChartStore((s) => s.chartType);
    return useOrderFlowStore((st) => (pro && legacyOrderFlowDoorOn(of2On) && hasOrderFlow(symbol)
        ? countShownOrderFlowChips(st, { symbol, timeframe, chartType: String(chartType) })
        : 0));
}
const ROW = 'flex items-center justify-between gap-2 py-1.5 min-h-[36px] text-xs';
const ICON_BTN = 'flex items-center justify-center w-7 h-7 rounded transition-colors';
interface RowProps {
    id: string;
    name: string;
    hint?: string;
    enabled: boolean;
    onToggle: (v: boolean) => void;
    locked: boolean;
    tierLabel: string;
    onLocked: () => void;
    notHere?: boolean;
    Settings?: React.ComponentType;
}
function LegacyRow({ id, name, hint, enabled, onToggle, locked, tierLabel, onLocked, notHere = false, Settings }: RowProps) {
    const t = useTranslations('orderflow');
    const [open, setOpen] = useState(false);
    const settingsOpen = open && !locked;
    return (<div data-of-door-row={id}>
      <div className={ROW}>
        <span className={`flex-1 min-w-0 ${notHere && !enabled ? 'text-[var(--nx-text-muted)]' : ''}`}>
          <span className="block truncate">{name}</span>
          {hint ? <span className="block text-[10px] leading-snug text-[var(--nx-text-muted)]">{hint}</span> : null}
        </span>
        {locked ? (<button type="button" onClick={onLocked} aria-label={t('section.locked', { tier: tierLabel })} title={t('section.locked', { tier: tierLabel })} className="flex items-center gap-1 px-2 py-1.5 min-h-[32px] rounded text-[10px] font-bold text-[var(--nx-pro-gold,var(--nx-accent-orange))] hover:bg-[var(--nx-glass-bg-strong)]">
            <Lock size={11} aria-hidden/>
            {tierLabel}
          </button>) : (<span className="flex items-center gap-1 shrink-0">
            {Settings && (<button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={settingsOpen} aria-label={t('section.settings', { name })} title={t('section.settings', { name })} className={`${ICON_BTN} ${settingsOpen ? 'text-[var(--nx-accent-blue)]' : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]'}`}>
                <Settings2 size={13}/>
              </button>)}
            <input type="checkbox" role="switch" aria-checked={enabled} checked={enabled} disabled={notHere && !enabled} aria-label={enabled ? t('section.disable', { name }) : t('section.enable', { name })} onChange={(e) => onToggle(e.currentTarget.checked)} className="h-4 w-4 accent-[var(--nx-accent-blue)] disabled:opacity-40"/>
          </span>)}
      </div>
      {settingsOpen && Settings && (<div role="group" aria-label={t('section.settings', { name })} className="mb-2 rounded-lg p-2.5 border border-[var(--nx-glass-border)]">
          <Settings />
        </div>)}
    </div>);
}
function featureSettings(S: React.ComponentType<{
    onClose: () => void;
}>): React.ComponentType {
    const Wrapped = () => <S onClose={() => { }}/>;
    Wrapped.displayName = 'LegacyFeatureSettings';
    return Wrapped;
}
const SETTINGS_CACHE = new Map<string, React.ComponentType>();
function settingsFor(id: string, S?: React.ComponentType<{
    onClose: () => void;
}>): React.ComponentType | undefined {
    if (!S)
        return undefined;
    let w = SETTINGS_CACHE.get(id);
    if (!w) {
        w = featureSettings(S);
        SETTINGS_CACHE.set(id, w);
    }
    return w;
}
function LegacyLayersBody({ className = '' }: {
    className?: string;
}) {
    const t = useTranslations('orderflow');
    const tc = useTranslations('common');
    const { hasMinTier, openUpgrade } = useTier();
    const symbol = useChartStore((s) => s.symbol);
    const timeframe = useChartStore((s) => s.timeframe);
    const chartType = useChartStore((s) => s.chartType);
    const enabledFlags = useOrderFlowStore(useShallow((s: OrderFlowState) => ORDER_FLOW_FEATURES.map((f) => f.enabledSelector(s))));
    const lensEnabled = useOrderFlowStore((s) => s.clusterMagnifier.enabled);
    const onCount = useLegacyOrderFlowOnCount();
    const [expanded, setExpanded] = useState(() => onCount > 0 || !hasMinTier('pro'));
    const available = hasOrderFlow(symbol);
    const tierLabel = (tier: 'free' | 'pro' | 'quant') => t(`section.tier.${tier}` as Parameters<typeof t>[0]);
    const onLocked = () => openUpgrade('default');
    const proLocked = !hasMinTier('pro');
    const fpOn = chartType === 'footprint';
    const fpTfOk = isFootprintTfFactor(Math.round(((TF_MS as Record<string, number>)[timeframe] ?? 0) / 60000));
    const setFootprint = (v: boolean) => {
        const st = useChartStore.getState();
        if (v) {
            if (st.chartType !== 'footprint')
                chartTypeBeforeFootprint = st.chartType;
            st.setChartType('footprint');
        }
        else {
            const back = chartTypeBeforeFootprint && chartTypeBeforeFootprint !== 'footprint' ? chartTypeBeforeFootprint : 'candlestick';
            chartTypeBeforeFootprint = null;
            st.setChartType(back);
        }
    };
    const lensHere = isMagnifierSymbol(symbol) && isMagnifierTf(timeframe) && chartType !== 'renko' && chartType !== 'footprint';
    return (<section data-of-door="" className={`pt-2 border-t border-[var(--nx-glass-border)] ${className}`}>
      <button type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="w-full flex items-center gap-2 py-1.5 min-h-[36px] text-left">
        {expanded ? <ChevronDown size={13} aria-hidden/> : <ChevronRight size={13} aria-hidden/>}
        <span className="flex-1 min-w-0">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-[var(--nx-text-muted)]">{t('of2Door.title')}</span>
          <span className="block text-[10px] text-[var(--nx-text-muted)]">{available ? t('of2Door.subtitle') : t('section.unavailable')}</span>
        </span>
        {available && onCount > 0 && (<span data-of-door-count className="flex items-center gap-1 text-[10px] font-semibold text-[var(--nx-text-secondary)]">
            <span aria-hidden className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--nx-accent-orange)]"/>
            {t('of2Door.onCount', { count: onCount })}
          </span>)}
      </button>
      {expanded && available && (<div>
          {FOOTPRINT_FLAG() && (<LegacyRow id="footprint_style" name={t('footprintStyle.title')} hint={fpTfOk || fpOn ? t('of2Door.footprintWhere') : tc('chart.footprintTfUnsupported')} enabled={fpOn} onToggle={setFootprint} locked={proLocked} tierLabel={tierLabel('pro')} onLocked={onLocked} notHere={!fpTfOk} Settings={chipSettings('footprint_style')}/>)}
          {ORDER_FLOW_FEATURES.map((f, i) => (<LegacyRow key={f.id} id={f.id} name={t(f.labelKey as Parameters<typeof t>[0])} enabled={enabledFlags[i] ?? false} onToggle={(v) => f.setEnabled(useOrderFlowStore.getState(), v)} locked={!hasMinTier(f.tier)} tierLabel={tierLabel(f.tier)} onLocked={onLocked} Settings={settingsFor(f.id, f.Settings)}/>))}
          {CLUSTER_FLAG() && (<LegacyRow id="cluster_magnifier" name={t('clusterMagnifier.title')} hint={t('of2Door.lensWhere')} enabled={lensEnabled} onToggle={(v) => useOrderFlowStore.getState().setClusterMagnifier({ enabled: v })} locked={proLocked} tierLabel={tierLabel('pro')} onLocked={onLocked} notHere={!lensHere} Settings={chipSettings('cluster_magnifier')}/>)}
        </div>)}
    </section>);
}
export function LegacyLayersSection({ className }: {
    className?: string;
}) {
    const of2On = useOrderFlow2Store((s) => s.on);
    if (!legacyOrderFlowDoorOn(of2On))
        return null;
    return <LegacyLayersBody className={className}/>;
}
export default LegacyLayersSection;
