'use client'

// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — estimated liquidation heatmap layer
//
// A canvas over the candle area. It only knows the chart through OpenChartView
// (getView + subscribe): no chart code is imported. It repaints only when the view,
// the data or the theme changes, never on an idle animation frame. Data comes from
// GET /api/open/liq-heatmap with a window snapped to a coarse grid (CDN friendly),
// refreshed every 60 s while the tab is visible.
// ═══════════════════════════════════════════════════════════════════

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Info } from 'lucide-react'
import type { LiqAsset, LiqHeatmapResponse, OpenChartView } from '@/open/contracts'
import { LEGEND_INSET, legendLiftPx } from './legendPlacement'
import {
  LIQ_LEVELS,
  LIQ_MIN_SHARE,
  cellAt,
  colWidth,
  covers,
  formatPrice,
  formatUsdCompact,
  heatmapUrl,
  levelOf,
  rampCss,
  rampRgba,
  requestWindow,
  scaleMax,
  type LiqTheme,
} from './liqView'

export { liqAssetForSymbol } from './liqView'

export type LiqFetcher = (url: string, signal: AbortSignal) => Promise<LiqHeatmapResponse>

export interface LiqHeatmapLayerProps {
  asset: LiqAsset
  /** Current chart transform, null while the chart is not ready. */
  getView: () => OpenChartView | null
  /** Called by the chart whenever the view changes; returns the unsubscribe function. */
  subscribe: (cb: () => void) => () => void
  /** Forces a theme; by default it follows the `light` class on <html>. */
  theme?: LiqTheme
  /** Overrides the network call (tests, harness). */
  fetcher?: LiqFetcher
  /** Data refresh period, ms. Default 60 s (the route cache). */
  refreshMs?: number
}

type Status = 'loading' | 'ready' | 'error' | 'out'

class OutOfRange extends Error {}

const defaultFetcher: LiqFetcher = async (url, signal) => {
  const res = await fetch(url, { signal })
  if (res.status === 422) throw new OutOfRange('out_of_range')
  if (!res.ok) throw new Error(`liq-heatmap ${res.status}`)
  return (await res.json()) as LiqHeatmapResponse
}

function useDocumentTheme(forced?: LiqTheme): LiqTheme {
  const [theme, setTheme] = useState<LiqTheme>('dark')
  useEffect(() => {
    if (forced) return
    const el = document.documentElement
    const read = () => setTheme(el.classList.contains('light') ? 'light' : 'dark')
    read()
    const mo = new MutationObserver(read)
    mo.observe(el, { attributes: true, attributeFilter: ['class'] })
    return () => mo.disconnect()
  }, [forced])
  return forced ?? theme
}

function viewKey(v: OpenChartView): string {
  return `${v.width}|${v.height}|${v.left}|${v.top}|${v.visibleFrom}|${v.visibleTo}|${v.priceMin}|${v.priceMax}|${v.timeframeMs}`
}

/** Paints the matrix: one path per colour step, cells snapped to whole pixels. */
function paint(canvas: HTMLCanvasElement, view: OpenChartView, data: LiqHeatmapResponse, max: number, theme: LiqTheme): void {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  const w = Math.max(0, Math.round(view.width))
  const h = Math.max(0, Math.round(view.height))
  const pw = Math.round(w * dpr)
  const ph = Math.round(h * dpr)
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw
    canvas.height = ph
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const { times, prices, bucketUsd, cells } = data
  if (times.length === 0 || prices.length === 0 || !(max > 0)) return

  // Row edges in whole pixels, computed once (linear and log price scales alike). Neighbouring
  // cells share the same rounded edge, so they never overlap (no darker seams).
  const nRows = prices.length
  const yEdge = new Float64Array(nRows + 1)
  for (let j = 0; j <= nRows; j++) yEdge[j] = Math.round(view.yOfPrice(prices[0] + j * bucketUsd))
  const paths: Path2D[] = Array.from({ length: LIQ_LEVELS }, () => new Path2D())
  const used = new Uint8Array(LIQ_LEVELS)
  const cw = colWidth(data)

  for (let i = 0; i < times.length; i++) {
    const xa = Math.round(view.xOfTime(times[i]))
    const xb = Math.round(view.xOfTime(times[i] + cw))
    const x0 = Math.min(xa, xb)
    const x1 = Math.max(xa, xb, x0 + 1) // a column thinner than a pixel still gets one
    if (x1 < 0 || x0 > w) continue
    const col = cells[i]
    if (!col) continue
    for (let j = 0; j < nRows; j++) {
      const lvl = levelOf(col[j], max)
      if (lvl < 0) continue
      const y0 = Math.min(yEdge[j], yEdge[j + 1])
      const y1 = Math.max(yEdge[j], yEdge[j + 1], y0 + 1)
      if (y1 < 0 || y0 > h) continue
      paths[lvl].rect(x0, y0, x1 - x0, y1 - y0)
      used[lvl] = 1
    }
  }
  for (let l = 0; l < LIQ_LEVELS; l++) {
    if (!used[l]) continue
    ctx.fillStyle = rampRgba((l + 0.5) / LIQ_LEVELS, theme)
    ctx.fill(paths[l])
  }
}

interface Hover {
  x: number
  y: number
  usd: number
  price: number
  side: 'long' | 'short'
}

export function LiqHeatmapLayer({ asset, getView, subscribe, theme: forcedTheme, fetcher = defaultFetcher, refreshMs = 60_000 }: LiqHeatmapLayerProps) {
  const t = useTranslations('openLiq')
  const locale = useLocale()
  const theme = useDocumentTheme(forcedTheme)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const legendRef = useRef<HTMLDivElement | null>(null)
  const [data, setData] = useState<LiqHeatmapResponse | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [hover, setHover] = useState<Hover | null>(null)
  const [noteOpen, setNoteOpen] = useState(false)

  // Mutable state read inside the frame callback (no re-render per view change).
  const live = useRef({ data: null as LiqHeatmapResponse | null, max: 0, theme, lastKey: '', raf: 0, win: null as { from: number; to: number; tf: number; asset: LiqAsset } | null })
  const fetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const max = useMemo(() => (data ? scaleMax(data.cells) : 0), [data])

  const load = useCallback(
    (view: OpenChartView, force: boolean) => {
      const tf = view.timeframeMs
      const cur = live.current.win
      if (!force && cur && cur.asset === asset && cur.tf === tf && covers(cur, view.visibleFrom, view.visibleTo)) return
      const win = requestWindow(view.visibleFrom, view.visibleTo, tf)
      live.current.win = { ...win, tf, asset }
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      fetcher(heatmapUrl(asset, tf, win), ctrl.signal)
        .then((d) => {
          if (ctrl.signal.aborted) return
          setData(d)
          setStatus('ready')
        })
        .catch((e: unknown) => {
          if (ctrl.signal.aborted) return
          // The window stays marked as asked: panning inside it does not retry; the refresh timer does.
          setStatus(e instanceof OutOfRange ? 'out' : 'error')
        })
    },
    [asset, fetcher],
  )

  /** One frame: place the layer, repaint if the view changed, ask for data when the window moved out. */
  const frame = useCallback(
    (forcePaint: boolean) => {
      live.current.raf = 0
      const view = getView()
      const root = rootRef.current
      const canvas = canvasRef.current
      if (!root || !canvas) return
      if (!view || view.width <= 0 || view.height <= 0) {
        root.style.display = 'none'
        return
      }
      root.style.display = ''
      const key = viewKey(view)
      if (key !== live.current.lastKey) {
        root.style.left = `${view.left}px`
        root.style.top = `${view.top}px`
        root.style.width = `${view.width}px`
        root.style.height = `${view.height}px`
        canvas.style.width = `${view.width}px`
        canvas.style.height = `${view.height}px`
      }
      if (forcePaint || key !== live.current.lastKey) {
        live.current.lastKey = key
        // Narrow area (phone): the legend rises above the attribution badge's corner.
        const legend = legendRef.current
        if (legend) legend.style.bottom = `${LEGEND_INSET + legendLiftPx(view.width, legend.offsetWidth)}px`
        const d = live.current.data
        if (d) paint(canvas, view, d, live.current.max, live.current.theme)
        else canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
      }
      const cur = live.current.win
      const needs = !cur || cur.asset !== asset || cur.tf !== view.timeframeMs || !covers(cur, view.visibleFrom, view.visibleTo)
      if (needs) {
        if (fetchTimer.current) clearTimeout(fetchTimer.current)
        fetchTimer.current = setTimeout(() => {
          const v = getView()
          if (v) load(v, false)
        }, cur ? 250 : 0)
      }
    },
    [asset, getView, load],
  )

  const schedule = useCallback(
    (forcePaint = false) => {
      if (forcePaint) {
        if (live.current.raf) cancelAnimationFrame(live.current.raf)
        live.current.raf = requestAnimationFrame(() => frame(true))
        return
      }
      if (live.current.raf) return
      live.current.raf = requestAnimationFrame(() => frame(false))
    },
    [frame],
  )

  // New asset: forget the old map.
  useEffect(() => {
    setData(null)
    setStatus('loading')
    setHover(null)
    live.current.win = null
  }, [asset])

  // Data / theme changes repaint once.
  useEffect(() => {
    live.current.data = data
    live.current.max = max
    live.current.theme = theme
    schedule(true)
  }, [data, max, theme, schedule])

  // Follow the chart.
  useEffect(() => {
    const unsub = subscribe(() => schedule(false))
    schedule(true)
    return () => {
      unsub()
      if (live.current.raf) cancelAnimationFrame(live.current.raf)
      live.current.raf = 0
      if (fetchTimer.current) clearTimeout(fetchTimer.current)
      abortRef.current?.abort()
    }
  }, [subscribe, schedule])

  // Refresh while visible.
  useEffect(() => {
    if (!(refreshMs > 0)) return
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      const v = getView()
      if (v) load(v, true)
    }, refreshMs)
    return () => clearInterval(id)
  }, [getView, load, refreshMs])

  // Tooltip: the overlay never takes pointer events, so listen on the chart container.
  useEffect(() => {
    const root = rootRef.current
    const host = root?.parentElement
    if (!root || !host) return
    let pending: PointerEvent | null = null
    let raf = 0
    const run = () => {
      raf = 0
      const e = pending
      pending = null
      const d = live.current.data
      const view = getView()
      if (!e || !d || !view) { setHover(null); return }
      const r = root.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      if (x < 0 || y < 0 || x > r.width || y > r.height) { setHover(null); return }
      const c = cellAt(d, view.timeAtX(x), view.priceAtY(y))
      setHover(c ? { x, y, usd: c.usd, price: c.price, side: c.price < d.priceUsd ? 'long' : 'short' } : null)
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return // a finger on the chart pans it; no tooltip then
      pending = e
      if (!raf) raf = requestAnimationFrame(run)
    }
    const onLeave = () => { pending = null; setHover(null) }
    host.addEventListener('pointermove', onMove, { passive: true })
    host.addEventListener('pointerleave', onLeave)
    return () => {
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerleave', onLeave)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [getView])

  const venues = data?.exchanges.join(', ') ?? ''
  const legendMsg = status === 'loading' && !data ? t('loading') : status === 'error' && !data ? t('unavailable') : status === 'out' ? t('outOfRange') : null

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute"
      style={{ left: 0, top: 0, width: 0, height: 0, zIndex: 2 }}
      data-liq-heatmap={asset}
    >
      <canvas
        ref={canvasRef}
        className={`absolute left-0 top-0 transition-opacity duration-200 motion-reduce:transition-none ${data && status !== 'out' ? 'opacity-100' : 'opacity-0'}`}
        aria-hidden
      />

      {hover && (
        <div
          role="tooltip"
          className="nx-glass-panel pointer-events-none absolute rounded-md px-2 py-1 text-[11px] leading-tight shadow-lg"
          style={{
            left: Math.max(4, Math.min(hover.x + 12, (rootRef.current?.clientWidth ?? 0) - 168)),
            top: Math.max(4, hover.y - 44),
            color: 'var(--nx-text-primary)',
            animation: 'none',
          }}
        >
          <div style={{ color: 'var(--nx-text-secondary)' }}>{hover.side === 'long' ? t('tooltipLongs') : t('tooltipShorts')}</div>
          <div className="font-mono">
            ≈ {formatUsdCompact(hover.usd, locale)}{' '}
            <span style={{ color: 'var(--nx-text-secondary)' }}>{t('tooltipAt', { price: formatPrice(hover.price, locale) })}</span>
          </div>
        </div>
      )}

      <div
        ref={legendRef}
        className="nx-glass-panel pointer-events-auto absolute bottom-2 right-2 flex max-w-[calc(100%-16px)] flex-col gap-1 rounded-lg px-2 py-1.5 text-[10px] leading-none"
        style={{ color: 'var(--nx-text-secondary)', animation: 'none' }}
        data-liq-legend
      >
        <div className="flex items-center justify-between gap-2">
          <span className="whitespace-nowrap" style={{ color: 'var(--nx-text-primary)' }}>{t('legendTitle')}</span>
          <button
            type="button"
            onClick={() => setNoteOpen((o) => !o)}
            aria-expanded={noteOpen}
            aria-label={t('legendInfo')}
            title={t('legendInfo')}
            className="-m-1 rounded p-1 hover:text-[var(--nx-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--nx-focus-ring)]"
          >
            <Info size={12} aria-hidden />
          </button>
        </div>
        {legendMsg ? (
          <span className="whitespace-nowrap">{legendMsg}</span>
        ) : (
          <span className="flex items-center gap-1.5">
            <span className="font-mono">{formatUsdCompact(max * LIQ_MIN_SHARE, locale)}</span>
            <span className="inline-block h-1.5 w-14 rounded-full" style={{ background: rampCss(theme) }} aria-hidden />
            <span className="font-mono">{formatUsdCompact(max, locale)}</span>
          </span>
        )}
        {noteOpen && (
          <div className="max-w-[260px] whitespace-normal pt-1 text-[10px] leading-snug">
            <p>{t('modelNote')}</p>
            {venues && <p className="mt-1">{t('sources', { venues })}</p>}
          </div>
        )}
      </div>
    </div>
  )
}

export default LiqHeatmapLayer
