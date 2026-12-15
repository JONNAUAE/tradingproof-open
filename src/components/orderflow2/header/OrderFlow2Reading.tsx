'use client';
import { useTier } from '@/hooks/useTier';
import { isOfTapeOnlySymbol, of2ChartAllows, of2ChartSpecFor, of2MountsFor, useCgPairsOn } from '@/lib/orderflow2/cgTape';
import { Of2PlanChip } from './Of2PlanChip';
import { of2ReasonKeys } from './reasonKeys';
import type { UpgradeFeature } from '@/hooks/useUpgradeModal';
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { OfSymbolSpec } from '@tp/types';
import { useChartStore } from '@/stores/chartStore';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { selectChartLabelZone } from '@/lib/chartTimezone';
import { getXraySummary, subscribeXraySummary, EMPTY_SUMMARY, type XraySummary } from '@/lib/orderflow2/render/summary';
import { fmtClock, fmtNum, fmtSigned, fmtUsd, ofLocaleOf, priceDigits, type OfLocale } from '@/lib/orderflow2/render/format';
import { ofUnitFor } from '../xray/XrayLayer';
import { OF2_PHONE_LEGEND_VAR } from '@/lib/frame/layout';
import { frame0212Enabled } from '@/lib/frame/frame0212';
import { fmtUsdCompact, useSessionUsd } from '@/open/bar/sessionUsd';
const FOLD_KEY = 'tradingproof_of2_reading_v1';
const foldListeners = new Set<() => void>();
export function readFold(): boolean {
    try {
        if (typeof localStorage === 'undefined')
            return false;
        const v = localStorage.getItem(FOLD_KEY);
        if (v === 'folded')
            return true;
        if (v === 'open')
            return false;
        if (typeof window === 'undefined')
            return false;
        if (frame0212Enabled())
            return true;
        return window.innerWidth < 768;
    }
    catch {
        return false;
    }
}
let folded = readFold();
function setFolded(v: boolean): void {
    folded = v;
    try {
        localStorage.setItem(FOLD_KEY, v ? 'folded' : 'open');
    }
    catch { }
    for (const cb of Array.from(foldListeners))
        cb();
}
const subFold = (cb: () => void) => { foldListeners.add(cb); return () => { foldListeners.delete(cb); }; };
const getFold = () => folded;
export function readingVisible(on: boolean, active: boolean, spec: OfSymbolSpec | null): spec is OfSymbolSpec {
    return on && active && spec !== null;
}
function useReadingState() {
    const symbol = String(useChartStore((s) => s.symbol) ?? '').toUpperCase();
    const cgOn = useCgPairsOn();
    const spec = of2ChartSpecFor(symbol, cgOn);
    const on = of2MountsFor(useOrderFlow2Store((s) => s.on), symbol, cgOn);
    const { tier, openUpgrade } = useTier();
    const planAllows = of2ChartAllows(tier, symbol, cgOn);
    const active = useOrderFlow2Store((s) => s.active[symbol] === true) && planAllows;
    const summary = useSyncExternalStore(subscribeXraySummary, getXraySummary, getXraySummary);
    const isFolded = useSyncExternalStore(subFold, getFold, getFold);
    return { tapeOnly: isOfTapeOnlySymbol(symbol), symbol, spec, visible: readingVisible(on, active, spec), summary: summary.symbol === symbol ? summary : EMPTY_SUMMARY, isFolded, tier, openUpgrade };
}
export interface ReadingViewProps {
    summary: XraySummary;
    spec: OfSymbolSpec;
    symbol: string;
    locale: OfLocale;
    timeframe: string;
    zone: string;
    folded: boolean;
}
function SessionUsdCell({ usd, locale }: {
    usd: {
        buyUsd: number;
        sellUsd: number;
    };
    locale: OfLocale;
}) {
    const t = useTranslations('openBar');
    return (<div className="grid grid-cols-[auto_auto] items-baseline gap-x-1.5 gap-y-0 text-[11px] leading-[1.25] whitespace-nowrap" data-of2-usd title={t('usdHelp')} aria-label={t('usdLabel')}>
      <span className="text-[var(--nx-text-muted)]">{t('buys')}</span>
      <b className="font-mono font-semibold tabular-nums text-right text-[var(--nx-accent-green)]">{fmtUsdCompact(usd.buyUsd, locale)}</b>
      <span className="text-[var(--nx-text-muted)]">{t('sells')}</span>
      <b className="font-mono font-semibold tabular-nums text-right text-[var(--nx-accent-red)]">{fmtUsdCompact(usd.sellUsd, locale)}</b>
    </div>);
}
export function OrderFlow2HeaderView({ summary: s, spec, symbol, locale, timeframe, zone, folded: isFolded, onToggle, plan, usd }: ReadingViewProps & {
    onToggle: () => void;
    plan?: {
        tier: unknown;
        onUpgrade: (feature: UpgradeFeature) => void;
    };
    usd?: {
        buyUsd: number;
        sellUsd: number;
    } | null;
}) {
    const t = useTranslations('orderflow2');
    const digits = priceDigits(spec.bin, spec.tick);
    const unit = ofUnitFor(symbol, locale);
    const up = s.hasData && s.lastClose >= s.firstOpen;
    const priceTxt = s.hasData ? fmtNum(s.lastClose, digits, locale) : '—';
    const buyPct = s.buyPct;
    return (<section aria-label={t('header.region')} data-of2-header className="flex-shrink-0 mx-1.5 mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5 rounded-xl nx-glass-panel select-none">
      <div className="flex items-baseline gap-2 min-w-0">
        <b className={`font-mono font-extrabold tracking-tight tabular-nums ${isFolded ? 'text-base' : 'text-xl md:text-2xl'} ${s.hasData ? (up ? 'text-[var(--nx-accent-green)]' : 'text-[var(--nx-accent-red)]') : 'text-[var(--nx-text-muted)]'}`}>
          {priceTxt}
        </b>
        {!isFolded && (<span className="hidden sm:inline font-mono text-[11px] text-[var(--nx-text-secondary)] truncate" title={t('header.sessionHelp')}>
            
            {isOfTapeOnlySymbol(symbol) ? t('tape.source', { tf: timeframe }) : t('header.source', { tf: timeframe })}
            {s.hasData ? ` · ${t('header.range', { from: fmtClock(s.from, locale, zone), to: fmtClock(s.to, locale, zone) })}` : ''}
          </span>)}
      </div>
      {!s.hasData && (<span className="flex-1 min-w-0 leading-snug text-[11px] text-[var(--nx-text-secondary)]">
          {t(of2ReasonKeys(s.reason, isOfTapeOnlySymbol(symbol)).long)}
        </span>)}
      {s.hasData && (<div className="flex flex-wrap items-center gap-x-5 gap-y-1 ml-auto" title={t('header.sessionHelp')}>
          {!isFolded && (<div className="hidden md:flex flex-col gap-1">
              <small className="text-[11px] text-[var(--nx-text-muted)]">{t('header.buyersVsSellers')}</small>
              <div className="relative h-2 w-[150px] rounded bg-[var(--nx-accent-red)] overflow-hidden" aria-hidden>
                <i className="absolute inset-y-0 left-0 bg-[var(--nx-accent-green)] border-r-2 border-[var(--nx-bg-primary)]" style={{ width: `${buyPct ?? 50}%` }}/>
              </div>
            </div>)}
          <div className="flex flex-col gap-0.5">
            <small className="text-[11px] text-[var(--nx-text-muted)]">{t('header.buys')}</small>
            <strong className="font-mono text-sm tabular-nums">{buyPct === null ? '—' : `${fmtNum(buyPct, 1, locale)} %`}</strong>
          </div>
          <div className="flex flex-col gap-0.5">
            
            <small className="text-[11px] text-[var(--nx-text-muted)]"><span className="hidden sm:inline">{t('header.sessionDelta')}</span><span className="sm:hidden">{t('header.sessionDeltaShort')}</span></small>
            <strong className={`font-mono text-sm tabular-nums ${s.delta >= 0 ? 'text-[var(--nx-accent-green)]' : 'text-[var(--nx-accent-red)]'}`}>
              {fmtSigned(s.delta, locale)} {unit}
            </strong>
          </div>
          {usd && <SessionUsdCell usd={usd} locale={locale}/>}
        </div>)}
      
      {!isFolded && plan && <Of2PlanChip tier={plan.tier} onUpgrade={plan.onUpgrade}/>}
      <button type="button" onClick={onToggle} aria-expanded={!isFolded} aria-label={isFolded ? t('header.expand') : t('header.collapse')} title={isFolded ? t('header.expand') : t('header.collapse')} className={`${s.hasData ? '' : 'ml-auto'} flex items-center justify-center w-8 h-8 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]`}>
        {isFolded ? <ChevronDown size={15}/> : <ChevronUp size={15}/>}
      </button>
    </section>);
}
export function OrderFlow2Header() {
    const locale = ofLocaleOf(useLocale());
    const timeframe = useChartStore((s) => s.timeframe);
    const zone = useChartStore(selectChartLabelZone);
    const { symbol, spec, visible, summary, isFolded, tier, openUpgrade, tapeOnly } = useReadingState();
    const toggle = useCallback(() => setFolded(!getFold()), []);
    const usd = useSessionUsd(summary.symbol);
    if (!visible || !spec)
        return null;
    return <OrderFlow2HeaderView summary={summary} spec={spec} symbol={symbol} locale={locale} timeframe={timeframe} zone={zone} folded={isFolded} onToggle={toggle} plan={tapeOnly ? undefined : { tier, onUpgrade: openUpgrade }} usd={summary.hasData ? usd : null}/>;
}
export function OrderFlow2LegendView({ summary: s, symbol, locale, folded: isFolded, onToggle, plan }: Pick<ReadingViewProps, 'summary' | 'symbol' | 'locale' | 'folded'> & {
    onToggle: () => void;
    plan?: {
        tier: unknown;
        onUpgrade: (feature: UpgradeFeature) => void;
    };
}) {
    const t = useTranslations('orderflow2');
    const unit = ofUnitFor(symbol, locale);
    const reason = of2ReasonKeys(s.reason, isOfTapeOnlySymbol(symbol));
    return (<span data-of2-legend className="flex items-center gap-2 text-[11px] flex-shrink-0" title={s.hasData ? t('header.sessionHelp') : t(reason.long)}>
      {s.hasData ? (<>
          <span className="text-[var(--nx-text-secondary)]">
            {t('header.buys')} <b className="font-mono tabular-nums text-[var(--nx-text-primary)]">{s.buyPct === null ? '—' : `${fmtNum(s.buyPct, 1, locale)} %`}</b>
          </span>
          <span className="text-[var(--nx-text-secondary)]">
            {t('header.sessionDeltaShort')} <b className={`font-mono tabular-nums ${s.delta >= 0 ? 'text-[var(--nx-accent-green)]' : 'text-[var(--nx-accent-red)]'}`}>{fmtSigned(s.delta, locale)} {unit}</b>
          </span>
        </>) : (<span className="text-[var(--nx-text-muted)]">{t(reason.short)}</span>)}
      {s.hasData && (<button type="button" onClick={onToggle} aria-expanded={!isFolded} aria-label={isFolded ? t('legend.showFooter') : t('legend.hideFooter')} title={isFolded ? t('legend.showFooter') : t('legend.hideFooter')} data-of2-fold-toggle="" style={{ pointerEvents: 'auto' }} className="flex items-center justify-center w-5 h-5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]">
          {isFolded ? <ChevronDown size={12}/> : <ChevronUp size={12}/>}
        </button>)}
      
      {plan && <Of2PlanChip tier={plan.tier} onUpgrade={plan.onUpgrade} compact/>}
    </span>);
}
export function OrderFlow2Legend() {
    const locale = ofLocaleOf(useLocale());
    const { symbol, spec, visible, summary, isFolded, tier, openUpgrade, tapeOnly } = useReadingState();
    const toggle = useCallback(() => setFolded(!getFold()), []);
    if (!visible || !spec)
        return null;
    return <OrderFlow2LegendView summary={summary} symbol={symbol} locale={locale} folded={isFolded} onToggle={toggle} plan={tapeOnly ? undefined : { tier, onUpgrade: openUpgrade }}/>;
}
export const OF2_PHONE_LEGEND_TOP = 24;
export const OF2_PHONE_LEGEND_LEFT = 8;
export function OrderFlow2LegendPhoneView({ summary: s, symbol, locale, folded: isFolded, onToggle, plan }: Pick<ReadingViewProps, 'summary' | 'symbol' | 'locale' | 'folded'> & {
    onToggle: () => void;
    plan?: {
        tier: unknown;
        onUpgrade: (feature: UpgradeFeature) => void;
    };
}) {
    const t = useTranslations('orderflow2');
    const unit = ofUnitFor(symbol, locale);
    const [longReason, setLongReason] = useState(false);
    const ref = useRef<HTMLDivElement | null>(null);
    const reason = of2ReasonKeys(s.reason, isOfTapeOnlySymbol(symbol));
    useLayoutEffect(() => {
        const el = ref.current;
        const host = el?.parentElement;
        if (!el || !host)
            return;
        let last = -1;
        const publish = () => {
            const h = Math.ceil(el.offsetHeight) + 4;
            if (h === last)
                return;
            last = h;
            host.style.setProperty(OF2_PHONE_LEGEND_VAR, `${h}px`);
        };
        publish();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(publish) : null;
        ro?.observe(el);
        return () => { ro?.disconnect(); host.style.removeProperty(OF2_PHONE_LEGEND_VAR); };
    }, []);
    return (<div ref={ref} data-of2-legend-phone="" className="absolute z-[12] flex flex-wrap items-center gap-x-2 px-1.5 rounded-md nx-glass-panel text-[10px] leading-[18px] font-mono select-none" style={{ top: OF2_PHONE_LEGEND_TOP, left: OF2_PHONE_LEGEND_LEFT, maxWidth: 'calc(100% - 96px)', pointerEvents: 'auto' }}>
      {s.hasData ? (<>
          <span className="text-[var(--nx-text-secondary)] whitespace-nowrap">
            {t('header.buys')} <b className="tabular-nums text-[var(--nx-text-primary)]">{s.buyPct === null ? '—' : `${fmtNum(s.buyPct, 1, locale)} %`}</b>
          </span>
          <span className="text-[var(--nx-text-secondary)] whitespace-nowrap">
            {t('header.sessionDeltaShort')} <b className={`tabular-nums ${s.delta >= 0 ? 'text-[var(--nx-accent-green)]' : 'text-[var(--nx-accent-red)]'}`}>{fmtSigned(s.delta, locale)} {unit}</b>
          </span>
          <button type="button" onClick={onToggle} aria-expanded={!isFolded} aria-label={isFolded ? t('legend.showFooter') : t('legend.hideFooter')} data-of2-fold-toggle="" className="relative flex items-center justify-center w-5 h-5 -mr-1 rounded text-[var(--nx-text-secondary)] after:absolute after:-inset-3 after:content-['']">
            {isFolded ? <ChevronDown size={12}/> : <ChevronUp size={12}/>}
          </button>
        </>) : (<button type="button" onClick={() => setLongReason((v) => !v)} aria-expanded={longReason} className={`relative text-left text-[var(--nx-text-muted)] after:absolute after:-inset-y-3 after:-inset-x-1 after:content-[''] ${longReason ? 'whitespace-normal py-0.5' : 'whitespace-nowrap'}`}>
          {longReason ? t(reason.long) : t(reason.short)}
        </button>)}
      
      {plan && <Of2PlanChip tier={plan.tier} onUpgrade={plan.onUpgrade} compact/>}
    </div>);
}
export function OrderFlow2LegendPhone() {
    const locale = ofLocaleOf(useLocale());
    const { symbol, spec, visible, summary, isFolded, tier, openUpgrade, tapeOnly } = useReadingState();
    const toggle = useCallback(() => setFolded(!getFold()), []);
    if (!visible || !spec)
        return null;
    return <OrderFlow2LegendPhoneView summary={summary} symbol={symbol} locale={locale} folded={isFolded} onToggle={toggle} plan={tapeOnly ? undefined : { tier, onUpgrade: openUpgrade }}/>;
}
const bold = (chunks: ReactNode) => <b className="font-semibold text-[var(--nx-text-primary)] tabular-nums">{chunks}</b>;
const dotClass = (tone: 'buy' | 'sell' | 'violet') => `mt-[5px] h-[9px] w-[9px] flex-none rounded-full ${tone === 'buy' ? 'bg-[var(--nx-accent-green)]' : tone === 'sell' ? 'bg-[var(--nx-accent-red)]' : 'bg-[var(--nx-accent-blue)]'}`;
export function OrderFlow2FooterView({ summary: s, spec, symbol, locale, zone, floating = false }: Omit<ReadingViewProps, 'timeframe' | 'folded'> & {
    floating?: boolean;
}) {
    const t = useTranslations('orderflow2');
    const digits = priceDigits(spec.bin, spec.tick);
    const unit = ofUnitFor(symbol, locale);
    return (<section aria-label={t('header.region')} data-of2-footer className={`${floating ? 'min-h-0 overflow-y-auto overscroll-contain' : 'flex-shrink-0 mx-1.5 mb-1'} grid gap-x-6 gap-y-1.5 px-3 py-2 rounded-xl nx-glass-panel text-[12px] md:text-[13px] leading-snug text-[var(--nx-text-secondary)]`} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
      {s.biggest && (<p className="m-0 flex gap-2.5 min-w-0">
          <span className={dotClass(s.biggest.side)} aria-hidden/>
          <span>
            {t.rich('footer.biggest', {
                b: bold, usd: fmtUsd(s.biggest.usd, locale), side: s.biggest.side,
                price: fmtNum(s.biggest.price, digits, locale), time: fmtClock(s.biggest.t, locale, zone),
            })}
            {s.biggest.basis === 'tape' ? <> <span className="text-[var(--nx-text-muted)]">{t('footer.inferred')}</span></> : null}
          </span>
        </p>)}
      {s.heaviest && (<p className="m-0 flex gap-2.5 min-w-0">
          <span className={dotClass(s.heaviest.delta >= 0 ? 'buy' : 'sell')} aria-hidden/>
          <span>
            {t.rich('footer.heaviest', {
                b: bold, time: fmtClock(s.heaviest.t, locale, zone), delta: fmtSigned(s.heaviest.delta, locale), unit,
                side: s.heaviest.delta >= 0 ? 'buy' : 'sell',
            })}
          </span>
        </p>)}
      <p className="m-0 flex gap-2.5 min-w-0">
        <span className={dotClass('violet')} aria-hidden/>
        <span>
          {s.zones > 0 ? t.rich('footer.zones', { b: bold, n: s.zones }) : t('footer.noZones')}{' '}
          {s.vaTop !== null && s.vaBottom !== null
            ? t.rich('footer.value', { b: bold, bottom: fmtNum(s.vaBottom, digits, locale), top: fmtNum(s.vaTop, digits, locale) })
            : null}
        </span>
      </p>
    </section>);
}
export function OrderFlow2Footer() {
    const locale = ofLocaleOf(useLocale());
    const zone = useChartStore(selectChartLabelZone);
    const { symbol, spec, visible, summary, isFolded } = useReadingState();
    if (!visible || !spec || isFolded || !summary.hasData)
        return null;
    return <OrderFlow2FooterView summary={summary} spec={spec} symbol={symbol} locale={locale} zone={zone}/>;
}
export const OF2_FLOAT_TOP = 56;
export const OF2_FLOAT_LEFT = 14;
export const OF2_FLOAT_RIGHT_FREE = 108;
export function OrderFlow2FooterFloat() {
    const locale = ofLocaleOf(useLocale());
    const zone = useChartStore(selectChartLabelZone);
    const { symbol, spec, visible, summary, isFolded } = useReadingState();
    const ref = useRef<HTMLDivElement | null>(null);
    const open = visible && !!spec && !isFolded && summary.hasData;
    useLayoutEffect(() => {
        const el = ref.current;
        if (!open || !el || typeof window === 'undefined')
            return;
        const place = () => {
            const host = el.offsetParent as HTMLElement | null;
            let top = OF2_FLOAT_TOP;
            if (host) {
                const hostTop = host.getBoundingClientRect().top;
                const listOpen = !!host.querySelector('[data-legend-pill][aria-expanded="true"]');
                for (const sel of ['[data-of2-legend-phone]', ...(listOpen ? ['[data-legend-rows-scroll]'] : [])]) {
                    const node = host.querySelector(sel);
                    const b = node?.getBoundingClientRect();
                    if (b && b.height > 0)
                        top = Math.max(top, Math.ceil(b.bottom - hostTop) + 6);
                }
            }
            el.style.top = `${top}px`;
            el.style.maxHeight = `calc(100% - ${top + 44}px)`;
        };
        place();
        window.addEventListener('resize', place);
        return () => window.removeEventListener('resize', place);
    }, [open]);
    useLayoutEffect(() => {
        if (!open || typeof document === 'undefined')
            return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setFolded(true); };
        const onDown = (e: Event) => {
            const el = e.target as Element | null;
            if (!el || ref.current?.contains(el))
                return;
            if (typeof el.closest === 'function' && el.closest('[data-of2-fold-toggle]'))
                return;
            setFolded(true);
        };
        document.addEventListener('keydown', onKey);
        document.addEventListener('pointerdown', onDown, true);
        return () => {
            document.removeEventListener('keydown', onKey);
            document.removeEventListener('pointerdown', onDown, true);
        };
    }, [open]);
    if (!open || !spec)
        return null;
    return (<div ref={ref} data-of2-float="" className="absolute z-[20] flex" style={{
            top: OF2_FLOAT_TOP, left: OF2_FLOAT_LEFT,
            maxWidth: `min(760px, calc(100% - ${OF2_FLOAT_LEFT + OF2_FLOAT_RIGHT_FREE}px))`,
            maxHeight: `calc(100% - ${OF2_FLOAT_TOP + 44}px)`,
        }}>
      <OrderFlow2FooterView summary={summary} spec={spec} symbol={symbol} locale={locale} zone={zone} floating/>
    </div>);
}
