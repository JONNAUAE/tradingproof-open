// Where the liquidation legend sits. It lives at the bottom-right of the candle area; the bottom-left
// belongs to the «Powered by TradingProof» badge (OpenDashboard: 6 px in on desktop, 58 px on the phone,
// about 171 × 20 px). On a narrow area (phone) the legend would reach that corner, so it rises above it.

/** The corner the attribution badge owns, measured from the candle area's bottom-left, CSS px. */
export const BADGE_ZONE = { width: 240, height: 32 } as const

/** Gap between the legend and the candle-area edges (bottom-2 / right-2). */
export const LEGEND_INSET = 8

/** Extra rise (px) of the bottom-right legend so it does not cover the badge; 0 when the area is wide enough. */
export function legendLiftPx(areaWidth: number, legendWidth: number): number {
  if (!(areaWidth > 0) || !(legendWidth > 0)) return 0
  const legendLeft = areaWidth - LEGEND_INSET - legendWidth
  return legendLeft < BADGE_ZONE.width ? BADGE_ZONE.height : 0
}
