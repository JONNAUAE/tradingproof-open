'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the app: the chart dashboard with every part mounted in its slot.
//
//   header        Header (product, ES/EN, dark/light, GitHub, CoinGecko attribution)
//   right         MarketsPanel (Trending / Top 100 / search); on the phone its own sheet, opened by ☰
//   bottom        BottomDock: Code (MCP) panel, Pro teaser, donations
//   chartOverlay  estimated liquidation heatmap (BTC, ETH, SOL, BNB, XRP), toggled from the toolbar
//   brandBadge    «Powered by TradingProof» (required by the license, see NOTICE)
// FormulaRuntime keeps the formula indicators drawn and imports `?ind=` links.
// ═══════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { useChartStore } from '@/stores/chartStore'
import { useIsDesktop } from '@/hooks/useIsDesktop'
import { OpenDashboard, type OpenRightContext } from './OpenDashboard'
import { Header } from './shell/Header'
import { MarketsPanel } from './shell/MarketsPanel'
import { BottomDock } from './shell/BottomDock'
import { PoweredBy } from './shell/PoweredBy'
import { ChartNotice } from './shell/ChartNotice'
import CodePanel from './code/CodePanel'
import FormulaRuntime from './code/FormulaRuntime'
import { LiqHeatmapLayer } from './liq/LiqHeatmapLayer'
import { LiqHeatmapToggle } from './liq/LiqHeatmapToggle'
import { liqAssetForSymbol } from './liq/liqView'
import { getOpenChartView, subscribeOpenChartView } from './chartBridge'
import { emptyOpenAssetIds, openAssetIds, registeredOpenAsset, subscribeOpenAssets } from './registry'
import type { LiqAsset, MarketItem } from './contracts'

const LIQ_PREF = 'tpopen_liq_on'
/**
 * Desktop dock body: 232px on tall screens, lower on short ones so the whole dock (body + 41px bar) keeps under
 * ~28% of the viewport (1440x900: 204px body, 245px dock = 27%). The open/folded choice is remembered by the dock.
 */
const DESKTOP_DOCK_BODY = 'clamp(140px, calc(28vh - 48px), 232px)'

/** The heatmap layer only needs "something changed": the chart frame bus feeds it. */
const subscribeView = (cb: () => void) => subscribeOpenChartView(() => cb())

/** Heatmap asset of the open chart (re-read when the registry learns more about it). */
function useLiqAsset(): LiqAsset | null {
  const symbol = useChartStore((s) => s.symbol)
  // The ids snapshot changes whenever an asset is (re)registered: enough to re-read the item.
  useSyncExternalStore(subscribeOpenAssets, openAssetIds, emptyOpenAssetIds)
  return liqAssetForSymbol((registeredOpenAsset(symbol) as MarketItem | null) ?? null)
}

/** Heatmap switch, on by default, remembered on this device. */
function useLiqSwitch(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true)
  useEffect(() => {
    try {
      if (localStorage.getItem(LIQ_PREF) === '0') setOn(false)
    } catch { /* storage blocked: default */ }
  }, [])
  const set = useCallback((next: boolean) => {
    setOn(next)
    try { localStorage.setItem(LIQ_PREF, next ? '1' : '0') } catch { /* memory only */ }
  }, [])
  return [on, set]
}

export function OpenApp() {
  const symbol = useChartStore((s) => s.symbol)
  const isDesktop = useIsDesktop()
  const liqAsset = useLiqAsset()
  const [liqOn, setLiqOn] = useLiqSwitch()

  const right = useCallback(
    ({ phone, sheetOpen, setSheetOpen, hide }: OpenRightContext) => (
      <MarketsPanel
        selectedId={symbol}
        mode={phone ? 'sheet' : 'panel'}
        hideTrigger
        sheetOpen={phone ? sheetOpen : false}
        onSheetOpenChange={setSheetOpen}
        onHide={phone ? undefined : hide}
      />
    ),
    [symbol],
  )

  return (
    <>
      <OpenDashboard
        header={<Header />}
        right={right}
        bottom={<BottomDock codePanel={<CodePanel />} defaultOpen={isDesktop} bodyHeight={isDesktop ? DESKTOP_DOCK_BODY : '45vh'} />}
        brandBadge={<PoweredBy />}
        chartOverlay={(
          <>
            {liqOn && liqAsset ? <LiqHeatmapLayer asset={liqAsset} getView={getOpenChartView} subscribe={subscribeView} /> : null}
            <ChartNotice />
          </>
        )}
        // Desktop: always there (disabled with the reason on assets without a heatmap). Phone: only when it applies.
        toolbarExtra={isDesktop || liqAsset ? <LiqHeatmapToggle asset={liqAsset} active={liqOn} onChange={setLiqOn} showLabel={isDesktop} /> : null}
      />
      <FormulaRuntime />
    </>
  )
}

export default OpenApp
