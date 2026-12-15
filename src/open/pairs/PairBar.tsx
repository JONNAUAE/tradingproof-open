'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the pair strip of the market list: BTC/USDT ⇄ BTC/USDC in one
// click for the asset on the chart, and the CoinGecko pools that feed its order flow.
// Availability comes from GET /api/open/asset?id=<pair id> (`pairs`, cached by the
// server 10 min and here for the session). A quote without pools is disabled and says
// why; when the remembered quote has none and the other has, the strip opens the other.
// ═══════════════════════════════════════════════════════════════════
import { useEffect, useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { MarketItem, PairAvailability, PairQuote } from '../contracts'
import { withPairQuote } from '../symbols'
import { BASE_CSS, INK } from '../shell/ui'
import { QUOTES, pairState } from './logic'

const CSS = `${BASE_CSS}
.tpo-pr{display:flex;flex-direction:column;gap:5px}
.tpo-pr-top{display:flex;align-items:center;gap:8px;min-width:0}
.tpo-pr-name{flex:1;min-width:0;font-weight:650;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tpo-pr-seg{display:inline-flex;gap:2px;padding:2px;border-radius:8px;background:color-mix(in srgb,var(--nx-bg-primary) 45%,transparent);border:1px solid var(--nx-glass-border);flex-shrink:0}
.tpo-pr-seg button{height:26px;min-width:54px;padding:0 9px;border-radius:6px;font-size:11.5px;font-weight:650;color:var(--nx-text-secondary)}
.tpo-pr-seg button:hover:not(:disabled){color:var(--nx-text-primary)}
.tpo-pr-seg button[aria-pressed="true"]{color:#fff;background:var(--nx-accent-fill)}
.tpo-pr-seg button:disabled{opacity:.42;cursor:not-allowed;text-decoration:line-through}
.tpo-pr-pools{font-size:11px;line-height:1.45;color:var(--nx-text-muted);overflow-wrap:anywhere}
.tpo-pr-pools b{font-weight:600;color:var(--nx-text-secondary)}
.tpo-pr-note{font-size:11px;line-height:1.45;color:${INK.amber}}
`

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

const cache = new Map<string, PairAvailability>()

/** The token's pools per quote (one request per token per session). */
function usePairPools(id: string, fetcher: Fetcher): PairAvailability | null {
  const key = withPairQuote(id, null)
  const [pairs, setPairs] = useState<PairAvailability | null>(() => cache.get(key) ?? null)
  useEffect(() => {
    const hit = cache.get(key)
    if (hit) { setPairs(hit); return }
    setPairs(null)
    const c = new AbortController()
    fetcher(`/api/open/asset?id=${encodeURIComponent(id)}`, { signal: c.signal, headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { pairs?: PairAvailability } | null) => {
        const p = body?.pairs
        if (!p || !Array.isArray(p.USDT) || !Array.isArray(p.USDC)) return
        cache.set(key, p)
        if (!c.signal.aborted) setPairs(p)
      })
      .catch(() => { /* unknown availability: both buttons stay enabled */ })
    return () => c.abort()
    // `id` changes with the quote; the pools belong to the token (`key`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return pairs
}

export interface PairBarProps {
  item: MarketItem
  /** Opens the same token against another stablecoin. `remember` = the user chose it. */
  onQuote: (quote: PairQuote, remember: boolean) => void
  fetcher: Fetcher
}

export function PairBar({ item, onQuote, fetcher }: PairBarProps) {
  const t = useTranslations('openPairs.pair')
  const pairs = usePairPools(item.id, fetcher)
  const state = pairState(item.id, pairs)
  const noteId = useId()
  const [switched, setSwitched] = useState<{ wanted: PairQuote; shown: PairQuote } | null>(null)

  // The remembered quote has no pool here but the other has: show the one that exists.
  useEffect(() => {
    if (!state?.fallback) return
    setSwitched({ wanted: state.quote, shown: state.fallback })
    onQuote(state.fallback, false)
  }, [state?.fallback, state?.quote, onQuote])
  useEffect(() => { if (switched && state && state.quote !== switched.shown) setSwitched(null) }, [state, switched])

  if (!state) return null
  const base = item.baseTicker ?? item.ticker.replace(/\/(USDT|USDC)$/i, '')
  const feeding = pairs?.[state.quote] ?? []
  const missing = QUOTES.filter((q) => state.available[q] === false)
  const shown = feeding.slice(0, 3)

  return (
    <div className="tpo-pr">
      <style>{CSS}</style>
      <div className="tpo-pr-top">
        <span className="tpo-pr-name tpo-mono font-mono">{base}/{state.quote}</span>
        <div className="tpo-pr-seg" role="group" aria-label={t('groupLabel')}>
          {QUOTES.map((q) => {
            const off = state.available[q] === false
            return (
              <button
                key={q}
                type="button"
                className="tpo-btn tpo-mono font-mono"
                aria-pressed={q === state.quote}
                disabled={off}
                aria-describedby={off ? noteId : undefined}
                title={off ? t('noPools', { pair: `${base}/${q}`, token: base, quote: q }) : t('switchTo', { pair: `${base}/${q}` })}
                onClick={() => { if (q !== state.quote) onQuote(q, true) }}
              >
                {q}
              </button>
            )
          })}
        </div>
      </div>
      {missing.length ? (
        <span id={noteId} className="tpo-pr-note">
          {switched ? `${t('switched', { wanted: `${base}/${switched.wanted}`, shown: `${base}/${switched.shown}` })} ` : ''}
          {missing.map((q) => t('noPools', { pair: `${base}/${q}`, token: base, quote: q })).join(' ')}
        </span>
      ) : null}
      <span className="tpo-pr-pools" title={feeding.map((p) => p.name).join('\n') || undefined}>
        {pairs === null ? t('loading') : feeding.length ? (
          <>
            <b>{t('pools', { count: feeding.length })}:</b> {shown.map((p) => p.name).join(' · ')}
            {feeding.length > shown.length ? ` ${t('morePools', { count: feeding.length - shown.length })}` : ''}
          </>
        ) : t('noPoolsShort', { quote: state.quote })}
      </span>
    </div>
  )
}

export default PairBar
