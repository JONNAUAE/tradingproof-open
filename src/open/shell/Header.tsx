'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — thin top bar (integrator slot `header`).
// Icon + product name, ES/EN (the same NEXT_INTL_LOCALE cookie the server
// reads, via useLocaleToggle), dark/light (next-themes), GitHub link
// (NEXT_PUBLIC_REPO_URL, hidden when unset) and the CoinGecko data
// attribution. `children` renders in the middle (e.g. the current asset).
// ═══════════════════════════════════════════════════════════════════
import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { useTheme } from 'next-themes'
import { Github, Globe, Moon, Sun } from 'lucide-react'
import { useLocaleToggle } from '@/hooks/useLocaleToggle'
import { BASE_CSS, COINGECKO_URL, useMounted } from './ui'

const CSS = `${BASE_CSS}
.tpo-hd{position:relative;z-index:20;display:flex;align-items:center;gap:8px;height:44px;padding:0 8px 0 10px;
  padding-left:max(10px,env(safe-area-inset-left));padding-right:max(8px,env(safe-area-inset-right));
  background:var(--nx-glass-bg-strong);border-bottom:1px solid var(--nx-glass-border);
  -webkit-backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);backdrop-filter:blur(var(--nx-glass-blur)) saturate(140%);
  color:var(--nx-text-primary);font-size:13px}
.tpo-hd-brand{display:inline-flex;align-items:center;gap:8px;min-width:0;height:36px;padding:0 4px;flex-shrink:0}
.tpo-hd-brand img{width:22px;height:22px;border-radius:6px;display:block}
.tpo-hd-name{font-weight:650;letter-spacing:-.01em;white-space:nowrap}
.tpo-hd-open{display:inline-flex;align-items:center;height:18px;padding:0 6px;margin-left:5px;border-radius:999px;font-size:10.5px;font-weight:700;
  letter-spacing:.04em;text-transform:uppercase;color:var(--nx-accent-blue);background:color-mix(in srgb,var(--nx-accent-blue) 14%,transparent);
  border:1px solid color-mix(in srgb,var(--nx-accent-blue) 35%,transparent)}
.tpo-hd-mid{flex:1;min-width:0;display:flex;align-items:center;overflow:hidden;white-space:nowrap}
.tpo-hd-actions{display:flex;align-items:center;gap:2px;flex-shrink:0}
.tpo-hd-ic{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:36px;height:36px;padding:0 8px;border-radius:8px;
  color:var(--nx-text-secondary);transition:color var(--nx-dur-fast) var(--nx-ease-out),background var(--nx-dur-fast) var(--nx-ease-out)}
.tpo-hd-ic:hover{color:var(--nx-text-primary);background:var(--nx-glass-bg)}
.tpo-hd-ic .tpo-hd-code{font-size:11px;font-weight:700;letter-spacing:.03em}
.tpo-hd-cg{display:inline-flex;align-items:center;gap:4px;height:36px;padding:0 8px;border-radius:8px;font-size:11.5px;color:var(--nx-text-secondary);white-space:nowrap}
.tpo-hd-cg:hover{color:var(--nx-text-primary);background:var(--nx-glass-bg)}
.tpo-hd-cg b{font-weight:650;color:var(--nx-text-primary)}
.tpo-hd-sep{width:1px;height:18px;background:var(--nx-glass-border);margin:0 4px}
@media (max-width:519px){
  .tpo-hd-cg-by,.tpo-hd-sep{display:none}
  .tpo-hd-name-tp{display:none}
  .tpo-hd-open{margin-left:0}
}
@media (max-width:359px){.tpo-hd-gh{display:none}}
`

export interface HeaderProps {
  /** GitHub repository URL. Defaults to NEXT_PUBLIC_REPO_URL; hidden when empty. */
  repoUrl?: string
  /** Middle content (current asset, status…). */
  children?: ReactNode
}

export function Header({ repoUrl = process.env.NEXT_PUBLIC_REPO_URL, children }: HeaderProps) {
  const t = useTranslations('openShell.header')
  const { locale, toggle, isPending } = useLocaleToggle()
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useMounted()

  const targetLanguage = locale === 'es' ? t('languageEn') : t('languageEs')
  // Before mount the theme is unknown on the server: render the dark default (= defaultTheme).
  const isLight = mounted && resolvedTheme === 'light'
  const themeLabel = isLight ? t('themeToDark') : t('themeToLight')
  const repo = repoUrl?.trim()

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

      <div className="tpo-hd-mid">{children}</div>

      <div className="tpo-hd-actions">
        <a className="tpo-hd-cg tpo-link" href={COINGECKO_URL} target="_blank" rel="noopener" aria-label={t('dataByLabel')}>
          <span className="tpo-hd-cg-by">{t('dataBy')}</span>
          <b>CoinGecko</b>
        </a>
        <span className="tpo-hd-sep" aria-hidden />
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
    </header>
  )
}

export default Header
