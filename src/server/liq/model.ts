// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — estimated liquidation heatmap model (pure, no I/O)
//
// The same idea as the public liquidation maps: nobody publishes where leveraged
// positions really sit, so we estimate it.
//
//   1. Positions open where volume traded: every recent candle opens positions spread
//      across its high-low range, weighted by the candle's USD volume.
//   2. Each opening is split across a leverage mix (LEVERAGE_MIX) and between longs and
//      shorts (longShareFromFunding: positive funding beyond the neutral rate = more longs).
//   3. Liquidation price ≈ entry × (1 − 1/L + mm) for a long, entry × (1 + 1/L − mm) for a
//      short (mm = maintenance margin rate).
//   4. A level is removed once a later candle trades through it (it was liquidated), and
//      positions fade with a half-life (they get closed by hand, too).
//   5. The whole map is scaled so that the levels still alive at the reference time add
//      up to today's perpetual open interest (long side = OI × long share).
//
// Output: a time × price matrix in US$ plus the largest levels on each side.
// ═══════════════════════════════════════════════════════════════════

export interface LiqCandle {
  /** Candle start, ms. */
  t: number
  open: number
  high: number
  low: number
  close: number
  /** USD volume traded during the candle (an estimate is fine: it is only a weight). */
  volumeUsd: number
}

/** Leverage mix of new positions. Weights add up to 1. */
export const LEVERAGE_MIX: ReadonlyArray<{ leverage: number; weight: number }> = [
  { leverage: 5, weight: 0.1 },
  { leverage: 10, weight: 0.3 },
  { leverage: 25, weight: 0.3 },
  { leverage: 50, weight: 0.2 },
  { leverage: 100, weight: 0.1 },
]

/** Where inside a candle's high-low range positions open, and how much at each point. */
const ENTRY_POINTS: ReadonlyArray<{ at: number; weight: number }> = [
  { at: 0.1, weight: 1 / 9 },
  { at: 0.3, weight: 2 / 9 },
  { at: 0.5, weight: 3 / 9 },
  { at: 0.7, weight: 2 / 9 },
  { at: 0.9, weight: 1 / 9 },
]

/** Positions opened up to this long before the window still count. */
export const LOOKBACK_MS = 7 * 86_400_000
/** Positions also get closed by hand: their weight halves every this long. */
export const HALF_LIFE_MS = 2 * 86_400_000
/** Funding rate (% per interval) at which longs and shorts are taken as balanced. */
export const NEUTRAL_FUNDING_PCT = 0.01
/** Long share moves 10 points per 0.01 % of funding above/below neutral, capped at ±15 points. */
const FUNDING_SENSITIVITY = 10
const MAX_SKEW = 0.15
/** Target number of price rows; the bucket is rounded to a "nice" step. */
export const TARGET_ROWS = 240
/** Cells below this share of the largest cell are sent as 0 (keeps the payload small). */
const CELL_FLOOR_RATIO = 1e-4
const TOP_LEVELS = 5

export type Side = 'long' | 'short'

/** Liquidation price of a position: entry × (1 ∓ 1/L ± mm). */
export function liquidationPrice(entry: number, leverage: number, side: Side, maintenanceMargin: number): number {
  const move = 1 / leverage - maintenanceMargin
  return side === 'long' ? entry * (1 - move) : entry * (1 + move)
}

/**
 * Share of open interest held by longs, from the OI-weighted funding rate (% per interval).
 * Neutral funding (0.01 %) = 50/50; the share is kept within 35-65 %. When a venue publishes
 * a long/short account ratio it could replace this, but CoinGecko does not carry one.
 */
export function longShareFromFunding(fundingPct: number | null): number {
  if (fundingPct === null || !Number.isFinite(fundingPct)) return 0.5
  const skew = Math.max(-MAX_SKEW, Math.min(MAX_SKEW, (fundingPct - NEUTRAL_FUNDING_PCT) * FUNDING_SENSITIVITY))
  return 0.5 + skew
}

/** A "nice" price step (1, 2, 2.5 or 5 × 10^k) at least `raw`. */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1
  const exp = Math.floor(Math.log10(raw))
  const base = 10 ** exp
  for (const m of [1, 2, 2.5, 5, 10]) {
    const step = m * base
    if (step >= raw * (1 - 1e-9)) return Number(step.toPrecision(12))
  }
  return 10 * base
}

export interface LiqModelInput {
  /** Ascending by `t`, one fixed spacing (`candleMs`). Should start LOOKBACK_MS before `from`. */
  candles: LiqCandle[]
  candleMs: number
  /** Grid columns: [from, to) in steps of colMs. `from` should be a multiple of colMs. */
  from: number
  to: number
  colMs: number
  /** Current price, US$. */
  priceUsd: number
  /** Reference time for the open-interest scaling (usually "now", clamped into the window). */
  refTime: number
  openInterestUsd: number
  /** 0-1, see longShareFromFunding. */
  longShare: number
  maintenanceMargin: number
  targetRows?: number
}

export interface LiqModelOutput {
  bucketUsd: number
  times: number[]
  prices: number[]
  cells: number[][]
  longLevels: Array<{ price: number; usd: number }>
  shortLevels: Array<{ price: number; usd: number }>
}

/** The price rows: the window's traded range plus room for the low-leverage levels. */
export function priceGrid(candles: LiqCandle[], from: number, to: number, candleMs: number, priceUsd: number, targetRows: number): { bucket: number; prices: number[] } {
  let lo = Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd : Infinity
  let hi = Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd : -Infinity
  for (const c of candles) {
    if (c.t + candleMs <= from || c.t >= to) continue
    if (c.low < lo) lo = c.low
    if (c.high > hi) hi = c.high
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= 0) return { bucket: 1, prices: [] }
  const mid = (lo + hi) / 2
  // 5x levels sit ~19.5 % away from their entry: keep room for them on each side.
  const pad = Math.max((hi - lo) * 0.35, mid * 0.22)
  const top = hi + pad
  const bottom = Math.max(lo - pad, mid * 0.01)
  const bucket = niceStep((top - bottom) / Math.max(1, targetRows))
  const first = Math.floor(bottom / bucket) * bucket
  const rows = Math.max(1, Math.ceil((top - first) / bucket))
  const prices: number[] = []
  for (let j = 0; j < rows; j++) prices.push(Number((first + j * bucket).toPrecision(12)))
  return { bucket, prices }
}

/** First candle at or after index `start` that trades through `level`; its start time, or Infinity. */
function crossTime(candles: LiqCandle[], start: number, level: number, side: Side): number {
  for (let m = start; m < candles.length; m++) {
    const c = candles[m]
    if (side === 'long' ? c.low <= level : c.high >= level) return c.t
  }
  return Infinity
}

function topLevels(values: Float64Array, prices: number[], bucket: number, keep: (price: number) => boolean): Array<{ price: number; usd: number }> {
  const out: Array<{ price: number; usd: number }> = []
  for (let j = 0; j < values.length; j++) {
    const mid = prices[j] + bucket / 2
    if (values[j] > 0 && keep(mid)) out.push({ price: Number(mid.toPrecision(10)), usd: Math.round(values[j]) })
  }
  out.sort((a, b) => b.usd - a.usd)
  return out.slice(0, TOP_LEVELS)
}

export function buildLiqModel(input: LiqModelInput): LiqModelOutput {
  const { candles, candleMs, from, to, colMs, priceUsd, maintenanceMargin } = input
  const nCols = Math.max(0, Math.ceil((to - from) / colMs))
  const times: number[] = []
  for (let i = 0; i < nCols; i++) times.push(from + i * colMs)
  const { bucket, prices } = priceGrid(candles, from, to, candleMs, priceUsd, input.targetRows ?? TARGET_ROWS)
  const nRows = prices.length
  const empty: LiqModelOutput = { bucketUsd: bucket, times, prices, cells: times.map(() => prices.map(() => 0)), longLevels: [], shortLevels: [] }
  if (nCols === 0 || nRows === 0) return empty

  const gridLow = prices[0]
  const longGrid = new Float64Array(nCols * nRows)
  const shortGrid = new Float64Array(nCols * nRows)
  // The column holding the reference time: its alive levels are scaled to today's open interest.
  const refCol = Math.max(0, Math.min(nCols - 1, Math.floor((input.refTime - from) / colMs)))
  const refT = times[refCol]
  let longAliveAtRef = 0
  let shortAliveAtRef = 0

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]
    const openAt = c.t + candleMs
    if (openAt <= from - LOOKBACK_MS || c.t >= to) continue
    if (!(c.volumeUsd > 0) || !(c.high >= c.low) || !(c.low > 0)) continue
    for (const p of ENTRY_POINTS) {
      const entry = c.low + (c.high - c.low) * p.at
      for (const lev of LEVERAGE_MIX) {
        const notional = c.volumeUsd * p.weight * lev.weight
        for (const side of ['long', 'short'] as const) {
          const level = liquidationPrice(entry, lev.leverage, side, maintenanceMargin)
          const killAt = crossTime(candles, i + 1, level, side)
          // Weight at the reference time (counted even when the level falls outside the grid).
          if (openAt <= refT && refT < killAt) {
            const w = notional * 0.5 ** ((refT - openAt) / HALF_LIFE_MS)
            if (side === 'long') longAliveAtRef += w
            else shortAliveAtRef += w
          }
          const row = Math.floor((level - gridLow) / bucket)
          if (row < 0 || row >= nRows) continue
          const grid = side === 'long' ? longGrid : shortGrid
          const firstCol = Math.max(0, Math.ceil((openAt - from) / colMs))
          for (let col = firstCol; col < nCols; col++) {
            const t = times[col]
            if (t >= killAt) break
            grid[col * nRows + row] += notional * 0.5 ** ((t - openAt) / HALF_LIFE_MS)
          }
        }
      }
    }
  }

  const share = Math.max(0, Math.min(1, input.longShare))
  const oi = Math.max(0, input.openInterestUsd)
  const longScale = longAliveAtRef > 0 ? (oi * share) / longAliveAtRef : 0
  const shortScale = shortAliveAtRef > 0 ? (oi * (1 - share)) / shortAliveAtRef : 0

  let max = 0
  const merged = new Float64Array(nCols * nRows)
  for (let k = 0; k < merged.length; k++) {
    const v = longGrid[k] * longScale + shortGrid[k] * shortScale
    merged[k] = v
    if (v > max) max = v
  }
  const floor = max * CELL_FLOOR_RATIO
  const cells: number[][] = []
  for (let col = 0; col < nCols; col++) {
    const row: number[] = new Array(nRows)
    for (let j = 0; j < nRows; j++) {
      const v = merged[col * nRows + j]
      row[j] = v >= floor && v > 0 ? Math.round(v) : 0
    }
    cells.push(row)
  }

  const refLongs = new Float64Array(nRows)
  const refShorts = new Float64Array(nRows)
  for (let j = 0; j < nRows; j++) {
    refLongs[j] = longGrid[refCol * nRows + j] * longScale
    refShorts[j] = shortGrid[refCol * nRows + j] * shortScale
  }
  return {
    bucketUsd: bucket,
    times,
    prices,
    cells,
    longLevels: topLevels(refLongs, prices, bucket, (p) => p < priceUsd),
    shortLevels: topLevels(refShorts, prices, bucket, (p) => p > priceUsd),
  }
}

/** One honest sentence for the UI (English; the layer shows the translated note). */
export function modelSentence(exchanges: string[]): string {
  const venues = exchanges.length > 0 ? exchanges.join(', ') : 'major venues'
  return `Estimate, not real positions: today's USDT-perpetual open interest (${venues}) is spread over the prices where volume traded in the last ${LOOKBACK_MS / 86_400_000} days, at 5x-100x leverage, split long/short by funding; levels the price already crossed are removed.`
}
