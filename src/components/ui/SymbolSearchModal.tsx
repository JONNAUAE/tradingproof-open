'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useChartStore } from '@/stores/chartStore';
import { useAvailableSymbols } from '@/hooks/useAvailableSymbols';
import { isCoinGeckoPairSymbol } from '@tp/types';
import { displayFor } from '@/lib/symbolFormat';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { primePrecision } from '@/lib/primePrecision';
import { marketRow, marketTabs, filterMarkets, virtualWindow, scrollToKeepVisible, type MarketTab, } from '@/lib/marketCatalog';
import { useActivePane } from '@/hooks/useActivePane';
import { useGridStore } from '@/stores/gridStore';
import { paneMenuSymbols } from '@/lib/multichart/gridLayout';
import { paneEffectiveSymbol } from '@/lib/multichart/activeChart';
import { useMarketsV2Store, selectMarketsV2On } from '@/stores/marketsV2Store';
import { MarketsSearchViewDeferred } from '@/components/markets/MarketsSearchView.deferred';
import { CG_GROUP_TITLE, cgPinnedIds, cgSearchPinnedRows } from '@/lib/cgWatchlist';
import type { MarketRow } from '@/lib/marketCatalog';
const ROW_H = 32;
const LIST_H = 320;
const NO_IDS: string[] = [];
const NO_ROWS: MarketRow[] = [];
const PIN_HEADER_STYLE: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', boxSizing: 'border-box',
    background: 'var(--nx-bg-secondary)', borderRadius: 6,
};
const PIN_HEADER_LABEL: React.CSSProperties = {
    fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--nx-text-secondary)',
};
export const SymbolSearchModal: React.FC = () => {
    const open = useChartStore(s => s.symbolSearchOpen);
    const seed = useChartStore(s => s.symbolSearchSeed);
    const setSearch = useChartStore(s => s.setSymbolSearch);
    const setSymbol = useChartStore(s => s.setSymbol);
    const current = useChartStore(s => s.symbol);
    const { symbols, allSymbols } = useAvailableSymbols({ cgPairs: true });
    const activePane = useActivePane();
    const paneSymbol = useGridStore(s => (activePane === null ? null : paneEffectiveSymbol(s.panes[activePane], current) || null));
    const paneSymbols = useMemo(() => paneMenuSymbols(symbols), [symbols]);
    const paneAll = useMemo(() => paneMenuSymbols(allSymbols), [allSymbols]);
    const marketsV2 = useMarketsV2Store(selectMarketsV2On);
    if (activePane !== null && paneSymbol) {
        return (<SymbolSearchView open={open} seed={seed} current={paneSymbol} symbols={paneSymbols} allSymbols={paneAll} setSearch={setSearch} setSymbol={(sym) => useGridStore.getState().setPaneSymbol(activePane, sym.toLowerCase())} marketsV2={marketsV2}/>);
    }
    return (<SymbolSearchView open={open} seed={seed} current={current} symbols={symbols} allSymbols={allSymbols} setSearch={setSearch} setSymbol={setSymbol} marketsV2={marketsV2}/>);
};
export interface SymbolSearchViewProps {
    open: boolean;
    seed: string;
    current: string;
    symbols: string[];
    allSymbols: string[];
    setSearch: (open: boolean) => void;
    setSymbol: (symbol: string) => void;
    marketsV2?: boolean;
}
export const SymbolSearchView: React.FC<SymbolSearchViewProps> = (props) => props.marketsV2 ? <MarketsSearchViewDeferred {...props}/> : <SymbolSearchViewClassic {...props}/>;
const SymbolSearchViewClassic: React.FC<SymbolSearchViewProps> = ({ open, seed, current, symbols, allSymbols, setSearch, setSymbol }) => {
    const t = useTranslations('common');
    const [query, setQuery] = useState('');
    const [hi, setHi] = useState(0);
    const [tab, setTab] = useState<MarketTab>('all');
    const [scrollTop, setScrollTop] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (open) {
            setQuery(seed);
            setHi(0);
            setScrollTop(0);
            if (seed)
                setTab('all');
            if (listRef.current)
                listRef.current.scrollTop = 0;
            requestAnimationFrame(() => inputRef.current?.focus());
        }
    }, [open, seed]);
    const rows = useMemo(() => allSymbols.map(marketRow), [allSymbols]);
    const tabs = useMemo(() => marketTabs(rows), [rows]);
    const categorized = tabs.length > 2;
    const pinnedRows = useMemo(() => (categorized ? cgSearchPinnedRows(rows, query, tab) : NO_ROWS), [categorized, query, tab, rows]);
    const pinnedIds = useMemo(() => (query.trim() ? NO_IDS : categorized ? pinnedRows.map(r => r.id) : cgPinnedIds(symbols)), [query, categorized, pinnedRows, symbols]);
    const pinnedSet = useMemo(() => new Set(pinnedIds.map(s => s.toUpperCase())), [pinnedIds]);
    const legacyMatches = useMemo(() => {
        const q = query.trim().toUpperCase();
        if (!q)
            return pinnedSet.size ? symbols.filter(s => !pinnedSet.has(s.toUpperCase())) : symbols;
        return symbols.filter(s => s.toUpperCase().includes(q));
    }, [symbols, query, pinnedSet]);
    const matches = useMemo(() => {
        if (!categorized)
            return [];
        const m = filterMarkets(rows, tab, query);
        return pinnedSet.size ? m.filter(r => !pinnedSet.has(r.id.toUpperCase())) : m;
    }, [categorized, rows, tab, query, pinnedSet]);
    if (!open)
        return null;
    const P = pinnedIds.length;
    const pinBlock = categorized && P > 0 ? P + 2 : 0;
    const slotOf = (k: number) => (pinBlock === 0 ? k : k < P ? k + 1 : k + 2);
    const pick = async (sym: string) => {
        if (sym && sym.toUpperCase() !== current.toUpperCase()) {
            await primePrecision(sym);
            setSymbol(sym);
        }
        setSearch(false);
    };
    const moveHi = (next: number, total: number) => {
        const idx = Math.max(0, Math.min(next, total - 1));
        setHi(idx);
        if (categorized && listRef.current) {
            const top = scrollToKeepVisible(slotOf(idx), ROW_H, LIST_H, listRef.current.scrollTop);
            listRef.current.scrollTop = top;
            setScrollTop(top);
        }
    };
    const listed = categorized ? matches.map(r => r.id) : legacyMatches;
    const list = P > 0 ? [...pinnedIds, ...listed] : listed;
    const input = (<input ref={inputRef} type="text" value={query} placeholder={categorized ? t('markets.searchPlaceholder') : t('shortcuts.searchSymbolPlaceholder')} onChange={(e) => {
            setQuery(e.target.value);
            setHi(0);
            setScrollTop(0);
            if (listRef.current)
                listRef.current.scrollTop = 0;
        }} onKeyDown={(e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                setSearch(false);
            }
            else if (e.key === 'ArrowDown') {
                e.preventDefault();
                moveHi(hi + 1, list.length);
            }
            else if (e.key === 'ArrowUp') {
                e.preventDefault();
                moveHi(hi - 1, list.length);
            }
            else if ((e.key === 'Enter' || e.key === 'Return') && list[hi]) {
                e.preventDefault();
                void pick(list[hi]);
            }
        }} style={{
            width: '100%', padding: '10px 12px', boxSizing: 'border-box',
            background: 'var(--nx-bg-primary)', border: '1px solid var(--nx-border)',
            borderRadius: 8, color: 'var(--nx-text-primary)', fontSize: 14,
            fontFamily: 'var(--font-mono, monospace)', textTransform: 'uppercase',
            outline: 'none',
        }}/>);
    const win = categorized ? virtualWindow(pinBlock + matches.length, ROW_H, LIST_H, scrollTop) : { start: 0, end: 0 };
    const legacyRow = (sym: string, k: number) => (<button key={sym} onClick={() => void pick(sym)} onMouseEnter={() => setHi(k)} style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '7px 10px', border: 'none', borderRadius: 6, cursor: 'pointer',
            background: k === hi ? 'var(--nx-glass-bg-strong)' : 'transparent',
            color: 'var(--nx-text-primary)', fontSize: 13,
            fontFamily: 'var(--font-mono, monospace)',
            textAlign: 'left',
        }}>
      
      <span>{isCoinGeckoPairSymbol(sym) ? displayFor(sym) : sym.toUpperCase()}</span>
      {sym.toUpperCase() === current.toUpperCase() && (<span style={{ fontSize: 10, color: 'var(--nx-accent-blue)' }}>●</span>)}
    </button>);
    const marketOption = (r: MarketRow, slot: number, k: number) => {
        const isCurrent = r.id.toUpperCase() === current.toUpperCase();
        return (<button key={r.id} role="option" aria-selected={k === hi} onClick={() => void pick(r.id)} onMouseEnter={() => setHi(k)} style={{
                position: 'absolute', top: slot * ROW_H, left: 0, right: 0, height: ROW_H - 2,
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '0 10px', border: 'none', borderRadius: 6, cursor: 'pointer',
                background: k === hi ? 'var(--nx-glass-bg-strong)' : 'transparent',
                color: 'var(--nx-text-primary)', fontSize: 13, textAlign: 'left',
            }}>
        <span style={{ fontFamily: 'var(--font-mono, monospace)', minWidth: 96 }}>{r.display}</span>
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11, color: 'var(--nx-text-muted)' }}>
          {r.nameKey ? t(r.nameKey as Parameters<typeof t>[0]) : (r.name ?? '')}
        </span>
        {tab === 'all' && (<span style={{ fontSize: 10, color: 'var(--nx-text-secondary)', whiteSpace: 'nowrap' }}>
            {t(`markets.tabs.${r.category}` as Parameters<typeof t>[0])}
          </span>)}
        {isCurrent && <span style={{ fontSize: 10, color: 'var(--nx-accent-blue)' }}>●</span>}
      </button>);
    };
    const pinHeader = (kind: 'cg' | 'rest', label: string, slot?: number) => (<div key={`pin-header-${kind}`} role="presentation" {...(kind === 'cg' ? { 'data-cg-pinned-header': '' } : { 'data-cg-rest-header': '' })} style={slot === undefined
            ? { ...PIN_HEADER_STYLE, minHeight: 26, flexShrink: 0 }
            : { ...PIN_HEADER_STYLE, position: 'absolute', top: slot * ROW_H, left: 0, right: 0, height: ROW_H - 2 }}>
      <span style={PIN_HEADER_LABEL}>{label}</span>
    </div>);
    return (<div role="dialog" aria-modal="true" aria-label={categorized ? t('markets.title') : t('shortcuts.searchSymbolPlaceholder')} onMouseDown={(e) => { if (e.target === e.currentTarget)
        setSearch(false); }} style={{
            position: 'fixed', inset: 0, zIndex: 300,
            display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
            paddingTop: '18vh',
            background: 'rgba(0,0,0,0.45)',
        }}>
      {!categorized ? (<GlassSurface strong rounded="xl" style={{ width: 420, maxWidth: '92vw', padding: 10 }}>
          {input}
          <div style={{ maxHeight: 260, overflowY: 'auto', marginTop: 6, display: 'flex', flexDirection: 'column', gap: 1 }}>
            
            {P > 0 && pinHeader('cg', CG_GROUP_TITLE)}
            {P > 0 && pinnedIds.map((sym, k) => legacyRow(sym, k))}
            {P > 0 && pinHeader('rest', t('markets.tabs.crypto'))}
            {legacyMatches.map((sym, i) => legacyRow(sym, P + i))}
            {legacyMatches.length === 0 && (<div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--nx-text-muted)' }}>—</div>)}
          </div>
        </GlassSurface>) : (<GlassSurface strong rounded="xl" style={{ width: 560, maxWidth: '94vw', padding: 10 }}>
          {input}
          <div role="tablist" aria-label={t('markets.title')} style={{ display: 'flex', gap: 4, marginTop: 8, overflowX: 'auto', paddingBottom: 2 }}>
            {tabs.map(({ tab: k, count }) => (<button key={k} role="tab" aria-selected={tab === k} onClick={() => {
                    setTab(k);
                    setHi(0);
                    setScrollTop(0);
                    if (listRef.current)
                        listRef.current.scrollTop = 0;
                    inputRef.current?.focus();
                }} style={{
                    flex: '0 0 auto', padding: '5px 10px', borderRadius: 999, cursor: 'pointer',
                    border: '1px solid var(--nx-border)', fontSize: 11, whiteSpace: 'nowrap',
                    background: tab === k ? 'var(--nx-glass-bg-strong)' : 'transparent',
                    color: tab === k ? 'var(--nx-text-primary)' : 'var(--nx-text-secondary)',
                    fontWeight: tab === k ? 700 : 500,
                }}>
                {t(`markets.tabs.${k}` as Parameters<typeof t>[0])}
                <span style={{ marginLeft: 6, color: 'var(--nx-text-muted)', fontWeight: 400 }}>{count}</span>
              </button>))}
          </div>
          <div style={{ marginTop: 6, fontSize: 10, color: 'var(--nx-text-muted)' }}>
            {t('markets.count', { count: matches.length + P })}
          </div>
          <div ref={listRef} role="listbox" aria-label={t('markets.title')} onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)} style={{ height: LIST_H, overflowY: 'auto', marginTop: 4, position: 'relative' }}>
            <div style={{ height: (pinBlock + matches.length) * ROW_H, position: 'relative' }}>
              {pinBlock === 0
                ? matches.slice(win.start, win.end).map((r, k) => marketOption(r, win.start + k, win.start + k))
                : Array.from({ length: Math.max(0, win.end - win.start) }, (_, k) => win.start + k).map((slot) => {
                    if (slot === 0)
                        return pinHeader('cg', CG_GROUP_TITLE, 0);
                    if (slot <= P)
                        return marketOption(pinnedRows[slot - 1]!, slot, slot - 1);
                    if (slot === P + 1)
                        return pinHeader('rest', t(`markets.tabs.${tab}` as Parameters<typeof t>[0]), slot);
                    return marketOption(matches[slot - pinBlock]!, slot, slot - 2);
                })}
            </div>
            {matches.length === 0 && (<div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--nx-text-muted)' }}>{t('markets.empty')}</div>)}
          </div>
        </GlassSurface>)}
    </div>);
};
