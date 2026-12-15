'use client'
// TradingProof Open — the chart-layer aggregator (Open's counterpart of TradingProof's OrderFlowLayers).
// It renders no DOM of its own and lives outside the chart, like the original. Open mounts only what its
// data supports: the order flow 2 layers (footprint inside the candles, detail card, magnifier — only
// while order flow is on) and the cleanup of indicator results for removed indicators. Exchange-only
// layers (liquidations, order book heat), alerts and code indicators are not part of Open.
import { useEffect } from 'react'
import { useChartStore } from '@/stores/chartStore'
import { syncIndicatorResultsWith } from '@/lib/chartLayers/indicatorResults'
import { OrderFlow2Slot } from '@/components/orderflow2/OrderFlow2Slot'

export function OpenOrderFlowLayers() {
  useEffect(
    () => useChartStore.subscribe((s) => s.activeIndicators, syncIndicatorResultsWith, { fireImmediately: true }),
    [],
  )
  return <OrderFlow2Slot where="layers" />
}
