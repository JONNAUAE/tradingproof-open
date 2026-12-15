'use client';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { assetClassFor, isCoinGeckoPairSymbol } from '@tp/types';
import { binanceFallbackMarket } from '@/lib/binanceEndpoints';
import { usePublishedFuturesVersion } from '@/hooks/usePublishedFuturesVersion';
import { useChartStore } from '@/stores/chartStore';
import { cssVars, fonts, radius } from '@/lib/designTokens';
import { BACKEND_URL as API_URL } from '@/lib/api';
import { startVisiblePoller } from '@/lib/visiblePoller';
import { retryAfterMs } from '@/lib/rateLimitRetry';
import { peekTickerRow, _resetTickerRowsForTests, type TickerRow } from '@/lib/sharedTickerRows';
interface Ticker24h {
    priceChange: string;
    priceChangePercent: string;
    highPrice: string;
    lowPrice: string;
    volume: string;
    quoteVolume: string;
    lastPrice: string;
    openPrice?: string;
    count: number;
}
function fmt(n: string | number, dec = 2): string {
    const v = parseFloat(String(n));
    if (isNaN(v))
        return '—';
    return v.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
function fmtVol(n: string | undefined): string {
    if (n == null)
        return '—';
    const v = parseFloat(n);
    if (!Number.isFinite(v))
        return '—';
    if (v > 1e9)
        return `${(v / 1e9).toFixed(2)}B`;
    if (v > 1e6)
        return `${(v / 1e6).toFixed(2)}M`;
    if (v > 1e3)
        return `${(v / 1e3).toFixed(1)}K`;
    return v.toFixed(2);
}
export const MARKET_STATS_POLL_MS = 10000;
export const MARKET_STATS_RESUME_MS = 1000;
export const MARKET_STATS_SHARE_MS = MARKET_STATS_POLL_MS - 500;
const STATS_SHARE_MAX = 16;
const STATS_429_MAX_WAIT_MS = 120000;
const statsShared = new Map<string, {
    at: number;
    data: Ticker24h;
}>();
const statsInflight = new Map<string, Promise<Ticker24h | null>>();
let statsPausedUntil = 0;
export function _resetMarketStatsForTests(): void {
    statsShared.clear();
    statsInflight.clear();
    statsPausedUntil = 0;
    _resetTickerRowsForTests();
}
export function loadMarketStats(symbol: string): Promise<Ticker24h | null> {
    const key = symbol.toUpperCase();
    const now = Date.now();
    const hit = statsShared.get(key);
    if (hit && now >= hit.at && now - hit.at < MARKET_STATS_SHARE_MS)
        return Promise.resolve(hit.data);
    const pending = statsInflight.get(key);
    if (pending)
        return pending;
    if (now < statsPausedUntil && statsPausedUntil - now <= STATS_429_MAX_WAIT_MS)
        return Promise.resolve(null);
    const p = (async (): Promise<Ticker24h | null> => {
        try {
            const res = await fetch(`${API_URL}/api/market/ticker?symbol=${key}`, { signal: AbortSignal.timeout(5000) });
            if (res.status === 429) {
                statsPausedUntil = Date.now() + Math.min(retryAfterMs(res) ?? MARKET_STATS_POLL_MS, STATS_429_MAX_WAIT_MS);
                return null;
            }
            if (!res.ok)
                return null;
            const data = await res.json() as Ticker24h;
            statsShared.delete(key);
            statsShared.set(key, { at: Date.now(), data });
            if (statsShared.size > STATS_SHARE_MAX)
                statsShared.delete(statsShared.keys().next().value as string);
            return data;
        }
        catch {
            return null;
        }
        finally {
            statsInflight.delete(key);
        }
    })();
    statsInflight.set(key, p);
    return p;
}
export function tickerFromRow(row: TickerRow): Ticker24h {
    return {
        priceChange: String(row.priceChange),
        priceChangePercent: String(row.priceChangePercent),
        highPrice: String(row.highPrice),
        lowPrice: String(row.lowPrice),
        volume: String(row.volume),
        quoteVolume: String(row.quoteVolume),
        lastPrice: String(row.lastPrice),
        count: row.count,
    };
}
export function readMarketStats(symbol: string): Promise<Ticker24h | null> {
    const row = peekTickerRow(symbol, MARKET_STATS_SHARE_MS);
    if (row)
        return Promise.resolve(tickerFromRow(row));
    return loadMarketStats(symbol);
}
export function hasMarketStats24h(symbol: string): boolean {
    if (isCoinGeckoPairSymbol(symbol))
        return false;
    return assetClassFor(symbol) === 'crypto' || binanceFallbackMarket(symbol) === 'um';
}
export function useHasMarketStats24h(symbol: string): boolean {
    usePublishedFuturesVersion();
    return hasMarketStats24h(symbol);
}
export function useMarketStats24h(symbol: string, elRef?: RefObject<HTMLElement | null>): Ticker24h | null {
    const [ticker, setTicker] = useState<Ticker24h | null>(null);
    const isCryptoAsset = useHasMarketStats24h(symbol);
    useEffect(() => {
        if (!isCryptoAsset) {
            setTicker(null);
            return;
        }
        let cancelled = false;
        const stop = startVisiblePoller(() => {
            const el = elRef?.current;
            if (el && el.offsetParent === null)
                return;
            void readMarketStats(symbol).then((data) => { if (!cancelled && data)
                setTicker(data); });
        }, { intervalMs: MARKET_STATS_POLL_MS, resumeAfterMs: MARKET_STATS_RESUME_MS });
        return () => { cancelled = true; stop(); };
    }, [symbol, isCryptoAsset, elRef]);
    return ticker;
}
export function MarketStats({ variant = 'bar' }: {
    variant?: 'bar' | 'card' | 'top';
} = {}) {
    const symbol = useChartStore((s) => s.symbol);
    const t = useTranslations('common');
    const barRef = useRef<HTMLDivElement | null>(null);
    const ticker = useMarketStats24h(symbol, barRef);
    if (!ticker)
        return null;
    const pct = parseFloat(ticker.priceChangePercent ?? '0');
    const safePct = Number.isFinite(pct) ? pct : 0;
    const isUp = safePct >= 0;
    const pctColor = isUp ? cssVars.green : cssVars.red;
    const dividerFaded = 'color-mix(in srgb, var(--nx-border) 60%, transparent)';
    const K = 'text-[8.5px] uppercase tracking-[0.09em] leading-none mb-[3px]';
    const V = 'text-[11px] font-semibold leading-none';
    const TOPH = variant === 'top' ? ' h-full' : '';
    const COL = `flex flex-col justify-center flex-shrink-0${TOPH}`;
    const SEP = 'pl-2 ml-2 border-l';
    if (variant === 'card') {
        const cell = (k: string, v: string, color: string) => (<div key={k} className="flex flex-col gap-0.5 min-w-0">
        <span className="text-[10px] uppercase tracking-wide truncate" style={{ color: cssVars.textMuted }}>{k}</span>
        <span className="text-[11px] font-semibold truncate" style={{ color, fontFamily: fonts.mono }}>{v}</span>
      </div>);
        return (<div ref={barRef} role="group" aria-label={t('frame.stats.label')} data-ui="rail.details" className="flex flex-col gap-2 px-3 py-2.5 select-none min-w-0 nx-glass-panel" style={{ borderRadius: 12, fontFamily: fonts.mono }}>
        <div className="flex items-baseline gap-2 flex-wrap min-w-0">
          <span className="text-[15px] font-bold" style={{ color: cssVars.text }}>{fmt(ticker.lastPrice)}</span>
          <span className="text-[11px] font-semibold" style={{ color: pctColor }}>
            {isUp ? '+' : ''}{safePct.toFixed(2)}% {isUp ? '▲' : '▼'} {fmt(ticker.priceChange)}
          </span>
          <span className="text-[10px]" style={{ color: cssVars.textMuted }}>{t('frame.stats.change')}</span>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {cell(t('frame.stats.high'), fmt(ticker.highPrice), cssVars.green)}
          {cell(t('frame.stats.low'), fmt(ticker.lowPrice), cssVars.red)}
          {cell(t('frame.stats.vol'), fmtVol(ticker.volume), cssVars.text)}
          {cell(t('frame.stats.volQuote'), `$${fmtVol(ticker.quoteVolume)}`, cssVars.amber)}
          {cell(t('frame.stats.trades'), (ticker.count == null ? '—' : Number(ticker.count).toLocaleString()), cssVars.textSec)}
        </div>
      </div>);
    }
    const top = variant === 'top';
    return (<div ref={barRef} {...(top ? { role: 'group', 'aria-label': t('frame.stats.label'), 'data-ui': 'rail.details' } : {})} className={`flex items-center gap-0 px-3 select-none overflow-hidden min-w-0 max-w-full ${top ? 'flex-wrap content-start h-[30px] bg-[var(--nx-glass-bg)]' : 'h-[38px] nx-glass-panel'}`} style={{ borderRadius: top ? radius.lg : 10, fontFamily: fonts.mono }}>

      
      <div className={`${COL} pr-2`}>
        <span className={K} style={{ color: cssVars.textMuted }}>{t('frame.stats.change')}</span>
        <span className={V} style={{ color: pctColor }}>
          
          {isUp ? '+' : ''}{safePct.toFixed(2)}% {isUp ? '▲' : '▼'}<span className="hidden lg:inline"> {fmt(ticker.priceChange)}</span>
        </span>
      </div>

      
      <div className={`${COL} ${SEP}`} style={{ borderColor: dividerFaded }}>
        <span className={K} style={{ color: cssVars.textMuted }}>{t('frame.stats.high')}</span>
        <span className={V} style={{ color: cssVars.green }}>{fmt(ticker.highPrice)}</span>
      </div>

      
      <div className={`${COL} ${SEP}`} style={{ borderColor: dividerFaded }}>
        <span className={K} style={{ color: cssVars.textMuted }}>{t('frame.stats.low')}</span>
        <span className={V} style={{ color: cssVars.red }}>{fmt(ticker.lowPrice)}</span>
      </div>

      
      <div className={`hidden lg:flex flex-col justify-center flex-shrink-0${TOPH} ${SEP}`} style={{ borderColor: dividerFaded }}>
        <span className={K} style={{ color: cssVars.textMuted }}>{t('frame.stats.vol')}</span>
        <span className={V} style={{ color: cssVars.text }}>{fmtVol(ticker.volume)}</span>
      </div>

      
      <div className={`hidden xl:flex flex-col justify-center flex-shrink-0${TOPH} ${SEP}`} style={{ borderColor: dividerFaded }}>
        <span className={K} style={{ color: cssVars.textMuted }}>{t('frame.stats.volQuote')}</span>
        <span className={V} style={{ color: cssVars.amber }}>${fmtVol(ticker.quoteVolume)}</span>
      </div>

      
      <div className={`hidden xl:flex flex-col justify-center flex-shrink-0${TOPH} ${SEP}`} style={{ borderColor: dividerFaded }}>
        <span className={K} style={{ color: cssVars.textMuted }}>{t('frame.stats.trades')}</span>
        <span className={V} style={{ color: cssVars.textSec }}>{(ticker.count == null ? '—' : Number(ticker.count).toLocaleString())}</span>
      </div>
    </div>);
}
