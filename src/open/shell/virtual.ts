// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — fixed-height list windowing (pure, unit-tested).
// The market list renders only the rows in view (+ overscan), so 100 rows
// with logos stay smooth on a phone while it refreshes every 60 s.
// ═══════════════════════════════════════════════════════════════════

export interface WindowInput {
  scrollTop: number
  viewportHeight: number
  rowHeight: number
  count: number
  overscan?: number
}

export interface WindowRange {
  /** First rendered row (inclusive). */
  start: number
  /** Last rendered row (exclusive). */
  end: number
  /** Translate of the first rendered row, px. */
  offsetTop: number
  /** Height of the whole list, px (the scroll spacer). */
  totalHeight: number
}

export function visibleRange({ scrollTop, viewportHeight, rowHeight, count, overscan = 6 }: WindowInput): WindowRange {
  const n = Math.max(0, Math.floor(count))
  const h = rowHeight > 0 ? rowHeight : 1
  const totalHeight = n * h
  if (n === 0) return { start: 0, end: 0, offsetTop: 0, totalHeight: 0 }
  // Before the first measure the viewport is 0: render a first screen anyway.
  const view = viewportHeight > 0 ? viewportHeight : h * 12
  const top = Math.min(Math.max(0, scrollTop), Math.max(0, totalHeight - view))
  const first = Math.floor(top / h)
  const last = Math.ceil((top + view) / h)
  const start = Math.max(0, first - overscan)
  const end = Math.min(n, last + overscan)
  return { start, end, offsetTop: start * h, totalHeight }
}
