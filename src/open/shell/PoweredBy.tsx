'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — "Powered by TradingProof" attribution badge.
// REQUIRED by the license (see NOTICE): it must stay visible, with its link,
// on every page that shows the chart. Mounted by the integrator in the
// `brandBadge` slot, bottom-left of the chart area. The visible text is the
// licensed attribution and is the same in every language; the accessible
// name is translated.
// ═══════════════════════════════════════════════════════════════════
import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { BASE_CSS, TRADINGPROOF_URL } from './ui'

const CSS = `${BASE_CSS}
.tpo-pb{display:inline-flex;align-items:center;gap:5px;height:20px;padding:0 7px 0 3px;border-radius:999px;
  font-size:11px;line-height:1;font-weight:500;letter-spacing:.01em;white-space:nowrap;
  color:var(--nx-text-secondary);background:color-mix(in srgb,var(--nx-bg-primary) 72%,transparent);
  border:1px solid var(--nx-glass-border);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
  transition:color var(--nx-dur-fast) var(--nx-ease-out),border-color var(--nx-dur-fast) var(--nx-ease-out)}
.tpo-pb:hover{color:var(--nx-text-primary);border-color:color-mix(in srgb,var(--nx-accent-blue) 55%,transparent)}
.tpo-pb img{display:block;width:14px;height:14px;border-radius:4px}
.tpo-pb b{font-weight:650;color:var(--nx-text-primary)}
.tpo-pb--floating{position:absolute;left:8px;bottom:8px;z-index:5}
`

export interface PoweredByProps {
  /** Positions the badge at the bottom-left of the nearest positioned ancestor. */
  floating?: boolean
  className?: string
  style?: CSSProperties
}

export function PoweredBy({ floating = false, className, style }: PoweredByProps) {
  const t = useTranslations('openShell.powered')
  return (
    <>
      <style>{CSS}</style>
      <a
        href={TRADINGPROOF_URL}
        target="_blank"
        rel="noopener"
        aria-label={t('label')}
        className={['tpo-pb', 'tpo-link', floating ? 'tpo-pb--floating' : '', className ?? ''].filter(Boolean).join(' ')}
        style={style}
        data-tp-attribution=""
      >
        <img src="/tradingproof-icon.svg" alt="" width={14} height={14} />
        <span aria-hidden>
          Powered by <b>TradingProof</b>
        </span>
      </a>
    </>
  )
}

export default PoweredBy
