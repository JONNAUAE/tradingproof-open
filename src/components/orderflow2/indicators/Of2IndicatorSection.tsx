'use client';
import { of2PlanAllowsSymbol } from '@/lib/orderflow2/plan';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Activity, Check, ChevronDown, ChevronRight, Info, Plus } from 'lucide-react';
import { ofSpecFor } from '@tp/types';
import { defaultIndicatorPane } from '@tp/indicators';
import { ORDERFLOW_INDICATOR_METAS, ORDERFLOW_PRICE_PANE_IDS } from '@/lib/orderflow2/indicatorMath';
import { cssVars, INDICATOR_PALETTE } from '@/lib/designTokens';
import { useOrderFlow2Store, selectOrderFlow2On } from '@/stores/orderFlow2Store';
import { useChartStore, indicatorVisibleForSymbol } from '@/stores/chartStore';
import { useOfEngineReady } from '@/lib/orderflow2/indicatorGate';
import { isOfTapeOnlySymbol, of2MountsFor, useCgPairsOn } from '@/lib/orderflow2/cgTape';
import { useTier } from '@/hooks/useTier';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]';
const PRICE_PANE = new Set(ORDERFLOW_PRICE_PANE_IDS);
export interface Of2IndicatorSectionViewProps {
    available: boolean;
    activeCount: Readonly<Record<string, number>>;
    expanded: boolean;
    onToggleExpanded: () => void;
    onAdd: (id: string) => void;
}
export function Of2IndicatorSectionView({ available, activeCount, expanded, onToggleExpanded, onAdd }: Of2IndicatorSectionViewProps) {
    const t = useTranslations('orderflow');
    const [helpFor, setHelpFor] = useState<string | null>(null);
    return (<div data-of2-indicators>
      <button onClick={onToggleExpanded} className={FOCUS_RING} aria-expanded={expanded} style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px',
            background: 'transparent', border: 'none', cursor: 'pointer',
            borderBottom: `1px solid color-mix(in srgb, ${cssVars.border} 50%, transparent)`,
        }}>
        <Activity size={15} style={{ color: cssVars.violet, flexShrink: 0 }} aria-hidden/>
        <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: cssVars.text, textAlign: 'left' }}>
          {t('of2Indicators.section')}
        </span>
        
        <span style={{ fontSize: 10, color: cssVars.text }}>{ORDERFLOW_INDICATOR_METAS.length}</span>
        {expanded
            ? <ChevronDown size={12} style={{ color: cssVars.textMuted }} aria-hidden/>
            : <ChevronRight size={12} style={{ color: cssVars.textMuted }} aria-hidden/>}
      </button>
      {expanded && (<div style={{ background: `color-mix(in srgb, ${cssVars.bg} 40%, transparent)` }}>
          {ORDERFLOW_INDICATOR_METAS.map((m) => {
                const count = activeCount[m.id] ?? 0;
                const open = helpFor === m.id;
                const name = t(`of2Indicators.items.${m.id}.name`);
                const short = t(`of2Indicators.items.${m.id}.short`);
                return (<div key={m.id} data-of2-indicator={m.id}>
                
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 10px 0 0' }}>
                  <button type="button" disabled={!available} aria-disabled={!available} className={FOCUS_RING} onClick={() => { if (available)
                    onAdd(m.id); }} style={{
                        flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '7px 6px 7px 16px',
                        background: 'transparent', border: 'none', textAlign: 'left',
                        cursor: available ? 'pointer' : 'default',
                    }}>
                    <div style={{
                        width: 16, height: 16, borderRadius: 4, flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        border: `1px solid ${count > 0 ? cssVars.violet : cssVars.border}`,
                    }}>
                      {count > 1
                        ? <span style={{ fontSize: 9, fontWeight: 700, color: cssVars.violet }}>{count}</span>
                        : count === 1 ? <Check size={9} style={{ color: cssVars.violet }} aria-hidden/> : null}
                    </div>
                    
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, color: cssVars.text, opacity: available ? 1 : 0.72 }}>{name}</div>
                      <div title={short} style={{
                        fontSize: 10, lineHeight: 1.35, color: cssVars.textSec, overflow: 'hidden',
                        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                    }}>
                        {short}
                      </div>
                    </div>
                    {available
                        ? <Plus size={11} style={{ color: cssVars.textMuted, flexShrink: 0 }} aria-hidden/>
                        : (<span data-of2-soon style={{
                                flexShrink: 0, padding: '1px 7px', borderRadius: 999, fontSize: 10, fontWeight: 700,
                                color: cssVars.textSec, border: `1px solid ${cssVars.border}`,
                            }}>
                          {t('of2Indicators.soon')}
                        </span>)}
                  </button>
                  <button type="button" onClick={() => setHelpFor(open ? null : m.id)} className={`nx-hit44 ${FOCUS_RING}`} aria-expanded={open} aria-label={t('of2Indicators.helpFor', { name })} title={t('of2Indicators.helpFor', { name })} style={{
                        border: 'none', background: 'transparent', color: cssVars.textMuted, cursor: 'pointer',
                        minWidth: 24, minHeight: 24, borderRadius: 4, flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                    <Info size={12} aria-hidden/>
                  </button>
                </div>
                {open && (<div data-of2-help style={{ padding: '2px 16px 10px 42px', fontSize: 11, lineHeight: 1.5, color: cssVars.textSec }}>
                    <div><strong style={{ color: cssVars.text }}>{t('of2Indicators.formula')}</strong> {t(`of2Indicators.items.${m.id}.formula`)}</div>
                    <div style={{ marginTop: 4 }}><strong style={{ color: cssVars.text }}>{t('of2Indicators.reading')}</strong> {t(`of2Indicators.items.${m.id}.reading`)}</div>
                  </div>)}
              </div>);
            })}
        </div>)}
    </div>);
}
function Of2IndicatorSectionLive() {
    const activeIndicators = useChartStore((s) => s.activeIndicators);
    const addIndicator = useChartStore((s) => s.addIndicator);
    const symbol = useChartStore((s) => s.symbol);
    const { limits, openUpgrade, tier } = useTier();
    const [expanded, setExpanded] = useState(true);
    const cgOn = useCgPairsOn();
    const cgPair = cgOn && isOfTapeOnlySymbol(symbol);
    const planAllows = cgPair || of2PlanAllowsSymbol(tier, symbol);
    const pairOk = ofSpecFor(symbol) !== null || cgPair;
    const engineReady = useOfEngineReady(pairOk);
    const available = pairOk && engineReady;
    const mine = (Array.isArray(activeIndicators) ? activeIndicators : []).filter((i) => indicatorVisibleForSymbol(i, symbol));
    const activeCount: Record<string, number> = {};
    for (const i of mine)
        activeCount[i.id] = (activeCount[i.id] ?? 0) + 1;
    const onAdd = (id: string) => {
        const meta = ORDERFLOW_INDICATOR_METAS.find((m) => m.id === id);
        if (!meta || !available)
            return;
        if (!planAllows) {
            openUpgrade('orderflow_pairs');
            return;
        }
        if (mine.length >= limits.indicators_chart) {
            openUpgrade('more_indicators');
            return;
        }
        const params: Record<string, number | boolean | string> = {};
        for (const p of meta.params)
            params[p.key] = p.default;
        addIndicator({
            id,
            params,
            visible: true,
            ...(id === 'of_stacked_imbalance' ? {} : { color: INDICATOR_PALETTE[activeIndicators.length % INDICATOR_PALETTE.length] }),
            pane: PRICE_PANE.has(id) ? 0 : defaultIndicatorPane(id, meta.category, mine),
        });
    };
    return (<Of2IndicatorSectionView available={available} activeCount={activeCount} expanded={expanded} onToggleExpanded={() => setExpanded((v) => !v)} onAdd={onAdd}/>);
}
export function Of2IndicatorSection() {
    const of2On = useOrderFlow2Store(selectOrderFlow2On);
    const symbol = useChartStore((s) => s.symbol);
    const cgOn = useCgPairsOn();
    const on = of2MountsFor(of2On, String(symbol ?? '').toUpperCase(), cgOn);
    if (!on)
        return null;
    return <Of2IndicatorSectionLive />;
}
