// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — chart view bridge (shared contract `OpenChartView`, src/open/contracts.ts)
//
// Overlay layers (estimated liquidation heatmap, formula plots) draw on their own canvas in the chart's
// coordinates without touching chart code. The TradingProof chart already publishes a snapshot of every
// painted frame on its frame bus (lib/chartLayers/frameBus); this module turns that snapshot into an
// `OpenChartView`:
//   · width / height       — the candle area (left of the price axis, above the volume pane)
//   · left / top           — where that area sits inside the chart container the dashboard registered
//   · xOfTime / yOfPrice   — the chart's own projections (log / inverted scales included)
//   · visibleFrom / To     — times at the left / right edges of the candle area
// Subscribers are called in the same animation frame as the candles (no lag while panning).
// ═══════════════════════════════════════════════════════════════════
import { getLastChartFrame, onChartFrame } from '@/lib/chartLayers/frameBus'
import { makeScales } from '@/lib/chartLayers/scales'
import type { ChartFrame } from '@/lib/chartLayers/types'
import type { OpenChartView } from './contracts'

/** Selector of the chart's main canvas (data attribute set in TradingChart). */
export const MAIN_CANVAS_SELECTOR = 'canvas[data-tp-main-canvas]'

interface SeriesInfo {
  symbol: string
  timeframeMs: number
}

let container: HTMLElement | null = null
let seriesInfo: () => SeriesInfo = () => ({ symbol: '', timeframeMs: 0 })

/** The dashboard registers the element overlays are positioned in (null on unmount). */
export function setOpenChartContainer(el: HTMLElement | null): void {
  container = el
}

/** The dashboard tells the bridge how to read the current symbol and timeframe (ms). */
export function setOpenChartSeriesReader(fn: () => SeriesInfo): void {
  seriesInfo = fn
}

/** Offset of the main canvas inside the registered container, CSS px. */
function canvasOffset(): { left: number; top: number } {
  if (!container || typeof window === 'undefined') return { left: 0, top: 0 }
  const canvas = container.querySelector<HTMLCanvasElement>(MAIN_CANVAS_SELECTOR)
  if (!canvas) return { left: 0, top: 0 }
  const a = container.getBoundingClientRect()
  const b = canvas.getBoundingClientRect()
  return { left: b.left - a.left, top: b.top - a.top }
}

/** Pure: frame snapshot → view (offset and series passed in). Exported for tests. */
export function viewFromFrame(frame: ChartFrame, offset: { left: number; top: number }, series: SeriesInfo): OpenChartView | null {
  const { candleAreaW, mainH } = frame.layout
  if (!(candleAreaW > 0) || !(mainH > 0) || frame.candles.length < 2) return null
  const s = makeScales(frame)
  return {
    width: candleAreaW,
    height: mainH,
    left: offset.left,
    top: offset.top,
    xOfTime: s.timeToX,
    yOfPrice: s.pToY,
    timeAtX: s.xToTime,
    priceAtY: s.yToP,
    visibleFrom: s.xToTime(0),
    visibleTo: s.xToTime(candleAreaW),
    priceMin: frame.minP,
    priceMax: frame.maxP,
    symbol: series.symbol,
    timeframeMs: series.timeframeMs || frame.tfMs,
  }
}

let lastFrameRef: ChartFrame | null = null
let lastView: OpenChartView | null = null

function viewOf(frame: ChartFrame | null): OpenChartView | null {
  if (!frame) return null
  if (frame === lastFrameRef && lastView) return lastView
  lastFrameRef = frame
  lastView = viewFromFrame(frame, canvasOffset(), seriesInfo())
  return lastView
}

/** The view of the last painted frame (null before the first paint or with fewer than 2 candles). */
export function getOpenChartView(): OpenChartView | null {
  return viewOf(getLastChartFrame())
}

/** Calls `cb` with the view after every painted frame. Returns the unsubscribe function. */
export function subscribeOpenChartView(cb: (view: OpenChartView) => void): () => void {
  return onChartFrame((frame) => {
    const v = viewOf(frame)
    if (v) cb(v)
  })
}
