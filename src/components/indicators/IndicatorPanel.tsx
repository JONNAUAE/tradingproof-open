'use client';
import { useState, useMemo, useRef, useEffect } from 'react';
import { Search, X, Plus, Check, Eye, EyeOff, Settings2, ChevronDown, ChevronRight, TrendingUp, Zap, Waves, BarChart3, Target, Flame, Sigma, ArrowUpDown, Telescope, Sparkles, FlaskConical, Pencil, Lock, type LucideIcon, } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useChartStore, indicatorVisibleForSymbol } from '@/stores/chartStore';
import type { ActiveIndicator } from '@/stores/chartStore';
import { PUBLIC_REGISTRY, INDICATOR_REGISTRY, INDICATOR_BY_ID, customIndicatorId, defaultIndicatorPane, type IndicatorCategory } from '@tp/indicators';
import { nestedIndicatorLabel } from '@/lib/indicatorSourceLabel';
import { indicatorDescription } from '@/lib/indicatorDescription';
import { useCustomIndicators, type CustomIndicatorRow } from '@/hooks/useCustomIndicators';
import { CustomIndicatorEditor } from './CustomIndicatorEditor';
import { EDIT_CUSTOM_INDICATOR_EVENT, SET_CUSTOM_DRAW_PLACEMENT_EVENT, applySetCustomDrawPlacement, type SetCustomDrawPlacementDetail, } from '@/lib/indicatorOutputStyle';
import { useDrawPlacementSync } from '@/hooks/useDrawPlacementSync';
import { PromptChip, ProofPromptActions } from './PromptChip';
import { CustomOriginBadge } from './CustomOriginBadge';
import { useAskProof } from '@/hooks/useAskProof';
import { useN3Capability } from '@/stores/n3CapabilitiesStore';
import { Toggle } from '@/components/ui/Toggle';
import { originBadgeKey, autoShowCopyKeys } from '@/lib/customIndicatorEditor';
import { planAddCustom, addCustomFailureText } from '@/lib/codeIndicatorChart';
import { OrderFlowSection } from '@/components/orderflow/OrderFlowSection';
import { legacyOrderFlowDoorOn } from '@/lib/orderflow2/legacyDoor';
import dynamic from 'next/dynamic';
import { useOrderFlow2Store, selectOrderFlow2On } from '@/stores/orderFlow2Store';
const Of2IndicatorSection = dynamic(() => import('@/components/orderflow2/indicators/Of2IndicatorSection').then((m) => m.Of2IndicatorSection), { ssr: false });
import { colors, cssVars, fonts, INDICATOR_PALETTE } from '@/lib/designTokens';
import { useTier } from '@/hooks/useTier';
import { formatLimit } from '@/lib/tierLimits';
import { toolPresetsBuildOn } from '@/lib/toolPresetsFlags';
import { applyIndicatorDefault } from '@/lib/toolPresetsSync';
import { useToolPresetsStore } from '@/stores/toolPresetsStore';
const CATEGORY_META: Record<IndicatorCategory, {
    icon: LucideIcon;
    color: string;
}> = {
    custom: { icon: FlaskConical, color: cssVars.proGold },
    trend: { icon: TrendingUp, color: cssVars.blue },
    momentum: { icon: Zap, color: cssVars.amber },
    volatility: { icon: Waves, color: cssVars.red },
    volume: { icon: BarChart3, color: cssVars.green },
    levels: { icon: Target, color: cssVars.purple },
    patterns: { icon: Flame, color: 'var(--nx-accent-orange)' },
    statistical: { icon: Sigma, color: cssVars.cyan },
    divergence: { icon: ArrowUpDown, color: 'var(--nx-accent-red)' },
    mtf: { icon: Telescope, color: 'var(--nx-accent-green)' },
    ai: { icon: Sparkles, color: cssVars.purple },
};
const PALETTE = INDICATOR_PALETTE;
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]';
function ActiveIndicatorRow({ ind, onSettings, onRemove, onToggle, onColorCycle, nestedLabel, }: {
    ind: ActiveIndicator;
    onSettings: () => void;
    onRemove: () => void;
    onToggle: () => void;
    onColorCycle: () => void;
    nestedLabel?: string | null;
}) {
    const t = useTranslations('common');
    const meta = INDICATOR_REGISTRY.find(i => i.id === ind.id)
        ?? (typeof ind.id === 'string' && ind.id.startsWith('of_') ? INDICATOR_BY_ID[ind.id] : undefined);
    const colorInputRef = useRef<HTMLInputElement>(null);
    const paramStr = useMemo(() => {
        const numericKeys = meta?.params
            .filter(p => p.type === 'number')
            .map(p => ind.params[p.key] ?? p.default) ?? [];
        return numericKeys.length ? `(${numericKeys.join(', ')})` : '';
    }, [ind.params, meta]);
    return (<div style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '7px 8px',
            borderRadius: 6,
            background: cssVars.surfaceHover,
            transition: 'background 0.15s',
        }}>
      
      <button onClick={onToggle} className={FOCUS_RING} style={{
            border: 'none', background: 'transparent',
            color: ind.visible ? cssVars.blue : cssVars.textMuted,
            cursor: 'pointer', flexShrink: 0, padding: 2, borderRadius: 3,
        }} title={ind.visible ? t('indicators.panel.hide') : t('indicators.panel.show')}>
        {ind.visible ? <Eye size={12}/> : <EyeOff size={12}/>}
      </button>

      
      <div onClick={() => colorInputRef.current?.click()} style={{
            width: 10, height: 10, borderRadius: '50%',
            background: ind.color ?? colors.blue,
            flexShrink: 0, cursor: 'pointer',
            border: '1.5px solid rgba(255,255,255,0.2)',
        }} title={t('indicators.panel.changeColor')}/>
      <input ref={colorInputRef} type="color" defaultValue={ind.color ?? colors.blue} style={{ position: 'absolute', opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}/>

      
      <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 4 }}>
        <span style={{ fontSize: 12, color: cssVars.text, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {meta?.name ?? ind.id}
        </span>
        {paramStr && (<span style={{ fontSize: 10, color: cssVars.textMuted, flexShrink: 0 }}>{paramStr}</span>)}
        {nestedLabel && (<span data-nx-nested-label style={{ fontSize: 10, color: cssVars.textMuted, flexShrink: 0 }}>· {nestedLabel}</span>)}
      </div>

      
      <button onClick={onSettings} className={FOCUS_RING} style={{
            border: 'none', background: 'transparent',
            color: cssVars.textMuted, cursor: 'pointer',
            flexShrink: 0, padding: 2, borderRadius: 3,
            transition: 'color 0.15s',
        }} onMouseEnter={e => (e.currentTarget.style.color = cssVars.blue)} onMouseLeave={e => (e.currentTarget.style.color = cssVars.textMuted)} title={t('indicators.panel.configure')}>
        <Settings2 size={12}/>
      </button>

      
      <button onClick={onRemove} className={FOCUS_RING} style={{
            border: 'none', background: 'transparent',
            color: cssVars.textMuted, cursor: 'pointer',
            flexShrink: 0, padding: 2, borderRadius: 3,
            transition: 'color 0.15s',
        }} onMouseEnter={e => (e.currentTarget.style.color = cssVars.red)} onMouseLeave={e => (e.currentTarget.style.color = cssVars.textMuted)} title={t('indicators.panel.remove')}>
        <X size={12}/>
      </button>
    </div>);
}
export function IndicatorPanel() {
    const of2On = useOrderFlow2Store(selectOrderFlow2On);
    const { indicatorPanelOpen, setIndicatorPanelOpen, activeIndicators, addIndicator, toggleIndicator, updateIndicator, removeIndicatorWithDependents: removeIndicator, indicatorSearch, setIndicatorSearch, autoShowAiIndicators, setAutoShowAiIndicators, showVolume, setShowVolume, } = useChartStore();
    const { limits, openUpgrade, canAccessCustomScripting, tier } = useTier();
    const n3 = useN3Capability('composites');
    const mcpOpenTiers = useN3Capability('mcpOpenTiers');
    const sandboxOn = useN3Capability('sandbox');
    const { canAskProof, askProof } = useAskProof();
    const customApi = useCustomIndicators();
    const { enabled: customsEnabled, customs } = customApi;
    const t = useTranslations('common');
    const [editorOpen, setEditorOpen] = useState(false);
    const [editingRow, setEditingRow] = useState<CustomIndicatorRow | null>(null);
    const openEditor = (row: CustomIndicatorRow | null) => {
        if (!canAccessCustomScripting) {
            openUpgrade('custom_indicator');
            return;
        }
        setEditingRow(row);
        setEditorOpen(true);
    };
    const editFromSettingsRef = useRef<(id: string) => void>(() => { });
    editFromSettingsRef.current = (id: string) => {
        const row = customs.find(r => r.id === id);
        if (!row)
            return;
        setIndicatorPanelOpen(true);
        openEditor(row);
    };
    useEffect(() => {
        const onEdit = (e: Event) => {
            const id = (e as CustomEvent<{
                id?: unknown;
            }>).detail?.id;
            if (typeof id === 'string' && id.length > 0)
                editFromSettingsRef.current(id);
        };
        window.addEventListener(EDIT_CUSTOM_INDICATOR_EVENT, onEdit);
        return () => window.removeEventListener(EDIT_CUSTOM_INDICATOR_EVENT, onEdit);
    }, []);
    const setPlacementRef = useRef<(d: SetCustomDrawPlacementDetail) => void>(() => { });
    setPlacementRef.current = (d: SetCustomDrawPlacementDetail) => {
        void applySetCustomDrawPlacement(d, customs, customApi.update);
    };
    useEffect(() => {
        const onSet = (e: Event) => {
            const d = (e as CustomEvent<SetCustomDrawPlacementDetail>).detail;
            if (d && typeof d.id === 'string' && d.id.length > 0)
                setPlacementRef.current(d);
        };
        window.addEventListener(SET_CUSTOM_DRAW_PLACEMENT_EVENT, onSet);
        return () => window.removeEventListener(SET_CUSTOM_DRAW_PLACEMENT_EVENT, onSet);
    }, []);
    useDrawPlacementSync();
    const searchInputRef = useRef<HTMLInputElement>(null);
    useEffect(() => {
        const onFocusSearch = () => searchInputRef.current?.focus();
        window.addEventListener('nx:focus-indicator-search', onFocusSearch);
        return () => window.removeEventListener('nx:focus-indicator-search', onFocusSearch);
    }, []);
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set(['trend', 'momentum', 'volatility']));
    const setSettingsFor = useChartStore(s => s.setIndicatorSettingsFor);
    const symbol = useChartStore(s => s.symbol);
    const filtered = useMemo(() => {
        const q = indicatorSearch.toLowerCase();
        return q.length > 0
            ? PUBLIC_REGISTRY.filter(i => i.name.toLowerCase().includes(q) || i.id.includes(q) || i.description.toLowerCase().includes(q) ||
                indicatorDescription(t, i).toLowerCase().includes(q))
            : PUBLIC_REGISTRY;
    }, [indicatorSearch, t]);
    const grouped = useMemo(() => {
        const groups: Partial<Record<IndicatorCategory, typeof filtered>> = {};
        for (const ind of filtered) {
            if (!groups[ind.category])
                groups[ind.category] = [];
            groups[ind.category]!.push(ind);
        }
        return groups;
    }, [filtered]);
    const safeActiveIndicators = (Array.isArray(activeIndicators) ? activeIndicators : [])
        .filter(i => indicatorVisibleForSymbol(i, symbol));
    const activeIdSet = new Set(safeActiveIndicators.map(i => i.id));
    const volumeMatchesSearch = !indicatorSearch || /vol/i.test(indicatorSearch);
    const volumeRow = (padding: string) => (<div role="button" tabIndex={0} className={FOCUS_RING} onClick={() => setShowVolume(!showVolume)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setShowVolume(!showVolume);
    } }} aria-pressed={showVolume} title={showVolume ? t('indicators.volumeRemove') : t('indicators.volumeAdd')} style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding, cursor: 'pointer', borderRadius: 5,
            transition: 'background 0.12s',
        }} onMouseEnter={e => (e.currentTarget.style.background = cssVars.surfaceHover)} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
      <div style={{
            width: 16, height: 16, borderRadius: 4, flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: showVolume ? `color-mix(in srgb, ${cssVars.blue} 12.5%, transparent)` : 'transparent',
            border: `1px solid ${showVolume ? `color-mix(in srgb, ${cssVars.blue} 50.2%, transparent)` : cssVars.border}`,
        }}>
        {showVolume && <Check size={9} style={{ color: cssVars.blue }}/>}
      </div>
      <BarChart3 size={13} style={{ color: cssVars.textMuted, flexShrink: 0 }} aria-hidden/>
      <span style={{ flex: 1, fontSize: 12, color: cssVars.text }}>{t('indicators.volume')}</span>
      {showVolume
            ? <X size={11} style={{ color: cssVars.textMuted, flexShrink: 0 }}/>
            : <Plus size={11} style={{ color: cssVars.textMuted, flexShrink: 0 }}/>}
    </div>);
    const toggleCategory = (cat: string) => {
        setExpandedCategories(prev => {
            const next = new Set(prev);
            next.has(cat) ? next.delete(cat) : next.add(cat);
            return next;
        });
    };
    const handleAdd = (id: string) => {
        const meta = INDICATOR_REGISTRY.find(i => i.id === id);
        if (!meta)
            return;
        if (safeActiveIndicators.length >= limits.indicators_chart) {
            openUpgrade('more_indicators');
            return;
        }
        const defaultParams: Record<string, any> = {};
        meta.params.forEach(p => { defaultParams[p.key] = p.default; });
        const userDefault = toolPresetsBuildOn() ? useToolPresetsStore.getState().indicatorDefaults[id] : undefined;
        addIndicator(applyIndicatorDefault({
            id,
            params: defaultParams,
            visible: true,
            color: PALETTE[activeIndicators.length % PALETTE.length],
            pane: defaultIndicatorPane(id, meta.category, safeActiveIndicators),
        }, userDefault, meta.params.map(p => p.key)));
    };
    const handleAddCustom = (row: CustomIndicatorRow) => {
        const fullId = customIndicatorId(row.id);
        const plan = planAddCustom({
            row,
            fullId,
            meta: INDICATOR_REGISTRY.find(i => i.id === fullId),
            sandboxOn,
            activeCount: safeActiveIndicators.length,
            cap: limits.indicators_chart,
            fallbackColor: PALETTE[activeIndicators.length % PALETTE.length],
            active: safeActiveIndicators,
        });
        if (plan.action === 'failed') {
            useChartStore.getState().showHotkeyToast(addCustomFailureText(t, row.name, plan.reason));
            return;
        }
        if (plan.action === 'cap') {
            openUpgrade('more_indicators');
            return;
        }
        addIndicator(plan.payload);
    };
    if (!indicatorPanelOpen)
        return null;
    return (<>
      
      <div className="fixed inset-0 md:right-[var(--nx-agent-rail-w,0px)] z-40 bg-black/40" onClick={() => setIndicatorPanelOpen(false)}/>

      
      <div className="fixed inset-0 md:inset-auto md:right-[var(--nx-agent-rail-w,0px)] md:top-0 md:bottom-0 z-50 flex flex-col w-full md:w-80 nx-glass-panel" style={{ borderRadius: 0 }}>
        
        <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: `1px solid ${cssVars.border}`,
            flexShrink: 0,
        }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: cssVars.text }}>{t('indicators.panel.title')}</div>
            <div style={{ fontSize: 11, color: cssVars.textSec, marginTop: 2 }}>
              
              {t('indicators.panel.available', { count: PUBLIC_REGISTRY.length })} ·{' '}
              <span style={{
            color: Number.isFinite(limits.indicators_chart) && safeActiveIndicators.length >= limits.indicators_chart
                ? cssVars.amber
                : cssVars.textSec,
            fontVariantNumeric: 'tabular-nums',
        }}>
                {t('indicators.panel.active', { count: safeActiveIndicators.length, cap: formatLimit(limits.indicators_chart) })}
              </span>
            </div>
          </div>
          <button onClick={() => setIndicatorPanelOpen(false)} aria-label={t('indicators.panel.close')} title={t('indicators.panel.close')} className={FOCUS_RING} style={{
            width: 28, height: 28, border: 'none', background: 'transparent',
            color: cssVars.textSec, cursor: 'pointer', borderRadius: 5,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
            <X size={16}/>
          </button>
        </div>

        
        <div style={{ padding: '10px 12px', borderBottom: `1px solid ${cssVars.border}`, flexShrink: 0 }}>
          <div className="focus-within:ring-2 focus-within:ring-[var(--nx-accent-blue)]" style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '6px 10px',
            borderRadius: 6,
            background: cssVars.bg,
            border: `1px solid ${cssVars.border}`,
        }}>
            <Search size={13} style={{ color: cssVars.textSec, flexShrink: 0 }}/>
            <input ref={searchInputRef} type="text" value={indicatorSearch} onChange={e => setIndicatorSearch(e.target.value)} placeholder={t('indicators.panel.search')} aria-label={t('indicators.panel.search')} style={{
            flex: 1, background: 'transparent', border: 'none', outline: 'none',
            fontSize: 13, color: cssVars.text,
        }}/>
            {indicatorSearch && (<button onClick={() => setIndicatorSearch('')} aria-label={t('indicators.panel.clearSearch')} title={t('indicators.panel.clearSearch')} className={FOCUS_RING} style={{ border: 'none', background: 'transparent', color: cssVars.textSec, cursor: 'pointer', padding: 0 }}>
                <X size={12}/>
              </button>)}
          </div>
        </div>

        
        {(safeActiveIndicators.length > 0 || showVolume) && (<div style={{ padding: '10px 12px', borderBottom: `1px solid ${cssVars.border}`, flexShrink: 0 }}>
            <div style={{
                fontSize: 10, fontWeight: 700, color: cssVars.textSec,
                textTransform: 'uppercase', letterSpacing: '0.06em',
                marginBottom: 8,
            }}>
              {t('indicators.panel.activeSection', { count: safeActiveIndicators.length + (showVolume ? 1 : 0) })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              
              {showVolume && volumeRow('6px 8px')}
              {safeActiveIndicators.map(ind => (<ActiveIndicatorRow key={ind.instanceId} ind={ind} onSettings={() => setSettingsFor(ind.instanceId)} onRemove={() => removeIndicator(ind.instanceId)} onToggle={() => toggleIndicator(ind.instanceId)} nestedLabel={ind.source ? nestedIndicatorLabel(ind, safeActiveIndicators) : null} onColorCycle={() => {
                    const idx = PALETTE.indexOf(ind.color ?? colors.blue);
                    updateIndicator(ind.instanceId, { color: PALETTE[(idx + 1) % PALETTE.length] });
                }}/>))}
            </div>
          </div>)}

        
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {indicatorSearch ? (<div style={{ padding: 8 }}>
              {filtered.length === 0 && (<div style={{ padding: '20px 16px', fontSize: 13, color: cssVars.textSec, textAlign: 'center' }}>
                  {t('indicators.panel.empty')}
                </div>)}
              
              {volumeMatchesSearch && volumeRow('8px 12px')}
              {filtered.map(ind => {
                const isActive = activeIdSet.has(ind.id);
                const catColor = CATEGORY_META[ind.category]?.color ?? cssVars.textMuted;
                return (<div key={ind.id} onClick={() => handleAdd(ind.id)} style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '8px 12px', borderRadius: 5, cursor: 'pointer',
                        transition: 'background 0.12s',
                    }} onMouseEnter={e => (e.currentTarget.style.background = cssVars.surfaceHover)} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <div style={{
                        width: 16, height: 16, borderRadius: 4, flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: isActive ? `color-mix(in srgb, ${catColor} 18.8%, transparent)` : cssVars.surfaceHover,
                        border: `1px solid ${isActive ? catColor : cssVars.border}`,
                    }}>
                      {isActive && <Check size={9} style={{ color: catColor }}/>}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: cssVars.text }}>{ind.name}</div>
                      <div style={{ fontSize: 10, color: cssVars.textMuted, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{indicatorDescription(t, ind)}</div>
                    </div>
                    <Plus size={12} style={{ color: cssVars.textMuted, flexShrink: 0 }}/>
                  </div>);
            })}
            </div>) : (<>
            
            {customsEnabled && (<div>
                <div style={{
                    width: '100%', display: 'flex', alignItems: 'center', gap: 8,
                    padding: '10px 16px',
                    borderBottom: `1px solid color-mix(in srgb, ${cssVars.border} 50%, transparent)`,
                }}>
                  <FlaskConical size={15} style={{ color: cssVars.proGold, flexShrink: 0 }} aria-hidden/>
                  <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: cssVars.text, textAlign: 'left' }}>
                    {t('indicators.custom.section')}
                  </span>
                  <span style={{ fontSize: 10, color: cssVars.textMuted }}>{customs.length}</span>
                  {customs.length > 0 && (<button onClick={() => openEditor(null)} className={FOCUS_RING} aria-label={t('indicators.custom.new')} title={t('indicators.custom.new')} style={{
                        border: 'none', background: 'transparent',
                        color: cssVars.textMuted, cursor: 'pointer',
                        padding: 4, borderRadius: 4, flexShrink: 0,
                        display: 'flex', alignItems: 'center',
                    }}>
                      <Plus size={13}/>
                    </button>)}
                </div>
                
                <div style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '8px 16px',
                    borderBottom: `1px solid color-mix(in srgb, ${cssVars.border} 50%, transparent)`,
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: cssVars.text }}>
                      {t('indicators.custom.autoShow.label')}
                    </div>
                    <div style={{ fontSize: 10, color: cssVars.textMuted, lineHeight: 1.4 }}>
                      {t(`indicators.custom.${autoShowCopyKeys(n3).hint}`)}
                    </div>
                  </div>
                  <Toggle checked={autoShowAiIndicators !== false} onChange={setAutoShowAiIndicators} aria-label={t('indicators.custom.autoShow.label')}/>
                </div>
                {customs.length === 0 ? (<div style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
                        padding: '18px 16px',
                        background: `color-mix(in srgb, ${cssVars.bg} 40%, transparent)`,
                        borderBottom: `1px solid color-mix(in srgb, ${cssVars.border} 50%, transparent)`,
                        textAlign: 'center',
                    }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: cssVars.text }}>
                      {t('indicators.custom.emptyTitle')}
                    </div>
                    <div style={{ fontSize: 11, color: cssVars.textSec, lineHeight: 1.5, maxWidth: 240 }}>
                      {t(n3 ? 'indicators.custom.emptyBodyN3' : 'indicators.custom.emptyBody')}
                    </div>
                    <button onClick={() => openEditor(null)} className={FOCUS_RING} style={{
                        border: 'none', background: cssVars.blue, color: cssVars.onAccent,
                        borderRadius: 8, minHeight: 44, padding: '8px 18px',
                        fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    }}>
                      {t('indicators.custom.new')}
                    </button>
                    {n3 ? (<ProofPromptActions prompt={t('indicators.custom.askClaudePrompt')} canAskProof={canAskProof} onAskProof={() => {
                            if (askProof(t('indicators.custom.askClaudePrompt')))
                                setIndicatorPanelOpen(false);
                        }} tier={tier} mcpOpenTiers={mcpOpenTiers}/>) : (<PromptChip prompt={t('indicators.custom.askClaudePrompt')} label={t('indicators.custom.askClaude')}/>)}
                  </div>) : (<div style={{ background: `color-mix(in srgb, ${cssVars.bg} 40%, transparent)` }}>
                  {customs.map(row => {
                        const fullId = customIndicatorId(row.id);
                        const isActive = activeIdSet.has(fullId);
                        const instanceCount = safeActiveIndicators.filter(a => a.id === fullId).length;
                        const isMcp = originBadgeKey(row.origin) === 'badgeMcp';
                        return (<div key={fullId} onClick={() => handleAddCustom(row)} style={{
                                display: 'flex', alignItems: 'center', gap: 10,
                                padding: '7px 16px', cursor: 'pointer',
                                transition: 'background 0.12s',
                            }} onMouseEnter={e => (e.currentTarget.style.background = cssVars.surfaceHover)} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <div style={{
                                width: 16, height: 16, borderRadius: 4, flexShrink: 0,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                background: isActive ? `color-mix(in srgb, ${cssVars.proGold} 12.5%, transparent)` : 'transparent',
                                border: `1px solid ${isActive ? `color-mix(in srgb, ${cssVars.proGold} 50.2%, transparent)` : cssVars.border}`,
                            }}>
                          {isActive && (instanceCount > 1
                                ? <span style={{ fontSize: 8, fontWeight: 700, color: cssVars.proGold }}>{instanceCount}</span>
                                : <Check size={9} style={{ color: cssVars.proGold }}/>)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            <span style={{
                                fontSize: 12, color: cssVars.text,
                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                            }}>
                              {row.name}
                            </span>
                            
                            {n3 ? (<CustomOriginBadge origin={row.origin} originModel={(row as {
                                origin_model?: unknown;
                            }).origin_model}/>) : (<span style={{
                                    flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 3,
                                    padding: '1px 6px', borderRadius: 999,
                                    fontSize: 9, fontWeight: 700, letterSpacing: '0.02em',
                                    color: isMcp ? cssVars.proGold : cssVars.textMuted,
                                    border: `1px solid ${isMcp
                                        ? `color-mix(in srgb, ${cssVars.proGold} 45%, transparent)`
                                        : cssVars.border}`,
                                    background: isMcp ? cssVars.proGoldDim : 'transparent',
                                }}>
                              {isMcp && <span aria-hidden style={{ fontSize: 9, lineHeight: 1 }}>✦</span>}
                              {t(`indicators.custom.${originBadgeKey(row.origin)}`)}
                            </span>)}
                          </div>
                          <div style={{
                                fontSize: 10, color: cssVars.textMuted, fontFamily: fonts.mono,
                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                            }}>
                            {row.formula}
                          </div>
                        </div>
                        
                        <button onClick={e => { e.stopPropagation(); openEditor(row); }} className={FOCUS_RING} aria-label={canAccessCustomScripting
                                ? t('indicators.custom.editRow', { name: row.name })
                                : t('indicators.custom.editLocked')} title={canAccessCustomScripting
                                ? t('indicators.custom.editRow', { name: row.name })
                                : t('indicators.custom.editLocked')} style={{
                                border: 'none', background: 'transparent',
                                color: cssVars.textMuted, cursor: 'pointer',
                                flexShrink: 0, padding: 3, borderRadius: 4,
                                display: 'flex', alignItems: 'center',
                                transition: 'color 0.15s',
                            }} onMouseEnter={e => (e.currentTarget.style.color = canAccessCustomScripting ? cssVars.blue : cssVars.proGold)} onMouseLeave={e => (e.currentTarget.style.color = cssVars.textMuted)}>
                          {canAccessCustomScripting ? <Pencil size={11}/> : <Lock size={11}/>}
                        </button>
                        <Plus size={11} style={{ color: cssVars.textMuted, flexShrink: 0 }}/>
                      </div>);
                    })}
                </div>)}
              </div>)}
            
            {!legacyOrderFlowDoorOn(of2On) && <OrderFlowSection />}
            
            {of2On && <Of2IndicatorSection />}
            
            <div style={{ borderBottom: `1px solid color-mix(in srgb, ${cssVars.border} 50%, transparent)` }}>
              {volumeRow('9px 16px')}
            </div>
            {Object.entries(CATEGORY_META).map(([cat, meta]) => {
                const inds = grouped[cat as IndicatorCategory] ?? [];
                if (inds.length === 0)
                    return null;
                const isExpanded = expandedCategories.has(cat);
                return (<div key={cat}>
                  <button onClick={() => toggleCategory(cat)} className={FOCUS_RING} style={{
                        width: '100%', display: 'flex', alignItems: 'center', gap: 8,
                        padding: '10px 16px',
                        background: 'transparent', border: 'none',
                        borderBottom: `1px solid color-mix(in srgb, ${cssVars.border} 50%, transparent)`,
                        cursor: 'pointer',
                        transition: 'background 0.12s',
                    }} onMouseEnter={e => (e.currentTarget.style.background = cssVars.surfaceHover)} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <meta.icon size={15} style={{ color: meta.color, flexShrink: 0 }} aria-hidden/>

                    <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: cssVars.text, textAlign: 'left' }}>
                      {t(`indicators.panel.category.${cat}`)}
                    </span>
                    <span style={{ fontSize: 10, color: cssVars.textMuted }}>{inds.length}</span>
                    {isExpanded
                        ? <ChevronDown size={12} style={{ color: cssVars.textMuted }}/>
                        : <ChevronRight size={12} style={{ color: cssVars.textMuted }}/>}
                  </button>
                  {isExpanded && (<div style={{ background: `color-mix(in srgb, ${cssVars.bg} 40%, transparent)` }}>
                      {inds.map(ind => {
                            const isActive = activeIdSet.has(ind.id);
                            const instanceCount = safeActiveIndicators.filter(a => a.id === ind.id).length;
                            return (<div key={ind.id} onClick={() => handleAdd(ind.id)} style={{
                                    display: 'flex', alignItems: 'center', gap: 10,
                                    padding: '7px 16px', cursor: 'pointer',
                                    transition: 'background 0.12s',
                                }} onMouseEnter={e => (e.currentTarget.style.background = cssVars.surfaceHover)} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                            <div style={{
                                    width: 16, height: 16, borderRadius: 4, flexShrink: 0,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    background: isActive ? `color-mix(in srgb, ${meta.color} 12.5%, transparent)` : 'transparent',
                                    border: `1px solid ${isActive ? `color-mix(in srgb, ${meta.color} 50.2%, transparent)` : cssVars.border}`,
                                }}>
                              {isActive && (instanceCount > 1
                                    ? <span style={{ fontSize: 8, fontWeight: 700, color: meta.color }}>{instanceCount}</span>
                                    : <Check size={9} style={{ color: meta.color }}/>)}
                            </div>
                            <span style={{ flex: 1, fontSize: 12, color: cssVars.text }}>{ind.name}</span>
                            <Plus size={11} style={{ color: cssVars.textMuted, flexShrink: 0 }}/>
                          </div>);
                        })}
                    </div>)}
                </div>);
            })}
            </>)}
        </div>
      </div>

      

      
      <CustomIndicatorEditor open={editorOpen} editing={editingRow} api={customApi} onClose={() => { setEditorOpen(false); setEditingRow(null); }}/>
    </>);
}
