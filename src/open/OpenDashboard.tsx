'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the chart dashboard.
//
// Same frame as TradingProof's chart route: ChartToolbar on top, the drawing rail on the left
// (desktop; on the phone TradingChart mounts its own drawing bar), the chart card in the middle,
// the order flow strip under it and the desktop bottom bar (ranges / time zone / scale) that
// TradingChart portals into. Around it, five slots other parts of the app fill:
//
//   header       full-width row above the toolbar
//   right        ~300 px side panel (collapsible); a bottom sheet on the phone. As a function it gets
//                the phone sheet state and brings its own sheet (one sheet, opened by the toolbar ☰)
//   bottom       dock under the chart: a node that brings its own chrome, or a list of tabs
//   chartOverlay layers inside the chart container: they place themselves with OpenChartView
//                (left / top = the candle area's offset in that container) and may listen to its pointer
//   brandBadge   bottom-left corner of the candle area, clear of the time axis and the drawing bar
//   toolbarExtra extra controls in the chart toolbar (after «Order flow»; before «⋯» on the phone)
//
// Before anything mounts, the initial symbol is resolved so the chart never asks for a symbol
// Open does not serve: an asset opened earlier (openAsset) → a shared link (?id=) → the stored Open
// symbol → the first trending token from /api/open/markets. When the list cannot be loaded the
// dashboard says so and retries (button, and by itself every 15 s).
// ═══════════════════════════════════════════════════════════════════
import { cloneElement, isValidElement, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { PanelBottomClose, PanelBottomOpen, PanelRightClose, PanelRightOpen, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { TF_MS } from '@tp/types'
import { ChartToolbar } from '@/components/chart/ChartToolbar'
import { TradingChart } from '@/components/chart/TradingChart'
import { StatusBar } from '@/components/chart/StatusBar'
import { DrawingToolbar } from '@/components/chart/DrawingToolbar'
import { ChartErrorBoundary } from '@/components/chart/ChartErrorBoundary'
import { OrderFlow2Slot } from '@/components/orderflow2/OrderFlow2Slot'
import { IndicatorPanel } from '@/components/indicators/IndicatorPanel'
import { GlobalIndicatorSettings } from '@/components/indicators/GlobalIndicatorSettings'
import { SymbolSearchModal } from '@/components/ui/SymbolSearchModal'
import { useMarketData } from '@/hooks/useMarketData'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useIsDesktop } from '@/hooks/useIsDesktop'
import { useTouchMenuDismiss } from '@/hooks/useTouchMenuDismiss'
import { useChartStore } from '@/stores/chartStore'
import { useFrameSlots } from '@/stores/frameStore'
import { useOrderFlow2Store } from '@/stores/orderFlow2Store'
import { DrawingRailContext } from '@/lib/frame/contract'
import { frame0212Enabled } from '@/lib/frame/frame0212'
import { BACKEND_URL } from '@/lib/api'
import type { MarketItem, MarketsResponse } from './contracts'
import { isOpenSymbol } from './symbols'
import {
  installOpenRegistry, openAsset, registeredOpenAsset, setOpenSymbolSetter, takePendingOpenAsset,
} from './registry'
import { setOpenChartContainer, setOpenChartSeriesReader, subscribeOpenChartView } from './chartBridge'
import { OpenOrderFlowLayers } from './OpenOrderFlowLayers'
import { HeaderMenuItems } from './shell/Header'
import { assetLinkState, withAssetParam } from './assetLink'
import { bootFailureKey, classifyFailure, readMarketsItems, type BootFailureKey } from './shell/errors'

export interface OpenDockTab {
  id: string
  label: ReactNode
  content: ReactNode
}

/** What a `right` render function gets. */
export interface OpenRightContext {
  /** Under 768 px: the panel shows as a bottom sheet of its own. */
  phone: boolean
  /** Phone sheet state; the chart toolbar's ☰ toggles it. */
  sheetOpen: boolean
  setSheetOpen: (open: boolean) => void
  /** Desktop: folds the side column (the panel shows this control in its own header). */
  hide: () => void
}

export interface OpenDashboardProps {
  header?: ReactNode
  right?: ReactNode | ((ctx: OpenRightContext) => ReactNode)
  bottom?: ReactNode | OpenDockTab[]
  chartOverlay?: ReactNode
  brandBadge?: ReactNode
  toolbarExtra?: ReactNode
}

// ─── Initial symbol ─────────────────────────────────────────────────

const setChartSymbol = (id: string) => useChartStore.getState().setSymbol(id)

const RETRY_MS = 15_000
/** How long the «link could not be opened» notice stays up. */
const LINK_NOTICE_MS = 8_000

/** The first trending token, or why there is none (the start screen explains it). */
async function firstTrending(signal: AbortSignal): Promise<{ item: MarketItem } | { failure: BootFailureKey }> {
  let res: Response
  try {
    res = await fetch(`${BACKEND_URL}/api/open/markets?list=trending`, { signal })
  } catch {
    const online = typeof navigator === 'undefined' ? true : navigator.onLine
    return { failure: bootFailureKey(classifyFailure({ status: null, online }), false) }
  }
  let body: (Partial<MarketsResponse> & { error?: unknown; keyless?: unknown }) | null = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  const keyless = body?.keyless === true || body?.source === 'geckoterminal-public'
  if (!res.ok) {
    const code = typeof body?.error === 'string' ? body.error : null
    return { failure: bootFailureKey(classifyFailure({ status: res.status, online: true, code }), keyless) }
  }
  const item = readMarketsItems(body)?.items[0]
  return item ? { item } : { failure: bootFailureKey('unavailable', keyless) }
}

/** The asset of a shared link (GET /api/open/asset), null when the API does not know it or fails. */
async function linkedAsset(id: string, signal: AbortSignal): Promise<MarketItem | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/open/asset?id=${encodeURIComponent(id)}`, { signal })
    if (!res.ok) return null
    const item = (await res.json()) as MarketItem | null
    return item && typeof item === 'object' && isOpenSymbol(item.id) ? item : null
  } catch {
    return null
  }
}

interface Bootstrap {
  ready: boolean
  /** The first asset could not be resolved (lists unavailable): the message key of the reason, else null. */
  failed: BootFailureKey | null
  /** A shared link pointed at an asset that could not be opened. */
  linkFailed: boolean
  retry: () => void
  dismissLinkNotice: () => void
}

/** Resolves the first symbol and wires the registry to the chart store. `ready` once the chart may mount. */
function useOpenBootstrap(): Bootstrap {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState<BootFailureKey | null>(null)
  const [linkFailed, setLinkFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    installOpenRegistry()
    setOpenSymbolSetter(setChartSymbol)
    // Order flow 2 is Open's only order flow (on-chain tape): its switch is always on. Each asset still
    // starts with it off until the user presses «Order flow»; coins without trades show it unavailable.
    useOrderFlow2Store.getState().setOn(true)
    if (ready) return () => { setOpenSymbolSetter(null) }
    const ctrl = new AbortController()
    let timer: ReturnType<typeof setTimeout> | null = null
    const done = () => { setFailed(null); setReady(true) }
    const trending = () => {
      void firstTrending(ctrl.signal).then((out) => {
        if (ctrl.signal.aborted) return
        if ('item' in out) {
          openAsset(out.item)
          return done()
        }
        setFailed(out.failure)
        timer = setTimeout(() => setAttempt((a) => a + 1), RETRY_MS)
      })
    }
    const fromStoreOrTrending = () => {
      const current = useChartStore.getState().symbol
      if (isOpenSymbol(current) && registeredOpenAsset(current)) return done()
      trending()
    }
    const pending = takePendingOpenAsset()
    const link = attempt === 0 ? assetLinkState(typeof window === 'undefined' ? '' : window.location.search) : { kind: 'none' as const }
    if (pending) {
      setChartSymbol(pending)
      done()
    } else if (link.kind === 'invalid') {
      // A link the app cannot read: say so briefly and open the first trending token.
      setLinkFailed(true)
      trending()
    } else if (link.kind === 'valid') {
      void linkedAsset(link.id, ctrl.signal).then((item) => {
        if (ctrl.signal.aborted) return
        if (item) {
          openAsset(item)
          return done()
        }
        setLinkFailed(true)
        trending()
      })
    } else {
      fromStoreOrTrending()
    }
    return () => {
      ctrl.abort()
      if (timer) clearTimeout(timer)
      setOpenSymbolSetter(null)
    }
    // `ready` only gates the first resolution; later runs come from `attempt` (retry).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])
  const retry = useCallback(() => setAttempt((a) => a + 1), [])
  const dismissLinkNotice = useCallback(() => setLinkFailed(false), [])
  return { ready, failed, linkFailed, retry, dismissLinkNotice }
}

// ─── Candle-area box (overlay + badge) ───────────────────────────────

interface Box { left: number; top: number; width: number; height: number }

const sameBox = (a: Box | null, b: Box) =>
  !!a && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height

/** The candle area inside the chart card, CSS px; null until the first frame with candles. */
function useCandleAreaBox(): Box | null {
  const [box, setBox] = useState<Box | null>(null)
  useEffect(() => subscribeOpenChartView((v) => {
    const next = { left: Math.round(v.left), top: Math.round(v.top), width: Math.round(v.width), height: Math.round(v.height) }
    setBox((prev) => (sameBox(prev, next) ? prev : next))
  }), [])
  return box
}

// ─── Slots ──────────────────────────────────────────────────────────

function SlotPlaceholder({ label }: { label: string }) {
  return (
    <div className="h-full w-full flex items-center justify-center rounded-lg border border-dashed border-[var(--nx-border)] text-[10px] uppercase tracking-wide text-[var(--nx-text-muted)] select-none">
      {label}
    </div>
  )
}

function DefaultBrandBadge() {
  const t = useTranslations('open')
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-[var(--nx-text-secondary)] nx-glass-panel select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/tradingproof-icon.svg" alt="" width={12} height={12} className="w-3 h-3" />
      {t('brand')}
    </span>
  )
}

function isTabs(x: OpenDashboardProps['bottom']): x is OpenDockTab[] {
  return Array.isArray(x) && x.every((t) => t && typeof t === 'object' && 'id' in t && 'content' in t)
}

function BottomDock({ bottom }: { bottom: OpenDashboardProps['bottom'] }) {
  const t = useTranslations('open')
  // Empty dock starts folded: its header row is the placeholder, the chart keeps the height.
  const [open, setOpen] = useState(bottom != null)
  const tabs = isTabs(bottom) ? bottom : null
  const [active, setActive] = useState<string | null>(null)
  const current = tabs ? tabs.find((x) => x.id === active) ?? tabs[0] : null
  const toggle = (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      title={open ? t('dock.hide') : t('dock.show')}
      aria-label={open ? t('dock.hide') : t('dock.show')}
      aria-expanded={open}
      className="ml-auto min-w-[32px] min-h-[32px] flex items-center justify-center rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-bg-hover)]"
    >
      {open ? <PanelBottomClose size={14} /> : <PanelBottomOpen size={14} />}
    </button>
  )
  return (
    <section aria-label={t('dock.label')} data-open-slot="bottom" className="flex-shrink-0 flex flex-col nx-glass-panel overflow-hidden">
      <div className="flex items-center gap-1 px-1.5 min-h-8 border-b border-[var(--nx-border)]">
        {tabs ? (
          <div role="tablist" className="flex items-center gap-0.5 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={current?.id === tab.id}
                onClick={() => { setActive(tab.id); setOpen(true) }}
                className={`px-2 py-1 rounded text-xs whitespace-nowrap ${current?.id === tab.id ? 'text-[var(--nx-text-primary)] bg-[var(--nx-bg-hover)]' : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-[10px] uppercase tracking-wide text-[var(--nx-text-muted)]">{t('dock.label')}</span>
        )}
        {toggle}
      </div>
      {open && (
        <div role={tabs ? 'tabpanel' : undefined} className="h-44 md:h-48 min-h-0 overflow-auto p-1.5">
          {tabs ? current?.content : (bottom as ReactNode) ?? <SlotPlaceholder label={t('dock.empty')} />}
        </div>
      )}
    </section>
  )
}

// ─── Dashboard ──────────────────────────────────────────────────────

export function OpenDashboard(props: OpenDashboardProps) {
  const boot = useOpenBootstrap()
  const t = useTranslations('open')
  if (!boot.ready) {
    return (
      <div className="h-[100dvh] w-full flex flex-col nx-frame-glass-bg">
        {props.header && <div className="flex-shrink-0">{props.header}</div>}
        <div className="flex-1 flex items-center justify-center p-4" aria-busy={!boot.failed}>
          {boot.failed ? (
            <div role="alert" className="max-w-sm w-full flex flex-col items-center gap-3 text-center rounded-xl nx-glass-panel px-5 py-6">
              <TriangleAlert size={22} className="text-[var(--nx-accent-orange,#F59E0B)]" aria-hidden />
              <p className="text-sm font-semibold text-[var(--nx-text-primary)]">{t('boot.failedTitle')}</p>
              <p className="text-xs leading-relaxed text-[var(--nx-text-secondary)]">{t(`boot.${boot.failed}`)}</p>
              <button
                type="button"
                onClick={boot.retry}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg text-xs font-semibold text-white bg-[var(--nx-accent-fill,#8B79D4)] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--nx-focus-ring)]"
              >
                <RefreshCw size={14} aria-hidden />
                {t('boot.retry')}
              </button>
              <p className="text-[11px] text-[var(--nx-text-muted)]">{t('boot.autoRetry', { seconds: RETRY_MS / 1000 })}</p>
            </div>
          ) : (
            <span className="text-xs text-[var(--nx-text-secondary)]">{t('loading')}</span>
          )}
        </div>
      </div>
    )
  }
  return <OpenDashboardFrame {...props} linkFailed={boot.linkFailed} onDismissLinkNotice={boot.dismissLinkNotice} />
}

interface FrameProps extends OpenDashboardProps {
  linkFailed: boolean
  onDismissLinkNotice: () => void
}

function OpenDashboardFrame({ header, right, bottom, chartOverlay, brandBadge, toolbarExtra, linkFailed, onDismissLinkNotice }: FrameProps) {
  const tc = useTranslations('common')
  const t = useTranslations('open')
  const symbol = useChartStore((s) => s.symbol)
  const timeframe = useChartStore((s) => s.timeframe)
  const isDesktop = useIsDesktop()
  const frame0212 = frame0212Enabled()
  const mergedBottom = frame0212 && isDesktop

  // Data + global shortcuts, as on TradingProof's chart route.
  useMarketData()
  useKeyboardShortcuts()

  // The notice about a link that could not be opened is brief: it goes away by itself.
  useEffect(() => {
    if (!linkFailed) return
    const id = window.setTimeout(onDismissLinkNotice, LINK_NOTICE_MS)
    return () => window.clearTimeout(id)
  }, [linkFailed, onDismissLinkNotice])

  // The address is a link to what is on screen (?id=): copy it and it opens the same asset.
  useEffect(() => {
    if (!isOpenSymbol(symbol) || typeof window === 'undefined') return
    const cur = `${window.location.pathname}${window.location.search}${window.location.hash}`
    const next = withAssetParam(cur, symbol)
    if (next !== cur) window.history.replaceState(window.history.state, '', next)
  }, [symbol])

  // Side panel: a column on desktop, a bottom sheet on the phone (opened from the toolbar's ☰ button).
  const [rightOpen, setRightOpen] = useState(true)
  const [sheetOpen, setSheetOpen] = useState(false)
  // First touch outside closes the sheet this frame draws. A `right` function draws its own sheet (portal,
  // with its own veil, close button and Escape): every touch inside it would count as "outside" here and
  // close it on pointerdown, before the tap's click could pick a row.
  const rightIsRender = typeof right === 'function'
  useTouchMenuDismiss({ active: sheetOpen && !rightIsRender, ownSelector: '[data-open-slot="right-sheet"]', onDismiss: () => setSheetOpen(false) })

  const chartColumnRef = useCallback((el: HTMLDivElement | null) => { useFrameSlots.getState().setSlot('chartColumn', el) }, [])

  // View bridge: overlays read the chart transform relative to the chart card.
  const cardRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    setOpenChartSeriesReader(() => {
      const s = useChartStore.getState()
      return { symbol: s.symbol, timeframeMs: (TF_MS as Record<string, number>)[s.timeframe] ?? 0 }
    })
    setOpenChartContainer(cardRef.current)
    return () => setOpenChartContainer(null)
  }, [])
  const box = useCandleAreaBox()

  // A `right` function brings its own phone sheet: it gets the sheet state the toolbar ☰ toggles.
  const hideRight = useCallback(() => setRightOpen(false), [])
  const rightNode: ReactNode = typeof right === 'function' ? right({ phone: !isDesktop, sheetOpen, setSheetOpen, hide: hideRight }) : right

  // One bar on top: the chart toolbar (and, on desktop, the order flow reading) goes inside the header's
  // middle slot, so nothing stacks above the chart. A header that is not an element keeps its own row.
  const headerMerges = isValidElement<{ children?: ReactNode }>(header)
  const toolbar = (
    <ChartToolbar
      onMobileWatchlistToggle={() => setSheetOpen((v) => !v)}
      extraControls={toolbarExtra}
      // Phone: the header's app actions join the toolbar's «⋯» (one overflow button in the one bar).
      menuExtra={headerMerges && !isDesktop ? (close) => <HeaderMenuItems close={close} /> : undefined}
    />
  )
  const barReading = !frame0212 && isDesktop ? <OrderFlow2Slot where="header" /> : null
  const mergedHeader = headerMerges && isValidElement<{ children?: ReactNode }>(header)
    ? cloneElement(header, undefined, <>{toolbar}{barReading}</>)
    : null

  return (
    <div className="tpo-frame flex flex-col h-[100dvh] overflow-hidden nx-frame-glass-bg">
      {mergedHeader
        ? <div data-open-slot="header" className="tpo-topbar flex-shrink-0">{mergedHeader}</div>
        : (
          <>
            {header && <div data-open-slot="header" className="flex-shrink-0">{header}</div>}
            {toolbar}
            {barReading}
          </>
        )}

      {linkFailed && (
        <div role="status" className="flex-shrink-0 flex items-center gap-2 border-b border-[var(--nx-glass-border)] nx-glass-panel !rounded-none px-3 py-1 text-xs text-[var(--nx-text-secondary)]">
          <TriangleAlert size={14} className="flex-shrink-0 text-[var(--nx-accent-orange,#F59E0B)]" aria-hidden />
          <span className="flex-1 min-w-0">{t('boot.linkFailed')}</span>
          <button
            type="button"
            onClick={onDismissLinkNotice}
            aria-label={t('boot.dismiss')}
            title={t('boot.dismiss')}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex flex-1 min-h-0 relative overflow-hidden">
        {isDesktop && (
          <div role="group" aria-label={tc('frame.draw.label')} className="tpo-rail relative flex-shrink-0 flex flex-col border-r border-[var(--nx-glass-border)]">
            <DrawingRailContext.Provider value={true}>
              <DrawingToolbar />
            </DrawingRailContext.Provider>
          </div>
        )}

        <div className="flex-1 flex flex-col min-w-0">
          {/* Phone: the reading stays a slim row under the bar (it only shows with order flow on). */}
          {!frame0212 && !isDesktop && <OrderFlow2Slot where="header" />}
          <div className="flex-1 min-h-0 relative">
            {/* Edge to edge: no inset, no rounded card; the 1 px lines of the bar, rail and dock frame it. */}
            <div ref={cardRef} className="absolute inset-0 overflow-hidden chart-container">
              <ChartErrorBoundary key={`${symbol}-${timeframe}`} fill>
                <TradingChart />
              </ChartErrorBoundary>
              {/* Overlay layers sit in the chart container itself (the bridge's reference box): they place
                  themselves at OpenChartView.left / top and can listen to the chart's pointer events. */}
              {chartOverlay}
              {box && (
                <div
                  data-open-slot="brand-badge"
                  className="absolute z-[6] pointer-events-auto"
                  // Bottom-left of the candle area, 6 px in: above the time axis, right of the phone drawing bar's lane.
                  style={{ left: box.left + (isDesktop ? 6 : 58), top: box.top + box.height - 6, transform: 'translateY(-100%)' }}
                >
                  {brandBadge ?? <DefaultBrandBadge />}
                </div>
              )}
            </div>
            {frame0212 && <OrderFlow2Slot where="footerFloat" />}
          </div>
          {!frame0212 && <div className="tpo-of-foot flex-shrink-0 empty:hidden"><OrderFlow2Slot where="footer" /></div>}

          {mergedBottom && <div ref={chartColumnRef} aria-hidden data-frame-anchor="chart-bottom" className="flex-shrink-0 h-0" />}
          {/* No separate bottom strip: without a bottomBar node TradingChart keeps the ranges, the clock and
              % / LOG / A on its own time-axis row (as on the phone), so the chart keeps that height too. */}
          {/* A dock node brings its own tabs and folding; a list of tabs uses the built-in dock. */}
          {bottom != null && !isTabs(bottom)
            ? <div data-open-slot="bottom" className="flex-shrink-0 min-h-0 flex flex-col overflow-hidden">{bottom}</div>
            : <BottomDock bottom={bottom} />}
          {!isDesktop && <StatusBar />}
        </div>

        {/* Side panel — desktop column */}
        {isDesktop && (
          rightOpen ? (
            <aside aria-label={t('panel.label')} data-open-slot="right" className={`relative w-[300px] flex-shrink-0 flex flex-col overflow-hidden border-l border-[var(--nx-glass-border)] ${rightIsRender ? '' : 'nx-glass-panel !rounded-none'}`}>
              {!rightIsRender && (
                <button
                  type="button"
                  onClick={hideRight}
                  title={t('panel.hide')}
                  aria-label={t('panel.hide')}
                  className="absolute top-1 right-1 z-10 min-w-[28px] min-h-[28px] flex items-center justify-center rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-bg-hover)]"
                >
                  <PanelRightClose size={14} />
                </button>
              )}
              <div className={`flex-1 min-h-0 ${rightIsRender ? 'flex flex-col' : 'overflow-auto p-1.5'}`}>{rightNode ?? <SlotPlaceholder label={t('panel.empty')} />}</div>
            </aside>
          ) : (
            <button
              type="button"
              onClick={() => setRightOpen(true)}
              title={t('panel.show')}
              aria-label={t('panel.show')}
              className="flex-shrink-0 w-7 flex items-start justify-center pt-2 border-l border-[var(--nx-glass-border)] bg-[var(--nx-glass-bg-strong)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]"
            >
              <PanelRightOpen size={14} />
            </button>
          )
        )}

        {/* Side panel — a `right` function is mounted on the phone too: it draws its own sheet (portal). */}
        {!isDesktop && rightIsRender && rightNode}

        {/* Side panel — phone bottom sheet (plain `right` nodes) */}
        {!isDesktop && !rightIsRender && sheetOpen && (
          // Fixed + above the chart's floating controls (they stack up to ~z 10000); toolbar menus sit at 10500.
          <div className="fixed inset-0 z-[10400] flex flex-col justify-end pointer-events-none">
            <div className="absolute inset-0 bg-black/50 nx-touch-veil" onClick={() => setSheetOpen(false)} />
            <div
              data-open-slot="right-sheet"
              data-nx-touch-menu
              role="dialog"
              aria-label={t('panel.label')}
              className="relative z-50 max-h-[70%] min-h-[40%] flex flex-col rounded-t-xl nx-glass-panel pointer-events-auto overscroll-contain"
            >
              <div className="flex items-center justify-between pl-3 pr-1 border-b border-[var(--nx-border)]">
                <span className="text-xs font-semibold text-[var(--nx-text-secondary)]">{t('panel.label')}</span>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label={t('panel.close')}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-auto p-1.5">{rightNode ?? <SlotPlaceholder label={t('panel.empty')} />}</div>
            </div>
          </div>
        )}
      </div>

      <OpenOrderFlowLayers />
      <IndicatorPanel />
      <GlobalIndicatorSettings />
      <SymbolSearchModal />
    </div>
  )
}
