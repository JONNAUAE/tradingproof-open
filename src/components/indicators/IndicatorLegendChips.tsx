'use client';
import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { cssVars } from '@/lib/designTokens';
import { Eye, EyeOff, Settings2, X, Layers, ChevronDown } from 'lucide-react';
import { useChartStore, indicatorVisibleForSymbol } from '@/stores/chartStore';
import { INDICATOR_BY_ID, isCustomIndicatorId } from '@tp/indicators';
import { OrderFlowChips, countShownOrderFlowChips, countVisibleOrderFlowChips } from '@/components/chartLayers/OrderFlowChips';
import { useOrderFlowStore } from '@/stores/orderFlowStore';
import { useLowLegendFolded } from '@/lib/frame/lowScreen';
import { hasOrderFlow } from '@tp/types';
import { useN3Capability } from '@/stores/n3CapabilitiesStore';
import { PlacementDragLayer, placementDragSourceProps } from '@/components/chartLayers/PlacementDragLayer';
import { CodeLiveBadge } from '@/components/indicators/CodeLiveBadge';
import { nestedIndicatorLabel } from '@/lib/indicatorSourceLabel';
import { CompareChips } from '@/components/compare/CompareChips';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useMobileV2Store, selectMobileV2On } from '@/stores/mobileV2Store';
import { FRAME_LEGEND_CHIPS_TOP, FRAME_LEGEND_INSET, OHLC_END_VAR, OHLC_PILL_GAP, ohlcPillTop } from '@/lib/frame/layout';
import { frame0212Enabled } from '@/lib/frame/frame0212';
import { OF2_PHONE_LEGEND_VAR } from '@/lib/frame/layout';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { legacyOrderFlowDoorOn } from '@/lib/orderflow2/legacyDoor';
import { mobileSpace0303BuildEnabled } from '@/lib/mobileApp/flags';
import { spacing } from '@/lib/designTokens';
const COLLAPSE_KEY = 'tpopen_indicator_legend_collapsed';
function readCollapsed(): boolean {
    try {
        const v = localStorage.getItem(COLLAPSE_KEY);
        return v === null ? true : v === '1';
    }
    catch {
        return true;
    }
}
function writeCollapsed(v: boolean): void {
    try {
        localStorage.setItem(COLLAPSE_KEY, v ? '1' : '0');
    }
    catch { }
}
export const LEGEND_ROWS_MAX_HEIGHT = 'min(220px, 32vh)';
export const IndicatorLegendChips: React.FC = () => {
    const t = useTranslations('common');
    const activeIndicators = useChartStore(s => s.activeIndicators);
    const symbol = useChartStore(s => s.symbol);
    const removeIndicator = useChartStore(s => s.removeIndicatorWithDependents);
    const toggleIndicator = useChartStore(s => s.toggleIndicator);
    const setSettingsFor = useChartStore(s => s.setIndicatorSettingsFor);
    const [hovered, setHovered] = useState<string | null>(null);
    const [collapsed, setCollapsed] = useState<boolean>(readCollapsed);
    const paneLayoutOn = useN3Capability('paneLayout');
    const isDesktop = useIsDesktop();
    const m2Phone = useMobileV2Store(selectMobileV2On) && !isDesktop;
    const inRow = frame0212Enabled();
    const cornerPill = m2Phone && mobileSpace0303BuildEnabled();
    const compactPill = (inRow || cornerPill) && !isDesktop;
    const list = (Array.isArray(activeIndicators) ? activeIndicators : [])
        .filter(ind => indicatorVisibleForSymbol(ind, symbol));
    const timeframe = useChartStore(s => s.timeframe);
    const chartType = useChartStore(s => s.chartType);
    const ofDoor = legacyOrderFlowDoorOn(useOrderFlow2Store(s => s.on));
    const ofMarket = hasOrderFlow(symbol) && !ofDoor;
    const chipCtx = { symbol, timeframe, chartType: String(chartType) };
    const chipCount = useOrderFlowStore(st => (ofMarket ? countShownOrderFlowChips(st, chipCtx) : 0));
    const chipVisible = useOrderFlowStore(st => (ofMarket ? countVisibleOrderFlowChips(st, chipCtx) : 0));
    const compareCount = useChartStore(s => s.compareOverlays.length);
    const lowFolded = useLowLegendFolded();
    const count = list.length + chipCount + compareCount;
    if ((count === 0 && chipVisible === 0) || lowFolded)
        return null;
    const toggleCollapsed = () => setCollapsed(c => { const n = !c; writeCollapsed(n); return n; });
    const paramsOf = (p: Record<string, number | boolean | string>) => Object.values(p).filter(v => typeof v === 'number').join(' ');
    const labelOf = (id: string) => isCustomIndicatorId(id) ? (INDICATOR_BY_ID[id]?.name ?? id) : id.toUpperCase();
    const rowLabelOf = (ind: (typeof list)[number]) => (ind.source ? nestedIndicatorLabel(ind, list) : labelOf(ind.id));
    return (<>
    <div style={{
            position: 'absolute',
            left: isDesktop ? FRAME_LEGEND_INSET : cornerPill ? spacing.sm : 58,
            top: isDesktop ? FRAME_LEGEND_CHIPS_TOP : compactPill ? `calc(24px + var(${OF2_PHONE_LEGEND_VAR}, 0px))` : 24,
            zIndex: 12,
            display: 'flex', flexDirection: 'column', gap: 3,
            pointerEvents: 'none',
            maxWidth: 260,
        }}>
      
      <button onClick={toggleCollapsed} aria-expanded={!collapsed} aria-label={collapsed
            ? (m2Phone && list.length > 0 ? t('indicators.legend.showNamed', { names: list.map(rowLabelOf).join(', ') }) : t('indicators.legend.show'))
            : t('indicators.legend.hide')} title={collapsed ? t('indicators.legend.show') : t('indicators.legend.hide')} className={m2Phone ? 'nx-m2-hit nx-m2-press' : undefined} {...(m2Phone ? { 'data-legend-folder': '' } : {})} {...(inRow ? { 'data-legend-pill': compactPill ? 'compact' : 'row' } : {})} style={{
            pointerEvents: 'auto',
            alignSelf: 'flex-start',
            ...(inRow && !cornerPill ? {
                position: 'absolute' as const,
                left: `calc(var(${OHLC_END_VAR}, 0px) + ${OHLC_PILL_GAP - (isDesktop ? FRAME_LEGEND_INSET : 58)}px)`,
                top: isDesktop
                    ? ohlcPillTop(true) - FRAME_LEGEND_CHIPS_TOP
                    : `calc(${ohlcPillTop(false) - 24}px - var(${OF2_PHONE_LEGEND_VAR}, 0px))`,
                whiteSpace: 'nowrap' as const,
            } : {}),
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '2px 7px', borderRadius: 6,
            border: `1px solid ${cssVars.border}`,
            background: 'var(--nx-glass-bg, rgba(22,27,34,0.72))',
            backdropFilter: 'blur(4px)',
            fontSize: 10, lineHeight: '15px',
            fontFamily: 'var(--font-mono, monospace)',
            color: cssVars.textSec,
            cursor: 'pointer',
            transition: 'background var(--nx-dur-fast, 150ms) var(--nx-ease-out, ease-out)',
        }}>
        <Layers size={11} style={{ flexShrink: 0 }}/>
        {compactPill
            ? <span style={{ whiteSpace: 'nowrap' }}>{count}</span>
            : <span style={{ whiteSpace: 'nowrap' }}>{t('indicators.legend.folder', { count })}</span>}
        {m2Phone && collapsed && list.length > 0 && (<span data-legend-dots="" aria-hidden style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            {list.slice(0, compactPill ? 3 : 5).map(ind => (<span key={ind.instanceId} style={{
                    width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                    background: ind.color ?? 'var(--nx-accent-blue)',
                    opacity: ind.visible === false ? 0.4 : 1,
                }}/>))}
            {!compactPill && list.length > 5 && (<span style={{ color: 'var(--nx-text-muted)' }}>{`+${list.length - 5}`}</span>)}
          </span>)}
        {!compactPill && <ChevronDown size={11} style={{
                flexShrink: 0,
                transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
                transition: 'transform var(--nx-dur-fast, 150ms) var(--nx-ease-out, ease-out)',
            }}/>}
      </button>

      
      <div style={{
            display: 'flex', flexDirection: 'column', gap: 0,
            overflow: collapsed ? 'hidden' : 'visible',
            maxHeight: collapsed ? 0 : 420,
            opacity: collapsed ? 0 : 1,
            pointerEvents: collapsed ? 'none' : 'auto',
            transition: 'max-height var(--nx-dur-base, 200ms) var(--nx-ease-out, ease-out), opacity var(--nx-dur-fast, 150ms) var(--nx-ease-out, ease-out)',
        }}>
        
        <div data-legend-rows-scroll="" style={{
            display: 'flex', flexDirection: 'column', gap: 0,
            maxHeight: LEGEND_ROWS_MAX_HEIGHT,
            overflowY: 'auto', overflowX: 'hidden',
            overscrollBehavior: 'contain',
            scrollbarWidth: 'thin',
            pointerEvents: collapsed ? 'none' : 'auto',
        }}>
        {list.map(ind => {
            const isHov = hovered === ind.instanceId;
            const hidden = ind.visible === false;
            return (<div key={ind.instanceId} {...placementDragSourceProps(ind.instanceId, paneLayoutOn)} onMouseEnter={() => setHovered(ind.instanceId)} onMouseLeave={() => setHovered(h => h === ind.instanceId ? null : h)} onDoubleClick={() => setSettingsFor(ind.instanceId)} style={{
                    pointerEvents: 'auto',
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    alignSelf: 'flex-start',
                    maxWidth: '100%', boxSizing: 'border-box',
                    padding: '1px 5px', borderRadius: 5,
                    background: isHov ? 'var(--nx-glass-bg)' : 'transparent',
                    fontSize: 10, lineHeight: '15px',
                    fontFamily: 'var(--font-mono, monospace)',
                    color: hidden ? 'var(--nx-text-muted)' : 'var(--nx-text-secondary)',
                    opacity: hidden ? 0.6 : 1,
                    cursor: paneLayoutOn ? 'grab' : 'default',
                    transition: 'background var(--nx-dur-fast) var(--nx-ease-out)',
                }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: ind.color ?? 'var(--nx-accent-blue)', flexShrink: 0 }}/>
              <span style={{ whiteSpace: 'nowrap', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {rowLabelOf(ind)}
                <span style={{ marginLeft: 5, color: 'var(--nx-text-muted)' }}>{paramsOf(ind.params ?? {})}</span>
                
                {isCustomIndicatorId(ind.id) && <CodeLiveBadge fullId={ind.id} params={ind.params}/>}
              </span>
              
              {isHov && (<span style={{ display: 'inline-flex', gap: 2, marginLeft: 2, flexShrink: 0 }}>
                  <button onClick={() => setSettingsFor(ind.instanceId)} aria-label={t('indicators.legend.settingsAria', { name: ind.id })} title={t('indicators.legend.settings')} style={{ display: 'flex', padding: 1, border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
                    <Settings2 size={10}/>
                  </button>
                  <button onClick={() => toggleIndicator(ind.instanceId)} aria-label={hidden ? t('indicators.legend.showAria', { name: ind.id }) : t('indicators.legend.hideAria', { name: ind.id })} title={hidden ? t('indicators.legend.showOne') : t('indicators.legend.hideOne')} style={{ display: 'flex', padding: 1, border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
                    {hidden ? <EyeOff size={10}/> : <Eye size={10}/>}
                  </button>
                  <button onClick={() => removeIndicator(ind.instanceId)} aria-label={t('indicators.legend.removeAria', { name: ind.id })} title={t('indicators.legend.remove')} style={{ display: 'flex', padding: 1, border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
                    <X size={10}/>
                  </button>
                </span>)}
            </div>);
        })}
        </div>
        {!ofDoor && <OrderFlowChips />}
        <CompareChips />
      </div>
    </div>
    
    {paneLayoutOn && <PlacementDragLayer />}
    </>);
};
