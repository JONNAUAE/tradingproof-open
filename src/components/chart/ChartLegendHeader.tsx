'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useChartStore } from '@/stores/chartStore';
import { CoinIcon } from '@/components/CoinIcon';
import { autoQuotePrecisionFor, displayFor } from '@/lib/symbolFormat';
import { symbolVenueKey } from '@/lib/symbolSheet';
import { dataSourceKind, dataSourceTagKey, dataSourceTone, dataSourceTooltipKey, regimeLabelKey } from '@/lib/chartToolbarLabels';
import { colors, cssVars, fonts } from '@/lib/designTokens';
import { FRAME_LEGEND_H, FRAME_LEGEND_INSET } from '@/lib/frame/layout';
import { useFuturesChart } from '@/lib/orderflow2/chartFutures';
import { useMarketStats24h } from './MarketStats';
import { frame0212Enabled } from '@/lib/frame/frame0212';
import { futuresLegendName } from '@/lib/frame/legendName';
import { OrderFlow2Slot } from '../orderflow2/OrderFlow2Slot';
import { useLowScreen, useLowLegendFolded, setLowLegendFolded } from '@/lib/frame/lowScreen';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { isOpenSymbol } from '@/open/symbols';
import { openNetworkName } from '@/open/labels';
import { useSyncExternalStore } from 'react';
import { liveStalled, subscribeLiveStalled } from '@/open/socketShim';
export function ChartLegendHeader() {
    const t = useTranslations('common');
    const tk = (key: string) => t(key as Parameters<typeof t>[0]);
    const tHas = (key: string) => t.has(key as Parameters<typeof t>[0]);
    const locale = useLocale();
    const frame0212 = frame0212Enabled();
    const tOf = useTranslations('orderflow2');
    const tOpen = useTranslations('open');
    const low = useLowScreen();
    const folded = useLowLegendFolded();
    const symbol = useChartStore((s) => s.symbol);
    const ofFutures = useFuturesChart(symbol);
    const timeframe = useChartStore((s) => s.timeframe);
    const liveSource = useChartStore((s) => s.liveSource);
    const dataSource = useChartStore((s) => s.dataSource);
    const marketRegime = useChartStore((s) => s.marketRegime);
    const liveCandle = useChartStore((s) => s.liveCandle);
    const candles = useChartStore((s) => s.candles);
    const ticker = useMarketStats24h(symbol);
    const lastCandle = liveCandle || candles[candles.length - 1];
    const prevCandle = candles[candles.length - 2];
    const candlePct = lastCandle && prevCandle
        ? ((lastCandle.close - prevCandle.close) / prevCandle.close * 100)
        : 0;
    const candleUp = candlePct >= 0;
    const fxDigits = symbol ? autoQuotePrecisionFor(symbol) : null;
    const priceText = lastCandle && Number.isFinite(lastCandle.close)
        ? (fxDigits != null
            ? lastCandle.close.toLocaleString(undefined, { minimumFractionDigits: fxDigits, maximumFractionDigits: fxDigits })
            : lastCandle.close.toLocaleString(undefined, { maximumFractionDigits: 2 }))
        : null;
    const rangePct = lastCandle && lastCandle.low ? ((lastCandle.high - lastCandle.low) / lastCandle.low * 100) : null;
    const dayPctRaw = ticker ? parseFloat(ticker.priceChangePercent ?? '0') : null;
    const dayPct = dayPctRaw != null && Number.isFinite(dayPctRaw) ? dayPctRaw : null;
    const openPaused = useSyncExternalStore(subscribeLiveStalled, () => isOpenSymbol(symbol) && liveStalled(String(symbol ?? ''), String(timeframe ?? '')), () => false);
    const showSource = !!(liveSource || dataSource);
    const sourceKind = openPaused ? 'backend' : dataSourceKind(liveSource, dataSource);
    const isLiveWS = !openPaused && (liveSource === 'binance' || liveSource === 'sio');
    const sourceTone = dataSourceTone(sourceKind);
    const sourceColor = sourceTone === 'green' ? colors.green : colors.amber;
    const sourceInk = sourceTone === 'green' ? cssVars.green : cssVars.amber;
    const regimeKey = regimeLabelKey(marketRegime);
    const regimeClass = marketRegime === 'trending' ? 'bg-[#3FB950]/20 text-[var(--nx-accent-green)]' :
        marketRegime === 'volatile' ? 'bg-[#F85149]/20 text-[var(--nx-accent-red)]' :
            'bg-[#D29922]/20 text-[var(--nx-accent-yellow)]';
    const dot = <span aria-hidden className="text-[var(--nx-text-muted)]">·</span>;
    const venueKey = `drawer.${symbolVenueKey(symbol)}`;
    const openNet = openNetworkName(symbol);
    const openVenue = isOpenSymbol(symbol) ? (openNet ? tOpen('venue.onchain', { network: openNet }) : tOpen('venue.coin')) : null;
    const venue = openVenue ?? (ofFutures ? tOf('header.venue') : tHas(venueKey) ? tk(venueKey) : null);
    const futName = frame0212
        ? futuresLegendName(symbol, locale, tHas(`markets.futuresNames.${symbol}`) ? tk(`markets.futuresNames.${symbol}`) : null)
        : null;
    return (<div role="group" aria-label={t('frame.legend.label')} data-tour="legend" className="select-none" style={{
            position: 'absolute', left: FRAME_LEGEND_INSET, top: 0, zIndex: 12,
            pointerEvents: 'none', maxWidth: `calc(100% - ${FRAME_LEGEND_INSET * 2 + 80}px)`,
        }}>
      <div data-ui="legend.main" className="flex items-center gap-2 whitespace-nowrap overflow-hidden text-[12px]" style={{ height: FRAME_LEGEND_H, paddingTop: 4, color: cssVars.text }}>
        <CoinIcon symbol={symbol} size={14}/>
        {futName !== null ? (<span className="font-bold" data-legend-name="" title={venue ? `${displayFor(symbol)} · ${venue}` : displayFor(symbol)} style={{ pointerEvents: 'auto' }}>
            {futName}
          </span>) : (<span className="font-bold">{displayFor(symbol)}</span>)}
        {dot}
        <span className="font-semibold">{timeframe}</span>
        {low && (<button type="button" data-legend-fold="" onClick={() => setLowLegendFolded(!folded)} aria-expanded={!folded} aria-label={folded ? t('frame.legend.unfold') : t('frame.legend.fold')} title={folded ? t('frame.legend.unfold') : t('frame.legend.fold')} className="relative flex items-center justify-center w-5 h-5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)] after:absolute after:-inset-3 after:content-['']" style={{ pointerEvents: 'auto' }}>
            {folded ? <ChevronDown size={12}/> : <ChevronUp size={12}/>}
          </button>)}
        {!folded && futName === null && venue !== null && <>
          {dot}
          <span className="text-[var(--nx-text-secondary)]">{venue}</span>
        </>}

        
        {frame0212 && !folded && <OrderFlow2Slot where="legend"/>}

        {!folded && showSource && (<span title={tk(dataSourceTooltipKey(sourceKind))} className="flex items-center gap-1 px-1.5 py-px rounded text-[9px] font-bold uppercase tracking-wide" style={{ background: `${sourceColor}26`, color: sourceInk, pointerEvents: 'auto' }}>
            <span className={`w-1.5 h-1.5 rounded-full ${isLiveWS ? 'animate-pulse' : ''}`} style={{ background: sourceInk }}/>
            {tk(dataSourceTagKey(sourceKind))}
          </span>)}

        {!folded && (<span className={`px-1.5 py-px rounded text-[9px] font-bold uppercase tracking-wide ${regimeClass}`}>
            {regimeKey ? tk(regimeKey) : marketRegime}
          </span>)}

        {priceText != null && (<span className="flex items-center gap-1.5" style={{ fontFamily: fonts.mono }}>
            <span className="font-bold">{priceText}</span>
            <span title={t('frame.legend.candleTitle')} className={`text-[11px] ${candleUp ? 'text-[var(--nx-accent-green)]' : 'text-[var(--nx-accent-red)]'}`} style={{ pointerEvents: 'auto' }}>
              {candleUp ? '+' : ''}{(Number.isFinite(candlePct) ? candlePct : 0).toFixed(2)}% {t('frame.legend.candle')}
            </span>
          </span>)}

        {dayPct != null && (<span title={t('frame.legend.dayTitle')} className={`text-[11px] ${dayPct >= 0 ? 'text-[var(--nx-accent-green)]' : 'text-[var(--nx-accent-red)]'}`} style={{ fontFamily: fonts.mono, pointerEvents: 'auto' }}>
            {dayPct >= 0 ? '+' : ''}{dayPct.toFixed(2)}% {t('frame.legend.day')}
          </span>)}

        {!folded && rangePct != null && Number.isFinite(rangePct) && (<span data-ui="legend.range" title={t('frame.legend.rangeTitle')} className="text-[11px] text-[var(--nx-text-secondary)]" style={{ fontFamily: fonts.mono, pointerEvents: 'auto' }}>
            {t('frame.legend.range')} <span style={{ color: cssVars.amber }}>{rangePct.toFixed(3)}%</span>
          </span>)}
      </div>
      
      <div data-ui="legend.ohlc" aria-label={t('frame.legend.ohlc')} role="img" style={{ height: 14, marginTop: 6 }}/>
    </div>);
}
