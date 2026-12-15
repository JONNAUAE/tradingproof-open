'use client';
import { forwardRef, useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Star, ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { TIMEFRAMES, isTimeframeAvailableFor, type TimeframeGroup, type TimeframeId, type TimeframeMeta, type BrokerSecondsTimeframeMeta, } from '@tp/types';
import type { Timeframe } from '@/stores/chartStore';
import { cssVars, fonts } from '@/lib/designTokens';
export const TOUCH_ROW = '[@media(pointer:coarse)]:min-h-[44px]';
const TOUCH_HIT = "relative [@media(pointer:coarse)]:after:content-[''] [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:inset-x-0 [@media(pointer:coarse)]:after:top-1/2 [@media(pointer:coarse)]:after:-translate-y-1/2 [@media(pointer:coarse)]:after:h-[44px]";
const CATALOG_GROUPS: readonly TimeframeGroup[] = ['minutes', 'hours', 'days'];
export function pickerFavorites(favorites: readonly string[]): TimeframeMeta[] {
    return TIMEFRAMES.filter(m => favorites.includes(m.id));
}
interface TriggerProps {
    timeframe: string;
    open: boolean;
    variant: 'desktop' | 'mobile';
    pad?: string;
    onToggle: () => void;
}
export const TimeframePickerTrigger = forwardRef<HTMLButtonElement, TriggerProps>(function TimeframePickerTrigger({ timeframe, open, variant, pad, onToggle }, ref) {
    const t = useTranslations('common');
    const label = t('chart.tf.picker', { tf: timeframe });
    return (<button ref={ref} type="button" data-tf-picker onClick={onToggle} title={label} aria-label={label} aria-expanded={open} aria-haspopup="menu" className={`shrink-0 flex items-center gap-0.5 ${variant === 'mobile' ? 'px-2' : (pad ?? 'px-2')} py-1.5 text-xs font-bold rounded transition-colors bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)] ${open ? 'text-[var(--nx-accent-blue)]' : 'text-[var(--nx-text-primary)]'} ${TOUCH_HIT}`} style={{ fontFamily: fonts.monoVar }}>
      <span data-tf-picker-value>{timeframe}</span>
      <ChevronDown size={12} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`}/>
    </button>);
});
interface MenuProps {
    timeframe: string;
    source: string;
    favorites: readonly string[];
    seconds: readonly BrokerSecondsTimeframeMeta[];
    secondsHint: string;
    secondsUnserved: (tf: string) => boolean;
    anchor: {
        top: number;
        left: number;
    };
    onSelect: (tf: Timeframe) => void;
    onToggleFavorite: (tf: TimeframeId) => void;
    onClose: () => void;
}
function rowButtonClass(available: boolean, active: boolean): string {
    return `flex-1 self-stretch flex items-center text-left transition-colors ${available ? 'hover:text-[var(--nx-accent-blue)] cursor-pointer' : 'cursor-not-allowed'} ${active ? 'text-[var(--nx-accent-blue)] font-bold' : 'text-[var(--nx-text-primary)]'}`;
}
export function TimeframePickerMenu({ timeframe, source, favorites, seconds, secondsHint, secondsUnserved, anchor, onSelect, onToggleFavorite, onClose, }: MenuProps) {
    const t = useTranslations('common');
    const menuRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const menu = menuRef.current;
        if (!menu)
            return;
        const items = menu.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]:not(:disabled)');
        const active = menu.querySelector<HTMLButtonElement>('[role="menuitemradio"][aria-checked="true"]:not(:disabled)');
        (active ?? items[0])?.focus({ preventScroll: false });
    }, []);
    const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Tab') {
            e.preventDefault();
            e.stopPropagation();
            onClose();
            return;
        }
        const back = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
        const fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight';
        if (!back && !fwd && e.key !== 'Home' && e.key !== 'End')
            return;
        e.preventDefault();
        e.stopPropagation();
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]:not(:disabled), [data-tf-star]') ?? []);
        if (items.length === 0)
            return;
        const at = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = e.key === 'Home' ? 0
            : e.key === 'End' ? items.length - 1
                : fwd ? (at + 1) % items.length
                    : (at <= 0 ? items.length - 1 : at - 1);
        items[next]?.focus();
    };
    const favRows = pickerFavorites(favorites);
    const header = (text: string) => (<div className="px-3 pt-1 pb-0.5 text-[10px] uppercase tracking-wide" style={{ color: cssVars.textMuted }}>
      {text}
    </div>);
    return (<div ref={menuRef} data-nx-touch-menu data-tf-picker-menu role="menu" aria-label={t('chart.tf.pickerList')} onKeyDown={onKeyDown} style={{ top: anchor.top, left: anchor.left, width: 220, maxWidth: 320, fontFamily: fonts.monoVar }} className="fixed z-[10500] rounded max-h-[70vh] overflow-y-auto origin-top nx-glass-panel">
      
      {favRows.length > 0 && (<div className="py-1" role="group" aria-label={t('chart.tf.groups.favorites')} data-tf-picker-favorites>
          {header(t('chart.tf.groups.favorites'))}
          <div className="px-2 pb-0.5 flex flex-wrap gap-0.5">
            {favRows.map(m => {
                const available = isTimeframeAvailableFor(m.id, source);
                const active = m.id === timeframe;
                return (<button key={m.id} type="button" role="menuitemradio" aria-checked={active} disabled={!available} onClick={() => available && onSelect(m.id)} title={available ? t('chart.tf.switchTo', { tf: m.label }) : t('chart.tf.unavailable')} className={`min-w-[40px] px-2 py-1.5 text-xs rounded transition-colors ${TOUCH_ROW} ${!available
                        ? 'text-[var(--nx-text-secondary)] opacity-40 cursor-not-allowed'
                        : active
                            ? 'bg-[var(--nx-accent-blue)] text-white font-bold'
                            : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}`}>
                  {m.label}
                </button>);
            })}
          </div>
        </div>)}

      
      {seconds.length > 0 && (<div className="py-1" role="group" aria-label={t('chart.tf.groups.seconds')} data-tf-seconds-group>
          {header(t('chart.tf.groups.seconds'))}
          <div className="px-3 pb-0.5 text-[10px]" style={{ color: cssVars.textMuted }}>{secondsHint}</div>
          {seconds.map(m => {
                const available = !secondsUnserved(m.id);
                const active = m.id === timeframe;
                return (<div key={m.id} className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm ${TOUCH_ROW}`} style={{ opacity: available ? 1 : 0.4 }}>
                <button type="button" role="menuitemradio" aria-checked={active} disabled={!available} onClick={() => available && onSelect(m.id)} title={available ? t('chart.tf.switchTo', { tf: m.label }) : t('chart.tf.unavailable')} className={rowButtonClass(available, active)}>
                  {m.label}
                  {!available && <span className="ml-2 text-[10px]" style={{ color: cssVars.textMuted }}>{t('chart.tf.unavailableShort')}</span>}
                </button>
              </div>);
            })}
        </div>)}

      
      {CATALOG_GROUPS.map(g => {
            const rows = TIMEFRAMES.filter(m => m.group === g);
            if (rows.length === 0)
                return null;
            return (<div key={g} className="py-1" role="group" aria-label={t(`chart.tf.groups.${g}`)}>
            {header(t(`chart.tf.groups.${g}`))}
            {rows.map(m => {
                    const tf = m.id;
                    const available = isTimeframeAvailableFor(tf, source);
                    const fav = favorites.includes(tf);
                    const active = tf === timeframe;
                    const favLabel = fav ? t('chart.tf.unfavoriteList') : t('chart.tf.favoriteList');
                    return (<div key={tf} className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm ${TOUCH_ROW}`} style={{ opacity: available ? 1 : 0.4 }}>
                  <button type="button" role="menuitemradio" aria-checked={active} disabled={!available} onClick={() => available && onSelect(tf)} title={available ? t('chart.tf.switchTo', { tf }) : t('chart.tf.unavailable')} className={rowButtonClass(available, active)}>
                    {tf}
                    {!available && <span className="ml-2 text-[10px]" style={{ color: cssVars.textMuted }}>{t('chart.tf.unavailableShort')}</span>}
                  </button>
                  <button type="button" onClick={() => onToggleFavorite(tf)} aria-pressed={fav} title={favLabel} aria-label={`${favLabel} · ${tf}`} data-tf-star={tf} className={`shrink-0 p-0.5 rounded hover:bg-white/5 transition-colors flex items-center justify-center [@media(pointer:coarse)]:min-w-[44px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:-my-1.5 [@media(pointer:coarse)]:-mr-3`}>
                    <Star size={13} style={{ color: fav ? cssVars.amber : cssVars.textMuted, fill: fav ? cssVars.amber : 'none' }}/>
                  </button>
                </div>);
                })}
          </div>);
        })}
    </div>);
}
