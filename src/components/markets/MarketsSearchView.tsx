'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { GlassSurface } from '@/components/ui/GlassSurface';
import type { SymbolSearchViewProps } from '@/components/ui/SymbolSearchModal';
import { primePrecision } from '@/lib/primePrecision';
import { marketRow, scrollToKeepVisible, virtualWindow, type MarketRow } from '@/lib/marketCatalog';
import { marketGroupOf, type MarketGroup } from '@/lib/marketGroups';
import { pairLabel } from '@/lib/marketNames';
import { useMarketRowName } from './useMarketRowName';
import { countByGroup, groupStates, searchRows, subFilterTabs, type MarketFilter, type SubFilter, } from '@/lib/watchlistGroups';
import { MarketGroupNav, NAV_KEYS, PILL_BORDER, PILL_BORDER_SELECTED } from './MarketGroupNav';
import { CG_GROUP_TITLE } from '@/lib/cgWatchlist';
import { pinCgSearchRows, pinnedStickyAt } from '@/lib/cgSearchPinned';
export const MARKETS_ROW_H = 44;
export const MARKETS_LIST_H = 352;
const ID = 'markets-search';
const LIST_ID = `${ID}-list`;
export function keepRowVisible(index: number, scrollTop: number, stickyH: number, rowH = MARKETS_ROW_H, listH = MARKETS_LIST_H): number {
    return Math.max(0, scrollToKeepVisible(index, rowH, listH - stickyH, scrollTop + stickyH) - stickyH);
}
function refocus(input: HTMLInputElement | null) {
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches)
        return;
    input?.focus();
}
export function MarketsSearchView({ open, seed, current, allSymbols, setSearch, setSymbol }: SymbolSearchViewProps) {
    const t = useTranslations('common');
    const rowName = useMarketRowName();
    const [query, setQuery] = useState(seed);
    const [filter, setFilter] = useState<MarketFilter>(() => (seed ? 'all' : marketGroupOf(current)));
    const [sub, setSub] = useState<SubFilter>('all');
    const [hi, setHi] = useState(0);
    const [first, setFirst] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open)
            return;
        setQuery(seed);
        setFilter(seed ? 'all' : marketGroupOf(current));
        setSub('all');
        setHi(0);
        setFirst(0);
        if (listRef.current)
            listRef.current.scrollTop = 0;
        const raf = requestAnimationFrame(() => inputRef.current?.focus());
        return () => cancelAnimationFrame(raf);
    }, [open, seed]);
    const rows = useMemo(() => {
        const seen = new Set<string>();
        const out: MarketRow[] = [];
        for (const id of allSymbols) {
            const key = String(id ?? '').toUpperCase();
            if (!key || seen.has(key))
                continue;
            seen.add(key);
            out.push(marketRow(id));
        }
        return out;
    }, [allSymbols]);
    const nav = useMemo(() => {
        const ids = rows.map((r) => r.id);
        const counts: Partial<Record<MarketFilter, number>> = { all: ids.length, ...countByGroup(ids) };
        return { counts, states: groupStates(ids) };
    }, [rows]);
    const subTabs = useMemo(() => subFilterTabs(rows, filter), [rows, filter]);
    const subValue: SubFilter = subTabs.some((x) => x.sub === sub) ? sub : 'all';
    const result = useMemo(() => {
        if (!query.trim() || filter === 'all')
            return searchRows(rows, filter, subValue, query);
        const scoped = rows.filter((r) => marketGroupOf(r.id) === filter && (subValue === 'all' || r.category === subValue));
        return searchRows(scoped, 'all', 'all', query);
    }, [rows, filter, subValue, query]);
    const view = useMemo(() => pinCgSearchRows(result, rows, query, filter), [result, rows, query, filter]);
    const layout = useMemo(() => {
        const pickItem: number[] = [];
        const headerCount = new Map<MarketGroup, number>();
        let pinned = false;
        view.items.forEach((it, i) => {
            if (it.kind === 'row')
                pickItem[it.pick] = i;
            else if (it.kind === 'header')
                headerCount.set(it.group, it.count);
            else
                pinned = true;
        });
        return { pickItem, headerCount, grouped: headerCount.size > 0 || pinned };
    }, [view]);
    if (!open)
        return null;
    const total = view.picks.length;
    const hiIdx = Math.min(hi, Math.max(0, total - 1));
    const stickyH = layout.grouped ? MARKETS_ROW_H : 0;
    const sticky = layout.grouped ? pinnedStickyAt(view.items, first) : null;
    const win = virtualWindow(view.items.length, MARKETS_ROW_H, MARKETS_LIST_H, first * MARKETS_ROW_H);
    const hiItem = layout.pickItem[hiIdx];
    const activeId = total > 0 && hiItem !== undefined && hiItem >= win.start && hiItem < win.end ? `${ID}-opt-${hiIdx}` : undefined;
    const marketName = (g: MarketGroup) => t(`markets.groups.${g}` as Parameters<typeof t>[0]);
    const pick = async (sym: string) => {
        if (sym && sym.toUpperCase() !== current.toUpperCase()) {
            await primePrecision(sym);
            setSymbol(sym);
        }
        setSearch(false);
    };
    const resetList = () => {
        setHi(0);
        setFirst(0);
        if (listRef.current)
            listRef.current.scrollTop = 0;
    };
    const moveHi = (next: number) => {
        if (total === 0)
            return;
        const idx = Math.max(0, Math.min(next, total - 1));
        setHi(idx);
        const el = listRef.current;
        if (!el)
            return;
        el.scrollTop = keepRowVisible(layout.pickItem[idx] ?? 0, el.scrollTop, stickyH);
        setFirst(Math.floor(el.scrollTop / MARKETS_ROW_H));
    };
    const chooseMarket = (f: MarketFilter) => {
        setFilter(f);
        setSub('all');
        resetList();
        refocus(inputRef.current);
    };
    const chooseSub = (s: SubFilter) => {
        setSub(s);
        resetList();
        refocus(inputRef.current);
    };
    const state = filter === 'all' ? 'ready' : nav.states[filter];
    const emptyText = state === 'needs_broker'
        ? t('markets.needsBrokerBody')
        : state === 'soon'
            ? t('markets.soonBody', { market: marketName(filter as MarketGroup) })
            : t('markets.noMatch', { query: query.trim() });
    const headerStyle: React.CSSProperties = {
        display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', boxSizing: 'border-box',
        background: 'var(--nx-bg-secondary)', borderRadius: 6,
    };
    const labelContent = (label: string, count: number) => (<>
      <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--nx-text-secondary)' }}>
        {label}
      </span>
      <span style={{ fontSize: 10, color: 'var(--nx-text-secondary)' }}>{count}</span>
    </>);
    const headerContent = (g: MarketGroup, count: number) => labelContent(marketName(g), count);
    return (<div role="dialog" aria-modal="true" aria-label={t('markets.title')} data-markets-search="" data-hotkey-capture="" onMouseDown={(e) => { if (e.target === e.currentTarget)
        setSearch(false); }} onKeyDown={(e) => {
            if (e.key === 'Escape' && !e.isDefaultPrevented()) {
                e.preventDefault();
                setSearch(false);
            }
        }} style={{
            position: 'fixed', inset: 0, zIndex: 300,
            display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
            paddingTop: '18vh',
            background: 'rgba(0,0,0,0.45)',
        }}>
      <GlassSurface strong rounded="xl" style={{ width: 600, maxWidth: '94vw', padding: 10 }}>
        <input ref={inputRef} type="text" value={query} placeholder={t('markets.searchPlaceholder')} role="combobox" aria-expanded="true" aria-controls={LIST_ID} aria-autocomplete="list" aria-activedescendant={activeId} onChange={(e) => {
            const v = e.target.value;
            if (!query.trim() && v.trim() && filter !== 'all') {
                setFilter('all');
                setSub('all');
            }
            setQuery(v);
            resetList();
        }} onKeyDown={(e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                setSearch(false);
            }
            else if (e.key === 'ArrowDown') {
                e.preventDefault();
                moveHi(hiIdx + 1);
            }
            else if (e.key === 'ArrowUp') {
                e.preventDefault();
                moveHi(hiIdx - 1);
            }
            else if ((e.key === 'Enter' || e.key === 'Return') && view.picks[hiIdx]) {
                e.preventDefault();
                void pick(view.picks[hiIdx]!.id);
            }
        }} className="focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]" style={{
            width: '100%', padding: '10px 12px', boxSizing: 'border-box',
            background: 'var(--nx-bg-primary)', border: '1px solid var(--nx-border)',
            borderRadius: 8, color: 'var(--nx-text-primary)', fontSize: 14,
            fontFamily: 'var(--font-mono, monospace)', textTransform: 'uppercase',
            outline: 'none', textOverflow: 'ellipsis',
        }}/>
        <div style={{ marginTop: 6 }}>
          <MarketGroupNav value={filter} onChange={chooseMarket} counts={nav.counts} states={nav.states} label={t('markets.nav')} controls={LIST_ID} idPrefix={`${ID}-mkt`} wrap/>
        </div>
        {subTabs.length > 0 && filter !== 'all' && (<SubFilterNav tabs={subTabs} value={subValue} onChange={chooseSub} label={t('markets.subNav', { market: marketName(filter) })} controls={LIST_ID}/>)}
        
        <div aria-live="polite" style={{ marginTop: 4, fontSize: 10, color: 'var(--nx-text-secondary)' }}>
          {t('markets.count', { count: total })}
        </div>
        <div ref={listRef} id={LIST_ID} role="listbox" aria-label={filter === 'all' ? t('markets.title') : t('markets.resultsIn', { market: marketName(filter) })} data-markets-list={filter} onScroll={(e) => setFirst(Math.floor(e.currentTarget.scrollTop / MARKETS_ROW_H))} style={{ height: MARKETS_LIST_H, overflowY: 'auto', marginTop: 4, position: 'relative', overscrollBehavior: 'contain' }}>
          
          {sticky && (<div aria-hidden data-market-sticky={sticky.kind === 'cgHeader' ? 'cg' : sticky.group} style={{ ...headerStyle, position: 'sticky', top: 0, height: MARKETS_ROW_H, marginBottom: -MARKETS_ROW_H, zIndex: 1 }}>
              {sticky.kind === 'cgHeader'
                ? labelContent(CG_GROUP_TITLE, sticky.count)
                : headerContent(sticky.group, layout.headerCount.get(sticky.group) ?? 0)}
            </div>)}
          <div style={{ height: view.items.length * MARKETS_ROW_H, position: 'relative' }}>
            {view.items.slice(win.start, win.end).map((it, k) => {
            const i = win.start + k;
            if (it.kind === 'cgHeader') {
                return (<div key="cg-header" role="presentation" data-cg-pinned-header="" style={{ ...headerStyle, position: 'absolute', top: i * MARKETS_ROW_H, left: 0, right: 0, height: MARKETS_ROW_H }}>
                    {labelContent(CG_GROUP_TITLE, it.count)}
                  </div>);
            }
            if (it.kind === 'header') {
                return (<div key={`header-${it.group}`} role="presentation" data-market-header={it.group} style={{ ...headerStyle, position: 'absolute', top: i * MARKETS_ROW_H, left: 0, right: 0, height: MARKETS_ROW_H }}>
                    {headerContent(it.group, it.count)}
                  </div>);
            }
            const r = it.row;
            const selected = it.pick === hiIdx;
            const isCurrent = r.id.toUpperCase() === current.toUpperCase();
            const showSub = subValue === 'all' && (it.group === 'forex' || it.group === 'commodity');
            return (<button key={r.id} id={`${ID}-opt-${it.pick}`} type="button" role="option" aria-selected={selected} tabIndex={-1} data-symbol={r.id} onClick={() => void pick(r.id)} onMouseEnter={() => setHi(it.pick)} style={{
                    position: 'absolute', top: i * MARKETS_ROW_H, left: 0, right: 0, height: MARKETS_ROW_H,
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '0 10px', border: 'none', borderRadius: 6, cursor: 'pointer',
                    background: selected ? 'var(--nx-glass-bg-strong)' : 'transparent',
                    boxShadow: selected ? 'inset 2px 0 0 var(--nx-accent-blue)' : 'none',
                    color: 'var(--nx-text-primary)', fontSize: 13, textAlign: 'left',
                }}>
                  <span style={{ fontFamily: 'var(--font-mono, monospace)', minWidth: 96 }}>{pairLabel(r.id)}</span>
                  
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11, color: selected ? 'var(--nx-text-primary)' : 'var(--nx-text-secondary)' }}>
                    {rowName(r) ?? ''}
                  </span>
                  {showSub && (<span style={{ fontSize: 10, color: selected ? 'var(--nx-text-primary)' : 'var(--nx-text-secondary)', whiteSpace: 'nowrap' }}>
                      {t(`markets.sub.${r.category}` as Parameters<typeof t>[0])}
                    </span>)}
                  {isCurrent && <span style={{ fontSize: 10, color: 'var(--nx-accent-blue)' }}>●</span>}
                </button>);
        })}
          </div>
          {total === 0 && (<div role="status" data-markets-empty={state} style={{ padding: '10px 12px', fontSize: 12, color: 'var(--nx-text-secondary)' }}>
              {emptyText}
            </div>)}
        </div>
      </GlassSurface>
    </div>);
}
interface SubFilterNavProps {
    tabs: Array<{
        sub: SubFilter;
        count: number;
    }>;
    value: SubFilter;
    onChange: (next: SubFilter) => void;
    label: string;
    controls: string;
}
function SubFilterNav({ tabs, value, onChange, label, controls }: SubFilterNavProps) {
    const t = useTranslations('common');
    const refs = useRef<Array<HTMLButtonElement | null>>([]);
    const go = (i: number) => {
        const n = tabs.length;
        const k = ((i % n) + n) % n;
        onChange(tabs[k]!.sub);
        refs.current[k]?.focus();
    };
    const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
        if (NAV_KEYS.has(e.key))
            e.stopPropagation();
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            go(i + 1);
        }
        else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            go(i - 1);
        }
        else if (e.key === 'Home') {
            e.preventDefault();
            go(0);
        }
        else if (e.key === 'End') {
            e.preventDefault();
            go(tabs.length - 1);
        }
    };
    return (<div role="tablist" aria-label={label} aria-orientation="horizontal" data-markets-subnav="" data-hotkey-capture="" className="flex items-center overflow-x-auto" style={{ gap: 2, scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}>
      {tabs.map(({ sub, count }, i) => {
            const selected = sub === value;
            return (<button key={sub} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`${ID}-sub-${sub}`} aria-selected={selected} aria-controls={controls} tabIndex={selected ? 0 : -1} data-sub={sub} onClick={() => onChange(sub)} onKeyDown={(e) => onKeyDown(e, i)} className="group flex-shrink-0 flex items-center rounded-full outline-none focus-visible:outline-none transition-colors motion-reduce:transition-none" style={{ minHeight: 44, padding: '0 2px', background: 'transparent', border: 'none', cursor: 'pointer', outline: 'none' }}>
            
            <span className="flex items-center rounded-full whitespace-nowrap group-focus-visible:ring-2 group-focus-visible:ring-[var(--nx-accent-blue)]" style={{
                    gap: 5,
                    padding: '3px 9px',
                    fontSize: 10.5,
                    border: `1px solid ${selected ? PILL_BORDER_SELECTED : PILL_BORDER}`,
                    background: selected ? 'var(--nx-glass-bg-strong)' : 'transparent',
                    color: selected ? 'var(--nx-text-primary)' : 'var(--nx-text-secondary)',
                    fontWeight: selected ? 700 : 500,
                }}>
              {t(`markets.sub.${sub}` as Parameters<typeof t>[0])}
              <span style={{ fontWeight: 400, color: selected ? 'var(--nx-text-primary)' : 'var(--nx-text-secondary)' }}>{count}</span>
            </span>
          </button>);
        })}
    </div>);
}
