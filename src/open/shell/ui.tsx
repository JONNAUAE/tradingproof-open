'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — small UI helpers shared by the shell components.
// Styling follows the repo convention of a scoped <style> per component
// (class prefix `tpo-`), built only from the --nx-* tokens of globals.css,
// so it works whether or not Tailwind scans src/open/**.
// ═══════════════════════════════════════════════════════════════════
import { useEffect, useState, useSyncExternalStore } from 'react'

export const TRADINGPROOF_URL = 'https://tradingproof.ai/?utm_source=tradingproof-open'
export const TRADINGPROOF_APP_URL = 'https://tradingproof.ai/?utm_source=tradingproof-open&utm_medium=app'
export const COINGECKO_URL = 'https://www.coingecko.com/?utm_source=tradingproof-open&utm_medium=referral'

/** Accent inks readable on glass in both themes (same mix as designTokens.cssVars.*Text). */
export const INK = {
  green: 'color-mix(in srgb, var(--nx-accent-green) var(--nx-ink-mix, 70%), var(--nx-text-primary))',
  red: 'color-mix(in srgb, var(--nx-accent-red) var(--nx-ink-mix, 70%), var(--nx-text-primary))',
  violet: 'color-mix(in srgb, var(--nx-accent-blue) var(--nx-ink-mix, 70%), var(--nx-text-primary))',
  amber: 'color-mix(in srgb, var(--nx-accent-yellow) var(--nx-ink-mix, 70%), var(--nx-text-primary))',
} as const

/**
 * Focus ring + reset shared by every shell control (prepended to each component's CSS).
 * The resets use :where() (zero specificity): BASE_CSS is repeated in every component's
 * <style>, so a plain `.tpo-btn{background:none}` mounted later in the page would beat
 * a component's own `.x-btn--primary{background:…}` by source order.
 */
export const BASE_CSS = `
[class*="tpo-"],[class*="tpo-"]::before,[class*="tpo-"]::after{box-sizing:border-box}
:where(.tpo-btn){appearance:none;border:0;background:none;color:inherit;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.tpo-btn:disabled{cursor:default;opacity:.55}
.tpo-focus:focus-visible,.tpo-btn:focus-visible,.tpo-link:focus-visible{outline:2px solid var(--nx-focus-ring);outline-offset:2px;border-radius:6px}
:where(.tpo-link){color:inherit;text-decoration:none}
.tpo-mono{font-family:'JetBrains Mono','Fira Code','Cascadia Code',ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}
.tpo-sr{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
`

/** True once mounted on the client (guards localStorage / theme reads against hydration mismatches). */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted
}

/** matchMedia as a store; `false` during SSR and the first client render. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {}
      const mq = window.matchMedia(query)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => (typeof window !== 'undefined' && !!window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  )
}

/** Current time, re-read every `intervalMs` (for "updated 20 s ago"). */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}
