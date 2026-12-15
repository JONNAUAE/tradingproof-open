'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useShallow } from 'zustand/react/shallow';
import { ChevronDown, ChevronRight, Lock, Settings2, Layers, X } from 'lucide-react';
import { hasOrderFlow } from '@tp/types';
import { cssVars } from '@/lib/designTokens';
import { useTier, type Tier } from '@/hooks/useTier';
import { useChartStore } from '@/stores/chartStore';
import { useOrderFlowStore, type OrderFlowState } from '@/stores/orderFlowStore';
import { Toggle } from '@/components/ui/Toggle';
export interface OrderFlowSettingsProps {
    onClose: () => void;
}
export interface OrderFlowFeature {
    id: string;
    labelKey: string;
    tier: Tier;
    Settings?: React.ComponentType<OrderFlowSettingsProps>;
    enabledSelector: (s: OrderFlowState) => boolean;
    setEnabled: (s: OrderFlowState, enabled: boolean) => void;
}
export const ORDER_FLOW_FEATURES: OrderFlowFeature[] = [];
export function registerOrderFlowFeature(feature: OrderFlowFeature): void {
    if (ORDER_FLOW_FEATURES.some(f => f.id === feature.id))
        return;
    ORDER_FLOW_FEATURES.push(feature);
}
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]';
const POPOVER_MAX_W = 320;
function SettingsPopover({ title, onClose, children, }: {
    title: string;
    onClose: () => void;
    children: React.ReactNode;
}) {
    const t = useTranslations('orderflow');
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            onClose(); };
        const onDown = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node))
                onClose();
        };
        document.addEventListener('keydown', onKey);
        document.addEventListener('mousedown', onDown);
        return () => {
            document.removeEventListener('keydown', onKey);
            document.removeEventListener('mousedown', onDown);
        };
    }, [onClose]);
    return (<div ref={ref} role="dialog" aria-label={title} className="nx-glass-panel" onClick={e => e.stopPropagation()} style={{
            position: 'absolute', right: 12, top: '100%', zIndex: 30,
            width: `min(${POPOVER_MAX_W}px, calc(100vw - 32px))`,
            borderRadius: 10, padding: 12,
            display: 'flex', flexDirection: 'column', gap: 10,
        }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: cssVars.text }}>{title}</span>
        <button type="button" onClick={onClose} className={FOCUS_RING} aria-label={t('section.closeSettings')} style={{
            border: 'none', background: 'transparent', color: cssVars.textMuted,
            cursor: 'pointer', padding: 3, borderRadius: 4, display: 'flex', alignItems: 'center',
        }}>
          <X size={12}/>
        </button>
      </div>
      {children}
    </div>);
}
export function FeatureRow({ feature, enabled, locked, requiredTierLabel, settingsOpen, onToggleSettings, onCloseSettings, onLocked, unavailable = false, }: {
    feature: OrderFlowFeature;
    enabled: boolean;
    locked: boolean;
    requiredTierLabel: string;
    settingsOpen: boolean;
    onToggleSettings: () => void;
    onCloseSettings: () => void;
    onLocked: () => void;
    unavailable?: boolean;
}) {
    const t = useTranslations('orderflow');
    const name = t(feature.labelKey as Parameters<typeof t>[0]);
    const setEnabled = useCallback((v: boolean) => {
        feature.setEnabled(useOrderFlowStore.getState(), v);
    }, [feature]);
    if (unavailable) {
        const reason = t('section.unavailable');
        return (<div aria-disabled="true" data-nx-orderflow-unavailable="" title={reason} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '7px 16px',
                cursor: 'not-allowed',
                opacity: 0.5,
            }}>
        <span style={{
                flex: 1, minWidth: 0, fontSize: 12, color: cssVars.textMuted,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
          {name}
        </span>
      </div>);
    }
    return (<div style={{ position: 'relative' }}>
      <div onClick={locked ? onLocked : undefined} style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '7px 16px',
            cursor: locked ? 'pointer' : 'default',
            opacity: locked ? 0.7 : 1,
            transition: 'background 0.12s',
        }} onMouseEnter={e => (e.currentTarget.style.background = cssVars.surfaceHover)} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
        <span style={{
            flex: 1, minWidth: 0, fontSize: 12, color: cssVars.text,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {name}
        </span>
        {locked ? (<span title={t('section.locked', { tier: requiredTierLabel })} aria-label={t('section.locked', { tier: requiredTierLabel })} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: cssVars.proGold, fontSize: 10, fontWeight: 700 }}>
            <Lock size={11}/>
            {requiredTierLabel}
          </span>) : (<>
            {feature.Settings && (<button type="button" onClick={e => { e.stopPropagation(); onToggleSettings(); }} className={FOCUS_RING} aria-label={t('section.settings', { name })} aria-expanded={settingsOpen} title={t('section.settings', { name })} style={{
                    border: 'none', background: 'transparent',
                    color: settingsOpen ? cssVars.blue : cssVars.textMuted, cursor: 'pointer',
                    flexShrink: 0, padding: 3, borderRadius: 4,
                    display: 'flex', alignItems: 'center', transition: 'color 0.15s',
                }} onMouseEnter={e => (e.currentTarget.style.color = cssVars.blue)} onMouseLeave={e => (e.currentTarget.style.color = settingsOpen ? cssVars.blue : cssVars.textMuted)}>
                <Settings2 size={12}/>
              </button>)}
            <Toggle checked={enabled} onChange={setEnabled} aria-label={enabled ? t('section.disable', { name }) : t('section.enable', { name })}/>
          </>)}
      </div>
      {settingsOpen && feature.Settings && (<SettingsPopover title={name} onClose={onCloseSettings}>
          <feature.Settings onClose={onCloseSettings}/>
        </SettingsPopover>)}
    </div>);
}
export interface OrderFlowSectionViewProps {
    features: OrderFlowFeature[];
    enabledFlags: boolean[];
    expanded: boolean;
    onToggleExpanded: () => void;
    hasMinTier: (tier: Tier) => boolean;
    onLocked: () => void;
    orderFlowAvailable: boolean;
}
export function OrderFlowSectionView({ features, enabledFlags, expanded, onToggleExpanded, hasMinTier, onLocked, orderFlowAvailable, }: OrderFlowSectionViewProps) {
    const t = useTranslations('orderflow');
    const [openSettingsId, setOpenSettingsId] = useState<string | null>(null);
    const closeSettings = useCallback(() => setOpenSettingsId(null), []);
    if (features.length === 0)
        return null;
    const tierLabel = (tier: Tier) => t(`section.tier.${tier}` as Parameters<typeof t>[0]);
    const unavailable = !orderFlowAvailable;
    return (<div>
      <button type="button" onClick={onToggleExpanded} className={FOCUS_RING} aria-expanded={expanded} aria-label={expanded ? t('section.collapse') : t('section.expand')} style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 16px',
            background: 'transparent', border: 'none',
            borderBottom: `1px solid color-mix(in srgb, ${cssVars.border} 50%, transparent)`,
            cursor: 'pointer',
            transition: 'background 0.12s',
        }} onMouseEnter={e => (e.currentTarget.style.background = cssVars.surfaceHover)} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
        <Layers size={15} style={{ color: unavailable ? cssVars.textMuted : 'var(--nx-accent-orange)', flexShrink: 0 }} aria-hidden/>
        <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: cssVars.text, textAlign: 'left' }}>
          {t('section.title')}
        </span>
        {unavailable
            ? <span style={{ fontSize: 10, color: cssVars.textMuted, whiteSpace: 'nowrap' }}>{t('section.unavailable')}</span>
            : <span style={{ fontSize: 10, color: cssVars.textMuted }}>{features.length}</span>}
        {expanded
            ? <ChevronDown size={12} style={{ color: cssVars.textMuted }}/>
            : <ChevronRight size={12} style={{ color: cssVars.textMuted }}/>}
      </button>
      {expanded && (<div data-nx-orderflow-market={unavailable ? 'unavailable' : 'available'} style={{ background: `color-mix(in srgb, ${cssVars.bg} 40%, transparent)` }}>
          {unavailable && (<p role="note" style={{
                    margin: 0, padding: '8px 16px 4px',
                    fontSize: 11, lineHeight: 1.5, color: cssVars.textMuted,
                }}>
              {t('section.unavailable')}
            </p>)}
          {features.map((f, i) => (<FeatureRow key={f.id} feature={f} enabled={enabledFlags[i] ?? false} locked={!hasMinTier(f.tier)} requiredTierLabel={tierLabel(f.tier)} settingsOpen={!unavailable && openSettingsId === f.id} onToggleSettings={() => setOpenSettingsId(prev => (prev === f.id ? null : f.id))} onCloseSettings={closeSettings} onLocked={onLocked} unavailable={unavailable}/>))}
        </div>)}
    </div>);
}
export const OrderFlowSection: React.FC = () => {
    const { hasMinTier, openUpgrade } = useTier();
    const expanded = useOrderFlowStore(s => s.sectionExpanded);
    const toggleExpanded = useOrderFlowStore(s => s.toggleSectionExpanded);
    const enabledFlags = useOrderFlowStore(useShallow((s: OrderFlowState) => ORDER_FLOW_FEATURES.map(f => f.enabledSelector(s))));
    const symbol = useChartStore(s => s.symbol);
    const onLocked = useCallback(() => openUpgrade('default'), [openUpgrade]);
    if (ORDER_FLOW_FEATURES.length === 0)
        return null;
    return (<OrderFlowSectionView features={ORDER_FLOW_FEATURES} enabledFlags={enabledFlags} expanded={expanded} onToggleExpanded={toggleExpanded} hasMinTier={hasMinTier} onLocked={onLocked} orderFlowAvailable={hasOrderFlow(symbol)}/>);
};
export default OrderFlowSection;
