'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the one top bar (integrator slot `header`).
// Icon + product name, `children` in the middle (the dashboard puts the chart toolbar and the
// order flow reading there, so everything above the chart is a single ~44 px row), then the
// CoinGecko attribution (official wordmark per theme), GitHub (NEXT_PUBLIC_REPO_URL, hidden
// when unset), ES/EN (the NEXT_INTL_LOCALE cookie, via useLocaleToggle) and dark/light.
// Under 768 px only the icon stays on the left; the app actions move to the end of the chart
// toolbar's «⋯» menu (HeaderMenuItems, wired by the dashboard), or to a «⋮» menu when the
// header stands alone (start screen).
// ═══════════════════════════════════════════════════════════════════
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { useTheme } from 'next-themes'
import { EllipsisVertical, Github, Globe, Moon, Sun } from 'lucide-react'
import { useLocaleToggle } from '@/hooks/useLocaleToggle'
import { BASE_CSS, COINGECKO_URL, useMediaQuery, useMounted } from './ui'

const CSS = `${BASE_CSS}
.tpo-hd{position:relative;z-index:20;display:flex;align-items:center;gap:0;min-height:44px;padding:0 4px 0 6px;flex-shrink:0;
  padding-left:max(6px,env(safe-area-inset-left));padding-right:max(4px,env(safe-area-inset-right));
  background:var(--nx-glass-bg-strong);border-bottom:1px solid var(--nx-glass-border);
  -webkit-backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);
  color:var(--nx-text-primary);font-size:13px}
.tpo-hd-brand{display:inline-flex;align-items:center;gap:7px;min-width:0;height:36px;padding:0 4px;flex-shrink:0}
.tpo-hd-brand img{width:22px;height:22px;border-radius:6px;display:block}
.tpo-hd-name{font-weight:650;letter-spacing:-.01em;white-space:nowrap}
.tpo-hd-open{display:inline-flex;align-items:center;height:18px;padding:0 6px;margin-left:5px;border-radius:999px;font-size:10.5px;font-weight:700;
  letter-spacing:.04em;text-transform:uppercase;color:var(--nx-accent-blue);background:color-mix(in srgb,var(--nx-accent-blue) 14%,transparent);
  border:1px solid color-mix(in srgb,var(--nx-accent-blue) 35%,transparent)}
.tpo-hd-mid{flex:1;min-width:0;display:flex;align-items:center;align-self:stretch;flex-wrap:nowrap}
.tpo-hd-actions{display:flex;align-items:center;gap:0;flex-shrink:0}
.tpo-hd-ic{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:34px;height:34px;padding:0 7px;border-radius:8px;
  color:var(--nx-text-secondary);transition:color var(--nx-dur-fast) var(--nx-ease-out),background var(--nx-dur-fast) var(--nx-ease-out)}
.tpo-hd-ic:hover{color:var(--nx-text-primary);background:var(--nx-glass-bg)}
.tpo-hd-ic .tpo-hd-code{font-size:11px;font-weight:700;letter-spacing:.03em}
.tpo-hd-cg{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 8px;border-radius:8px;font-size:11px;color:var(--nx-text-secondary);white-space:nowrap}
.tpo-hd-cg:hover{color:var(--nx-text-primary);background:var(--nx-glass-bg)}
.tpo-hd-cg img{display:block;height:17px;width:auto}
.tpo-hd-cg .tpo-hd-cg-mark{height:20px;width:20px}
.tpo-hd-sep{width:1px;align-self:stretch;background:var(--nx-glass-border);margin:0 4px;flex-shrink:0}
@media (max-width:1599px){.tpo-hd-name{display:none}.tpo-hd-ic .tpo-hd-code{display:none}.tpo-hd-cg{padding:0 4px}}
@media (max-width:1439px){.tpo-hd-cg-by{display:none}}
@media (max-width:767px){
  .tpo-hd{min-height:44px;padding-left:max(2px,env(safe-area-inset-left))}
  .tpo-hd-brand{padding:0 2px}
  .tpo-hd-mid{overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
  .tpo-hd-mid::-webkit-scrollbar{display:none}
}
.tpo-hd-menu{position:fixed;z-index:10500;min-width:200px;padding:4px 0;display:flex;flex-direction:column;border-radius:10px;
  background:var(--nx-glass-bg-strong);border:1px solid var(--nx-glass-border);box-shadow:var(--nx-glass-shadow);
  -webkit-backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);color:var(--nx-text-primary)}
.tpo-hd-mi{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 14px;font-size:12.5px;color:var(--nx-text-secondary);text-align:left;width:100%}
.tpo-hd-mi:hover{color:var(--nx-text-primary);background:var(--nx-glass-bg)}
.tpo-hd-mi img{display:block;height:16px;width:auto}
.tpo-hd-veil{position:fixed;inset:0;z-index:10490}
`

export interface HeaderProps {
  /** GitHub repository URL. Defaults to NEXT_PUBLIC_REPO_URL; hidden when empty. */
  repoUrl?: string
  /** Middle content (the dashboard puts the chart toolbar here). */
  children?: ReactNode
}

/** «Data by CoinGecko API» with the official logo of the current theme (the gecko alone when `markOnly`). */
function CoinGeckoLogo({ isLight, markOnly }: { isLight: boolean; markOnly?: boolean }) {
  if (markOnly) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="tpo-hd-cg-mark" src="/brand/coingecko-mark.png" alt="" width={20} height={20} style={{ width: 20, height: 20 }} />
  }
  return (
    // Inline size: the phone menu row renders outside the header's <style> (toolbar portal).
    // eslint-disable-next-line @next/next/no-img-element
    <img src={isLight ? '/brand/coingecko-api-light.png' : '/brand/coingecko-api-dark.png'} alt="CoinGecko API" height={17} style={{ height: 17, width: 'auto', display: 'block' }} />
  )
}

const MENU_ROW = 'flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] text-xs text-left text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 transition-colors'

/**
 * The header's app actions as menu rows (CoinGecko, GitHub, language, theme). On the phone the dashboard
 * puts them at the end of the chart toolbar's «⋯» menu, so the one bar has a single overflow button.
 */
export function HeaderMenuItems({ close, repoUrl = process.env.NEXT_PUBLIC_REPO_URL }: { close: () => void; repoUrl?: string }) {
  const t = useTranslations('openShell.header')
  const { locale, toggle, isPending } = useLocaleToggle()
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useMounted()
  const isLight = mounted && resolvedTheme === 'light'
  const targetLanguage = locale === 'es' ? t('languageEn') : t('languageEs')
  const repo = repoUrl?.trim()
  return (
    <div role="group" className="flex flex-col border-t border-[var(--nx-glass-border)]">
      <a className={MENU_ROW} role="menuitem" href={COINGECKO_URL} target="_blank" rel="noopener" aria-label={t('dataByLabel')} onClick={close}>
        <span>{t('dataBy')}</span>
        <CoinGeckoLogo isLight={isLight} />
      </a>
      {repo ? (
        <a className={MENU_ROW} role="menuitem" href={repo} target="_blank" rel="noopener" aria-label={t('githubLabel')} onClick={close}>
          <Github size={15} className="shrink-0" aria-hidden />
          {t('github')}
        </a>
      ) : null}
      <button type="button" role="menuitem" className={MENU_ROW} disabled={isPending} onClick={() => { toggle(); close() }}>
        <Globe size={15} className="shrink-0" aria-hidden />
        {t('switchLanguage', { language: targetLanguage })}
      </button>
      <button type="button" role="menuitem" className={MENU_ROW} onClick={() => { setTheme(isLight ? 'dark' : 'light'); close() }}>
        {isLight ? <Moon size={15} className="shrink-0" aria-hidden /> : <Sun size={15} className="shrink-0" aria-hidden />}
        {isLight ? t('themeToDark') : t('themeToLight')}
      </button>
    </div>
  )
}

export function Header({ repoUrl = process.env.NEXT_PUBLIC_REPO_URL, children }: HeaderProps) {
  const t = useTranslations('openShell.header')
  const tb = useTranslations('openBar')
  const { locale, toggle, isPending } = useLocaleToggle()
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useMounted()
  const phone = useMediaQuery('(max-width: 767px)')
  const [menuOpen, setMenuOpen] = useState(false)
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null)
  const menuBtn = useRef<HTMLButtonElement | null>(null)

  const targetLanguage = locale === 'es' ? t('languageEn') : t('languageEs')
  // Before mount the theme is unknown on the server: render the dark default (= defaultTheme).
  const isLight = mounted && resolvedTheme === 'light'
  const themeLabel = isLight ? t('themeToDark') : t('themeToLight')
  const repo = repoUrl?.trim()

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])
  useEffect(() => { if (!phone) setMenuOpen(false) }, [phone])

  const openMenu = () => {
    const r = menuBtn.current?.getBoundingClientRect()
    if (r) setAnchor({ top: r.bottom + 4, right: Math.max(4, window.innerWidth - r.right) })
    setMenuOpen((v) => !v)
  }

  return (
    <header className="tpo-hd" role="banner">
      <style>{CSS}</style>
      <a href="/" className="tpo-hd-brand tpo-link" aria-label={t('homeLabel')}>
        <img src="/tradingproof-icon.svg" alt="" width={22} height={22} />
        <span className="tpo-hd-name" aria-hidden>
          <span className="tpo-hd-name-tp">TradingProof</span>
          <span className="tpo-hd-open">Open</span>
        </span>
      </a>
      <span className="tpo-hd-sep" aria-hidden />

      <div className="tpo-hd-mid">{children}</div>

      {phone && children ? null : phone ? (
        <div className="tpo-hd-actions">
          <button
            ref={menuBtn}
            type="button"
            className="tpo-hd-ic tpo-btn"
            onClick={openMenu}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={tb('appMenu')}
            title={tb('appMenu')}
          >
            <EllipsisVertical size={16} aria-hidden />
          </button>
          {menuOpen && anchor && createPortal(
            <>
              <style>{CSS}</style>
              <div className="tpo-hd-veil" onClick={() => setMenuOpen(false)} aria-hidden />
              <div className="tpo-hd-menu" role="menu" aria-label={tb('appMenu')} data-nx-touch-menu style={{ top: anchor.top, right: anchor.right }}>
                <a className="tpo-hd-mi tpo-link" role="menuitem" href={COINGECKO_URL} target="_blank" rel="noopener" aria-label={t('dataByLabel')}>
                  <span>{t('dataBy')}</span>
                  <CoinGeckoLogo isLight={isLight} />
                </a>
                {repo ? (
                  <a className="tpo-hd-mi tpo-link" role="menuitem" href={repo} target="_blank" rel="noopener" aria-label={t('githubLabel')}>
                    <Github size={16} aria-hidden />
                    {t('github')}
                  </a>
                ) : null}
                <button type="button" role="menuitem" className="tpo-hd-mi tpo-btn" disabled={isPending} onClick={() => { toggle(); setMenuOpen(false) }}>
                  <Globe size={16} aria-hidden />
                  {t('switchLanguage', { language: targetLanguage })}
                </button>
                <button type="button" role="menuitem" className="tpo-hd-mi tpo-btn" onClick={() => { setTheme(isLight ? 'dark' : 'light'); setMenuOpen(false) }}>
                  {isLight ? <Moon size={16} aria-hidden /> : <Sun size={16} aria-hidden />}
                  {themeLabel}
                </button>
              </div>
            </>,
            document.body,
          )}
        </div>
      ) : (
        <div className="tpo-hd-actions">
          <span className="tpo-hd-sep" aria-hidden />
          <a className="tpo-hd-cg tpo-link" href={COINGECKO_URL} target="_blank" rel="noopener" aria-label={t('dataByLabel')} title={t('dataByLabel')}>
            <span className="tpo-hd-cg-by">{tb('dataBy')}</span>
            <CoinGeckoLogo isLight={isLight} />
          </a>
          {repo ? (
            <a className="tpo-hd-ic tpo-hd-gh tpo-link" href={repo} target="_blank" rel="noopener" aria-label={t('githubLabel')} title={t('github')}>
              <Github size={16} aria-hidden />
            </a>
          ) : null}
          <button
            type="button"
            className="tpo-hd-ic tpo-btn"
            onClick={toggle}
            disabled={isPending}
            aria-label={t('switchLanguage', { language: targetLanguage })}
            title={t('switchLanguage', { language: targetLanguage })}
          >
            <Globe size={15} aria-hidden />
            <span className="tpo-hd-code" aria-hidden>
              {locale.toUpperCase()}
            </span>
          </button>
          <button
            type="button"
            className="tpo-hd-ic tpo-btn"
            onClick={() => setTheme(isLight ? 'dark' : 'light')}
            aria-label={themeLabel}
            title={themeLabel}
          >
            {isLight ? <Moon size={16} aria-hidden /> : <Sun size={16} aria-hidden />}
          </button>
        </div>
      )}
    </header>
  )
}

export default Header
