'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — donation wallet card (dock tab «Support the project»).
// Solana and Bitcoin, one tab each. The project's addresses by default;
// NEXT_PUBLIC_DONATION_SOL_ADDRESS / NEXT_PUBLIC_DONATION_BTC_ADDRESS
// replace them (see ./donate). QR drawn in the browser by ./qr (no external
// service), copy to clipboard and a wallet deep link (solana: / bitcoin:).
// No valid address → "Coming soon".
// ═══════════════════════════════════════════════════════════════════
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Copy, Heart, QrCode, Wallet } from 'lucide-react'
import { donationTargets, shortAddress, type DonationChain } from './donate'
import { encodeQr, qrSvgPath } from './qr'
import { BASE_CSS, INK } from './ui'

const QUIET = 4

const CSS = `${BASE_CSS}
.tpo-dn{display:flex;flex-direction:column;gap:12px;color:var(--nx-text-primary);font-size:13px;max-width:640px}
.tpo-dn-head{display:flex;align-items:flex-start;gap:10px}
.tpo-dn-head svg{flex-shrink:0;margin-top:2px;color:var(--nx-accent-blue)}
.tpo-dn h3{margin:0 0 3px;font-size:14px;font-weight:650}
.tpo-dn p{margin:0;color:var(--nx-text-secondary);line-height:1.5;font-size:12.5px}
.tpo-dn-body{display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap}
.tpo-dn-qr{flex-shrink:0;width:148px;height:148px;padding:0;border-radius:12px;background:#fff;box-shadow:0 0 0 1px var(--nx-glass-border)}
.tpo-dn-qr svg{display:block;width:100%;height:100%}
.tpo-dn-side{flex:1;min-width:200px;display:flex;flex-direction:column;gap:9px}
.tpo-dn-seg{display:inline-flex;gap:3px;padding:3px;border-radius:9px;background:color-mix(in srgb,var(--nx-bg-primary) 45%,transparent);border:1px solid var(--nx-glass-border);align-self:flex-start}
.tpo-dn-seg button{height:30px;min-width:76px;padding:0 12px;border-radius:6px;font-size:12px;font-weight:600;color:var(--nx-text-secondary)}
.tpo-dn-seg button:hover{color:var(--nx-text-primary)}
.tpo-dn-seg button[aria-selected="true"]{color:#fff;background:var(--nx-accent-fill)}
.tpo-dn-label{font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--nx-text-muted)}
.tpo-dn-addr{font-size:12.5px;line-height:1.45;word-break:break-all;padding:8px 10px;border-radius:9px;user-select:all;-webkit-user-select:all;
  background:color-mix(in srgb,var(--nx-bg-primary) 55%,transparent);border:1px solid var(--nx-glass-border)}
.tpo-dn-actions{display:flex;gap:8px;flex-wrap:wrap}
.tpo-dn-btn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:9px;font-size:12.5px;font-weight:600}
.tpo-dn-btn--primary{color:#fff;background:var(--nx-accent-fill)}
.tpo-dn-btn--primary:hover{background:var(--nx-accent-fill-hover)}
.tpo-dn-btn--ghost{color:var(--nx-text-primary);background:var(--nx-glass-bg);border:1px solid var(--nx-ctl-border)}
.tpo-dn-btn--ghost:hover{border-color:var(--nx-accent-blue)}
.tpo-dn-note{font-size:11.5px;color:var(--nx-text-secondary)}
.tpo-dn-status{font-size:11.5px}
/* The live region stays mounted (so it announces) but takes no room while empty. */
.tpo-dn-status:empty{margin-top:-9px}
.tpo-dn-err{color:${INK.red}}
@media (max-width:479px){
  /* On a phone the wallet link and copy matter more than the QR (you cannot scan your own screen). */
  .tpo-dn-qr{order:2;width:128px;height:128px}
  .tpo-dn-side{min-width:0;flex-basis:100%}
  .tpo-dn-addr{font-size:11.5px;padding:8px}
}
.tpo-dn-soon{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;
  color:${INK.violet};background:color-mix(in srgb,var(--nx-accent-blue) 14%,transparent);border:1px solid color-mix(in srgb,var(--nx-accent-blue) 35%,transparent);align-self:flex-start}
`

export interface DonateCardProps {
  /** Defaults to NEXT_PUBLIC_DONATION_SOL_ADDRESS (empty ⇒ the project address). */
  solAddress?: string
  /** Defaults to NEXT_PUBLIC_DONATION_BTC_ADDRESS (empty ⇒ the project address). */
  btcAddress?: string
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through to the legacy path (http, old WebViews) */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function DonateCard({
  solAddress = process.env.NEXT_PUBLIC_DONATION_SOL_ADDRESS,
  btcAddress = process.env.NEXT_PUBLIC_DONATION_BTC_ADDRESS,
}: DonateCardProps) {
  const t = useTranslations('openShell.donate')
  const targets = useMemo(() => donationTargets(solAddress, btcAddress), [solAddress, btcAddress])
  const [chain, setChain] = useState<DonationChain>('sol')
  const target = targets.find((x) => x.chain === chain) ?? targets[0] ?? null
  const [copy, setCopy] = useState<'idle' | 'ok' | 'fail'>('idle')
  const labelId = useId()
  const tabsId = useId()
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => setCopy('idle'), [target?.address])

  const qr = useMemo(() => {
    if (!target) return null
    try {
      const code = encodeQr(target.uri)
      return { path: qrSvgPath(code, QUIET), dim: code.size + QUIET * 2 }
    } catch {
      return null
    }
  }, [target])

  const chainName = (c: DonationChain) => (c === 'sol' ? t('chainSol') : t('chainBtc'))

  const onTabKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!target || targets.length < 2) return
    const i = targets.findIndex((x) => x.chain === target.chain)
    let j = -1
    if (e.key === 'ArrowRight') j = (i + 1) % targets.length
    else if (e.key === 'ArrowLeft') j = (i + targets.length - 1) % targets.length
    else if (e.key === 'Home') j = 0
    else if (e.key === 'End') j = targets.length - 1
    if (j < 0) return
    e.preventDefault()
    setChain(targets[j].chain)
    document.getElementById(`${tabsId}-${targets[j].chain}`)?.focus()
  }

  if (!target) {
    return (
      <div className="tpo-dn">
        <style>{CSS}</style>
        <div className="tpo-dn-head">
          <Heart size={18} aria-hidden />
          <div>
            <h3>{t('title')}</h3>
            <p>{t('body')}</p>
          </div>
        </div>
        <span className="tpo-dn-soon">{t('soonTitle')}</span>
        <p>{t('soonBody')}</p>
      </div>
    )
  }

  const onCopy = async () => {
    const ok = await copyText(target.address)
    setCopy(ok ? 'ok' : 'fail')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopy('idle'), 2400)
  }

  return (
    <div className="tpo-dn">
      <style>{CSS}</style>
      <div className="tpo-dn-head">
        <Heart size={18} aria-hidden />
        <div>
          <h3>{t('title')}</h3>
          <p>{t('body')}</p>
        </div>
      </div>
      <div className="tpo-dn-body">
        {qr ? (
          <div className="tpo-dn-qr" role="img" aria-label={t('qrLabel', { chain: chainName(target.chain) })}>
            <svg viewBox={`0 0 ${qr.dim} ${qr.dim}`} shapeRendering="crispEdges" aria-hidden>
              <rect width={qr.dim} height={qr.dim} fill="#fff" />
              <path d={qr.path} fill="#000" />
            </svg>
          </div>
        ) : null}
        <div className="tpo-dn-side">
          {targets.length > 1 ? (
            <div className="tpo-dn-seg" role="tablist" aria-label={t('chainPicker')} onKeyDown={onTabKeys}>
              {targets.map((x) => (
                <button
                  key={x.chain}
                  id={`${tabsId}-${x.chain}`}
                  type="button"
                  role="tab"
                  aria-selected={x.chain === target.chain}
                  tabIndex={x.chain === target.chain ? 0 : -1}
                  data-chain={x.chain}
                  className="tpo-btn"
                  onClick={() => setChain(x.chain)}
                >
                  {chainName(x.chain)}
                </button>
              ))}
            </div>
          ) : null}
          <span className="tpo-dn-label" id={labelId}>
            {t('addressLabel', { chain: chainName(target.chain) })}
          </span>
          <code className="tpo-dn-addr tpo-mono font-mono" aria-labelledby={labelId}>
            {target.address}
          </code>
          <div className="tpo-dn-actions">
            <button type="button" className="tpo-dn-btn tpo-dn-btn--primary tpo-btn" onClick={onCopy}>
              {copy === 'ok' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
              {copy === 'ok' ? t('copied') : t('copy')}
            </button>
            <a className="tpo-dn-btn tpo-dn-btn--ghost tpo-link" href={target.uri}>
              <Wallet size={15} aria-hidden />
              {t('openWallet')}
            </a>
          </div>
          <div className="tpo-dn-status" aria-live="polite">
            {copy === 'ok' ? <span className="tpo-sr">{t('copied')}</span> : null}
            {copy === 'fail' ? <span className="tpo-dn-err">{t('copyFailed')}</span> : null}
          </div>
          <span className="tpo-dn-note">{target.chain === 'sol' ? t('solNote') : t('btcNote')}</span>
          <span className="tpo-dn-note">{t('thanks')}</span>
        </div>
      </div>
    </div>
  )
}

// ─── Compact strip (end of the market list) ─────────────────────────
// Both addresses shortened, one copy button each, and the full card (QR + wallet link)
// only when asked for. It opens inside the strip, so it pushes the list up instead of
// covering it.

const STRIP_CSS = `${BASE_CSS}
.tpo-ds{flex-shrink:0;display:flex;flex-direction:column;border-top:1px solid var(--nx-glass-border);background:var(--nx-glass-bg-strong);min-height:0}
.tpo-ds-head{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px 4px 10px;min-width:0}
.tpo-ds-title{display:inline-flex;align-items:center;gap:5px;flex-shrink:0;font-size:10.5px;font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:var(--nx-text-muted)}
.tpo-ds-title svg{color:var(--nx-accent-blue)}
.tpo-ds-addrs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:0 8px 8px 10px}
.tpo-ds-chip{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 6px;border-radius:7px;font-size:11px;color:var(--nx-text-secondary);
  background:color-mix(in srgb,var(--nx-bg-primary) 45%,transparent);border:1px solid var(--nx-glass-border);white-space:nowrap;width:100%;min-width:0}
.tpo-ds-chip span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.tpo-ds-chip svg{margin-left:auto;flex-shrink:0}
.tpo-ds-chip:hover{color:var(--nx-text-primary);border-color:var(--nx-accent-blue)}
.tpo-ds-chip b{font-weight:700;font-size:10px;letter-spacing:.04em;color:var(--nx-text-muted)}
.tpo-ds-chip[data-state="ok"] svg{color:${INK.green}}
.tpo-ds-chip[data-state="fail"] svg{color:${INK.red}}
.tpo-ds-qr{display:inline-flex;align-items:center;justify-content:center;width:28px;height:26px;flex-shrink:0;border-radius:7px;color:var(--nx-text-secondary);border:1px solid var(--nx-glass-border)}
.tpo-ds-qr:hover,.tpo-ds-qr[aria-expanded="true"]{color:var(--nx-text-primary);border-color:var(--nx-accent-blue)}
.tpo-ds-card{max-height:min(52vh,420px);overflow-y:auto;overscroll-behavior:contain;padding:10px;border-top:1px solid var(--nx-glass-border)}
`

export function DonateStrip({
  solAddress = process.env.NEXT_PUBLIC_DONATION_SOL_ADDRESS,
  btcAddress = process.env.NEXT_PUBLIC_DONATION_BTC_ADDRESS,
}: DonateCardProps) {
  const t = useTranslations('openPairs.wallets')
  const td = useTranslations('openShell.donate')
  const targets = useMemo(() => donationTargets(solAddress, btcAddress), [solAddress, btcAddress])
  const [state, setState] = useState<{ chain: DonationChain; ok: boolean } | null>(null)
  const [open, setOpen] = useState(false)
  const cardId = useId()
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  if (targets.length === 0) return null

  const onCopy = async (chain: DonationChain, address: string) => {
    const ok = await copyText(address)
    setState({ chain, ok })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState(null), 2400)
  }

  return (
    <div className="tpo-ds" data-testid="donate-strip">
      <style>{STRIP_CSS}</style>
      <div className="tpo-ds-head">
        <span className="tpo-ds-title"><Heart size={12} aria-hidden />{t('title')}</span>
        <button
          type="button"
          className="tpo-ds-qr tpo-btn"
          aria-expanded={open}
          aria-controls={cardId}
          aria-label={open ? t('hideQr') : t('showQr')}
          title={open ? t('hideQr') : t('showQr')}
          onClick={() => setOpen((v) => !v)}
        >
          <QrCode size={14} aria-hidden />
        </button>
      </div>
      <div className="tpo-ds-addrs">
          {targets.map((x) => {
            const chain = x.chain === 'sol' ? td('chainSol') : td('chainBtc')
            const st = state?.chain === x.chain ? (state.ok ? 'ok' : 'fail') : undefined
            return (
              <button
                key={x.chain}
                type="button"
                className="tpo-ds-chip tpo-btn"
                data-state={st}
                data-chain={x.chain}
                onClick={() => void onCopy(x.chain, x.address)}
                aria-label={t('copy', { chain })}
                title={`${t('copy', { chain })}: ${x.address}`}
              >
                <b>{x.chain.toUpperCase()}</b>
                <span className="tpo-mono font-mono">{shortAddress(x.address)}</span>
                {st === 'ok' ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
              </button>
            )
          })}
      </div>
      <span className="tpo-sr" aria-live="polite">{state ? (state.ok ? t('copied') : t('copyFailed')) : ''}</span>
      {open ? (
        <div id={cardId} className="tpo-ds-card">
          <DonateCard solAddress={solAddress} btcAddress={btcAddress} />
        </div>
      ) : null}
    </div>
  )
}

export default DonateCard
