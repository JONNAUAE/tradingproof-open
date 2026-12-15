'use client';
import React, { useState, useRef, useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { X, Eye, EyeOff, Copy, Trash2 } from 'lucide-react';
import { INDICATOR_REGISTRY, INDICATOR_BY_ID, isNestableIndicator, type IndicatorParam, type IndicatorSourceRef, seriesOpacityTargets, seriesOpacityOverride, mergeSeriesOpacity, } from '@tp/indicators';
import { useChartStore, indicatorVisibleForSymbol, type ActiveIndicator } from '@/stores/chartStore';
import { parseSourceOptionValue, sourceOptionValue, sourceOptionsFor } from '@/lib/indicatorSourceLabel';
import { paneForNestedIndicator, paneForPriceSource } from '@/lib/chartCommand';
import { colors, cssVars } from '@/lib/designTokens';
import { indicatorDescription } from '@/lib/indicatorDescription';
import { getIndicatorParamLabelSpec, resolveParamLabel, resolveParamUnit, resolveOptionLabels, type NamespacedTranslate, } from '@/lib/indicatorParamLabels';
import { useN3Capability } from '@/stores/n3CapabilitiesStore';
import { useTier } from '@/hooks/useTier';
import { deltaCandlesOffered, deltaCandlesPatch, deltaCandlesRowVisible, isDeltaCandlesIndicator, } from '@/lib/footprint/deltaCandles';
import { useStreamedFootprintSymbols } from '@/lib/footprint/streamedSymbols';
import { IndicatorPlacementControls } from './PlacementControls';
import { customRowIdOf, getDrawPlacement, getDrawStylesVersion, isCodeDrawAlgorithm, onDrawStylesChange, requestEditCustomIndicator, requestSetCustomDrawPlacement, type DrawPlacement, } from '@/lib/indicatorOutputStyle';
import { DrawPlacementSection } from './OutputStyleFields';
const T = {
    bg: cssVars.bg,
    panel: cssVars.surface,
    card: cssVars.surfaceHover,
    border: cssVars.border,
    active: cssVars.blue,
    text: cssVars.text,
    muted: cssVars.textSec,
    dim: cssVars.textMuted,
    green: cssVars.green,
    red: cssVars.red,
};
export const MODAL_DESC_LINES = 3;
export const MODAL_DESC_CLAMP_CHARS = 84;
const MODAL_DESC_OPEN_MAX_H = '22vh';
const PALETTE = [
    colors.blue, colors.green, colors.red, colors.amber, '#BC8CFF',
    colors.indGold, '#58A6FF', colors.indSalmon, colors.indLime, colors.indOrange,
    colors.cyan, '#A5D6FF', '#FF9E80', '#80D8FF', '#B9F6CA',
    '#FFE57F', '#EA80FC', '#FF6E40', '#CCFF90', '#84FFFF',
];
const PANE_LABEL_KEYS = ['paneMainChart', 'paneMomentum', 'paneMacd', 'paneVolume'] as const;
const DELTA_CANDLES_FLAG = process.env.NEXT_PUBLIC_DELTA_CANDLES_ENABLED === 'true';
function DeltaCandlesRow({ symbol, value, onChange }: {
    symbol: string;
    value: boolean;
    onChange: (v: boolean) => void;
}) {
    const tOrderflow = useTranslations('orderflow');
    const { hasMinTier, openUpgrade } = useTier();
    const pro = hasMinTier('pro');
    const streamed = useStreamedFootprintSymbols(pro);
    if (!deltaCandlesRowVisible(pro, streamed, symbol))
        return null;
    return (<Section title={tOrderflow('deltaCandles.label')}>
      <div data-nx-delta-candles style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {pro ? (<Toggle label={tOrderflow('deltaCandles.label')} value={value} onChange={onChange}/>) : (<button type="button" onClick={() => openUpgrade('default')} style={{
                alignSelf: 'flex-start', padding: '5px 10px', fontSize: 11, fontWeight: 600,
                background: 'transparent', border: `1px solid ${T.border}`, borderRadius: 6,
                color: T.active, cursor: 'pointer',
            }}>
            {tOrderflow('section.locked', { tier: tOrderflow('section.tier.pro') })}
          </button>)}
        <span style={{ fontSize: 11, color: T.dim, lineHeight: 1.4 }}>{tOrderflow('deltaCandles.hint')}</span>
      </div>
    </Section>);
}
const Section: React.FC<{
    title: string;
    children: React.ReactNode;
}> = ({ title, children }) => (<div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <div style={{ height: 1, background: T.border }}/>
    <span style={{ fontSize: 10, color: T.dim, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>{title}</span>
    {children}
  </div>);
function SliderInput({ label, value, min = 1, max = 500, step = 1, suffix = '', onChange, }: {
    label: string;
    value: number;
    min?: number;
    max?: number;
    step?: number;
    suffix?: string;
    onChange: (v: number) => void;
}) {
    const [inputVal, setInputVal] = useState(String(value));
    useEffect(() => { setInputVal(String(value)); }, [value]);
    const commit = (s: string) => {
        const n = parseFloat(s);
        if (!isNaN(n) && n >= min && n <= max)
            onChange(n);
        else
            setInputVal(String(value));
    };
    const pct = ((value - min) / (max - min)) * 100;
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
        <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4 }}>
          <input type="number" value={inputVal} min={min} max={max} step={step} onChange={e => setInputVal(e.target.value)} onBlur={e => commit(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Return')
        commit(inputVal); }} style={{
            width: 64, padding: '2px 6px', fontSize: 12,
            background: T.card, border: `1px solid ${T.border}`, borderRadius: 4,
            color: T.text, textAlign: 'right', outline: 'none',
        }}/>
          
          {suffix && (<span style={{ fontSize: 11, color: T.muted }}>{suffix}</span>)}
        </span>
      </div>
      
      <div style={{ position: 'relative', height: 20, display: 'flex', alignItems: 'center' }}>
        <div style={{
            position: 'absolute', height: 3, left: 0, right: 0,
            borderRadius: 2, background: T.border,
        }}/>
        <div style={{
            position: 'absolute', height: 3, left: 0,
            width: `${pct}%`, borderRadius: 2, background: T.active,
        }}/>
        <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(parseFloat(e.target.value))} style={{
            position: 'absolute', width: '100%', height: '100%',
            opacity: 0, cursor: 'pointer', margin: 0,
        }}/>
        
        <div style={{
            position: 'absolute',
            left: `calc(${pct}% - 7px)`,
            width: 14, height: 14,
            borderRadius: '50%',
            background: T.active,
            border: `2px solid ${T.bg}`,
            pointerEvents: 'none',
            boxShadow: `0 0 4px color-mix(in srgb, ${T.active} 50.2%, transparent)`,
        }}/>
      </div>
    </div>);
}
function Toggle({ label, value, onChange }: {
    label: string;
    value: boolean;
    onChange: (v: boolean) => void;
}) {
    return (<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      <div onClick={() => onChange(!value)} style={{
            width: 36, height: 20, borderRadius: 10,
            background: value ? T.active : T.border,
            position: 'relative', cursor: 'pointer',
            transition: 'background 0.2s',
            flexShrink: 0,
        }}>
        <div style={{
            position: 'absolute',
            top: 3, left: value ? 19 : 3,
            width: 14, height: 14,
            borderRadius: '50%',
            background: '#fff',
            transition: 'left 0.2s',
        }}/>
      </div>
    </div>);
}
function SelectInput({ label, value, options, onChange, optionLabels, }: {
    label: string;
    value: string;
    options: string[];
    onChange: (v: string) => void;
    optionLabels?: Record<string, string>;
}) {
    return (<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
      <span style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)} style={{
            padding: '3px 8px', fontSize: 12,
            background: T.card, border: `1px solid ${T.border}`, borderRadius: 4,
            color: T.text, cursor: 'pointer', outline: 'none',
        }}>
        {options.map(o => <option key={o} value={o}>{optionLabels?.[o] ?? o}</option>)}
      </select>
    </div>);
}
function ColorSection({ color, onChange, }: {
    color: string;
    onChange: (c: string) => void;
}) {
    const t = useTranslations('common');
    const nativeRef = useRef<HTMLInputElement>(null);
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('indicators.modal.color')}</span>
        
        <div onClick={() => nativeRef.current?.click()} style={{
            display: 'flex', alignItems: 'center', gap: 8,
            cursor: 'pointer', padding: '3px 8px',
            border: `1px solid ${T.border}`, borderRadius: 4,
        }}>
          <div style={{
            width: 20, height: 20, borderRadius: 4,
            background: color, border: '2px solid rgba(255,255,255,0.15)',
        }}/>
          <span style={{ fontSize: 11, color: T.text, fontFamily: 'monospace' }}>{color.toUpperCase()}</span>
        </div>
        <input ref={nativeRef} type="color" value={color} onChange={e => onChange(e.target.value)} style={{ position: 'absolute', opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}/>
      </div>

      
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {PALETTE.map(c => (<div key={c} onClick={() => onChange(c)} style={{
                width: 22, height: 22, borderRadius: 4,
                background: c,
                cursor: 'pointer',
                border: c === color ? '2px solid #fff' : '2px solid transparent',
                boxSizing: 'border-box',
                transition: 'transform 0.1s',
                transform: c === color ? 'scale(1.2)' : 'scale(1)',
            }}/>))}
      </div>
    </div>);
}
function LineWidthSelector({ value, onChange }: {
    value: number;
    onChange: (v: number) => void;
}) {
    const t = useTranslations('common');
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('indicators.modal.lineThickness')}</span>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        {[1, 2, 3, 4, 5].map(w => (<button key={w} onClick={() => onChange(w)} style={{
                flex: 1, height: 32,
                background: w === value ? `color-mix(in srgb, ${T.active} 13.3%, transparent)` : T.card,
                border: `${w === value ? 2 : 1}px solid ${w === value ? T.active : T.border}`,
                borderRadius: 4, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
            <div style={{
                width: '60%', height: w,
                background: w === value ? T.active : T.muted,
                borderRadius: w / 2,
            }}/>
          </button>))}
      </div>
    </div>);
}
function PaneSelector({ value, onChange }: {
    value: number;
    onChange: (v: number) => void;
}) {
    const t = useTranslations('common');
    const paneKey = PANE_LABEL_KEYS[value];
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('indicators.modal.displayPane')}</span>
      <div style={{ display: 'flex', gap: 4 }}>
        {PANE_LABEL_KEYS.map((_key, idx) => (<button key={idx} onClick={() => onChange(idx)} style={{
                flex: 1, padding: '4px 2px', fontSize: 9,
                background: value === idx ? `color-mix(in srgb, ${T.active} 13.3%, transparent)` : T.card,
                border: `${value === idx ? 2 : 1}px solid ${value === idx ? T.active : T.border}`,
                borderRadius: 4, cursor: 'pointer',
                color: value === idx ? T.active : T.muted,
                lineHeight: 1.3, textAlign: 'center',
            }}>
            {idx === 0 ? t('indicators.modal.paneMain') : t('indicators.modal.paneSub', { n: idx })}
          </button>))}
      </div>
      <span style={{ fontSize: 10, color: T.dim }}>
        {paneKey ? t(`indicators.modal.${paneKey}`) : t('indicators.modal.paneSubFull', { n: value })}
      </span>
    </div>);
}
export interface IndicatorSettingsModalProps {
    indicator: ActiveIndicator;
    onClose: () => void;
    onUpdate: (instanceId: string, updates: Partial<ActiveIndicator>) => void;
    onRemove: (instanceId: string) => void;
    onDuplicate: (indicator: Omit<ActiveIndicator, 'instanceId'>) => void;
    onToggle: (instanceId: string) => void;
}
export const IndicatorSettingsModal: React.FC<IndicatorSettingsModalProps> = ({ indicator, onClose, onUpdate, onRemove, onDuplicate, onToggle, }) => {
    const meta = INDICATOR_REGISTRY.find(m => m.id === indicator.id)
        ?? (typeof indicator.id === 'string' && indicator.id.startsWith('of_') ? INDICATOR_BY_ID[indicator.id] : undefined);
    const tCommon = useTranslations('common');
    const tOrderflow = useTranslations('orderflow');
    const paneLayoutOn = useN3Capability('paneLayout');
    const sandboxOn = useN3Capability('sandbox');
    const compositesOn = useN3Capability('composites');
    const customRowId = customRowIdOf(indicator.id);
    useSyncExternalStore(onDrawStylesChange, getDrawStylesVersion, getDrawStylesVersion);
    const isCodeAlgo = customRowId !== null && isCodeDrawAlgorithm(indicator.id);
    const publishedPlacement = getDrawPlacement(indicator.id);
    const [placementPending, setPlacementPending] = useState<DrawPlacement | null>(null);
    const [placementError, setPlacementError] = useState(false);
    const placementAliveRef = useRef(true);
    useEffect(() => { placementAliveRef.current = true; return () => { placementAliveRef.current = false; }; }, []);
    const labelSpec = getIndicatorParamLabelSpec(indicator.id);
    const tNs = useCallback<NamespacedTranslate>((ns, key) => ns === 'orderflow'
        ? tOrderflow(key as Parameters<typeof tOrderflow>[0])
        : tCommon(key as Parameters<typeof tCommon>[0]), [tCommon, tOrderflow]);
    const paramLabel = useCallback((p: IndicatorParam): string => resolveParamLabel(labelSpec, p.key, p.label, tNs), [labelSpec, tNs]);
    const paramSuffix = (p: IndicatorParam): string => resolveParamUnit(labelSpec, p.key);
    const optionLabelsFor = (p: IndicatorParam): Record<string, string> | undefined => resolveOptionLabels(labelSpec, p.key, p.options ?? [], tNs);
    const [localParams, setLocalParams] = useState<Record<string, any>>({ ...indicator.params });
    const [localColor, setLocalColor] = useState(indicator.color ?? colors.blue);
    const [localWidth, setLocalWidth] = useState(indicator.lineWidth ?? 2);
    const [localPane, setLocalPane] = useState(indicator.pane ?? 0);
    const nestable = isNestableIndicator(indicator.id);
    const [localSource, setLocalSource] = useState<IndicatorSourceRef | null>(indicator.source ?? null);
    const chartIndicators = useChartStore(s => s.activeIndicators);
    const chartSymbol = useChartStore(s => s.symbol);
    const sourceOptions = useMemo(() => {
        if (!nestable)
            return [];
        const list = (Array.isArray(chartIndicators) ? chartIndicators : []).filter(i => i && indicatorVisibleForSymbol(i, chartSymbol));
        return sourceOptionsFor(indicator, list);
    }, [nestable, chartIndicators, chartSymbol, indicator]);
    const handleSourceChange = (value: string) => {
        const ref = value === '' ? null : parseSourceOptionValue(value);
        setLocalSource(ref);
        const all = Array.isArray(chartIndicators) ? chartIndicators : [];
        if (ref) {
            const src = all.find(i => i.instanceId === ref.instanceId);
            if (src) {
                const others = all.filter(i => i.instanceId !== indicator.instanceId).map(i => i.pane ?? 0);
                setLocalPane(paneForNestedIndicator(indicator.id, meta?.category, src.pane, localPane, others));
            }
        }
        else {
            setLocalPane(paneForPriceSource(indicator.id, meta?.category, localPane));
        }
    };
    const [visible, setVisible] = useState(indicator.visible);
    const [hiddenOutputs, setHiddenOutputs] = useState<string[]>(indicator.hiddenOutputs ?? []);
    const [outputOpacity, setOutputOpacity] = useState<Record<string, number> | undefined>(indicator.outputOpacity);
    const opacityTargets = seriesOpacityTargets(meta, { pane: localPane });
    const visibleOutputs = (meta?.outputs ?? []).filter(out => !meta?.render?.series?.[out]?.hidden);
    const supportsDeltaCandles = isDeltaCandlesIndicator(indicator.id);
    const [deltaCandles, setDeltaCandles] = useState(indicator.deltaCandles === true);
    const chartTf = useChartStore(s => s.timeframe);
    const dcMarketOk = supportsDeltaCandles && deltaCandlesOffered(DELTA_CANDLES_FLAG, chartSymbol, chartTf);
    const styleTabMeta = meta?.render?.styleTab;
    const hasStyleTab = !!styleTabMeta;
    const styleKeys = new Set<string>(styleTabMeta?.params ?? []);
    const [activeTab, setActiveTab] = useState<'inputs' | 'style'>('inputs');
    useEffect(() => {
        onUpdate(indicator.instanceId, {
            params: localParams,
            color: localColor,
            lineWidth: localWidth,
            pane: localPane,
            visible,
            hiddenOutputs,
            outputOpacity,
            ...deltaCandlesPatch(DELTA_CANDLES_FLAG, indicator.id, deltaCandles),
            ...(nestable ? { source: localSource } : {}),
        } as any);
    }, [localParams, localColor, localWidth, localPane, visible, hiddenOutputs, outputOpacity, deltaCandles, localSource]);
    const handlePlacement = async (placement: DrawPlacement) => {
        if (placementPending !== null)
            return;
        setPlacementPending(placement);
        setPlacementError(false);
        const ok = await requestSetCustomDrawPlacement(indicator.id, placement);
        if (!placementAliveRef.current)
            return;
        setPlacementPending(null);
        if (!ok) {
            setPlacementError(true);
            return;
        }
        const live = useChartStore.getState().activeIndicators?.find((a) => a.instanceId === indicator.instanceId);
        if (live && typeof live.pane === 'number' && live.pane !== localPane)
            setLocalPane(live.pane);
    };
    const numericParams = meta?.params.filter(p => p.type === 'number') ?? [];
    const boolParams = meta?.params.filter(p => p.type === 'boolean') ?? [];
    const selectParams = meta?.params.filter(p => p.type === 'select') ?? [];
    const inputNumeric = numericParams.filter(p => !styleKeys.has(p.key));
    const styleNumeric = numericParams.filter(p => styleKeys.has(p.key));
    const inputBool = boolParams.filter(p => !styleKeys.has(p.key));
    const styleBool = boolParams.filter(p => styleKeys.has(p.key));
    const inputSelect = selectParams.filter(p => !styleKeys.has(p.key));
    const styleSelect = selectParams.filter(p => styleKeys.has(p.key));
    const handleParamChange = useCallback((key: string, val: any) => {
        setLocalParams(prev => ({ ...prev, [key]: val }));
    }, []);
    const [descOpen, setDescOpen] = useState(false);
    const descLong = indicatorDescription(tCommon, meta).length > MODAL_DESC_CLAMP_CHARS;
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || (e.target as HTMLElement | null)?.getAttribute?.('aria-expanded') === 'true')
                return;
            e.stopPropagation();
            onCloseRef.current();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);
    return (<>
      
      <div onClick={onClose} style={{
            position: 'fixed', inset: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 200,
            backdropFilter: 'blur(2px)',
        }}/>

      
      <div className="nx-glass-panel" role="dialog" aria-modal="true" aria-label={meta?.name ?? indicator.id} style={{
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 201,
            width: 380,
            maxWidth: '100vw',
            maxHeight: '80vh',
            borderRadius: 12,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
        }}>

        
        <div style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '14px 16px',
            borderBottom: `1px solid ${T.border}`,
            flexShrink: 0,
        }}>
          
          <div style={{
            width: 8, height: 32, borderRadius: 3,
            background: localColor, flexShrink: 0,
        }}/>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: T.text, lineHeight: 1.2 }}>
              {meta?.name ?? indicator.id}
            </div>
            <div data-testid="indicator-modal-desc" style={{
            fontSize: 11, color: T.dim, marginTop: 1,
            ...(!descLong
                ? {}
                : descOpen
                    ? { maxHeight: MODAL_DESC_OPEN_MAX_H, overflowY: 'auto' as const }
                    : { display: '-webkit-box', WebkitLineClamp: MODAL_DESC_LINES, WebkitBoxOrient: 'vertical' as const, overflow: 'hidden' }),
        }}>
              {indicatorDescription(tCommon, meta)}
            </div>
            {descLong && (<button type="button" data-testid="indicator-modal-desc-toggle" aria-expanded={descOpen} onClick={() => setDescOpen(o => !o)} style={{ background: 'none', border: 'none', padding: 0, marginTop: 2, cursor: 'pointer', fontSize: 11, color: T.active }}>
                {descOpen ? tCommon('indicators.modal.showLess') : tCommon('indicators.modal.showMore')}
              </button>)}
          </div>
          
          <button onClick={() => { setVisible(v => !v); onToggle(indicator.instanceId); }} title={visible ? tCommon('indicators.modal.hide') : tCommon('indicators.modal.show')} style={{ ...btnStyle, color: visible ? T.active : T.dim }}>
            {visible ? <Eye size={14}/> : <EyeOff size={14}/>}
          </button>
          <button onClick={() => onDuplicate({
            id: indicator.id, params: localParams, visible: true, color: localColor, pane: localPane,
            lineWidth: localWidth,
            ...(hiddenOutputs.length > 0 ? { hiddenOutputs } : {}),
            ...(outputOpacity ? { outputOpacity } : {}),
            ...(nestable && localSource ? { source: localSource } : {}),
        })} title={tCommon('indicators.modal.duplicate')} style={{ ...btnStyle }}>
            <Copy size={14}/>
          </button>
          <button onClick={() => { onRemove(indicator.instanceId); onClose(); }} title={tCommon('indicators.modal.remove')} style={{ ...btnStyle, color: T.red }}>
            <Trash2 size={14}/>
          </button>
          <button onClick={onClose} aria-label={tCommon('indicators.modal.close')} title={tCommon('indicators.modal.close')} style={{ ...btnStyle }}>
            <X size={16}/>
          </button>
        </div>

        
        <div style={{
            flex: 1, overflowY: 'auto',
            padding: '16px',
            display: 'flex', flexDirection: 'column', gap: 16,
        }}>
          
          {hasStyleTab && (<div style={{ display: 'flex', gap: 4, background: T.card, borderRadius: 8, padding: 3 }}>
              {(['inputs', 'style'] as const).map(tab => (<button key={tab} onClick={() => setActiveTab(tab)} style={{
                    flex: 1, padding: '6px 0', fontSize: 12, fontWeight: 600,
                    background: activeTab === tab ? T.active : 'transparent',
                    color: activeTab === tab ? '#fff' : T.muted,
                    border: 'none', borderRadius: 6, cursor: 'pointer',
                    transition: 'background 0.15s, color 0.15s',
                }}>
                  {tab === 'inputs' ? tCommon('indicators.modal.tabInputs') : tCommon('indicators.modal.tabStyle')}
                </button>))}
            </div>)}

          
          {(!hasStyleTab || activeTab === 'inputs') && (<>
              
              {nestable && (<Section title={tCommon('indicators.source.title')}>
                  <div data-nx-indicator-source style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        {tCommon('indicators.source.label')}
                      </span>
                      <select value={localSource ? sourceOptionValue(localSource) : ''} onChange={e => handleSourceChange(e.target.value)} aria-label={tCommon('indicators.source.label')} style={{
                    maxWidth: 210, padding: '3px 8px', fontSize: 12,
                    background: T.card, border: `1px solid ${T.border}`, borderRadius: 4,
                    color: T.text, cursor: 'pointer', outline: 'none',
                }}>
                        <option value="">{tCommon('indicators.source.price')}</option>
                        {sourceOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        {localSource && !sourceOptions.some(o => o.value === sourceOptionValue(localSource)) && (<option value={sourceOptionValue(localSource)} disabled>{tCommon('indicators.source.missing')}</option>)}
                      </select>
                    </label>
                    <span style={{ fontSize: 10, color: T.dim }}>
                      {sourceOptions.length === 0 && !localSource ? tCommon('indicators.source.none') : tCommon('indicators.source.hint')}
                    </span>
                  </div>
                </Section>)}

              
              {inputNumeric.length > 0 && (<Section title={tCommon('indicators.modal.sectionParameters')}>
                  {inputNumeric.map(p => (<SliderInput key={p.key} label={paramLabel(p)} value={(localParams[p.key] as number) ?? (p.default as number)} min={p.min} max={p.max} step={p.step} suffix={paramSuffix(p)} onChange={v => handleParamChange(p.key, v)}/>))}
                </Section>)}

              
              {inputBool.length > 0 && (<Section title={tCommon('indicators.modal.sectionOptions')}>
                  {inputBool.map(p => (<Toggle key={p.key} label={paramLabel(p)} value={(localParams[p.key] as boolean) ?? (p.default as boolean)} onChange={v => handleParamChange(p.key, v)}/>))}
                </Section>)}

              
              {inputSelect.length > 0 && (<Section title={tCommon('indicators.modal.sectionMode')}>
                  {inputSelect.map(p => (<SelectInput key={p.key} label={paramLabel(p)} value={(localParams[p.key] as string) ?? (p.default as string)} options={p.options ?? []} optionLabels={optionLabelsFor(p)} onChange={v => handleParamChange(p.key, v)}/>))}
                </Section>)}
            </>)}

          
          {(!hasStyleTab || activeTab === 'style') && (<>
              {(styleSelect.length + styleNumeric.length + styleBool.length) > 0 && (<Section title={tCommon('indicators.modal.sectionStyle')}>
                  {styleSelect.map(p => (<SelectInput key={p.key} label={paramLabel(p)} value={(localParams[p.key] as string) ?? (p.default as string)} options={p.options ?? []} optionLabels={optionLabelsFor(p)} onChange={v => handleParamChange(p.key, v)}/>))}
                  {styleNumeric.map(p => (<SliderInput key={p.key} label={paramLabel(p)} value={(localParams[p.key] as number) ?? (p.default as number)} min={p.min} max={p.max} step={p.step} suffix={paramSuffix(p)} onChange={v => handleParamChange(p.key, v)}/>))}
                  {styleBool.map(p => (<Toggle key={p.key} label={paramLabel(p)} value={(localParams[p.key] as boolean) ?? (p.default as boolean)} onChange={v => handleParamChange(p.key, v)}/>))}
                </Section>)}

              
              {dcMarketOk && (<DeltaCandlesRow symbol={chartSymbol} value={deltaCandles} onChange={setDeltaCandles}/>)}

              
              <Section title={tCommon('indicators.modal.sectionAppearance')}>
                <ColorSection color={localColor} onChange={setLocalColor}/>
                <LineWidthSelector value={localWidth} onChange={setLocalWidth}/>
              </Section>

              
              {opacityTargets.length > 0 && (<Section title={tCommon('indicators.opacity.title')}>
                  <div data-nx-settings-opacity style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {opacityTargets.map(target => {
                    const ov = seriesOpacityOverride(outputOpacity, target.key);
                    const pct = Math.round((ov ?? target.designedAlpha) * 100);
                    const label = target.kind === 'fill'
                        ? tCommon('indicators.opacity.fill', { upper: target.upper ?? '', lower: target.lower ?? '' })
                        : (target.output ?? target.key);
                    return (<SliderInput key={target.key} label={label} value={pct} min={0} max={100} step={1} suffix="%" onChange={v => setOutputOpacity(prev => mergeSeriesOpacity(prev, { [target.key]: Math.max(0, Math.min(100, v)) / 100 }))}/>);
                })}
                    {outputOpacity && (<button type="button" data-nx-settings-opacity-reset onClick={() => setOutputOpacity(undefined)} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]" style={{
                        alignSelf: 'flex-start', padding: '4px 10px', minHeight: 28, fontSize: 11, fontWeight: 600,
                        background: 'transparent', border: `1px solid ${T.border}`, borderRadius: 6,
                        color: T.muted, cursor: 'pointer',
                    }}>
                        {tCommon('indicators.opacity.reset')}
                      </button>)}
                  </div>
                </Section>)}

              
              {customRowId !== null && (sandboxOn || compositesOn) && (<Section title={tCommon('indicators.custom.settings.title')}>
                  <div data-nx-settings-custom-styles style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                    <button type="button" data-nx-edit-custom-styles onClick={() => { if (requestEditCustomIndicator(indicator.id))
                onClose(); }} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]" style={{
                    padding: '6px 12px', minHeight: 32, fontSize: 12, fontWeight: 600,
                    background: `color-mix(in srgb, ${T.active} 13.3%, transparent)`,
                    border: `1px solid color-mix(in srgb, ${T.active} 45%, transparent)`,
                    borderRadius: 6, color: T.active, cursor: 'pointer',
                }}>
                      {tCommon('indicators.custom.settings.editStyles')}
                    </button>
                    <span style={{ fontSize: 11, color: T.dim }}>{tCommon('indicators.custom.settings.editStylesHint')}</span>
                  </div>
                  {isCodeAlgo && (<div data-nx-settings-draw-placement style={{ marginTop: 10 }}>
                      <DrawPlacementSection value={publishedPlacement} onChange={(p) => { void handlePlacement(p); }} pending={placementPending} error={placementError ? tCommon('indicators.custom.settings.placementError') : null} note={tCommon('indicators.custom.settings.placementHint')} title={tCommon('indicators.custom.settings.placement')} idPrefix={`nx-settings-draw-placement-${indicator.instanceId}`}/>
                    </div>)}
                </Section>)}

              
              {meta && visibleOutputs.length > 1 && (<Section title={tCommon('indicators.modal.sectionSeries')}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
                    {visibleOutputs.map(out => (<label key={out} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: T.text, cursor: 'pointer' }}>
                        <input type="checkbox" checked={!hiddenOutputs.includes(out)} onChange={(e) => setHiddenOutputs(prev => e.target.checked ? prev.filter(o => o !== out) : [...prev, out])}/>
                        <span style={{ fontFamily: 'monospace' }}>{out}</span>
                      </label>))}
                  </div>
                </Section>)}

              
              <Section title={paneLayoutOn ? tCommon('placement.section') : tCommon('indicators.modal.sectionPosition')}>
                {paneLayoutOn ? (<IndicatorPlacementControls indicator={indicator} pane={localPane} onPaneChange={setLocalPane} profileSide={typeof localParams.placement === 'string' ? localParams.placement : undefined}/>) : (<PaneSelector value={localPane} onChange={setLocalPane}/>)}
              </Section>
            </>)}
        </div>

        
        <div style={{
            padding: '10px 16px',
            borderTop: `1px solid ${T.border}`,
            display: 'flex', justifyContent: 'flex-end',
            flexShrink: 0,
        }}>
          <button onClick={onClose} style={{
            padding: '7px 20px', fontSize: 13, fontWeight: 600,
            background: T.active, color: '#fff',
            border: 'none', borderRadius: 6, cursor: 'pointer',
            boxShadow: `0 0 12px color-mix(in srgb, ${T.active} 33.3%, transparent)`,
        }}>
            {tCommon('indicators.modal.done')}
          </button>
        </div>
      </div>
    </>);
};
const btnStyle: React.CSSProperties = {
    width: 30, height: 30,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    border: 'none',
    background: 'transparent',
    color: T.muted,
    cursor: 'pointer',
    borderRadius: 5,
    flexShrink: 0,
    transition: 'color 0.15s, background 0.15s',
};
