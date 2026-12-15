// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — price sizing rules shared by the chart and the server (pure).
//
// The footprint row height ("bin") must be ONE number on both sides: the server builds each
// 1-minute candle's levels on it (src/server/cg/footprint.ts) and the chart draws its X-ray rows
// on it (the asset's order flow spec, src/open/registry.ts). The chart also sends its step with
// every order flow request (&bin=), so a price that moved across a 1-2-5 boundary between the
// list and the last trade cannot split the grid.
// ═══════════════════════════════════════════════════════════════════

/** Price decimals: ~5 significant digits, 2…12 (a meme at 0.0000123 needs 10). */
export function priceDecimals(price: number | null | undefined): number {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return 6
  return Math.max(2, Math.min(12, 4 - Math.floor(Math.log10(price))))
}

/** Smallest price step for `decimals`. */
export function priceStep(decimals: number): number {
  return Number((10 ** -decimals).toFixed(decimals))
}

/** Rounds up to a 1 / 2 / 5 × 10^k "nice" number. */
export function niceStep(x: number): number {
  if (!(x > 0) || !Number.isFinite(x)) return 1
  const k = Math.floor(Math.log10(x))
  const base = 10 ** k
  const m = x / base
  const nice = m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10
  return Number((nice * base).toPrecision(12))
}

/** Footprint row height: ~10 bps of the price on a 1-2-5 step, never below the price tick. */
export function footprintBin(price: number | null | undefined): number {
  const tick = priceStep(priceDecimals(price))
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return tick
  return Math.max(tick, niceStep(price * 0.001))
}
