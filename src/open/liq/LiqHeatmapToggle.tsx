'use client'

// Chart-toolbar button that shows/hides the estimated liquidation heatmap.
// Disabled (with the reason in its title) when the asset has no heatmap.

import { useTranslations } from 'next-intl'
import { Flame } from 'lucide-react'
import type { LiqAsset } from '@/open/contracts'

export interface LiqHeatmapToggleProps {
  /** Heatmap asset of the open chart (liqAssetForSymbol), null when it has none. */
  asset: LiqAsset | null
  active: boolean
  onChange: (next: boolean) => void
  /** Show the short text label next to the icon (wide toolbars). */
  showLabel?: boolean
}

export function LiqHeatmapToggle({ asset, active, onChange, showLabel = false }: LiqHeatmapToggleProps) {
  const t = useTranslations('openLiq')
  const disabled = asset === null
  const on = active && !disabled
  const title = disabled ? t('toggleUnavailable') : on ? t('toggleOn') : t('toggle')
  return (
    <button
      type="button"
      data-ui="open.liqHeatmap.toggle"
      onClick={() => !disabled && onChange(!active)}
      disabled={disabled}
      aria-pressed={on}
      aria-label={title}
      title={title}
      className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded p-2 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--nx-focus-ring)] disabled:cursor-not-allowed disabled:opacity-40 ${
        on
          ? 'bg-white/5 text-[var(--nx-accent-blue)]'
          : 'text-[var(--nx-text-secondary)] enabled:hover:bg-white/5 enabled:hover:text-[var(--nx-text-primary)]'
      }`}
    >
      <Flame size={16} aria-hidden />
      {showLabel && <span className="whitespace-nowrap">{t('toggleShort')}</span>}
    </button>
  )
}

export default LiqHeatmapToggle
