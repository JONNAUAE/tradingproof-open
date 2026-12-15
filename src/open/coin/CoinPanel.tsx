'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — «Coin» tab of the bottom dock: CoinGecko fundamentals and news
// of the asset on the chart.
//   assetId → coinId: CG_ ids carry it; any other id asks /api/open/asset (MarketItem.coinId).
//   coinId  → /api/open/coin { fundamentals, news }.
//   No coinId (on-chain-only token) → what its pools report (from the asset item) + empty news.
// Two columns (fundamentals | news) when the panel is ≥ 720 px wide, one below that.
// Results are kept 2 min per asset in memory so switching tabs does not refetch.
// ═══════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertTriangle, ExternalLink, Newspaper, RotateCw } from 'lucide-react'
import type { MarketItem } from '@/open/contracts'
import { decodeOpenSymbol } from '@/open/symbols'
import { changeDirection, formatChangePct, formatCompactUsd, formatPrice, type ShellLocale } from '@/open/shell/format'
import { BASE_CSS, INK, useNow } from '@/open/shell/ui'
import type { CoinFundamentals, CoinNewsItem, CoinResponse } from '@/server/cg/coin'
import { circulatingShare, coinIdForAsset, errorCause, formatCompactAmount, relativeAgo, retryAfterSeconds, shortDate, type CoinErrorCause } from './view'

export interface CoinPanelProps {
  /** Asset id on the chart (OC_…, CG_… or a pair id); null while nothing is loaded. */
  assetId: string | null
}

type Loaded =
  | { phase: 'ready'; asset: MarketItem | null; coin: CoinResponse }
  | { phase: 'onchain'; asset: MarketItem }

type State =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'error'; cause: CoinErrorCause; retryAt: number | null }
  | Loaded

const CLIENT_TTL_MS = 2 * 60_000
const memo = new Map<string, { at: number; value: Loaded }>()

type Got<T> = { ok: true; body: T } | { ok: false; status: number | null; code: string | null; retryAfterS: number | null }

async function getJson<T>(url: string, signal: AbortSignal): Promise<Got<T>> {
  let res: Response
  try {
    res = await fetch(url, { signal, headers: { accept: 'application/json' } })
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') throw e
    return { ok: false, status: null, code: null, retryAfterS: null }
  }
  let body: unknown = null
  try { body = await res.json() } catch { /* non-JSON error page */ }
  if (res.ok && body) return { ok: true, body: body as T }
  const b = (body ?? {}) as { error?: unknown; retryAfterMs?: unknown }
  return { ok: false, status: res.status, code: typeof b.error === 'string' ? b.error : null, retryAfterS: retryAfterSeconds(res.headers.get('retry-after'), b.retryAfterMs) }
}

async function load(assetId: string, signal: AbortSignal): Promise<Loaded | Extract<State, { phase: 'error' }>> {
  const fail = (g: Extract<Got<unknown>, { ok: false }>) => ({
    phase: 'error' as const,
    cause: errorCause(g.status, g.code),
    retryAt: g.retryAfterS ? Date.now() + g.retryAfterS * 1000 : null,
  })
  const sym = decodeOpenSymbol(assetId)
  let asset: MarketItem | null = null
  let coinId: string | null = sym?.kind === 'coin' ? sym.coinId : null
  if (!coinId) {
    const a = await getJson<MarketItem>(`/api/open/asset?id=${encodeURIComponent(assetId)}`, signal)
    if (!a.ok) return fail(a)
    asset = a.body
    coinId = coinIdForAsset(asset.network, asset.address, asset.coinId)
    if (!coinId) return { phase: 'onchain', asset }
  }
  const c = await getJson<CoinResponse>(`/api/open/coin?coinId=${encodeURIComponent(coinId)}`, signal)
  if (!c.ok) {
    // A token CoinGecko lists on-chain but not as a coin: still show what its pools report.
    if (asset && c.status === 404) return { phase: 'onchain', asset }
    return fail(c)
  }
  return { phase: 'ready', asset, coin: c.body }
}

const CSS = `${BASE_CSS}
.tpo-cn{container-type:inline-size;width:100%;min-height:100%;display:flex;flex-direction:column;color:var(--nx-text-primary);font-size:13px;line-height:1.4}
/* flex:1 — when the host gives the panel a height, the columns (and their 1 px divider) reach the bottom. */
.tpo-cn-grid{flex:1;display:grid;grid-template-columns:minmax(0,1fr)}
.tpo-cn-col{min-width:0;display:flex;flex-direction:column}
.tpo-cn-col+.tpo-cn-col{border-top:1px solid var(--nx-glass-border)}
.tpo-cn-nwrap{display:flex;flex-direction:column;min-width:0}
@container (min-width:720px){
  .tpo-cn-grid{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}
  .tpo-cn-col+.tpo-cn-col{border-top:0;border-left:1px solid var(--nx-glass-border)}
  /* The fundamentals set the row height; the news list scrolls inside it (no dead space under either column). */
  .tpo-cn-col--news{position:relative}
  .tpo-cn-nwrap{position:absolute;inset:0}
  .tpo-cn-nlist{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
}
.tpo-cn-hd{display:flex;align-items:center;gap:8px;min-height:40px;padding:6px 10px;border-bottom:1px solid var(--nx-glass-border);flex-wrap:wrap}
.tpo-cn-logo{width:22px;height:22px;border-radius:50%;flex-shrink:0;background:var(--nx-glass-bg)}
.tpo-cn-name{font-weight:700;font-size:14px;min-width:0;overflow-wrap:anywhere}
.tpo-cn-sym{color:var(--nx-text-secondary);font-size:12px}
.tpo-cn-chip{display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:999px;font-size:11px;font-weight:600;
  background:var(--nx-glass-bg);border:1px solid var(--nx-glass-border);color:var(--nx-text-secondary);white-space:nowrap}
.tpo-cn-px{margin-left:auto;display:flex;align-items:baseline;gap:8px;white-space:nowrap}
.tpo-cn-px b{font-size:15px;font-weight:700}
.tpo-cn-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.tpo-cn-cell{display:flex;flex-direction:column;gap:1px;padding:7px 10px;min-width:0;border-bottom:1px solid var(--nx-glass-border)}
.tpo-cn-cell:nth-child(odd){border-right:1px solid var(--nx-glass-border)}
@container (min-width:1080px){
  .tpo-cn-stats{grid-template-columns:repeat(4,minmax(0,1fr))}
  .tpo-cn-cell:nth-child(odd){border-right:0}
  .tpo-cn-cell:not(:nth-child(4n)){border-right:1px solid var(--nx-glass-border)}
}
.tpo-cn-lbl{font-size:11px;color:var(--nx-text-secondary);overflow-wrap:anywhere}
.tpo-cn-val{font-size:13.5px;font-weight:600}
.tpo-cn-sub{font-size:11px;color:var(--nx-text-secondary)}
.tpo-cn-cats{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:7px 10px}
.tpo-cn-cats .tpo-cn-chip{font-weight:500}
.tpo-cn-attr{margin-left:auto;font-size:11px;color:var(--nx-text-muted)}
.tpo-cn-nhd{display:flex;align-items:center;gap:6px;min-height:40px;padding:6px 10px;border-bottom:1px solid var(--nx-glass-border);
  font-weight:700;font-size:12.5px;color:var(--nx-text-secondary);text-transform:uppercase;letter-spacing:.04em}
.tpo-cn-news{list-style:none;margin:0;padding:0}
.tpo-cn-news li+li{border-top:1px solid var(--nx-glass-border)}
.tpo-cn-item{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;transition:background var(--nx-dur-fast) var(--nx-ease-out)}
.tpo-cn-item:hover{background:var(--nx-glass-bg)}
.tpo-cn-item:hover .tpo-cn-ttl{color:${INK.violet}}
.tpo-cn-ttl{font-size:13px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}
.tpo-cn-meta{margin-top:2px;font-size:11.5px;color:var(--nx-text-secondary)}
.tpo-cn-ext{flex-shrink:0;margin-top:2px;color:var(--nx-text-muted)}
.tpo-cn-note{padding:10px;color:var(--nx-text-secondary);font-size:12.5px;line-height:1.5}
.tpo-cn-note strong{display:block;color:var(--nx-text-primary);font-size:13px;margin-bottom:2px}
.tpo-cn-err{display:flex;gap:10px;align-items:flex-start;padding:12px 10px}
.tpo-cn-err svg{flex-shrink:0;color:${INK.amber};margin-top:1px}
.tpo-cn-retry{display:inline-flex;align-items:center;gap:6px;margin-top:8px;height:30px;padding:0 12px;border-radius:8px;
  background:var(--nx-accent-fill);color:#fff;font-size:12.5px;font-weight:600}
.tpo-cn-retry:not(:disabled):hover{background:var(--nx-accent-fill-hover)}
.tpo-cn-sk{display:block;height:12px;border-radius:4px;background:var(--nx-glass-bg-strong);animation:tpoCnPulse 1.2s ease-in-out infinite}
@keyframes tpoCnPulse{0%,100%{opacity:.45}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.tpo-cn-sk{animation:none}.tpo-cn-item{transition:none}}
`

export function CoinPanel({ assetId }: CoinPanelProps) {
  const t = useTranslations('openCoin')
  const locale: ShellLocale = useLocale() === 'es' ? 'es' : 'en'
  const [state, setState] = useState<State>({ phase: assetId ? 'loading' : 'idle' })
  const [attempt, setAttempt] = useState(0)
  const now = useNow(state.phase === 'error' && state.retryAt ? 1_000 : 60_000)

  useEffect(() => {
    if (!assetId) { setState({ phase: 'idle' }); return }
    const hit = memo.get(assetId)
    if (hit && Date.now() - hit.at < CLIENT_TTL_MS) { setState(hit.value); return }
    const ctrl = new AbortController()
    setState({ phase: 'loading' })
    load(assetId, ctrl.signal).then(
      (s) => {
        if (s.phase !== 'error') memo.set(assetId, { at: Date.now(), value: s })
        setState(s)
      },
      (e: unknown) => {
        if ((e as { name?: string })?.name !== 'AbortError') setState({ phase: 'error', cause: 'network', retryAt: null })
      },
    )
    return () => ctrl.abort()
  }, [assetId, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  let body
  if (state.phase === 'idle') body = <p className="tpo-cn-note">{t('empty.noAsset')}</p>
  else if (state.phase === 'loading') body = <Skeleton label={t('loading')} />
  else if (state.phase === 'error') {
    // `now` ticks every second while a wait is pending; Date.now() keeps the first frame exact.
    const wait = state.retryAt ? Math.max(0, Math.ceil((state.retryAt - Math.max(now, Date.now())) / 1000)) : 0
    body = (
      <div className="tpo-cn-err" role="alert">
        <AlertTriangle size={18} aria-hidden />
        <div>
          <strong>{t('errors.title')}</strong>
          <div className="tpo-cn-sub" style={{ fontSize: 12.5 }}>{t(`errors.${state.cause}`)}</div>
          {state.cause !== 'unsupported' && state.cause !== 'not_found' ? (
            <button type="button" className="tpo-btn tpo-cn-retry" onClick={retry} disabled={wait > 0}>
              <RotateCw size={14} aria-hidden />
              {wait > 0 ? <span>{t('retryIn', { seconds: wait })}</span> : t('retry')}
            </button>
          ) : null}
        </div>
      </div>
    )
  } else if (state.phase === 'onchain') {
    body = (
      <div className="tpo-cn-grid">
        <section className="tpo-cn-col" aria-label={t('fundamentals')}>
          <AssetHeader asset={state.asset} locale={locale} />
          <p className="tpo-cn-note"><strong>{t('empty.onchainTitle')}</strong>{t('empty.onchainBody')}</p>
          <div className="tpo-cn-stats">
            <Stat label={t('marketCap')} value={formatCompactUsd(state.asset.marketCapUsd, locale)} />
            <Stat label={t('volume24h')} value={formatCompactUsd(state.asset.volume24hUsd, locale)} />
            <Stat label={t('liquidity')} value={formatCompactUsd(state.asset.liquidityUsd, locale)} />
            <Stat label={t('price')} value={formatPrice(state.asset.priceUsd, locale)} />
          </div>
        </section>
        <section className="tpo-cn-col tpo-cn-col--news" aria-label={t('news')}>
          <div className="tpo-cn-nwrap">
            <NewsHeader label={t('news')} />
            <p className="tpo-cn-note">{t('empty.onchainNews')}</p>
          </div>
        </section>
      </div>
    )
  } else {
    const { fundamentals: f, news, newsError } = state.coin
    body = (
      <div className="tpo-cn-grid">
        <section className="tpo-cn-col" aria-label={t('fundamentals')}>
          <Fundamentals f={f} locale={locale} />
        </section>
        <section className="tpo-cn-col tpo-cn-col--news" aria-label={t('news')}>
          <div className="tpo-cn-nwrap">
            <NewsHeader label={t('news')} count={news.length || null} />
            {news.length > 0 ? (
              <ul className="tpo-cn-news tpo-cn-nlist">
                {news.map((n) => <NewsRow key={n.url} n={n} now={now} locale={locale} newTab={t('newTab')} />)}
              </ul>
            ) : (
              <p className="tpo-cn-note">{newsError ? t('empty.newsFailed') : t('empty.noNews')}</p>
            )}
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="tpo-cn" data-asset={assetId ?? ''} data-phase={state.phase} aria-label={t('regionLabel')} aria-busy={state.phase === 'loading'}>
      <style>{CSS}</style>
      {body}
    </div>
  )
}

function Fundamentals({ f, locale }: { f: CoinFundamentals; locale: ShellLocale }) {
  const t = useTranslations('openCoin')
  const share = circulatingShare(f.circulatingSupply, f.maxSupply, f.totalSupply)
  const pct = (v: number) => (locale === 'es' ? `${v.toFixed(1).replace('.', ',')}` : v.toFixed(1))
  return (
    <>
      <div className="tpo-cn-hd">
        {f.image ? <img className="tpo-cn-logo" src={f.image} alt="" width={22} height={22} loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : null}
        <span className="tpo-cn-name">{f.name}</span>
        <span className="tpo-cn-sym tpo-mono">{f.symbol}</span>
        {f.rank !== null ? <span className="tpo-cn-chip tpo-mono" title={t('rank', { rank: f.rank })}>#{f.rank}</span> : null}
        <span className="tpo-cn-px">
          <b className="tpo-mono">{formatPrice(f.priceUsd, locale)}</b>
          <Change value={f.change24hPct} locale={locale} />
        </span>
      </div>
      <div className="tpo-cn-stats">
        <Stat label={t('marketCap')} value={formatCompactUsd(f.marketCapUsd, locale)} />
        <Stat label={t('fdv')} value={formatCompactUsd(f.fdvUsd, locale)} />
        <Stat label={t('volume24h')} value={formatCompactUsd(f.volume24hUsd, locale)} />
        <Stat label={t('circulating')} value={formatCompactAmount(f.circulatingSupply, locale)} sub={share !== null ? t('circulatingShare', { pct: pct(share) }) : undefined} />
        <Stat label={t('totalSupply')} value={formatCompactAmount(f.totalSupply, locale)} />
        <Stat label={t('maxSupply')} value={f.maxSupply ? formatCompactAmount(f.maxSupply, locale) : t('noMaxSupply')} mono={!!f.maxSupply} />
        <Stat
          label={t('ath')}
          value={formatPrice(f.athUsd, locale)}
          sub={shortDate(f.athAt, locale)}
          sub2={<Change value={f.athChangePct} locale={locale} template={(p) => t('fromAth', { pct: p })} />}
        />
        <Stat
          label={t('atl')}
          value={formatPrice(f.atlUsd, locale)}
          sub={shortDate(f.atlAt, locale)}
          sub2={<Change value={f.atlChangePct} locale={locale} template={(p) => t('fromAtl', { pct: p })} />}
        />
      </div>
      <div className="tpo-cn-cats" aria-label={t('categories')}>
        {f.categories.map((c) => <span key={c} className="tpo-cn-chip">{c}</span>)}
        <span className="tpo-cn-attr">{t('source')}</span>
      </div>
    </>
  )
}

function AssetHeader({ asset, locale }: { asset: MarketItem; locale: ShellLocale }) {
  return (
    <div className="tpo-cn-hd">
      {asset.image ? <img className="tpo-cn-logo" src={asset.image} alt="" width={22} height={22} loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : null}
      <span className="tpo-cn-name">{asset.name}</span>
      <span className="tpo-cn-sym tpo-mono">{asset.ticker}</span>
      <span className="tpo-cn-px">
        <b className="tpo-mono">{formatPrice(asset.priceUsd, locale)}</b>
        <Change value={asset.change24hPct} locale={locale} />
      </span>
    </div>
  )
}

function Change({ value, locale, template }: { value: number | null; locale: ShellLocale; template?: (pct: string) => string }) {
  const dir = changeDirection(value)
  const color = dir === 'up' ? INK.green : dir === 'down' ? INK.red : 'var(--nx-text-secondary)'
  const text = formatChangePct(value, locale)
  return <span className="tpo-mono" style={{ color, fontSize: template ? 11 : 12.5, fontWeight: 600 }}>{template && value !== null ? template(text) : text}</span>
}

function Stat({ label, value, sub, sub2, mono = true }: { label: string; value: string; sub?: ReactNode; sub2?: ReactNode; mono?: boolean }) {
  return (
    <div className="tpo-cn-cell">
      <span className="tpo-cn-lbl">{label}</span>
      <span className={`tpo-cn-val${mono ? ' tpo-mono' : ''}`}>{value}</span>
      {sub ? <span className="tpo-cn-sub tpo-mono">{sub}</span> : null}
      {sub2 ? <span className="tpo-cn-sub">{sub2}</span> : null}
    </div>
  )
}

function NewsHeader({ label, count = null }: { label: string; count?: number | null }) {
  return (
    <div className="tpo-cn-nhd">
      <Newspaper size={14} aria-hidden />
      <span>{label}</span>
      {count ? <span className="tpo-cn-chip tpo-mono">{count}</span> : null}
    </div>
  )
}

function NewsRow({ n, now, locale, newTab }: { n: CoinNewsItem; now: number; locale: ShellLocale; newTab: string }) {
  const meta = [n.source, relativeAgo(n.postedAt, now, locale)].filter(Boolean).join(' · ')
  return (
    <li>
      <a className="tpo-link tpo-cn-item" href={n.url} target="_blank" rel="noopener noreferrer">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="tpo-cn-ttl">{n.title}</div>
          <div className="tpo-cn-meta">{meta}</div>
        </div>
        <ExternalLink className="tpo-cn-ext" size={13} aria-hidden />
        <span className="tpo-sr">({newTab})</span>
      </a>
    </li>
  )
}

function Skeleton({ label }: { label: string }) {
  const bar = (w: string, h = 12) => <span className="tpo-cn-sk" style={{ width: w, height: h }} />
  return (
    <div className="tpo-cn-grid" role="status">
      <span className="tpo-sr">{label}</span>
      <div className="tpo-cn-col" aria-hidden>
        <div className="tpo-cn-hd">{bar('22px', 22)}{bar('110px', 14)}<span style={{ marginLeft: 'auto' }}>{bar('90px', 16)}</span></div>
        <div className="tpo-cn-stats">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="tpo-cn-cell" style={{ gap: 5 }}>{bar('55%', 10)}{bar('40%', 14)}{bar('30%', 10)}</div>
          ))}
        </div>
        <div className="tpo-cn-cats">{bar('120px', 18)}{bar('90px', 18)}{bar('110px', 18)}</div>
      </div>
      <div className="tpo-cn-col tpo-cn-col--news" aria-hidden>
        <div className="tpo-cn-nwrap" style={{ overflow: 'hidden' }}>
          <div className="tpo-cn-nhd">{bar('80px', 12)}</div>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="tpo-cn-item" style={{ flexDirection: 'column', gap: 6 }}>{bar('92%', 12)}{bar('40%', 10)}</div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default CoinPanel
