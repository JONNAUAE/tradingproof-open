'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTouchMenuDismiss } from '@/hooks/useTouchMenuDismiss';
import { useTranslations } from 'next-intl';
import { Plus, X } from 'lucide-react';
import { isBrokerSecondsTimeframe } from '@tp/types';
import { useChartStore } from '@/stores/chartStore';
import { useAvailableSymbols } from '@/hooks/useAvailableSymbols';
import { COMPARE_MAX_OVERLAYS, chartTypeSupportsCompare, normalizeCompareSymbol, type CompareAddResult } from '@/lib/compareOverlay';
import { displayFor } from '@/lib/symbolFormat';
import { portalToBody } from '@/components/portalToBody';
import { cssVars } from '@/lib/designTokens';
const MAX_RESULTS = 40;
export const COMPARE_OPEN_EVENT = 'nx:compare-open';
export interface CompareButtonFit {
    tier: string;
    label: string;
    pad: string;
}
export const CompareButton: React.FC<{
    fit?: CompareButtonFit;
}> = ({ fit }) => {
    const t = useTranslations('common');
    const overlays = useChartStore(s => s.compareOverlays);
    const symbol = useChartStore(s => s.symbol);
    const chartType = useChartStore(s => s.chartType);
    const timeframe = useChartStore(s => s.timeframe);
    const addOverlay = useChartStore(s => s.addCompareOverlay);
    const removeOverlay = useChartStore(s => s.removeCompareOverlay);
    const clearOverlays = useChartStore(s => s.clearCompareOverlays);
    const { allSymbols } = useAvailableSymbols();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [notice, setNotice] = useState<string | null>(null);
    const [anchor, setAnchor] = useState<{
        top: number;
        left: number;
    } | null>(null);
    const btnRef = useRef<HTMLButtonElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    useEffect(() => {
        const onOpen = () => setOpen(true);
        window.addEventListener(COMPARE_OPEN_EVENT, onOpen);
        return () => window.removeEventListener(COMPARE_OPEN_EVENT, onOpen);
    }, []);
    useEffect(() => {
        if (!open) {
            setAnchor(null);
            setQuery('');
            setNotice(null);
            return;
        }
        const r = btnRef.current?.getBoundingClientRect();
        if (r && r.width > 0)
            setAnchor({ top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - 288)) });
        else
            setAnchor({ top: 64, left: Math.max(8, Math.round((window.innerWidth - 280) / 2)) });
        const id = window.setTimeout(() => inputRef.current?.focus(), 0);
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => { window.clearTimeout(id); window.removeEventListener('keydown', onKey); };
    }, [open]);
    useTouchMenuDismiss({ active: open, triggerRef: btnRef, onDismiss: () => setOpen(false) });
    const main = (symbol ?? '').toLowerCase();
    const compared = useMemo(() => new Set(overlays.map(o => o.symbol)), [overlays]);
    const results = useMemo(() => {
        const q = query.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        const out: string[] = [];
        for (const raw of allSymbols) {
            const s = String(raw).toLowerCase();
            if (s === main)
                continue;
            if (q && !s.includes(q) && !displayFor(s).toLowerCase().replace(/[^a-z0-9]/g, '').includes(q))
                continue;
            out.push(s);
            if (out.length >= MAX_RESULTS)
                break;
        }
        return out;
    }, [allSymbols, query, main]);
    const unsupported = !chartTypeSupportsCompare(chartType)
        ? t('chart.compare.unsupportedRenko')
        : isBrokerSecondsTimeframe(timeframe) ? t('chart.compare.unsupportedSeconds') : null;
    const noticeFor = (r: CompareAddResult, s: string): string | null => r === 'full' ? t('chart.compare.full', { max: COMPARE_MAX_OVERLAYS })
        : r === 'duplicate' ? t('chart.compare.duplicate', { symbol: displayFor(s).toUpperCase() })
            : r === 'invalid' ? t('chart.compare.invalid')
                : null;
    const add = (s: string) => {
        const r = addOverlay(s);
        const n = noticeFor(r, s);
        setNotice(n);
        if (r === 'added')
            setQuery('');
    };
    const onEnter = () => {
        const typed = normalizeCompareSymbol(query.replace(/[^A-Za-z0-9]/g, ''));
        const exact = typed && results.includes(typed) ? typed : null;
        const pick = exact ?? results[0];
        if (pick)
            add(pick);
    };
    const active = overlays.length > 0;
    return (<>
      <button ref={btnRef} type="button" data-nx-compare-button onClick={() => setOpen(v => !v)} title={t('chart.compare.buttonTitle')} aria-label={t('chart.compare.buttonTitle')} aria-expanded={open} aria-haspopup="dialog" className={`flex items-center gap-1.5 ${fit ? fit.pad : 'px-2 xl:px-3'} py-1.5 rounded text-xs font-semibold transition-all ${active || open
            ? 'bg-[color-mix(in_srgb,var(--nx-accent-blue)_20%,transparent)] text-[var(--nx-accent-blue)] border border-[color-mix(in_srgb,var(--nx-accent-blue)_40%,transparent)]'
            : 'bg-[var(--nx-glass-bg)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]'}`}>
        <Plus size={13}/>
        <span data-tb-label={fit?.tier} className={fit ? fit.label : 'hidden xl:inline'}>{t('chart.compare.button')}</span>
        {active && <span className="font-mono text-[10px]">{overlays.length}</span>}
      </button>
      {open && anchor && portalToBody(<>
          <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => setOpen(false)} aria-hidden/>
          <div role="dialog" aria-label={t('chart.compare.title')} data-nx-compare-panel data-nx-touch-menu style={{ top: anchor.top, left: anchor.left, width: 280 }} className="fixed z-[10500] rounded-lg p-3 nx-glass-panel flex flex-col gap-2 max-h-[70vh]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--nx-text-primary)]">{t('chart.compare.title')}</span>
              <button type="button" onClick={() => setOpen(false)} aria-label={t('chart.compare.close')} title={t('chart.compare.close')} className="p-0.5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]">
                <X size={13}/>
              </button>
            </div>
            <span className="text-[10px] text-[var(--nx-text-muted)]">{t('chart.compare.note')}</span>
            {unsupported && <span className="text-[11px] text-[var(--nx-accent-yellow)]">{unsupported}</span>}

            {overlays.length > 0 && (<div className="flex flex-col gap-1" data-nx-compare-active>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--nx-text-muted)]">
                    {t('chart.compare.active', { count: overlays.length, max: COMPARE_MAX_OVERLAYS })}
                  </span>
                  <button type="button" onClick={() => { clearOverlays(); setNotice(null); }} className="text-[10px] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]">
                    {t('chart.compare.clear')}
                  </button>
                </div>
                {overlays.map(o => {
                    const label = displayFor(o.symbol).toUpperCase();
                    return (<div key={o.symbol} className="flex items-center gap-2 text-xs text-[var(--nx-text-secondary)]">
                      <span style={{ width: 10, height: 3, borderRadius: 2, background: o.color, flexShrink: 0 }}/>
                      <span className="flex-1 font-mono">{label}</span>
                      <button type="button" onClick={() => removeOverlay(o.symbol)} aria-label={t('chart.compare.remove', { symbol: label })} title={t('chart.compare.remove', { symbol: label })} className="p-0.5 rounded hover:text-[var(--nx-text-primary)]">
                        <X size={12}/>
                      </button>
                    </div>);
                })}
              </div>)}

            <input ref={inputRef} value={query} onChange={e => { setQuery(e.target.value); setNotice(null); }} onKeyDown={e => { if (e.key === 'Enter') {
            e.preventDefault();
            onEnter();
        } }} placeholder={t('chart.compare.searchPlaceholder')} aria-label={t('chart.compare.searchPlaceholder')} disabled={overlays.length >= COMPARE_MAX_OVERLAYS} className="w-full px-2 py-1.5 rounded text-xs bg-[var(--nx-bg-tertiary)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] outline-none focus:border-[var(--nx-accent-blue)]"/>
            {notice && <span className="text-[11px] text-[var(--nx-accent-yellow)]" role="status">{notice}</span>}
            {overlays.length >= COMPARE_MAX_OVERLAYS
                ? <span className="text-[11px] text-[var(--nx-text-muted)]">{t('chart.compare.full', { max: COMPARE_MAX_OVERLAYS })}</span>
                : (<div className="flex flex-col overflow-y-auto" style={{ maxHeight: 260 }} role="listbox" aria-label={t('chart.compare.title')}>
                  {results.length === 0 && (<span className="text-[11px] text-[var(--nx-text-muted)] py-2">{t('chart.compare.noResults')}</span>)}
                  {results.map(s => {
                        const already = compared.has(s);
                        return (<button key={s} type="button" role="option" aria-selected={already} disabled={already} onClick={() => add(s)} className="flex items-center justify-between px-2 py-1 rounded text-xs text-left text-[var(--nx-text-secondary)] hover:bg-[var(--nx-glass-bg-strong)] hover:text-[var(--nx-text-primary)] disabled:opacity-50 disabled:cursor-default" style={{ color: already ? cssVars.textMuted : undefined }}>
                        <span className="font-mono">{displayFor(s).toUpperCase()}</span>
                        {already && <span className="text-[10px]">{t('chart.compare.added')}</span>}
                      </button>);
                    })}
                </div>)}
          </div>
        </>)}
    </>);
};
