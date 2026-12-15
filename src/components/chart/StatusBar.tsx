'use client';
import { useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { useChartStore } from '@/stores/chartStore';
import { useHotkeyStore } from '@/stores/hotkeyStore';
import { useHotkeyLabels } from '@/hooks/useHotkeyLabels';
import { autoQuotePrecisionFor } from '@/lib/symbolFormat';
import { Wifi, WifiOff } from 'lucide-react';
import { cssVars, fonts } from '@/lib/designTokens';
import HealthIndicator from '../monitoring/HealthIndicator';
import { frame0212Enabled } from '@/lib/frame/frame0212';
import { DOCK_STATUS_BOX, DOCK_STATUS_LABEL, DOCK_STATUS_TIGHT_R, DOCK_STATUS_TIGHT_X } from './dockFitClasses';
import { useMobileV2Store, selectMobileV2On } from '@/stores/mobileV2Store';
import { mobileSpace0303BuildEnabled } from '@/lib/mobileApp/flags';
import { isOpenSymbol } from '@/open/symbols';
import { liveStalled, subscribeLiveStalled } from '@/open/socketShim';
function fmt(n: number | undefined, decimals = 2): string {
    if (n == null || isNaN(n))
        return '—';
    return n.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
function fmtVol(v: number | undefined): string {
    if (v == null || isNaN(v))
        return '—';
    if (v > 1e9)
        return `${(v / 1e9).toFixed(2)}B`;
    if (v > 1e6)
        return `${(v / 1e6).toFixed(2)}M`;
    if (v > 1e3)
        return `${(v / 1e3).toFixed(1)}K`;
    return String(v);
}
const HINT_IDS = [
    'panel.indicators', 'panel.strategy', 'panel.orderBook', 'panel.alerts',
    'view.toggleAi', 'view.toggleCrosshair', 'chart.tfPrev', 'chart.tfNext', 'global.escape',
] as const;
export const DIGIT_HINT_KEYS = '0-9';
export function KeyHints({ className = '' }: {
    className?: string;
} = {}) {
    const t = useTranslations('statusbar');
    const enabled = useHotkeyStore((s) => s.flags.enabled);
    const digits = useHotkeyStore((s) => s.flags.digitTimeframes);
    const keys = useHotkeyLabels(HINT_IDS);
    const items: Array<{
        id: string;
        keys: string;
        label: string;
    }> = [];
    const add = (id: string, k: string | undefined, label: string) => { if (k)
        items.push({ id, keys: k, label }); };
    if (enabled) {
        add('I', keys['panel.indicators'], t('hints.indicators'));
        add('S', keys['panel.strategy'], t('hints.strategy'));
        add('B', keys['panel.orderBook'], t('hints.book'));
        add('L', keys['panel.alerts'], t('hints.alerts'));
        add('A', keys['view.toggleAi'], t('hints.ai'));
        add('C', keys['view.toggleCrosshair'], t('hints.crosshair'));
        const brackets = [keys['chart.tfPrev'], keys['chart.tfNext']].filter(Boolean).join(' ');
        add('brackets', brackets || undefined, t('hints.timeframe'));
        if (digits)
            add('digits', DIGIT_HINT_KEYS, t('hints.timeframeDigits'));
        add('esc', keys['global.escape'], t('hints.closeAll'));
    }
    return (<div data-ui="dock.hints" className={`hidden md:flex flex-wrap content-start items-center justify-end gap-x-3 h-[24px] overflow-hidden px-1 text-[10px] text-[var(--nx-text-muted)] select-none ${className}`}>
      {items.map((it) => (<span key={it.id} data-hint={it.id} className="flex-shrink-0 leading-[24px] whitespace-nowrap">
          <kbd className="text-[9px]">{it.keys}</kbd> {it.label}
        </span>))}
    </div>);
}
export function StatusBar({ variant = 'bar', fit = false }: {
    variant?: 'bar' | 'dock' | 'line';
    fit?: boolean;
} = {}) {
    const { symbol, timeframe, liveCandle, candles, dataSource, liveSource, isLoading, error } = useChartStore();
    const t = useTranslations('statusbar');
    const openSymbol = isOpenSymbol(symbol);
    const openStalled = useSyncExternalStore(subscribeLiveStalled, () => openSymbol && liveStalled(String(symbol ?? ''), String(timeframe ?? '')), () => false);
    const paused = openSymbol && !isLoading && !error && (openStalled || (!liveSource && !!dataSource));
    const [fullStatus, setFullStatus] = useState(false);
    const m2Fold = useMobileV2Store(selectMobileV2On) && mobileSpace0303BuildEnabled();
    const foldCandle = m2Fold || fit;
    const candle = liveCandle || candles[candles.length - 1];
    const ohlcDigits = autoQuotePrecisionFor(symbol) ?? 2;
    const spread = candle ? ((candle.high - candle.low) / candle.low * 100) : null;
    const isOpen = candle ? candle.close >= candle.open : null;
    const statusLabel = isLoading
        ? t('loading')
        : error
            ? t('error')
            : paused
                ? t('paused')
                : liveSource === 'sio'
                    ? t('liveSio')
                    : liveSource === 'binance'
                        ? t('liveBinanceWs')
                        : dataSource === 'backend'
                            ? t('liveDb')
                            : dataSource === 'binance'
                                ? t('liveBinance')
                                : t('connected');
    const statusColor = error
        ? cssVars.red
        : liveSource && !paused
            ? cssVars.green
            : cssVars.amber;
    const f0212 = frame0212Enabled();
    const connection = (<div className={`flex items-center gap-1 pr-2 md:pr-3 border-r border-[var(--nx-border-muted)] ${DOCK_STATUS_TIGHT_R}`} style={{ color: statusColor }} title={f0212 ? statusLabel : undefined}>
      {error
            ? <WifiOff size={9}/>
            : <Wifi size={9}/>}
      {f0212 ? <span className={DOCK_STATUS_LABEL}>{statusLabel}</span> : <span>{statusLabel}</span>}
    </div>);
    const health = (<div className={`flex items-center px-2 md:px-2.5 ${DOCK_STATUS_TIGHT_X}`}>
      <HealthIndicator />
    </div>);
    if (variant === 'line') {
        const shortLabel = isLoading
            ? t('loading')
            : error
                ? t('error')
                : paused
                    ? t('paused')
                    : liveSource || dataSource === 'backend' || dataSource === 'binance'
                        ? t('live')
                        : t('connected');
        const lineConnection = f0212 ? (<button type="button" onClick={() => setFullStatus((v) => !v)} aria-pressed={fullStatus} title={statusLabel} data-dock="connection" className="flex items-center gap-1 h-[24px] pr-2 border-r border-[var(--nx-border-muted)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]" style={{ color: statusColor }}>
        {error ? <WifiOff size={9} aria-hidden/> : <Wifi size={9} aria-hidden/>}
        
        <span aria-hidden className={fit && !fullStatus ? DOCK_STATUS_LABEL : undefined}>{fullStatus ? statusLabel : shortLabel}</span>
        <span className="sr-only">{statusLabel}</span>
      </button>) : connection;
        return (<div data-ui="dock.status" className="flex items-center gap-0 pl-1 h-[24px] select-none flex-shrink-0 text-[10px] whitespace-nowrap">
        {lineConnection}
        
        <div className={`flex items-center px-2${f0212 && foldCandle && !fullStatus ? '' : ' border-r border-[var(--nx-border-muted)]'}`}>
          <HealthIndicator />
        </div>
        {candle && (!(f0212 && foldCandle) || fullStatus) && (<>
            <div className="flex items-center gap-2 px-2 border-r border-[var(--nx-border-muted)]">
              
              <span className="hidden sm:inline" style={{ color: cssVars.textMuted }}>O <span className="font-mono" style={{ color: cssVars.text, fontFamily: fonts.mono }}>{fmt(candle.open, ohlcDigits)}</span></span>
              <span className="hidden sm:inline" style={{ color: cssVars.textMuted }}>H <span className="font-mono" style={{ color: cssVars.green, fontFamily: fonts.mono }}>{fmt(candle.high, ohlcDigits)}</span></span>
              <span className="hidden sm:inline" style={{ color: cssVars.textMuted }}>L <span className="font-mono" style={{ color: cssVars.red, fontFamily: fonts.mono }}>{fmt(candle.low, ohlcDigits)}</span></span>
              <span style={{ color: cssVars.textMuted }}>C <span className="font-bold" style={{ color: isOpen ? cssVars.green : cssVars.red, fontFamily: fonts.mono }}>{fmt(candle.close, ohlcDigits)}</span></span>
            </div>
            <div className="px-2" style={{ color: cssVars.textMuted }}>
              {t('vol')} <span style={{ color: cssVars.text, fontFamily: fonts.mono }}>{fmtVol(candle.volume)}</span>
            </div>
          </>)}
      </div>);
    }
    if (variant === 'dock') {
        return (<div data-ui="dock.status" className={`flex items-center gap-0 pl-1 h-[24px] select-none overflow-hidden flex-shrink-0 text-[10px] ${DOCK_STATUS_BOX}`}>
        {connection}
        {health}
      </div>);
    }
    return (<div className="flex items-center gap-0 px-2 md:px-3 h-[24px] select-none overflow-hidden flex-shrink-0 text-[10px] nx-glass-panel" style={{ borderRadius: 10 }}>

      
      {connection}

      
      <div className="flex items-center px-2 md:px-2.5 border-r border-[var(--nx-border-muted)]">
        <HealthIndicator />
      </div>

      {candle && (<>
          
          <div className="flex items-center gap-2 md:gap-3 px-2 md:px-3 border-r border-[var(--nx-border-muted)]">
            
            <span className="hidden sm:inline" style={{ color: cssVars.textMuted }}>O <span className="font-mono" style={{ color: cssVars.text, fontFamily: fonts.mono }}>{fmt(candle.open, ohlcDigits)}</span></span>
            <span className="hidden sm:inline" style={{ color: cssVars.textMuted }}>H <span className="font-mono" style={{ color: cssVars.green, fontFamily: fonts.mono }}>{fmt(candle.high, ohlcDigits)}</span></span>
            <span className="hidden sm:inline" style={{ color: cssVars.textMuted }}>L <span className="font-mono" style={{ color: cssVars.red, fontFamily: fonts.mono }}>{fmt(candle.low, ohlcDigits)}</span></span>
            <span style={{ color: cssVars.textMuted }}>C <span className="font-bold" style={{ color: isOpen ? cssVars.green : cssVars.red, fontFamily: fonts.mono }}>{fmt(candle.close, ohlcDigits)}</span></span>
          </div>

          
          <div className="hidden xs:block px-2 md:px-3 border-r" style={{ borderColor: 'var(--nx-border-muted)', color: cssVars.textMuted }}>
            {t('vol')} <span style={{ color: cssVars.text, fontFamily: fonts.mono }}>{fmtVol(candle.volume)}</span>
          </div>

          
          {spread != null && (<div className="hidden md:block px-3 border-r" style={{ borderColor: 'var(--nx-border-muted)', color: cssVars.textMuted }}>
              {t('range')} <span style={{ color: cssVars.amber, fontFamily: fonts.mono }}>{spread.toFixed(3)}%</span>
            </div>)}
        </>)}

      
      {f0212 ? <div className="flex-1" aria-hidden/> : <KeyHints className="flex-1 min-w-0 pr-1"/>}
    </div>);
}
