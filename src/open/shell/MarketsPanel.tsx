'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — market list (integrator slot `right`).
// Tabs «Trending» (Solana memes) and «Top 100», a debounced search, dense
// windowed rows (logo, ticker, name, price, 24 h %, volume, OF badge) and
// loading / empty / error states that say what happened and what to do.
// Click → openAsset(item) (src/open/registry.ts). Under 768 px the panel
// becomes a bottom sheet opened from a compact trigger.
// ═══════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ListOrdered, Flame, Info, PanelRightClose, RefreshCw, Search, Trophy, TriangleAlert, WifiOff, X, ChartCandlestick } from 'lucide-react'
import type { MarketItem, PairQuote } from '../contracts'
import { openAsset } from '../registry'
import { pairQuoteOf, withPairQuote } from '../symbols'
import { DEFAULT_QUOTE, QUOTES, VOLUME_SORTS, applyQuote, itemWithQuote, nextVolumeSort, sortByVolume, type VolumeSort } from '../pairs/logic'
import { PairBar } from '../pairs/PairBar'
import { DonateStrip } from './DonateCard'
import { changeDirection, formatChangePct, formatCompactUsd, formatPrice, type ShellLocale } from './format'
import { isSearchable, normalizeQuery, rankLocalMatches, SEARCH_MIN_CHARS, uniqueById } from './search'
import { visibleRange } from './virtual'
import { readPref, writePref } from './prefs'
import { useMarketList, useMarketSearch, type ListState } from './useMarkets'
import type { MarketsErrorKind } from './errors'
import { BASE_CSS, INK, useMediaQuery, useMounted, useNow } from './ui'

const ROW_H = 48
const TABS = ['trending', 'top'] as const
type Tab = (typeof TABS)[number]
const NARROW_QUERY = '(max-width: 767px)'

const CSS = `${BASE_CSS}
.tpo-mk{display:flex;flex-direction:column;min-height:0;height:100%;width:100%;color:var(--nx-text-primary);font-size:13px}
.tpo-mk-inline{background:var(--nx-glass-bg-strong);border-left:1px solid var(--nx-glass-border);
  -webkit-backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%)}
.tpo-mk-head{display:flex;flex-direction:column;gap:8px;padding:10px 10px 8px;border-bottom:1px solid var(--nx-glass-border)}
.tpo-mk-titlebar{display:flex;align-items:center;gap:6px;min-height:28px}
.tpo-mk-title{font-size:12px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--nx-text-secondary);flex:1}
.tpo-mk-iconbtn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:8px;color:var(--nx-text-secondary)}
.tpo-mk-iconbtn:hover{color:var(--nx-text-primary);background:var(--nx-glass-bg)}
.tpo-mk-info{font-size:12px;line-height:1.5;color:var(--nx-text-secondary);padding:9px 10px;border-radius:10px;background:var(--nx-glass-bg);border:1px solid var(--nx-glass-border)}
.tpo-mk-info strong{color:var(--nx-text-primary);font-weight:650}
.tpo-mk-search{position:relative;display:flex;align-items:center}
.tpo-mk-search svg.tpo-mk-sicon{position:absolute;left:10px;color:var(--nx-text-muted);pointer-events:none}
.tpo-mk-search input{width:100%;height:36px;padding:0 36px 0 32px;border-radius:9px;font:inherit;font-size:13px;color:var(--nx-text-primary);
  background:color-mix(in srgb,var(--nx-bg-primary) 55%,transparent);border:1px solid var(--nx-glass-border);outline:none;
  transition:border-color var(--nx-dur-fast) var(--nx-ease-out),box-shadow var(--nx-dur-fast) var(--nx-ease-out)}
.tpo-mk-search input::placeholder{color:var(--nx-text-muted)}
.tpo-mk-search input:focus{border-color:var(--nx-accent-blue);box-shadow:0 0 0 1px var(--nx-accent-blue)}
.tpo-mk-search input::-webkit-search-cancel-button{display:none}
.tpo-mk-clear{position:absolute;right:2px;width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;color:var(--nx-text-secondary)}
.tpo-mk-clear:hover{color:var(--nx-text-primary)}
.tpo-mk-tabs{display:flex;gap:4px;padding:3px;border-radius:10px;background:color-mix(in srgb,var(--nx-bg-primary) 45%,transparent);border:1px solid var(--nx-glass-border)}
.tpo-mk-tab{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;border-radius:7px;font-size:12.5px;font-weight:600;color:var(--nx-text-secondary)}
.tpo-mk-tab:hover{color:var(--nx-text-primary)}
.tpo-mk-tab[aria-selected="true"]{color:#fff;background:var(--nx-accent-fill)}
.tpo-mk-sub{display:flex;align-items:center;gap:6px;min-height:16px;font-size:11px;color:var(--nx-text-muted)}
.tpo-mk-sub .tpo-mk-warn{color:${INK.amber}}
.tpo-mk-sub>span:first-child{flex:1;min-width:0}
.tpo-mk-sort{margin-left:auto;flex-shrink:0;display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border-radius:6px;font-size:11px;font-weight:600;
  color:var(--nx-text-secondary);border:1px solid var(--nx-glass-border)}
.tpo-mk-sort:hover{color:var(--nx-text-primary);border-color:var(--nx-accent-blue)}
.tpo-mk-sort[data-on="true"]{color:${INK.violet};border-color:color-mix(in srgb,var(--nx-accent-blue) 55%,transparent)}
.tpo-mk-cols{display:grid;grid-template-columns:28px minmax(0,1fr) 86px 58px;gap:8px;padding:6px 10px 4px;font-size:10.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--nx-text-muted)}
.tpo-mk-cols span:nth-child(n+3){text-align:right}
.tpo-mk-scroll{position:relative;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:thin}
.tpo-mk-list{list-style:none;margin:0;padding:0;position:absolute;left:0;right:0;top:0}
.tpo-mk-row{display:grid;grid-template-columns:28px minmax(0,1fr) 86px 58px;gap:8px;align-items:center;width:100%;height:${ROW_H}px;padding:0 10px;text-align:left;
  position:relative;border-radius:0;transition:background var(--nx-dur-fast) var(--nx-ease-out)}
.tpo-mk-row:hover{background:var(--nx-glass-bg)}
.tpo-mk-row[aria-current="true"]{background:color-mix(in srgb,var(--nx-accent-blue) 16%,transparent)}
.tpo-mk-row[aria-current="true"]::before{content:'';position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:0 3px 3px 0;background:var(--nx-accent-blue)}
.tpo-mk-row:focus-visible{outline-offset:-2px;border-radius:8px}
.tpo-mk-logo{width:26px;height:26px;border-radius:50%;overflow:hidden;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;
  background:var(--nx-bg-tertiary);color:var(--nx-text-secondary);font-size:10px;font-weight:700}
.tpo-mk-logo img{width:100%;height:100%;object-fit:cover;display:block}
.tpo-mk-id{min-width:0;display:flex;flex-direction:column;gap:2px}
.tpo-mk-l1{display:flex;align-items:center;gap:5px;min-width:0}
.tpo-mk-ticker{font-weight:650;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tpo-mk-pair{overflow:visible;text-overflow:clip}
.tpo-mk-quote{font-size:11px;font-weight:600;color:var(--nx-text-muted)}
.tpo-mk-name{min-width:0;font-size:11.5px;color:var(--nx-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tpo-mk-of{flex-shrink:0;display:inline-flex;align-items:center;height:15px;padding:0 4px;border-radius:4px;font-size:9.5px;font-weight:800;letter-spacing:.06em;
  color:${INK.violet};background:color-mix(in srgb,var(--nx-accent-blue) 15%,transparent);border:1px solid color-mix(in srgb,var(--nx-accent-blue) 45%,transparent)}
.tpo-mk-num{display:flex;flex-direction:column;align-items:flex-end;gap:2px;min-width:0;font-size:12.5px;white-space:nowrap}
.tpo-mk-num small{font-size:11px}
.tpo-mk-up{color:${INK.green}}
.tpo-mk-down{color:${INK.red}}
.tpo-mk-flat{color:var(--nx-text-secondary)}
.tpo-mk-vol{color:var(--nx-text-secondary);font-size:11.5px}
.tpo-mk-vol small{font-size:9.5px;color:var(--nx-text-muted);letter-spacing:.04em;text-transform:uppercase;font-family:inherit}
.tpo-mk-state{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:28px 18px;color:var(--nx-text-secondary);font-size:12.5px;line-height:1.5}
.tpo-mk-state h3{margin:0;font-size:14px;font-weight:650;color:var(--nx-text-primary)}
.tpo-mk-state p{margin:0;max-width:280px}
.tpo-mk-state svg.tpo-mk-sticon{color:var(--nx-text-muted)}
.tpo-mk-retry{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 14px;margin-top:4px;border-radius:9px;font-size:12.5px;font-weight:600;
  color:var(--nx-text-primary);background:var(--nx-glass-bg);border:1px solid var(--nx-ctl-border)}
.tpo-mk-retry:hover{border-color:var(--nx-accent-blue)}
.tpo-mk-sk{display:grid;grid-template-columns:28px minmax(0,1fr) 86px 58px;gap:8px;align-items:center;height:${ROW_H}px;padding:0 10px}
.tpo-mk-sk i{display:block;height:10px;border-radius:5px;background:var(--nx-glass-bg-strong);animation:tpoPulse 1.2s ease-in-out infinite}
.tpo-mk-sk i.c{width:26px;height:26px;border-radius:50%}
.tpo-mk-sk .two{display:flex;flex-direction:column;gap:6px}
.tpo-mk-sk .r{align-items:flex-end}
@keyframes tpoPulse{0%,100%{opacity:.45}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.tpo-mk-sk i{animation:none}}
.tpo-mk-trigger{display:none;align-items:center;gap:7px;height:36px;padding:0 12px;border-radius:999px;font-size:12.5px;font-weight:650;
  color:var(--nx-text-primary);background:var(--nx-glass-bg-strong);border:1px solid var(--nx-glass-border);box-shadow:var(--nx-glass-shadow);
  -webkit-backdrop-filter:blur(var(--nx-glass-blur));backdrop-filter:blur(var(--nx-glass-blur))}
.tpo-mk-trigger img{width:18px;height:18px;border-radius:50%}
.tpo-mk-trigger--always{display:inline-flex}
@media (max-width:767px){
  .tpo-mk-trigger--auto{display:inline-flex}
  .tpo-mk-inline--auto{display:none}
}
.tpo-mk-veil{position:fixed;inset:0;z-index:100000;background:color-mix(in srgb,var(--nx-bg-primary) 55%,transparent);animation:tpoFade var(--nx-dur-base) var(--nx-ease-out) both}
.tpo-mk-sheet{position:fixed;left:0;right:0;bottom:0;z-index:100001;height:min(84vh,680px);height:min(84dvh,680px);display:flex;flex-direction:column;
  border-radius:16px 16px 0 0;background:color-mix(in srgb,var(--nx-bg-primary) 88%,transparent);border:1px solid var(--nx-glass-border);border-bottom:0;
  box-shadow:0 -12px 40px rgba(0,0,0,.35);-webkit-backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);
  padding-bottom:env(safe-area-inset-bottom);animation:tpoSheetIn 320ms var(--nx-ease-out) both}
.tpo-mk-grip{width:36px;height:4px;border-radius:2px;background:var(--nx-ctl-border);margin:8px auto 0;opacity:.7}
@keyframes tpoSheetIn{from{transform:translateY(100%)}to{transform:none}}
@keyframes tpoFade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.tpo-mk-sheet,.tpo-mk-veil{animation:none}}
`

export interface MarketsPanelProps {
  /** Id of the asset open on the chart (highlighted). */
  selectedId?: string | null
  /** Called after openAsset(item). */
  onSelect?: (item: MarketItem) => void
  /** 'auto' (default): side panel from 768 px, bottom sheet below. */
  mode?: 'auto' | 'panel' | 'sheet'
  /** Controlled sheet state (optional). */
  sheetOpen?: boolean
  onSheetOpenChange?: (open: boolean) => void
  /** Hide the built-in sheet trigger (when the host opens the sheet itself). */
  hideTrigger?: boolean
  /** Side-panel mode: folds the host column (a button in the panel header). */
  onHide?: () => void
  /** Test seam: defaults to window.fetch. */
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>
}

export function MarketsPanel({
  selectedId = null,
  onSelect,
  mode = 'auto',
  sheetOpen: sheetOpenProp,
  onSheetOpenChange,
  hideTrigger = false,
  onHide,
  fetcher,
}: MarketsPanelProps) {
  const t = useTranslations('openShell.markets')
  const locale = (useLocale() === 'es' ? 'es' : 'en') as ShellLocale
  const mounted = useMounted()
  const narrow = useMediaQuery(NARROW_QUERY)
  const asSheet = mode === 'sheet' || (mode === 'auto' && narrow)

  const [tab, setTab] = useState<Tab>('trending')
  useEffect(() => setTab(readPref('markets_tab', 'trending', TABS)), [])
  const chooseTab = useCallback((next: Tab) => {
    setTab(next)
    writePref('markets_tab', next)
  }, [])

  // Top 100 pairs: USDT or USDC, remembered. Volume order: ranking / most / least traded, remembered.
  const [quote, setQuote] = useState<PairQuote>(DEFAULT_QUOTE)
  useEffect(() => setQuote(readPref('pair_quote', DEFAULT_QUOTE, QUOTES)), [])
  const [sort, setSort] = useState<VolumeSort>('rank')
  useEffect(() => setSort(readPref('markets_sort', 'rank', VOLUME_SORTS)), [])
  const cycleSort = useCallback(() => {
    setSort((s) => {
      const next = nextVolumeSort(s)
      writePref('markets_sort', next)
      return next
    })
  }, [])

  const [query, setQuery] = useState('')
  const searching = normalizeQuery(query).length > 0

  const doFetch = fetcher ?? ((input: string, init?: RequestInit) => fetch(input, init))
  const trending = useMarketList('trending', tab === 'trending' && !searching, doFetch)
  const topRaw = useMarketList('top', tab === 'top' && !searching, doFetch)
  const topItems = useMemo(() => (topRaw.items ? applyQuote(topRaw.items, quote) : null), [topRaw.items, quote])
  const top = useMemo(() => ({ ...topRaw, items: topItems }), [topRaw, topItems])
  const search = useMarketSearch(query, doFetch)

  const [sheetOpenState, setSheetOpenState] = useState(false)
  const sheetOpen = sheetOpenProp ?? sheetOpenState
  const setSheetOpen = useCallback(
    (open: boolean) => {
      if (sheetOpenProp === undefined) setSheetOpenState(open)
      onSheetOpenChange?.(open)
    },
    [sheetOpenProp, onSheetOpenChange],
  )

  const select = useCallback(
    (item: MarketItem) => {
      openAsset(item)
      onSelect?.(item)
      if (asSheet) setSheetOpen(false)
    },
    [onSelect, asSheet, setSheetOpen],
  )

  const loadedRows = useMemo(() => uniqueById(trending.items ?? [], top.items ?? []), [trending.items, top.items])
  const selectedItem = useMemo(() => {
    if (!selectedId) return null
    const exact = loadedRows.find((r) => r.id === selectedId)
    if (exact) return exact
    // The chart may show the other quote of a listed pair (a fallback or a shared link).
    const q = pairQuoteOf(selectedId)
    if (!q) return null
    const baseId = withPairQuote(selectedId, null)
    const row = loadedRows.find((r) => pairQuoteOf(r.id) && withPairQuote(r.id, null) === baseId)
    return row ? itemWithQuote(row, q) : null
  }, [loadedRows, selectedId])

  const switchQuote = useCallback(
    (q: PairQuote, remember: boolean) => {
      if (remember) {
        setQuote(q)
        writePref('pair_quote', q)
      }
      if (!selectedItem) return
      const next = itemWithQuote(selectedItem, q)
      if (next.id === selectedItem.id) return
      openAsset(next)
      onSelect?.(next)
    },
    [selectedItem, onSelect],
  )

  const body = (
    <MarketsBody
      t={t}
      locale={locale}
      tab={tab}
      onTab={chooseTab}
      query={query}
      onQuery={setQuery}
      list={tab === 'trending' ? trending : top}
      search={search}
      loadedRows={loadedRows}
      selectedId={selectedId}
      onSelect={select}
      onClose={asSheet ? () => setSheetOpen(false) : undefined}
      onHide={asSheet ? undefined : onHide}
      autoFocusSearch={asSheet}
      sort={sort}
      onCycleSort={cycleSort}
      pairBar={selectedItem && pairQuoteOf(selectedItem.id) ? <PairBar item={selectedItem} onQuote={switchQuote} fetcher={doFetch} /> : null}
    />
  )

  const triggerCls = mode === 'sheet' ? 'tpo-mk-trigger--always' : mode === 'auto' ? 'tpo-mk-trigger--auto' : ''

  return (
    <>
      <style>{CSS}</style>
      {mode !== 'panel' && !hideTrigger ? (
        <button
          type="button"
          className={`tpo-mk-trigger tpo-btn ${triggerCls}`}
          onClick={() => setSheetOpen(true)}
          aria-label={t('openSheetLabel')}
          aria-haspopup="dialog"
          aria-expanded={sheetOpen && asSheet}
        >
          {selectedItem?.image ? <img src={selectedItem.image} alt="" referrerPolicy="no-referrer" /> : <ChartCandlestick size={16} aria-hidden />}
          <span>{selectedItem ? selectedItem.ticker : t('openSheet')}</span>
        </button>
      ) : null}
      {mode !== 'sheet' && !(mode === 'auto' && narrow) ? (
        <section className={`tpo-mk tpo-mk-inline ${mode === 'auto' ? 'tpo-mk-inline--auto' : ''}`} aria-label={t('regionLabel')}>
          {body}
        </section>
      ) : null}
      {mounted && asSheet && sheetOpen
        ? createPortal(<Sheet label={t('regionLabel')} onClose={() => setSheetOpen(false)}>{body}</Sheet>, document.body)
        : null}
    </>
  )
}

function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [onClose])
  return (
    <>
      <div className="tpo-mk-veil" onClick={onClose} aria-hidden />
      <div ref={ref} className="tpo-mk-sheet tpo-mk" role="dialog" aria-modal="true" aria-label={label}>
        <div className="tpo-mk-grip" aria-hidden />
        {children}
      </div>
    </>
  )
}

type T = ReturnType<typeof useTranslations<'openShell.markets'>>

interface BodyProps {
  t: T
  locale: ShellLocale
  tab: Tab
  onTab: (t: Tab) => void
  query: string
  onQuery: (q: string) => void
  list: ListState & { retry: () => void }
  search: ReturnType<typeof useMarketSearch>
  loadedRows: MarketItem[]
  selectedId: string | null
  onSelect: (item: MarketItem) => void
  onClose?: () => void
  onHide?: () => void
  autoFocusSearch: boolean
  sort: VolumeSort
  onCycleSort: () => void
  /** Pair strip of the asset on the chart (null when it is not a pair). */
  pairBar: ReactNode
}

function MarketsBody({ t, locale, tab, onTab, query, onQuery, list, search, loadedRows, selectedId, onSelect, onClose, onHide, autoFocusSearch, sort, onCycleSort, pairBar }: BodyProps) {
  const tp = useTranslations('openPairs.sort')
  const [infoOpen, setInfoOpen] = useState(false)
  const infoId = useId()
  const tabsId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const now = useNow(10_000)

  useEffect(() => {
    if (autoFocusSearch) inputRef.current?.focus({ preventScroll: true })
  }, [autoFocusSearch])

  const q = normalizeQuery(query)
  const inSearch = q.length > 0
  const searchable = isSearchable(query)

  // While the server search runs (or for 1-char queries), show matches among the rows already loaded.
  const localMatches = useMemo(() => (inSearch ? rankLocalMatches(loadedRows, q) : []), [inSearch, loadedRows, q])
  const remoteReady = searchable && search.query.toLowerCase() === q.toLowerCase() && search.items !== null

  let rows: MarketItem[] | null
  let view: 'rows' | 'loading' | 'error' | 'empty' | 'noResults' | 'minChars'
  let errorKind: MarketsErrorKind | null = null
  let retry: () => void = list.retry
  if (inSearch) {
    retry = search.retry
    if (remoteReady) {
      rows = search.items
      view = rows && rows.length ? 'rows' : 'noResults'
    } else if (localMatches.length) {
      rows = localMatches
      view = 'rows'
    } else if (!searchable) {
      rows = null
      view = 'minChars'
    } else if (search.error) {
      rows = null
      view = 'error'
      errorKind = search.error
    } else {
      rows = null
      view = 'loading'
    }
  } else {
    rows = list.items ? sortByVolume(list.items, sort) : null
    if (rows === null) {
      view = list.error ? 'error' : 'loading'
      errorKind = list.error
    } else view = rows.length ? 'rows' : 'empty'
  }

  const tabKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next = tab === 'trending' ? 'top' : 'trending'
    onTab(next)
    document.getElementById(`${tabsId}-${next}`)?.focus()
  }

  const ageS = list.updatedAt ? Math.max(0, Math.round((now - list.updatedAt) / 1000)) : null

  return (
    <>
      <div className="tpo-mk-head">
        <div className="tpo-mk-titlebar">
          <h2 className="tpo-mk-title" style={{ margin: 0 }}>{t('title')}</h2>
          <button
            type="button"
            className="tpo-mk-iconbtn tpo-btn"
            onClick={() => setInfoOpen((v) => !v)}
            aria-expanded={infoOpen}
            aria-controls={infoId}
            aria-label={t('ofInfoButton')}
            title={t('ofInfoButton')}
          >
            <Info size={16} aria-hidden />
          </button>
          {onClose ? (
            <button type="button" className="tpo-mk-iconbtn tpo-btn" onClick={onClose} aria-label={t('closeSheet')} title={t('closeSheet')}>
              <X size={18} aria-hidden />
            </button>
          ) : null}
          {onHide ? (
            <button type="button" className="tpo-mk-iconbtn tpo-btn" onClick={onHide} aria-label={t('hidePanel')} title={t('hidePanel')}>
              <PanelRightClose size={16} aria-hidden />
            </button>
          ) : null}
        </div>
        {infoOpen ? (
          <div id={infoId} className="tpo-mk-info" role="note">
            <strong>{t('ofInfoTitle')}.</strong> {t('ofInfoBody')}
          </div>
        ) : null}
        <div className="tpo-mk-search" role="search">
          <Search className="tpo-mk-sicon" size={15} aria-hidden />
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={80}
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                e.stopPropagation()
                onQuery('')
              }
            }}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchLabel')}
          />
          {query ? (
            <button
              type="button"
              className="tpo-mk-clear tpo-btn"
              onClick={() => {
                onQuery('')
                inputRef.current?.focus()
              }}
              aria-label={t('clearSearch')}
            >
              <X size={15} aria-hidden />
            </button>
          ) : null}
        </div>
        <div className="tpo-mk-tabs" role="tablist" aria-label={t('regionLabel')} onKeyDown={tabKeys}>
          {TABS.map((id) => {
            const selected = !inSearch && tab === id
            return (
              <button
                key={id}
                id={`${tabsId}-${id}`}
                type="button"
                role="tab"
                className="tpo-mk-tab tpo-btn"
                aria-selected={selected}
                tabIndex={tab === id ? 0 : -1}
                title={id === 'trending' ? t('tabTrendingHint') : t('tabTopHint')}
                onClick={() => {
                  onTab(id)
                  if (inSearch) onQuery('')
                }}
              >
                {id === 'trending' ? <Flame size={14} aria-hidden /> : <Trophy size={14} aria-hidden />}
                {id === 'trending' ? t('tabTrending') : t('tabTop')}
              </button>
            )
          })}
        </div>
        <div className="tpo-mk-sub" aria-live="polite">
          {inSearch ? (
            searchable && !remoteReady && search.loading ? (
              <span>{localMatches.length ? t('searchLocalHint') : t('searching')}</span>
            ) : null
          ) : list.error && list.items ? (
            <span className="tpo-mk-warn">{t('staleWarning', { seconds: ageS ?? 0 })}</span>
          ) : ageS !== null ? (
            <span>
              {ageS < 10 ? t('updatedJustNow') : t('updatedAgo', { seconds: ageS })} · {t('refreshEvery')}
            </span>
          ) : <span />}
          {!inSearch ? (
            <button
              type="button"
              className="tpo-mk-sort tpo-btn"
              data-on={sort !== 'rank'}
              onClick={onCycleSort}
              aria-label={`${tp('label')}: ${tp(sort)}. ${tp('hint', { next: tp(nextVolumeSort(sort)) })}`}
              title={`${tp('label')} · ${tp('hint', { next: tp(nextVolumeSort(sort)) })}`}
            >
              {sort === 'desc' ? <ArrowDownWideNarrow size={13} aria-hidden /> : sort === 'asc' ? <ArrowUpNarrowWide size={13} aria-hidden /> : <ListOrdered size={13} aria-hidden />}
              {tp(sort)}
            </button>
          ) : null}
        </div>
        {pairBar}
      </div>

      {view === 'rows' && rows ? (
        <>
          <div className="tpo-mk-cols" aria-hidden>
            <span />
            <span>{t('colAsset')}</span>
            <span>{t('colPrice')} · {t('colChange')}</span>
            <span>{t('colVolume')}</span>
          </div>
          <VirtualRows rows={rows} t={t} locale={locale} selectedId={selectedId} onSelect={onSelect} resetKey={inSearch ? `q:${q}` : `t:${tab}`} />
        </>
      ) : (
        <div className="tpo-mk-scroll">
          {view === 'loading' ? <Skeleton label={t('loading')} /> : null}
          {view === 'minChars' ? (
            <State icon={<Search className="tpo-mk-sticon" size={22} aria-hidden />} title={t('searchMinChars', { count: SEARCH_MIN_CHARS })} />
          ) : null}
          {view === 'noResults' ? (
            <State icon={<Search className="tpo-mk-sticon" size={22} aria-hidden />} title={t('noResults', { query: q })} body={t('noResultsHint')} />
          ) : null}
          {view === 'empty' ? (
            <State
              icon={<Flame className="tpo-mk-sticon" size={22} aria-hidden />}
              title={tab === 'trending' ? t('emptyTrending') : t('emptyTop')}
              body={t('emptyHint')}
              action={<RetryButton label={t('retry')} onClick={retry} />}
            />
          ) : null}
          {view === 'error' && errorKind ? <ErrorState t={t} kind={errorKind} onRetry={retry} /> : null}
        </div>
      )}
      <DonateStrip />
    </>
  )
}

function VirtualRows({ rows, t, locale, selectedId, onSelect, resetKey }: {
  rows: MarketItem[]
  t: T
  locale: ShellLocale
  selectedId: string | null
  onSelect: (item: MarketItem) => void
  resetKey: string
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewport, setViewport] = useState(0)
  const raf = useRef(0)

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    setViewport(el.clientHeight)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setViewport(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // New tab or new query → back to the top.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    setScrollTop(0)
  }, [resetKey])

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const range = visibleRange({ scrollTop, viewportHeight: viewport, rowHeight: ROW_H, count: rows.length, overscan: 6 })
  const slice = rows.slice(range.start, range.end)

  return (
    <div
      ref={scrollRef}
      className="tpo-mk-scroll"
      onScroll={(e) => {
        const top = e.currentTarget.scrollTop
        cancelAnimationFrame(raf.current)
        raf.current = requestAnimationFrame(() => setScrollTop(top))
      }}
    >
      <div style={{ height: range.totalHeight, position: 'relative' }}>
        <ul className="tpo-mk-list" style={{ transform: `translateY(${range.offsetTop}px)` }}>
          {slice.map((item, i) => (
            <li key={item.id} aria-setsize={rows.length} aria-posinset={range.start + i + 1}>
              <Row item={item} t={t} locale={locale} selected={item.id === selectedId} onSelect={onSelect} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Row({ item, t, locale, selected, onSelect }: { item: MarketItem; t: T; locale: ShellLocale; selected: boolean; onSelect: (item: MarketItem) => void }) {
  const price = formatPrice(item.priceUsd, locale)
  const change = formatChangePct(item.change24hPct, locale)
  const volume = formatCompactUsd(item.volume24hUsd, locale)
  const dir = changeDirection(item.change24hPct)
  const pairMatch = item.quote ? /^(.*)\/(USDT|USDC)$/.exec(item.ticker) : null
  const pair = pairMatch ? { base: pairMatch[1], quote: pairMatch[2] } : null
  const label = `${t('rowLabel', { ticker: item.ticker, name: item.name, price, change, volume })}${item.hasOrderFlow ? ` ${t('rowLabelOf')}` : ''}${selected ? ` ${t('selected')}.` : ''}`
  return (
    <button type="button" className="tpo-mk-row tpo-btn" aria-current={selected ? 'true' : undefined} aria-label={label} onClick={() => onSelect(item)}>
      <Logo src={item.image} ticker={item.ticker} />
      {pair ? (
        // Pairs: the full "BTC/USDT" on the first line, the OF badge next to the name.
        <span className="tpo-mk-id" aria-hidden>
          <span className="tpo-mk-l1">
            <span className="tpo-mk-ticker tpo-mk-pair">{pair.base}<span className="tpo-mk-quote">/{pair.quote}</span></span>
          </span>
          <span className="tpo-mk-l1">
            {item.hasOrderFlow ? <span className="tpo-mk-of" title={t('ofTooltip')}>{t('ofBadge')}</span> : null}
            <span className="tpo-mk-name">{item.name}</span>
          </span>
        </span>
      ) : (
        <span className="tpo-mk-id" aria-hidden>
          <span className="tpo-mk-l1">
            <span className="tpo-mk-ticker">{item.ticker}</span>
            {item.hasOrderFlow ? (
              <span className="tpo-mk-of" title={t('ofTooltip')}>
                {t('ofBadge')}
              </span>
            ) : null}
          </span>
          <span className="tpo-mk-name">{item.name}</span>
        </span>
      )}
      <span className="tpo-mk-num tpo-mono font-mono" aria-hidden>
        <span>{price}</span>
        <small className={dir === 'up' ? 'tpo-mk-up' : dir === 'down' ? 'tpo-mk-down' : 'tpo-mk-flat'}>{change}</small>
      </span>
      <span className="tpo-mk-num tpo-mk-vol tpo-mono font-mono" aria-hidden>
        <small>{t('colVolume')}</small>
        <span>{volume}</span>
      </span>
    </button>
  )
}

function Logo({ src, ticker }: { src: string | null; ticker: string }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  return (
    <span className="tpo-mk-logo" aria-hidden>
      {src && !failed ? (
        <img src={src} alt="" width={26} height={26} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        ticker.slice(0, 3).toUpperCase()
      )}
    </span>
  )
}

function Skeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label}>
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="tpo-mk-sk" aria-hidden>
          <i className="c" />
          <span className="two">
            <i style={{ width: `${40 + ((i * 17) % 30)}%` }} />
            <i style={{ width: `${55 + ((i * 11) % 35)}%`, height: 8 }} />
          </span>
          <span className="two r">
            <i style={{ width: 64 }} />
            <i style={{ width: 44, height: 8 }} />
          </span>
          <span className="two r">
            <i style={{ width: 22, height: 8 }} />
            <i style={{ width: 44 }} />
          </span>
        </div>
      ))}
    </div>
  )
}

function State({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="tpo-mk-state">
      {icon}
      <h3>{title}</h3>
      {body ? <p>{body}</p> : null}
      {action}
    </div>
  )
}

function RetryButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="tpo-mk-retry tpo-btn" onClick={onClick}>
      <RefreshCw size={14} aria-hidden />
      {label}
    </button>
  )
}

function ErrorState({ t, kind, onRetry }: { t: T; kind: MarketsErrorKind; onRetry: () => void }) {
  const copy: Record<MarketsErrorKind, [string, string]> = {
    offline: [t('errorOfflineTitle'), t('errorOfflineBody')],
    rateLimited: [t('errorRateLimitedTitle'), t('errorRateLimitedBody')],
    unavailable: [t('errorUnavailableTitle'), t('errorUnavailableBody')],
    badResponse: [t('errorBadResponseTitle'), t('errorBadResponseBody')],
  }
  const [title, body] = copy[kind]
  const Icon = kind === 'offline' ? WifiOff : TriangleAlert
  return (
    <div role="alert">
      <State icon={<Icon className="tpo-mk-sticon" size={22} aria-hidden />} title={title} body={body} action={<RetryButton label={t('retry')} onClick={onRetry} />} />
    </div>
  )
}

export default MarketsPanel
