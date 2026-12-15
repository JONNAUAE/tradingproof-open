'use client';
import { useRef, useState, useEffect, useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react';
import { useTouchMenuDismiss } from '@/hooks/useTouchMenuDismiss';
import { createPortal } from 'react-dom';
import { Star, MoreHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { TIMEFRAMES, BROKER_SECONDS_TIMEFRAMES, sourceFor, isTimeframeAvailableFor, type TimeframeId, type TimeframeGroup, type BrokerSecondsTimeframeMeta, } from '@tp/types';
import { useChartStore, type Timeframe } from '@/stores/chartStore';
import { useMobileV2Store, selectMobileV2On } from '@/stores/mobileV2Store';
import { useBrokerDataBroker, useBrokerSecondsAvailable } from '@/stores/brokerDataStore';
import { accountSeriesUnserved, brokerUnservedVersion, subscribeBrokerUnserved } from '@/lib/brokerDataFeed';
import { visibleTimeframes, mobileTimeframes, isFavorite, MOBILE_VISIBLE_COUNT } from '@/lib/timeframeFavorites';
import { cssVars, fonts } from '@/lib/designTokens';
import { useActivePaneChart } from '@/hooks/useActivePane';
import { useGridStore } from '@/stores/gridStore';
import { frame0212Enabled } from '@/lib/frame/frame0212';
import { TimeframePickerTrigger, TimeframePickerMenu } from './TimeframePicker';
export interface TimeframeBarFit {
    row: string;
    chip: string;
    sep: string;
}
interface Props {
    variant?: 'desktop' | 'mobile';
    fit?: TimeframeBarFit;
    mobileCap?: number;
}
const GROUP_ORDER: readonly TimeframeGroup[] = ['minutes', 'hours', 'days'];
type Variant = 'desktop' | 'mobile';
function chipClassOf(variant: Variant, active: boolean, available: boolean, pad = 'px-2'): string {
    const base = variant === 'mobile'
        ? 'shrink-0 px-2 py-1.5 text-[10px] rounded transition-colors'
        : `${pad} py-1.5 text-xs rounded transition-colors`;
    if (!available)
        return `${base} text-[var(--nx-text-secondary)] opacity-40 cursor-not-allowed`;
    return `${base} ${active
        ? 'bg-[var(--nx-accent-blue)] text-white font-bold'
        : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}`;
}
export interface SecondsBarModel {
    menu: readonly BrokerSecondsTimeframeMeta[];
    chips: readonly BrokerSecondsTimeframeMeta[];
    separator: boolean;
}
const NO_SECONDS: SecondsBarModel = Object.freeze({ menu: [], chips: [], separator: false });
export function secondsBarModel(input: {
    secondsOn: boolean;
    variant: Variant;
    timeframe: string;
}): SecondsBarModel {
    if (!input.secondsOn)
        return NO_SECONDS;
    if (input.variant === 'mobile') {
        return { menu: BROKER_SECONDS_TIMEFRAMES, chips: BROKER_SECONDS_TIMEFRAMES.filter(m => m.id === input.timeframe), separator: false };
    }
    return { menu: BROKER_SECONDS_TIMEFRAMES, chips: BROKER_SECONDS_TIMEFRAMES, separator: true };
}
export function catalogChipsFor(variant: Variant, favorites: readonly TimeframeId[], timeframe: string, secondsChips: number, cap: number = MOBILE_VISIBLE_COUNT): TimeframeId[] {
    if (variant !== 'mobile')
        return visibleTimeframes(favorites, timeframe);
    const chips = mobileTimeframes(favorites, timeframe, cap);
    return secondsChips > 0 ? chips.slice(0, Math.max(0, cap - secondsChips)) : chips;
}
export type SecondsHintKey = 'chart.tf.secondsHint' | 'chart.tf.secondsHintMt5';
interface SecondsPieceProps {
    timeframe: string;
    hintKey?: SecondsHintKey;
    unserved: (tf: string) => boolean;
    onSelect: (tf: Timeframe) => void;
}
export function SecondsChips({ model, variant, timeframe, unserved, onSelect, hintKey = 'chart.tf.secondsHint', fit }: SecondsPieceProps & {
    model: SecondsBarModel;
    variant: Variant;
    fit?: TimeframeBarFit;
}) {
    const t = useTranslations('common');
    if (model.chips.length === 0)
        return null;
    return (<>
      {model.chips.map(m => {
            const available = !unserved(m.id);
            return (<button key={m.id} onClick={() => available && onSelect(m.id)} disabled={!available} title={available ? `${t('chart.tf.switchTo', { tf: m.label })} · ${t(hintKey)}` : t('chart.tf.unavailable')} aria-pressed={m.id === timeframe} data-tf-seconds={m.id} className={chipClassOf(variant, m.id === timeframe, available, fit?.chip)}>
            {m.label}
          </button>);
        })}
      {model.separator && <span className={`w-px h-5 bg-[var(--nx-border)] ${fit ? fit.sep : 'mx-0.5'}`} aria-hidden data-tf-seconds-sep/>}
    </>);
}
export function SecondsMenuGroup({ rows, timeframe, unserved, onSelect, hintKey = 'chart.tf.secondsHint' }: SecondsPieceProps & {
    rows: readonly BrokerSecondsTimeframeMeta[];
}) {
    const t = useTranslations('common');
    if (rows.length === 0)
        return null;
    return (<div className="py-1" data-tf-seconds-group>
      <div className="px-3 pt-1 pb-0.5 text-[10px] uppercase tracking-wide" style={{ color: cssVars.textMuted }}>
        {t('chart.tf.groups.seconds')}
      </div>
      <div className="px-3 pb-0.5 text-[10px]" style={{ color: cssVars.textMuted }}>
        {t(hintKey)}
      </div>
      {rows.map(m => {
            const available = !unserved(m.id);
            const active = m.id === timeframe;
            return (<div key={m.id} className="w-full flex items-center gap-2 px-3 py-1.5 text-sm" style={{ opacity: available ? 1 : 0.4 }}>
            <button onClick={() => available && onSelect(m.id)} disabled={!available} role="menuitemradio" aria-checked={active} title={available ? t('chart.tf.switchTo', { tf: m.label }) : t('chart.tf.unavailable')} className={`flex-1 text-left transition-colors ${available ? 'hover:text-[var(--nx-accent-blue)] cursor-pointer' : 'cursor-not-allowed'} ${active ? 'text-[var(--nx-accent-blue)] font-bold' : 'text-[var(--nx-text-primary)]'}`}>
              {m.label}
              {!available && (<span className="ml-2 text-[10px]" style={{ color: cssVars.textMuted }}>
                  {t('chart.tf.unavailableShort')}
                </span>)}
            </button>
          </div>);
        })}
    </div>);
}
export function TimeframeBar({ variant = 'desktop', fit: fitProp, mobileCap }: Props) {
    const fit = variant === 'mobile' ? undefined : fitProp;
    const t = useTranslations('common');
    const m2Mobile = useMobileV2Store(selectMobileV2On) && variant === 'mobile';
    const mainTimeframe = useChartStore(s => s.timeframe);
    const setTimeframe = useChartStore(s => s.setTimeframe);
    const tfFavorites = useChartStore(s => s.tfFavorites);
    const toggleTfFav = useChartStore(s => s.toggleTfFavorite);
    const mainSymbol = useChartStore(s => s.symbol);
    const paneChart = useActivePaneChart();
    const timeframe = paneChart ? paneChart.tf : mainTimeframe;
    const symbol = paneChart ? paneChart.symbol.toUpperCase() : mainSymbol;
    const source = sourceFor(symbol);
    const secondsOn = useBrokerSecondsAvailable(symbol) && !paneChart;
    useSyncExternalStore(subscribeBrokerUnserved, brokerUnservedVersion, brokerUnservedVersion);
    const seconds = secondsBarModel({ secondsOn, variant, timeframe });
    const secondsUnserved = (tf: string) => accountSeriesUnserved(symbol, tf);
    const secondsHintKey: SecondsHintKey = useBrokerDataBroker() === 'metaapi' ? 'chart.tf.secondsHintMt5' : 'chart.tf.secondsHint';
    const chips = catalogChipsFor(variant, tfFavorites, timeframe, seconds.chips.length, mobileCap);
    const fallbackSeq = useChartStore(s => s.secondsFallbackSeq);
    const seenFallback = useRef(fallbackSeq);
    useEffect(() => {
        if (fallbackSeq === seenFallback.current)
            return;
        seenFallback.current = fallbackSeq;
        useChartStore.getState().showHotkeyToast(t('chart.tf.secondsFallback'));
    }, [fallbackSeq, t]);
    const [open, setOpen] = useState(false);
    const moreRef = useRef<HTMLButtonElement>(null);
    const [anchor, setAnchor] = useState<{
        top: number;
        left: number;
    } | null>(null);
    useLayoutEffect(() => {
        if (!open) {
            setAnchor(null);
            return;
        }
        const r = moreRef.current?.getBoundingClientRect();
        if (r) {
            const left = Math.max(8, Math.min(r.left, window.innerWidth - 320 - 8));
            setAnchor({ top: r.bottom + 4, left });
        }
    }, [open]);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setOpen(false);
                moreRef.current?.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);
    useTouchMenuDismiss({ active: open, triggerRef: moreRef, onDismiss: () => setOpen(false) });
    const selectTf = (tf: Timeframe) => {
        if (paneChart) {
            if (tf !== paneChart.tf)
                useGridStore.getState().setPaneTf(paneChart.index, tf);
        }
        else if (tf !== timeframe)
            setTimeframe(tf);
        setOpen(false);
    };
    const chipClass = (tf: Timeframe, available: boolean) => chipClassOf(variant, tf === timeframe, available, fit?.chip);
    if (frame0212Enabled()) {
        return (<div className="flex items-center" data-tf-picker-row>
        <TimeframePickerTrigger ref={moreRef} timeframe={timeframe} open={open} variant={variant} pad={fit?.chip} onToggle={() => setOpen(o => !o)}/>
        {open && anchor && (createPortal(<>
            <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => setOpen(false)} aria-hidden/>
            <TimeframePickerMenu timeframe={timeframe} source={source} favorites={tfFavorites} seconds={seconds.menu} secondsHint={t(secondsHintKey)} secondsUnserved={secondsUnserved} anchor={anchor} onSelect={(tf) => {
                    const fromMenu = !!document.activeElement?.closest('[data-tf-picker-menu]');
                    selectTf(tf);
                    if (fromMenu)
                        moreRef.current?.focus();
                }} onToggleFavorite={toggleTfFav} onClose={() => { setOpen(false); moreRef.current?.focus(); }}/>
          </>, document.body) as unknown as ReactNode)}
      </div>);
    }
    return (<div className={`flex items-center ${fit ? fit.row : 'gap-0.5'}`} {...(m2Mobile ? { 'data-nx-m2-tf-row': '' } : {})} style={{ fontFamily: fonts.monoVar }}>
      
      <SecondsChips model={seconds} variant={variant} timeframe={timeframe} unserved={secondsUnserved} onSelect={selectTf} hintKey={secondsHintKey} fit={fit}/>
      {chips.map(tf => {
            const available = isTimeframeAvailableFor(tf, source);
            return (<button key={tf} onClick={() => available && selectTf(tf)} disabled={!available} title={available ? t('chart.tf.switchTo', { tf }) : t('chart.tf.unavailable')} aria-pressed={tf === timeframe} {...(m2Mobile ? { 'data-tf-end': chips.length - 1 - chips.indexOf(tf) } : {})} className={m2Mobile ? `${chipClass(tf, available)} nx-m2-hit-y` : chipClass(tf, available)}>
            {tf}
          </button>);
        })}

      
      <button ref={moreRef} onClick={() => setOpen(o => !o)} title={t('chart.tf.more')} aria-label={t('chart.tf.more')} aria-expanded={open} aria-haspopup="menu" className={`shrink-0 p-1.5 rounded transition-colors ${open ? 'text-[var(--nx-accent-blue)]' : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}${m2Mobile ? ' nx-m2-hit-y' : ''}`}>
        <MoreHorizontal size={variant === 'mobile' ? 16 : 13}/>
      </button>

      {open && anchor && (createPortal(<>
          <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => setOpen(false)} aria-hidden/>
          <div data-nx-touch-menu role="menu" aria-label={t('chart.tf.more')} style={{ top: anchor.top, left: anchor.left, width: 220, maxWidth: 320, fontFamily: fonts.monoVar }} className="fixed z-[10500] rounded max-h-[70vh] overflow-y-auto origin-top nx-glass-panel">
            
            <SecondsMenuGroup rows={seconds.menu} timeframe={timeframe} unserved={secondsUnserved} onSelect={selectTf} hintKey={secondsHintKey}/>
            {GROUP_ORDER.map(group => {
                const rows = TIMEFRAMES.filter(m => m.group === group);
                if (rows.length === 0)
                    return null;
                return (<div key={group} className="py-1">
                  <div className="px-3 pt-1 pb-0.5 text-[10px] uppercase tracking-wide" style={{ color: cssVars.textMuted }}>
                    {t(`chart.tf.groups.${group}`)}
                  </div>
                  {rows.map(m => {
                        const tf = m.id;
                        const available = isTimeframeAvailableFor(tf, source);
                        const fav = isFavorite(tfFavorites, tf);
                        const active = tf === timeframe;
                        return (<div key={tf} className="w-full flex items-center gap-2 px-3 py-1.5 text-sm" style={{ opacity: available ? 1 : 0.4 }}>
                        <button onClick={() => available && selectTf(tf)} disabled={!available} role="menuitemradio" aria-checked={active} title={available ? t('chart.tf.switchTo', { tf }) : t('chart.tf.unavailable')} className={`flex-1 text-left transition-colors ${available ? 'hover:text-[var(--nx-accent-blue)] cursor-pointer' : 'cursor-not-allowed'} ${active ? 'text-[var(--nx-accent-blue)] font-bold' : 'text-[var(--nx-text-primary)]'}`}>
                          {tf}
                          {!available && (<span className="ml-2 text-[10px]" style={{ color: cssVars.textMuted }}>
                              {t('chart.tf.unavailableShort')}
                            </span>)}
                        </button>
                        <button onClick={() => toggleTfFav(tf)} aria-pressed={fav} title={fav ? t('chart.tf.unfavorite') : t('chart.tf.favorite')} aria-label={fav ? t('chart.tf.unfavorite') : t('chart.tf.favorite')} className="shrink-0 p-0.5 rounded hover:bg-white/5 transition-colors">
                          <Star size={13} style={{
                                color: fav ? cssVars.amber : cssVars.textMuted,
                                fill: fav ? cssVars.amber : 'none',
                            }}/>
                        </button>
                      </div>);
                    })}
                </div>);
            })}
          </div>
        </>, document.body) as unknown as ReactNode)}
    </div>);
}
export default TimeframeBar;
