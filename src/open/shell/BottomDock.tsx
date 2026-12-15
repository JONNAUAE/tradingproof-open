'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — bottom dock (integrator slot `bottom`).
// Tabs «Code (MCP)» (content through `codePanel`), «Coin» (CoinPanel of the asset on the chart) and
// «Pro»; collapsible. A first visit starts folded (only the ~32 px tab row): the chart gets the height.
// Opened, the body grows to fit its content up to half the viewport and scrolls inside, so nothing is
// cut. The open tab and the folded state are remembered in localStorage (tpopen_dock_tab /
// tpopen_dock_open). The code panel stays mounted while hidden so its editor state survives tab
// switches; Coin and Pro mount on first visit.
// ═══════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDown, ChevronUp, CodeXml, Coins, Sparkles } from 'lucide-react'
import { CoinPanel } from '@/open/coin/CoinPanel'
import { useChartStore } from '@/stores/chartStore'
import { ProTeaser } from './ProTeaser'
import { readPref, writePref } from './prefs'
import { BASE_CSS } from './ui'

export const DOCK_TABS = ['code', 'coin', 'pro'] as const
export type DockTab = (typeof DOCK_TABS)[number]

const CSS = `${BASE_CSS}
.tpo-dk{display:flex;flex-direction:column;min-height:0;width:100%;color:var(--nx-text-primary);font-size:13px;
  background:var(--nx-glass-bg-strong);border-top:1px solid var(--nx-glass-border);
  -webkit-backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%)}
.tpo-dk[data-open="false"]{padding-bottom:env(safe-area-inset-bottom)}
.tpo-dk-bar{display:flex;align-items:center;gap:2px;height:32px;padding:0 4px;flex-shrink:0}
.tpo-dk-tabs{display:flex;align-items:center;gap:2px;flex:1;min-width:0;overflow-x:auto;scrollbar-width:none}
.tpo-dk-tabs::-webkit-scrollbar{display:none}
.tpo-dk-tab{position:relative;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border-radius:6px;font-size:12px;font-weight:600;white-space:nowrap;
  color:var(--nx-text-secondary)}
.tpo-dk-tab:hover{color:var(--nx-text-primary);background:var(--nx-glass-bg)}
.tpo-dk-tab[aria-selected="true"]{color:var(--nx-text-primary)}
.tpo-dk-tab[aria-selected="true"]::after{content:'';position:absolute;left:9px;right:9px;bottom:0;height:2px;border-radius:2px;background:var(--nx-accent-blue)}
.tpo-dk-toggle{display:inline-flex;align-items:center;justify-content:center;width:32px;height:30px;border-radius:6px;color:var(--nx-text-secondary);flex-shrink:0}
.tpo-dk-toggle:hover{color:var(--nx-text-primary);background:var(--nx-glass-bg)}
.tpo-dk-body{max-height:calc(50dvh - 32px);overflow:auto;overscroll-behavior:contain;border-top:1px solid var(--nx-glass-border);
  padding-bottom:env(safe-area-inset-bottom)}
.tpo-dk-body[hidden]{display:none}
.tpo-dk-panel{padding:10px 12px 12px}
.tpo-dk-panel[hidden]{display:none}
.tpo-dk-panel.tpo-dk-flush{padding:0}
.tpo-dk-empty{display:flex;flex-direction:column;gap:6px;max-width:520px;color:var(--nx-text-secondary);font-size:12.5px;line-height:1.5}
.tpo-dk-empty strong{color:var(--nx-text-primary);font-size:13.5px}
`

export interface BottomDockProps {
  /** Content of the «Code (MCP)» tab (filled by the MCP lane). */
  codePanel?: ReactNode
  /**
   * @deprecated The body now fits its content (up to half the viewport) so nothing is cut; kept so
   * existing callers still type-check. Ignored.
   */
  bodyHeight?: string
  /** Initial tab when nothing is stored yet. */
  defaultTab?: DockTab
  /**
   * @deprecated A first visit always starts folded (design rule: the chart gets the height); the stored
   * choice wins afterwards. Ignored.
   */
  defaultOpen?: boolean
}

export function BottomDock({ codePanel, defaultTab = 'code' }: BottomDockProps) {
  const t = useTranslations('openShell.dock')
  const tb = useTranslations('openBar')
  const symbol = useChartStore((s) => s.symbol)
  const [tab, setTab] = useState<DockTab>(defaultTab)
  const [open, setOpen] = useState(false)
  const [visited, setVisited] = useState<ReadonlySet<DockTab>>(() => new Set([defaultTab]))
  const id = useId()

  // Restore after mount (server HTML uses the defaults, so hydration matches).
  useEffect(() => {
    const storedTab = readPref('dock_tab', defaultTab, DOCK_TABS)
    const storedOpen = readPref('dock_open', '0', ['1', '0'] as const) === '1'
    setTab(storedTab)
    setOpen(storedOpen)
    setVisited((v) => new Set([...v, storedTab]))
  }, [defaultTab])

  const choose = useCallback((next: DockTab) => {
    setTab(next)
    setVisited((v) => (v.has(next) ? v : new Set([...v, next])))
    writePref('dock_tab', next)
    setOpen(true)
    writePref('dock_open', '1')
  }, [])

  const toggleOpen = useCallback(() => {
    setOpen((o) => {
      writePref('dock_open', o ? '0' : '1')
      return !o
    })
  }, [])

  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = DOCK_TABS.indexOf(tab)
    let next: DockTab | null = null
    if (e.key === 'ArrowRight') next = DOCK_TABS[(i + 1) % DOCK_TABS.length]
    else if (e.key === 'ArrowLeft') next = DOCK_TABS[(i + DOCK_TABS.length - 1) % DOCK_TABS.length]
    else if (e.key === 'Home') next = DOCK_TABS[0]
    else if (e.key === 'End') next = DOCK_TABS[DOCK_TABS.length - 1]
    if (!next) return
    e.preventDefault()
    choose(next)
    document.getElementById(`${id}-tab-${next}`)?.focus()
  }

  const label: Record<DockTab, ReactNode> = {
    code: (
      <>
        <CodeXml size={14} aria-hidden />
        {t('tabCode')}
      </>
    ),
    coin: (
      <>
        <Coins size={14} aria-hidden />
        {tb('dockCoin')}
      </>
    ),
    pro: (
      <>
        <Sparkles size={14} aria-hidden />
        {t('tabPro')}
      </>
    ),
  }

  return (
    <section className="tpo-dk" aria-label={t('regionLabel')} data-open={open ? 'true' : 'false'}>
      <style>{CSS}</style>
      <div className="tpo-dk-bar">
        <div className="tpo-dk-tabs" role="tablist" aria-label={t('regionLabel')} onKeyDown={onKeys}>
          {DOCK_TABS.map((k) => (
            <button
              key={k}
              id={`${id}-tab-${k}`}
              type="button"
              role="tab"
              className="tpo-dk-tab tpo-btn"
              aria-selected={open && tab === k}
              aria-controls={`${id}-panel-${k}`}
              tabIndex={tab === k ? 0 : -1}
              onClick={() => (open && tab === k ? toggleOpen() : choose(k))}
            >
              {label[k]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="tpo-dk-toggle tpo-btn"
          onClick={toggleOpen}
          aria-expanded={open}
          aria-controls={`${id}-body`}
          aria-label={open ? t('collapse') : t('expand')}
          title={open ? t('collapse') : t('expand')}
        >
          {open ? <ChevronDown size={16} aria-hidden /> : <ChevronUp size={16} aria-hidden />}
        </button>
      </div>
      <div id={`${id}-body`} className="tpo-dk-body" hidden={!open}>
        {DOCK_TABS.map((k) =>
          k === 'code' || visited.has(k) ? (
            <div
              key={k}
              id={`${id}-panel-${k}`}
              role="tabpanel"
              aria-labelledby={`${id}-tab-${k}`}
              className={k === 'coin' ? 'tpo-dk-panel tpo-dk-flush' : 'tpo-dk-panel'}
              hidden={tab !== k}
              tabIndex={0}
            >
              {k === 'code' ? (
                codePanel ?? (
                  <div className="tpo-dk-empty">
                    <strong>{t('codeEmptyTitle')}</strong>
                    <span>{t('codeEmptyBody')}</span>
                  </div>
                )
              ) : k === 'coin' ? (
                <CoinPanel assetId={symbol || null} />
              ) : (
                <ProTeaser />
              )}
            </div>
          ) : null,
        )}
      </div>
    </section>
  )
}

export default BottomDock
