'use client';
import { useEffect, useId, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { OF_CORE_SPECS } from '@tp/types';
import { useChartStore } from '@/stores/chartStore';
import { useTier } from '@/hooks/useTier';
import { of2PlanAllowsSymbol } from '@/lib/orderflow2/plan';
import { isOfTapeOnlySymbol, of2ChartSpecFor, of2HasBook, useCgPairsOn, usePhoenixBookOn } from '@/lib/orderflow2/cgTape';
import { sessionModeOf, useOrderFlow2Store, type OrderFlow2Settings } from '@/stores/orderFlow2Store';
import { openOrderFlow2Help } from '../help/helpStore';
import { portalToBody } from '@/components/portalToBody';
import { fmtNum, fmtUsd, ofLocaleOf, priceDigits } from '@/lib/orderflow2/render/format';
import { LegacyLayersSection } from '@/components/orderflow/LegacyLayersSection';
import { GlassSelect } from '@/components/ui/GlassSelect';
import { GammaSettingsRow } from '../gamma/GammaSettingsRow';
import { gammaUnderlyingForSymbol, selectGammaLayerOn, selectGammaPreviewOn, useGammaLayerStore, useGammaPreviewStore } from '@/lib/gamma/gammaStore';
export const OF2_SETTINGS_EVENT = 'tradingproof:of2-settings';
const BIN_KS = [1, 2, 5, 10, 20, 50] as const;
const RATIOS = [1.5, 2, 3, 4] as const;
const BIG_USD = [100000, 250000, 500000, 1000000, 2000000, 5000000] as const;
const BIG_USD_TAPE = [10000, 25000, 50000, 100000, 250000, 500000] as const;
const BOOK_LAYERS: ReadonlySet<LayerKey> = new Set<LayerKey>(['heat', 'iceberg', 'walls']);
type LayerKey = 'xray' | 'heat' | 'bigTrades' | 'profile' | 'sessions' | 'deltaStrips' | 'iceberg' | 'walls' | 'lens';
const LAYERS: ReadonlyArray<LayerKey> = ['xray', 'heat', 'bigTrades', 'profile', 'sessions', 'deltaStrips', 'iceberg', 'walls', 'lens'];
export interface SettingsPanelProps {
    mode: 'anchored' | 'sheet';
    anchor: {
        top: number;
        right: number;
    } | null;
    onClose: () => void;
    returnFocus?: () => HTMLElement | null;
}
export function OrderFlow2SettingsPanel({ mode, anchor, onClose, returnFocus }: SettingsPanelProps) {
    const t = useTranslations('orderflow2');
    const locale = ofLocaleOf(useLocale());
    const symbol = String(useChartStore((s) => s.symbol) ?? '').toUpperCase();
    const cgPairsOn = useCgPairsOn();
    const spec = of2ChartSpecFor(symbol, cgPairsOn);
    const tapeOnly = isOfTapeOnlySymbol(symbol);
    const phoenixOn = usePhoenixBookOn();
    const phoenixBook = tapeOnly && phoenixOn;
    const gammaPreview = useGammaPreviewStore(selectGammaPreviewOn);
    const gammaLayer = useGammaLayerStore(selectGammaLayerOn);
    const gammaCredit = gammaPreview && gammaLayer && gammaUnderlyingForSymbol(symbol) !== null;
    const layers = (of2HasBook(symbol, phoenixBook) ? LAYERS : LAYERS.filter((k) => !BOOK_LAYERS.has(k)))
        .filter((k) => k !== 'sessions' || cgPairsOn);
    const bigUsd: readonly number[] = tapeOnly ? BIG_USD_TAPE : BIG_USD;
    const settings = useOrderFlow2Store((s) => s.settings);
    const active = useOrderFlow2Store((s) => s.active[symbol] === true);
    const chosenBin = useOrderFlow2Store((s) => s.binBySymbol[symbol] ?? 0);
    const sessionMode = useOrderFlow2Store((s) => sessionModeOf(s, symbol));
    const sessId = useId();
    const panelRef = useRef<HTMLDivElement>(null);
    const titleId = useId();
    const binId = useId();
    const bigId = useId();
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    const returnFocusRef = useRef(returnFocus);
    returnFocusRef.current = returnFocus;
    useEffect(() => {
        const active = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
        const prev = active && active !== document.body ? active : null;
        panelRef.current?.querySelector<HTMLElement>('button, input, select')?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || (e.target as HTMLElement | null)?.getAttribute?.('aria-expanded') === 'true')
                return;
            e.stopPropagation();
            onCloseRef.current();
        };
        window.addEventListener('keydown', onKey, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            const back = prev ?? returnFocusRef.current?.() ?? null;
            if (back && typeof back.focus === 'function' && document.contains(back))
                back.focus();
        };
    }, []);
    const patch = (p: Partial<OrderFlow2Settings>) => useOrderFlow2Store.getState().patchSettings(p);
    const pos: React.CSSProperties = mode === 'anchored' && anchor
        ? { top: anchor.top, right: anchor.right, maxHeight: `calc(100dvh - ${Math.round(anchor.top + 12)}px)` }
        : { left: 8, right: 8, bottom: 'max(8px, env(safe-area-inset-bottom))', maxHeight: '82dvh' };
    return portalToBody(<>
      
      <div className={`fixed inset-0 z-[10490] nx-touch-veil${mode === 'anchored' ? '' : ' nx-glass-sheet-veil'}`} onClick={onClose} aria-hidden/>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} data-of2-settings style={pos} className={`fixed z-[10500] ${mode === 'anchored' ? 'w-[300px]' : 'mx-auto max-w-[420px]'} overflow-y-auto overscroll-contain rounded-xl p-3 nx-glass-panel text-[var(--nx-text-primary)]`}>
        <div className="flex items-baseline justify-between gap-2 mb-2">
          <h2 id={titleId} className="text-sm font-bold">{t('settings.title')}</h2>
          <button type="button" onClick={onClose} className="text-xs px-2 py-1.5 min-h-[32px] rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]">
            {t('settings.close')}
          </button>
        </div>

        {!spec ? (<>
            <Unavailable symbol={symbol} onPick={onClose}/>
            <LegacyLayersSection className="mt-3"/>
          </>) : (<>
            <p className="text-[11px] text-[var(--nx-text-secondary)] mb-2">{t('settings.subtitle', { symbol: spec.name[locale] })}</p>

            <fieldset className="mb-3">
              <legend className="text-[10px] font-bold uppercase tracking-wide text-[var(--nx-text-muted)] mb-1">{t('settings.layers')}</legend>
              {layers.map((k) => (<label key={k} className="flex items-center justify-between gap-3 py-1.5 min-h-[36px] text-xs cursor-pointer">
                  <span>{t(`settings.${k}`)}</span>
                  <input type="checkbox" role="switch" aria-checked={settings[k]} checked={settings[k]} onChange={(e) => patch({ [k]: e.currentTarget.checked } as Partial<OrderFlow2Settings>)} className="h-4 w-4 accent-[var(--nx-accent-blue)]"/>
                </label>))}
            </fieldset>

            
            {settings.sessions && cgPairsOn && (<div className="-mt-1 mb-3 text-xs" data-of2-session-mode>
                <span id={sessId} className="block mb-1 font-semibold">{t('settings.sessionMode')}</span>
                <GlassSelect ariaLabelledBy={sessId} value={sessionMode} onChange={(v) => useOrderFlow2Store.getState().setSessionModeFor(symbol, v === 'day' ? 'day' : 'sessions')} options={[
                    { value: 'sessions', label: t('settings.sessionModeSessions') },
                    { value: 'day', label: t('settings.sessionModeDay') },
                ]}/>
                <span className="block mt-1 text-[10px] text-[var(--nx-text-muted)]">{t('settings.sessionsHelp')}</span>
              </div>)}

            
            <GammaSettingsRow symbol={symbol}/>

            
            {tapeOnly && (<div data-of2-tape-note className="-mt-1 mb-3 text-[10px] leading-snug text-[var(--nx-text-muted)]">
                {phoenixBook
                    ? <p>{t('tape.phoenixBook')}</p>
                    : <p>{t('tape.noBook')}</p>}
                <p className="mt-0.5 font-semibold text-[var(--nx-text-secondary)]">
                  {t('tape.attribution')}{phoenixBook && <span data-of2-phoenix-attribution>{' · '}{t('tape.bookAttribution')}</span>}
                  {gammaCredit && <span data-of2-gamma-attribution>{' · '}{t('gamma.attribution')}</span>}
                </p>
              </div>)}

            
            {!tapeOnly && <LegacyLayersSection className="-mt-1 mb-3"/>}

            <div className="mb-3 text-xs">
              <span id={binId} className="block mb-1 font-semibold">{t('settings.bin')}</span>
              <GlassSelect ariaLabelledBy={binId} value={chosenBin > 0 ? String(chosenBin) : '0'} onChange={(v) => useOrderFlow2Store.getState().setBinFor(symbol, Number(v))} className="font-mono" listClassName="font-mono" options={[
                { value: '0', label: t('settings.binAuto') },
                ...BIN_KS.map((k) => {
                    const b = Math.round(spec.bin * k * 1e8) / 1e8;
                    return { value: String(b), label: fmtNum(b, Math.max(0, priceDigits(spec.bin, spec.tick)), locale) };
                }),
            ]}/>
              <span className="block mt-1 text-[10px] text-[var(--nx-text-muted)]">{t('settings.binHelp')}</span>
            </div>

            <div className="mb-3 text-xs" role="group" aria-label={t('settings.imbalance')}>
              <span className="block mb-1 font-semibold">{t('settings.imbalance')}</span>
              <div className="flex gap-1">
                {RATIOS.map((r) => (<button key={r} type="button" aria-pressed={settings.imbalanceRatio === r} onClick={() => patch({ imbalanceRatio: r })} className={`flex-1 rounded px-2 py-1.5 min-h-[32px] font-mono transition-colors ${settings.imbalanceRatio === r ? 'bg-[var(--nx-accent-blue)] text-[var(--nx-on-accent)]' : 'bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)]'}`}>
                    {fmtNum(r * 100, 0, locale)} %
                  </button>))}
              </div>
              <span className="block mt-1 text-[10px] text-[var(--nx-text-muted)]">{t('settings.imbalanceHelp', { pct: `${fmtNum(settings.imbalanceRatio * 100, 0, locale)} %` })}</span>
            </div>

            {(!tapeOnly || phoenixBook) && <HeatLookControls />}

            <div className="mb-3 text-xs">
              <span id={bigId} className="block mb-1 font-semibold">{t('settings.bigTrade')}</span>
              <GlassSelect ariaLabelledBy={bigId} value={settings.bigTradeUsd === null ? '0' : String(settings.bigTradeUsd)} onChange={(v) => { const n = Number(v); patch({ bigTradeUsd: n > 0 ? n : null }); }} className="font-mono" listClassName="font-mono" options={[
                { value: '0', label: t('settings.bigTradeDefault', { usd: fmtUsd(spec.bigTradeUsd, locale) }) },
                ...bigUsd.map((u) => ({ value: String(u), label: fmtUsd(u, locale) })),
            ]}/>
            </div>

            {active && (<button type="button" onClick={() => { useOrderFlow2Store.getState().setActive(symbol, false); onClose(); }} className="w-full mb-2 rounded px-3 py-2 min-h-[36px] text-xs font-semibold bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)]">
                {t('settings.turnOff', { symbol: spec.name[locale] })}
              </button>)}
            <p className="text-[10px] leading-snug text-[var(--nx-text-muted)]">{t('settings.help')}</p>
            <button type="button" data-of2-help onClick={() => { onClose(); openOrderFlow2Help(); }} className="mt-2 text-xs font-semibold px-2.5 py-1.5 min-h-[32px] rounded-lg border border-[var(--nx-border)] text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]">
              {t('settings.howToRead')}
            </button>
          </>)}
      </div>
    </>);
}
export const HEAT_SAT_PCT = { min: 10, max: 200, step: 5 } as const;
export function heatSatPct(gain: number): number {
    const g = Number.isFinite(gain) && gain > 0 ? gain : 1;
    return Math.min(HEAT_SAT_PCT.max, Math.max(HEAT_SAT_PCT.min, Math.round(100 / g)));
}
function HeatLookControls() {
    const t = useTranslations('orderflow2');
    const locale = ofLocaleOf(useLocale());
    const settings = useOrderFlow2Store((s) => s.settings);
    const patch = (p: Partial<OrderFlow2Settings>) => useOrderFlow2Store.getState().patchSettings(p);
    const sat = heatSatPct(settings.heatGain);
    const row = (label: string, value: string) => (<span className="flex justify-between gap-2 mb-1 font-semibold"><span className="min-w-0">{label}</span><span className="shrink-0 font-mono">{value}</span></span>);
    const help = (text: string) => <span className="block mt-1 text-[10px] text-[var(--nx-text-muted)]">{text}</span>;
    return (<fieldset className="mb-3 text-xs" data-of2-heat-look>
      <legend className="text-[10px] font-bold uppercase tracking-wide text-[var(--nx-text-muted)] mb-1">{t('settings.heatMap')}</legend>
      <label className="block mb-2">
        {row(t('settings.heatContrast'), `${fmtNum(settings.heatContrast * 100, 0, locale)} %`)}
        <input type="range" min={0.3} max={2} step={0.1} value={settings.heatContrast} onChange={(e) => patch({ heatContrast: Number(e.currentTarget.value) })} className="w-full accent-[var(--nx-accent-blue)]"/>
        {help(t('settings.heatContrastHelp'))}
      </label>
      <label className="block mb-2">
        
        {row(t('settings.heatSaturation'), `${fmtNum(Math.round(100 / (Number.isFinite(settings.heatGain) && settings.heatGain > 0 ? settings.heatGain : 1)), 0, locale)} %`)}
        <input type="range" min={HEAT_SAT_PCT.min} max={HEAT_SAT_PCT.max} step={HEAT_SAT_PCT.step} value={sat} onChange={(e) => patch({ heatGain: 100 / Number(e.currentTarget.value) })} className="w-full accent-[var(--nx-accent-blue)]"/>
        {help(t('settings.heatSaturationHelp'))}
      </label>
      <label className="block mb-2">
        {row(t('settings.heatMinFilter'), `${fmtNum(settings.heatMinFilter * 100, 0, locale)} %`)}
        <input type="range" min={0} max={0.5} step={0.01} value={settings.heatMinFilter} onChange={(e) => patch({ heatMinFilter: Number(e.currentTarget.value) })} className="w-full accent-[var(--nx-accent-blue)]"/>
        {help(t('settings.heatMinFilterHelp'))}
      </label>
      <div role="group" aria-label={t('settings.heatScale')}>
        <span className="block mb-1 font-semibold">{t('settings.heatScale')}</span>
        <div className="flex gap-1">
          {(['auto', 'fixed'] as const).map((k) => (<button key={k} type="button" aria-pressed={settings.heatScale === k} onClick={() => patch({ heatScale: k })} className={`flex-1 rounded px-2 py-1.5 min-h-[32px] transition-colors ${settings.heatScale === k ? 'bg-[var(--nx-accent-blue)] text-[var(--nx-on-accent)]' : 'bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)]'}`}>
              {t(k === 'auto' ? 'settings.heatScaleAuto' : 'settings.heatScaleFixed')}
            </button>))}
        </div>
        {help(t('settings.heatScaleHelp'))}
      </div>
    </fieldset>);
}
export function Unavailable({ symbol, onPick }: {
    symbol: string;
    onPick: () => void;
}) {
    const t = useTranslations('orderflow2');
    const locale = ofLocaleOf(useLocale());
    const { tier, openUpgrade } = useTier();
    return (<div>
      <p className="text-xs font-semibold mb-1">{t('unavailable.title', { symbol })}</p>
      <p className="text-[11px] text-[var(--nx-text-secondary)] mb-2">{t('unavailable.body')}</p>
      <div className="grid grid-cols-2 gap-1">
        {OF_CORE_SPECS.map((s) => (<button key={s.symbol} type="button" aria-label={of2PlanAllowsSymbol(tier, s.symbol) ? t('unavailable.open', { name: s.name[locale] }) : t('plan.pairLocked', { symbol: s.name[locale] })} onClick={() => {
                if (!of2PlanAllowsSymbol(tier, s.symbol)) {
                    openUpgrade('orderflow_pairs');
                    return;
                }
                useChartStore.getState().setSymbol(s.symbol);
                useOrderFlow2Store.getState().setActive(s.symbol, true);
                onPick();
            }} className="rounded px-2 py-1.5 min-h-[36px] text-left text-xs bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)]">
            {s.name[locale]}
            {!of2PlanAllowsSymbol(tier, s.symbol) && <span className="ml-1 text-[10px] font-semibold text-[var(--nx-text-muted)]">· Pro</span>}
          </button>))}
      </div>
    </div>);
}
