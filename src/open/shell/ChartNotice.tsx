'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the notice over a chart that cannot draw (chartNotice.ts decides which one)
// Centered in the chart container, never in the way of the pointer (only its own button takes clicks);
// the data hook keeps retrying behind it. A server error of this app also offers «Retry now».
// ═══════════════════════════════════════════════════════════════════
import { useTranslations } from 'next-intl'
import { Info, RefreshCw, TriangleAlert } from 'lucide-react'
import { useChartStore } from '@/stores/chartStore'
import { historyKey, useMarketDataStatusStore } from '@/stores/marketDataStatusStore'
import { openChartNotice, requestOpenCandlesRetry } from '../chartNotice'

export function ChartNotice() {
  const t = useTranslations('open')
  const symbol = String(useChartStore((s) => s.symbol) ?? '')
  const timeframe = String(useChartStore((s) => s.timeframe) ?? '')
  const candles = useChartStore((s) => s.candles.length)
  const key = historyKey(symbol, timeframe)
  const history = useMarketDataStatusStore((s) => s.history[key] ?? null)
  const reason = useMarketDataStatusStore((s) => s.reasons[key] ?? null)
  const kind = openChartNotice({ candles, history, reason })
  if (!kind) return null
  const serverError = kind === 'serverError'
  return (
    <div role="status" aria-live="polite" data-open-chart-notice={kind} className="absolute inset-0 z-[5] flex items-center justify-center p-4 pointer-events-none">
      <div className="nx-glass-panel rounded-xl px-4 py-3 max-w-sm flex items-start gap-2.5 text-[13px] leading-snug text-[var(--nx-text-primary)]">
        {serverError ? (
          <TriangleAlert size={16} aria-hidden className="mt-0.5 flex-shrink-0 text-[var(--nx-accent-orange,#F59E0B)]" />
        ) : (
          <Info size={16} aria-hidden className="mt-0.5 flex-shrink-0 text-[#8B79D4]" />
        )}
        <div className="flex flex-col items-start gap-2">
          <span>{t(`chartNotice.${kind}`)}</span>
          {serverError && (
            <button
              type="button"
              onClick={requestOpenCandlesRetry}
              className="pointer-events-auto inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold text-white bg-[var(--nx-accent-fill,#8B79D4)] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--nx-focus-ring)]"
            >
              <RefreshCw size={13} aria-hidden />
              {t('chartNotice.retryNow')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default ChartNotice
