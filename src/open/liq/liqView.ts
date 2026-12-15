// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — pure helpers of the liquidation heatmap layer (no React, no DOM)
// Asset mapping, the colour ramp, request windows, cell lookup and number formats.
// ═══════════════════════════════════════════════════════════════════

import type { LiqAsset, LiqHeatmapResponse, MarketItem } from '@/open/contracts'

// ─── Which chart assets have a heatmap ──────────────────────────────

const TICKER_TO_ASSET: Readonly<Record<string, LiqAsset>> = {
  BTC: 'BTC', CBBTC: 'BTC', WBTC: 'BTC',
  ETH: 'ETH', WETH: 'ETH',
  SOL: 'SOL', WSOL: 'SOL',
  BNB: 'BNB', WBNB: 'BNB',
  XRP: 'XRP',
}

const COIN_TO_ASSET: Readonly<Record<string, LiqAsset>> = {
  bitcoin: 'BTC', 'wrapped-bitcoin': 'BTC', 'coinbase-wrapped-btc': 'BTC',
  ethereum: 'ETH', weth: 'ETH',
  solana: 'SOL', 'wrapped-solana': 'SOL',
  binancecoin: 'BNB', wbnb: 'BNB',
  ripple: 'XRP',
}

/**
 * The heatmap asset of a chart asset: BTC/cbBTC/WBTC→BTC, ETH/WETH→ETH, SOL/wSOL→SOL,
 * BNB/WBNB→BNB, XRP→XRP. A known CoinGecko coin id wins; an unknown coin id with a lookalike
 * ticker (a token that only borrows the name) gets none.
 */
export function liqAssetForSymbol(item: MarketItem | null): LiqAsset | null {
  if (!item) return null
  if (item.coinId) return COIN_TO_ASSET[item.coinId.toLowerCase()] ?? null
  return TICKER_TO_ASSET[item.ticker.trim().toUpperCase()] ?? null
}

// ─── Colour ramp: one hue (brand violet), monotone lightness ─────────
// Dark theme: dim → bright (hot = lightest). Light theme: pale → deep (hot = darkest).

export type LiqTheme = 'dark' | 'light'

export const LIQ_RAMP: Readonly<Record<LiqTheme, readonly string[]>> = {
  dark: ['#2A2350', '#453A78', '#6A4FC4', '#8B79D4', '#A99AE6', '#DCD4FA'],
  light: ['#D9D1F5', '#B3A5EC', '#8B79D4', '#6A4FC4', '#5A42B0', '#45309E'],
}

/** Cell opacity range: low enough that the candles stay readable under the map. */
export const LIQ_ALPHA: Readonly<Record<LiqTheme, { min: number; max: number }>> = {
  dark: { min: 0.06, max: 0.55 },
  light: { min: 0.08, max: 0.55 },
}

/** Cells under this share of the scale are not painted: the map reads as bands, not as a carpet. */
export const LIQ_MIN_SHARE = 0.08

/** Number of colour steps actually painted (one fillStyle per step). */
export const LIQ_LEVELS = 24

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Colour at position t (0-1) of the ramp, as rgba() with the layer's alpha for t. */
export function rampRgba(t: number, theme: LiqTheme): string {
  const stops = LIQ_RAMP[theme]
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  const f = x - i
  const a = hexRgb(stops[i])
  const b = hexRgb(stops[i + 1])
  const mix = (k: number) => Math.round(a[k] + (b[k] - a[k]) * f)
  const { min, max } = LIQ_ALPHA[theme]
  const alpha = min + (max - min) * Math.max(0, Math.min(1, t))
  return `rgba(${mix(0)},${mix(1)},${mix(2)},${alpha.toFixed(3)})`
}

/** CSS gradient of the ramp, for the legend. */
export function rampCss(theme: LiqTheme): string {
  return `linear-gradient(90deg, ${LIQ_RAMP[theme].join(', ')})`
}

/**
 * The value painted at full colour: the 99th percentile of the non-zero cells, so one
 * extreme cell does not wash the rest out. 0 when the map is empty.
 */
export function scaleMax(cells: number[][]): number {
  const vals: number[] = []
  for (const row of cells) for (const v of row) if (v > 0) vals.push(v)
  if (vals.length === 0) return 0
  vals.sort((a, b) => a - b)
  return vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.99))]
}

/**
 * Colour step (0..LIQ_LEVELS-1) of a value, or -1 when it is not painted (empty, or under
 * LIQ_MIN_SHARE of the scale). Above the floor the steps are linear in US$.
 */
export function levelOf(v: number, max: number): number {
  if (!(v > 0) || !(max > 0)) return -1
  const share = Math.min(1, v / max)
  if (share < LIQ_MIN_SHARE) return -1
  const t = (share - LIQ_MIN_SHARE) / (1 - LIQ_MIN_SHARE)
  return Math.min(LIQ_LEVELS - 1, Math.floor(t * LIQ_LEVELS))
}

// ─── What to ask the server for ─────────────────────────────────────

const MAX_SPAN_MS = 30 * 86_400_000

/**
 * The window to request for a visible range: half a screen of slack on each side, snapped
 * to a coarse grid (32 timeframes) so small pans produce the same URL (CDN hits).
 */
export function requestWindow(visibleFrom: number, visibleTo: number, tf: number): { from: number; to: number } {
  const span = Math.max(tf, visibleTo - visibleFrom)
  const grid = tf * 32
  let from = Math.floor((visibleFrom - span / 2) / grid) * grid
  const to = Math.ceil((visibleTo + span / 2) / grid) * grid
  if (to - from > MAX_SPAN_MS) from = to - Math.floor(MAX_SPAN_MS / grid) * grid
  return { from, to }
}

/** True when the fetched window still covers the visible range. */
export function covers(win: { from: number; to: number } | null, visibleFrom: number, visibleTo: number): boolean {
  return !!win && win.from <= visibleFrom && win.to >= visibleTo
}

export function heatmapUrl(asset: LiqAsset, tf: number, win: { from: number; to: number }): string {
  return `/api/open/liq-heatmap?asset=${asset}&tf=${Math.round(tf)}&from=${Math.round(win.from)}&to=${Math.round(win.to)}`
}

// ─── Cell under the cursor ──────────────────────────────────────────

export function colWidth(data: Pick<LiqHeatmapResponse, 'times'>): number {
  return data.times.length > 1 ? data.times[1] - data.times[0] : 3_600_000
}

/** Estimated US$ at (time, price), with the row's mid price; null outside the grid or for an empty cell. */
export function cellAt(data: LiqHeatmapResponse, time: number, price: number): { usd: number; price: number } | null {
  const { times, prices, bucketUsd, cells } = data
  if (times.length === 0 || prices.length === 0) return null
  const cw = colWidth(data)
  const col = Math.floor((time - times[0]) / cw)
  const row = Math.floor((price - prices[0]) / bucketUsd)
  if (col < 0 || col >= times.length || row < 0 || row >= prices.length) return null
  const usd = cells[col]?.[row] ?? 0
  return usd > 0 ? { usd, price: prices[row] + bucketUsd / 2 } : null
}

// ─── Formats ────────────────────────────────────────────────────────

export function formatUsdCompact(v: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)
}

/** Price with decimals that suit its size (BTC 46,850 · SOL 57.02 · XRP 0.7661). */
export function formatPrice(v: number, locale: string): string {
  const abs = Math.abs(v)
  const digits = abs >= 1000 ? 0 : abs >= 10 ? 2 : abs >= 1 ? 3 : 4
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v)
}
