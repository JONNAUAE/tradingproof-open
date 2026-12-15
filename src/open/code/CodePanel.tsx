'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — code panel: write a formula indicator, apply it to the chart, manage the
// applied ones, import links from an AI, and connect an AI through the MCP server.
// Content of the dock tab «Code (MCP)». State: ./store (localStorage `tpopen_`); chart: ./chartLink.
// ═══════════════════════════════════════════════════════════════════
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import {
  AlertCircle, Check, CheckCircle2, ChevronDown, Code2, Copy, Eye, EyeOff, Import, Link2, Pencil, Play, Plug, Plus, Trash2, X,
} from 'lucide-react'
import { FORMULA_SOURCES } from '@tp/indicators'
import { compileOpenFormula, OPEN_OF_IDS, type OpenCompileResult, type OpenFormulaError } from './formula'
import { FORMULA_EXAMPLES } from './reference'
import { decodeIndicator, extractIndicatorToken, indicatorLink, INDICATOR_NAME_MAX } from './indicatorLink'
import { loadDraft, MAX_FORMULA_INDICATORS, persistDraft, useCodeStore, type SavedFormulaIndicator } from './store'
import { importIndicator, startFormulaRuntime } from './runtime'
import { chartFormulaBridge, type FormulaChartBridge, type FormulaChartContext } from './chartLink'

const SWATCHES = ['#8B79D4', '#79C0FF', '#3FB950', '#F85149', '#FFB000', '#BC8CFF', '#8B949E'] as const
const FN_GLANCE = ['shift', 'highest', 'lowest', 'crossover', 'crossunder', 'min', 'max', 'abs', 'pow', 'pivothigh', 'param'] as const

type Status = { tone: 'ok' | 'error' | 'info'; text: string } | null

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true }
  } catch { /* fall back below */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

function useOrigin(): string {
  const [origin, setOrigin] = useState('')
  useEffect(() => { setOrigin(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin) }, [])
  return origin.replace(/\/+$/, '')
}

// ── Small building blocks ─────────────────────────────────────────

function Section({ title, icon, children, id, right }: { title: string; icon: ReactNode; children: ReactNode; id?: string; right?: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="min-w-0 rounded-xl border border-[var(--nx-glass-border)] bg-[var(--nx-glass-bg)] p-3"
    >
      <div className="mb-2.5 flex items-center gap-2">
        <span className="text-[var(--nx-accent-blue)]" aria-hidden>{icon}</span>
        <h3 id={id} className="flex-1 text-[13px] font-semibold text-text-primary">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  )
}

function IconButton({ label, onClick, children, tone = 'default', pressed }: { label: string; onClick: () => void; children: ReactNode; tone?: 'default' | 'danger'; pressed?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-[var(--nx-bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--nx-focus-ring)] lg:h-8 lg:w-8 ${tone === 'danger' ? 'hover:text-[var(--nx-accent-red)]' : 'hover:text-text-primary'}`}
    >
      {children}
    </button>
  )
}

function CopyButton({ text, label, doneLabel }: { text: string; label: string; doneLabel: string }) {
  const [done, setDone] = useState(false)
  useEffect(() => { if (!done) return; const h = setTimeout(() => setDone(false), 1600); return () => clearTimeout(h) }, [done])
  return (
    <button
      type="button"
      onClick={async () => setDone(await copyText(text))}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-[var(--nx-border)] px-2.5 text-[12px] font-medium text-text-primary transition-colors hover:bg-[var(--nx-bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--nx-focus-ring)] lg:h-8"
    >
      {done ? <Check size={14} className="text-[var(--nx-accent-green)]" aria-hidden /> : <Copy size={14} aria-hidden />}
      <span aria-live="polite">{done ? doneLabel : label}</span>
    </button>
  )
}

/** Textarea with a line-number gutter (no soft wrap, so numbers always line up). */
function FormulaEditor({ value, onChange, errorLine, placeholder, labelId, textareaRef }: {
  value: string
  onChange: (v: string) => void
  errorLine: number | null
  placeholder: string
  labelId: string
  textareaRef: React.RefObject<HTMLTextAreaElement>
}) {
  const gutter = useRef<HTMLDivElement>(null)
  const lineCount = Math.max(1, value.split('\n').length)
  return (
    <div className="flex overflow-hidden rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-primary)] focus-within:border-[var(--nx-accent-blue)]">
      <div
        ref={gutter}
        aria-hidden
        className="min-w-[2.25rem] select-none overflow-hidden border-r border-[var(--nx-border-muted)] py-2 pr-2 text-right font-mono text-[12px] leading-5 text-text-muted"
      >
        {Array.from({ length: lineCount }, (_, i) => (
          <div key={i} className={errorLine === i + 1 ? 'font-semibold text-[var(--nx-accent-red)]' : undefined}>{i + 1}</div>
        ))}
      </div>
      <textarea
        ref={textareaRef}
        aria-labelledby={labelId}
        aria-invalid={errorLine !== null}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        wrap="off"
        rows={6}
        maxLength={2000}
        className="min-h-[136px] flex-1 resize-y whitespace-pre bg-transparent px-2.5 py-2 font-mono text-[12.5px] leading-5 text-text-primary outline-none placeholder:text-text-muted"
      />
    </div>
  )
}

/** Engine error → localized sentence (+ suggestions). Unknown code ⇒ the engine's own hint. */
function localizedFormulaError(t: ReturnType<typeof useTranslations>, e: OpenFormulaError): string {
  const key = `errors.${e.code}`
  const base = t.has(key)
    ? t(key, { token: e.token ?? '', expected: e.expected ?? '' })
    : e.message.replace(/^Line \d+, col \d+: /, '')
  const sugg = e.suggestions && e.suggestions.length > 0 ? ` ${t('errors.didYouMean', { list: e.suggestions.join(', ') })}` : ''
  return base + sugg
}

/** The line of the error with a caret under the column. */
function ErrorView({ source, result, t }: { source: string; result: Extract<OpenCompileResult, { ok: false }>; t: ReturnType<typeof useTranslations> }) {
  const e = result.error
  const lineText = source.split('\n')[e.line - 1] ?? ''
  const caretCol = Math.max(0, Math.min(e.column - 1, lineText.length))
  const hint = localizedFormulaError(t, e)
  return (
    <div role="alert" className="mt-2 rounded-lg border border-[color-mix(in_srgb,var(--nx-accent-red)_45%,transparent)] bg-[var(--nx-accent-red-dim)] p-2.5">
      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--nx-accent-red)]">
        <AlertCircle size={14} aria-hidden />
        <span>{t('editor.errorAt', { line: e.line, column: e.column })}</span>
        <span className="ml-auto font-mono text-[11px] font-normal opacity-80">{e.code}</span>
      </div>
      {lineText.trim() && (
        <pre className="mt-1.5 overflow-x-auto font-mono text-[12px] leading-5 text-text-primary">
          {lineText}
          {'\n'}
          <span className="text-[var(--nx-accent-red)]">{' '.repeat(caretCol)}^</span>
        </pre>
      )}
      <p className="mt-1 text-[12px] leading-snug text-text-primary">{hint}</p>
    </div>
  )
}

// ── Panel ─────────────────────────────────────────────────────────

export interface CodePanelProps {
  /** Chart bridge (defaults to the real TradingProof chart). */
  bridge?: FormulaChartBridge
  /** Override the MCP URL shown (default `<origin>/api/mcp`). */
  mcpUrl?: string
}

export default function CodePanel({ bridge = chartFormulaBridge, mcpUrl }: CodePanelProps) {
  const t = useTranslations('openCode')
  const uid = useId()
  const origin = useOrigin()
  const indicators = useCodeStore((s) => s.indicators)
  const notice = useCodeStore((s) => s.notice)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const editorRef = useRef<HTMLDivElement>(null)

  useEffect(() => startFormulaRuntime(bridge), [bridge])

  const [ctx, setCtx] = useState<FormulaChartContext>({ symbol: null, timeframe: null, hasOrderflow: false })
  useEffect(() => {
    setCtx(bridge.context())
    return bridge.subscribe(() => setCtx(bridge.context()))
  }, [bridge])

  // Draft (persisted so a reload keeps what was being typed).
  const [name, setName] = useState('')
  const [formula, setFormula] = useState('')
  const [color, setColor] = useState<string>(SWATCHES[0])
  const [placement, setPlacement] = useState<'overlay' | 'pane'>('pane')
  const [placementTouched, setPlacementTouched] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>(null)
  const [importText, setImportText] = useState('')
  const [importStatus, setImportStatus] = useState<Status>(null)
  const loaded = useRef(false)

  useEffect(() => {
    const d = loadDraft()
    if (d) {
      setName(d.name); setFormula(d.formula); setColor(d.color); setPlacement(d.placement); setEditing(d.editing)
      setPlacementTouched(true)
    } else {
      const ex = FORMULA_EXAMPLES[0]!
      setName(t('examples.e0').slice(0, INDICATOR_NAME_MAX)); setFormula(ex.formula); setPlacement(ex.placement)
    }
    loaded.current = true
  }, [])
  useEffect(() => {
    if (!loaded.current) return
    const h = setTimeout(() => persistDraft({ name, formula, color, placement, editing }), 300)
    return () => clearTimeout(h)
  }, [name, formula, color, placement, editing])
  useEffect(() => { if (!status) return; const h = setTimeout(() => setStatus(null), 3500); return () => clearTimeout(h) }, [status])

  const deferred = useDeferredValue(formula)
  const compiled = useMemo(() => (deferred.trim() ? compileOpenFormula(deferred) : null), [deferred])
  useEffect(() => {
    if (compiled?.ok && !placementTouched) setPlacement(compiled.placement)
  }, [compiled, placementTouched])

  const editingItem = editing ? indicators.find((x) => x.key === editing) ?? null : null
  useEffect(() => { if (editing && !editingItem && useCodeStore.getState().hydrated) setEditing(null) }, [editing, editingItem])

  const apply = useCallback(() => {
    const r = compileOpenFormula(formula)
    if (!r.ok) { setStatus({ tone: 'error', text: localizedFormulaError(t, r.error) }); return }
    if (!name.trim()) { setStatus({ tone: 'error', text: t('editor.nameRequired') }); return }
    const key = useCodeStore.getState().upsert({ name, formula, color, placement }, editingItem ? editing : null)
    if (!key) { setStatus({ tone: 'error', text: t('editor.full', { max: MAX_FORMULA_INDICATORS }) }); return }
    setStatus({ tone: 'ok', text: editingItem ? t('editor.updated') : t('editor.applied') })
    setEditing(key)
  }, [formula, name, color, placement, editing, editingItem, t])

  const reset = () => {
    setEditing(null); setName(''); setFormula(''); setPlacementTouched(false); setColor(SWATCHES[0])
    textareaRef.current?.focus()
  }

  const loadIntoEditor = (s: SavedFormulaIndicator) => {
    setEditing(s.key); setName(s.name); setFormula(s.formula); setColor(s.color); setPlacement(s.placement); setPlacementTouched(true)
    editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 250)
  }

  const linkOf = (ind: { name: string; formula: string; color: string; placement: 'overlay' | 'pane' }) => {
    try { return indicatorLink(origin, ind) } catch { return '' }
  }

  const doImport = () => {
    const token = extractIndicatorToken(importText)
    const ind = token ? decodeIndicator(token) : null
    if (!ind) { setImportStatus({ tone: 'error', text: t('import.invalid') }); return }
    const res = importIndicator(ind)
    if (!res.key) {
      setImportStatus({ tone: 'error', text: res.reason === 'full' ? t('editor.full', { max: MAX_FORMULA_INDICATORS }) : t('import.invalidFormula') })
      return
    }
    setImportText('')
    setImportStatus({ tone: 'ok', text: t('import.imported', { name: ind.name }) })
  }

  const url = mcpUrl ?? (origin ? `${origin}/api/mcp` : '/api/mcp')
  const errorLine = compiled && !compiled.ok ? compiled.error.line : null
  const showOfWarning = compiled?.ok && compiled.orderflow && ctx.symbol !== null && !ctx.hasOrderflow
  const canCopyDraft = compiled?.ok && name.trim().length > 0 && origin
  const labelId = `${uid}-formula`

  return (
    <div className="h-full overflow-y-auto overscroll-contain">
      <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        {/* ── Header + editor ─────────────────────────── */}
        <div className="grid min-w-0 grid-cols-1 gap-3" ref={editorRef}>
          <header className="px-0.5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-text-primary">
              <Code2 size={16} className="text-[var(--nx-accent-blue)]" aria-hidden />
              {t('title')}
            </h2>
            <p className="mt-0.5 text-[12px] leading-snug text-text-secondary">{t('subtitle')}</p>
          </header>

          {notice && (
            <div role="status" className={`flex items-start gap-2 rounded-lg border p-2.5 text-[12px] ${notice.kind === 'imported' ? 'border-[color-mix(in_srgb,var(--nx-accent-green)_40%,transparent)] bg-[var(--nx-accent-green-dim)]' : 'border-[color-mix(in_srgb,var(--nx-accent-red)_40%,transparent)] bg-[var(--nx-accent-red-dim)]'}`}>
              {notice.kind === 'imported'
                ? <CheckCircle2 size={15} className="mt-px shrink-0 text-[var(--nx-accent-green)]" aria-hidden />
                : <AlertCircle size={15} className="mt-px shrink-0 text-[var(--nx-accent-red)]" aria-hidden />}
              <span className="flex-1 text-text-primary">{notice.kind === 'imported' ? t('import.imported', { name: notice.name ?? '' }) : t('import.linkInvalid')}</span>
              <button type="button" aria-label={t('dismiss')} onClick={() => useCodeStore.getState().setNotice(null)} className="-m-1 rounded p-1 text-text-secondary hover:text-text-primary"><X size={14} aria-hidden /></button>
            </div>
          )}

          <Section
            id={`${uid}-editor`}
            title={editingItem ? t('editor.editTitle', { name: editingItem.name }) : t('editor.newTitle')}
            icon={<Pencil size={15} />}
            right={
              <button type="button" onClick={reset} className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12px] text-text-secondary hover:bg-[var(--nx-bg-hover)] hover:text-text-primary">
                <Plus size={14} aria-hidden />{t('editor.new')}
              </button>
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <label className="grid min-w-0 grid-cols-1 gap-1">
                <span className="text-[11px] font-medium uppercase tracking-wide text-text-muted">{t('editor.name')}</span>
                <input
                  value={name}
                  maxLength={INDICATOR_NAME_MAX}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('editor.namePlaceholder')}
                  className="h-9 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-primary)] px-2.5 text-[13px] text-text-primary outline-none placeholder:text-text-muted focus:border-[var(--nx-accent-blue)]"
                />
              </label>
              <fieldset className="grid min-w-0 grid-cols-1 gap-1">
                <legend className="mb-1 text-[11px] font-medium uppercase tracking-wide text-text-muted">{t('editor.placement')}</legend>
                <div className="inline-flex h-9 rounded-lg border border-[var(--nx-border)] p-0.5" role="group">
                  {(['overlay', 'pane'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={placement === p}
                      onClick={() => { setPlacement(p); setPlacementTouched(true) }}
                      className={`inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-2.5 text-[12px] font-medium transition-colors ${placement === p ? 'bg-[var(--nx-accent-fill)] text-white' : 'text-text-secondary hover:text-text-primary'}`}
                    >
                      {t(`editor.${p}`)}
                      {compiled?.ok && compiled.placement === p && placement !== p && (
                        <span className="text-[10px] font-normal opacity-80">· {t('editor.suggested')}</span>
                      )}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="mt-3 grid min-w-0 grid-cols-1 gap-1">
              <div className="flex items-center gap-2">
                <span id={labelId} className="text-[11px] font-medium uppercase tracking-wide text-text-muted">{t('editor.formula')}</span>
                <details className="group relative ml-auto">
                  <summary className="inline-flex h-7 cursor-pointer list-none items-center gap-1 rounded-md px-2 text-[12px] text-[var(--nx-accent-blue)] hover:bg-[var(--nx-bg-hover)] [&::-webkit-details-marker]:hidden">
                    {t('editor.insertExample')}
                    <ChevronDown size={13} className="transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <ul className="nx-glass-panel absolute right-0 z-20 mt-1 max-h-72 w-[min(340px,calc(100vw-2rem))] overflow-y-auto rounded-lg p-1">
                    {FORMULA_EXAMPLES.map((ex, i) => (
                      <li key={ex.formula}>
                        <button
                          type="button"
                          onClick={(e) => {
                            setFormula(ex.formula); setName(t(`examples.e${i}`).slice(0, INDICATOR_NAME_MAX)); setPlacement(ex.placement); setPlacementTouched(false)
                            ;(e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open')
                          }}
                          className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-[var(--nx-bg-hover)]"
                        >
                          <span className="block text-[12px] text-text-primary">{t(`examples.e${i}`)}</span>
                          <span className="block truncate font-mono text-[11px] text-text-secondary">{ex.formula}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
              <FormulaEditor value={formula} onChange={setFormula} errorLine={errorLine} placeholder={t('editor.formulaPlaceholder')} labelId={labelId} textareaRef={textareaRef} />
              {compiled && !compiled.ok && <ErrorView source={deferred} result={compiled} t={t} />}
              {compiled?.ok && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--nx-accent-green)]"><CheckCircle2 size={14} aria-hidden />{t('editor.valid')}</span>
                  <span className="text-text-secondary">{t('editor.outputs', { list: compiled.formula.outputNames.join(', ') })}</span>
                  {compiled.orderflow && <span className="rounded bg-[var(--nx-purple-dim)] px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--nx-accent-blue)]">OF</span>}
                </div>
              )}
              {showOfWarning && <p className="mt-1 text-[12px] leading-snug text-[var(--nx-accent-yellow)]">{t('editor.noOrderflowHere')}</p>}
            </div>

            <fieldset className="mt-3">
              <legend className="mb-1 text-[11px] font-medium uppercase tracking-wide text-text-muted">{t('editor.color')}</legend>
              <div className="flex flex-wrap items-center gap-1.5">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    aria-pressed={color.toUpperCase() === c}
                    onClick={() => setColor(c)}
                    className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-105 ${color.toUpperCase() === c ? 'border-text-primary' : 'border-transparent'}`}
                    style={{ background: c }}
                  />
                ))}
                <label className="relative ml-1 inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--nx-border)] px-2 text-[11px] text-text-secondary">
                  <span className="h-3.5 w-3.5 rounded-full" style={{ background: color }} aria-hidden />
                  <span className="font-mono">{color.toUpperCase()}</span>
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value.toUpperCase())} aria-label={t('editor.customColor')} className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
              </div>
            </fieldset>

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={apply}
                disabled={!compiled?.ok}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--nx-accent-fill)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--nx-accent-fill-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nx-focus-ring)] disabled:cursor-not-allowed disabled:opacity-50 lg:h-9"
              >
                <Play size={14} aria-hidden />
                {editingItem ? t('editor.update') : t('editor.apply')}
              </button>
              {canCopyDraft && (
                <CopyButton text={linkOf({ name, formula, color, placement })} label={t('editor.copyLink')} doneLabel={t('editor.linkCopied')} />
              )}
              {editingItem && (
                <button type="button" onClick={reset} className="h-9 px-2 text-[12px] text-text-secondary hover:text-text-primary">{t('editor.cancelEdit')}</button>
              )}
              <span role="status" aria-live="polite" className={`text-[12px] ${status?.tone === 'error' ? 'text-[var(--nx-accent-red)]' : 'text-[var(--nx-accent-green)]'}`}>
                {status?.text}
              </span>
            </div>
          </Section>

          <Section id={`${uid}-ref`} title={t('reference.title')} icon={<Code2 size={15} />}>
            <dl className="grid grid-cols-1 gap-2 text-[12px]">
              {([
                ['sources', [...FORMULA_SOURCES]],
                ['orderflow', OPEN_OF_IDS.map((id) => `${id}()`)],
                ['functions', FN_GLANCE.map((f) => `${f}()`)],
              ] as const).map(([k, items]) => (
                <div key={k} className="grid gap-1 sm:grid-cols-[96px_minmax(0,1fr)] sm:items-baseline">
                  <dt className="text-text-muted">{t(`reference.${k}`)}</dt>
                  <dd className="flex flex-wrap gap-1">
                    {items.map((x) => (
                      <code key={x} className="rounded bg-[var(--nx-bg-tertiary)] px-1.5 py-px font-mono text-[11px] text-text-primary">{x}</code>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[11px] text-text-muted">{t('reference.more')}</p>
          </Section>
        </div>

        {/* ── Side column ─────────────────────────────── */}
        <div className="grid min-w-0 grid-cols-1 gap-3">
          <Section id={`${uid}-list`} title={t('list.title')} icon={<Eye size={15} />} right={<span className="font-mono text-[11px] text-text-muted">{indicators.length}/{MAX_FORMULA_INDICATORS}</span>}>
            {indicators.length === 0 ? (
              <p className="text-[12px] leading-snug text-text-secondary">{t('list.empty')}</p>
            ) : (
              <ul className="-mx-1 grid grid-cols-1 gap-0.5">
                {indicators.map((s) => {
                  const r = compileOpenFormula(s.formula)
                  return (
                    <li key={s.key} className={`flex items-center gap-2 rounded-lg px-1 py-1 ${editing === s.key ? 'bg-[var(--nx-purple-dim)]' : ''}`}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color, opacity: s.visible ? 1 : 0.35 }} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`truncate text-[13px] font-medium ${s.visible ? 'text-text-primary' : 'text-text-muted line-through'}`}>{s.name}</span>
                          {r.ok && r.orderflow && (
                            <span title={t('list.ofTooltip')} className="shrink-0 rounded bg-[var(--nx-purple-dim)] px-1 font-mono text-[9.5px] font-semibold leading-4 text-[var(--nx-accent-blue)]">{t('list.of')}</span>
                          )}
                          <span className="shrink-0 text-[10.5px] text-text-muted">{t(`list.${s.placement}`)}</span>
                        </div>
                        {r.ok
                          ? <p className="truncate font-mono text-[11px] text-text-secondary">{s.formula.replace(/\s+/g, ' ')}</p>
                          : <p className="truncate text-[11px] text-[var(--nx-accent-red)]">{t('list.broken', { error: localizedFormulaError(t, r.error) })}</p>}
                      </div>
                      <IconButton label={t('list.edit', { name: s.name })} onClick={() => loadIntoEditor(s)}><Pencil size={15} aria-hidden /></IconButton>
                      <IconButton label={t(s.visible ? 'list.hide' : 'list.show', { name: s.name })} pressed={!s.visible} onClick={() => useCodeStore.getState().setVisible(s.key, !s.visible)}>
                        {s.visible ? <Eye size={15} aria-hidden /> : <EyeOff size={15} aria-hidden />}
                      </IconButton>
                      <IconButton label={t('list.copyLink', { name: s.name })} onClick={() => { void copyText(linkOf(s)).then((ok) => ok && setStatus({ tone: 'ok', text: t('editor.linkCopied') })) }}><Link2 size={15} aria-hidden /></IconButton>
                      <IconButton label={t('list.remove', { name: s.name })} tone="danger" onClick={() => { useCodeStore.getState().remove(s.key); if (editing === s.key) setEditing(null) }}><Trash2 size={15} aria-hidden /></IconButton>
                    </li>
                  )
                })}
              </ul>
            )}
          </Section>

          <Section id={`${uid}-import`} title={t('import.title')} icon={<Import size={15} />}>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); doImport() }}>
              <input
                value={importText}
                onChange={(e) => { setImportText(e.target.value); setImportStatus(null) }}
                placeholder={t('import.placeholder')}
                aria-label={t('import.placeholder')}
                className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-primary)] px-2.5 font-mono text-[12px] text-text-primary outline-none placeholder:font-sans placeholder:text-text-muted focus:border-[var(--nx-accent-blue)]"
              />
              <button type="submit" disabled={!importText.trim()} className="h-9 shrink-0 rounded-lg border border-[var(--nx-border)] px-3 text-[12px] font-medium text-text-primary hover:bg-[var(--nx-bg-hover)] disabled:opacity-50">
                {t('import.button')}
              </button>
            </form>
            {importStatus && (
              <p role="status" className={`mt-1.5 text-[12px] ${importStatus.tone === 'error' ? 'text-[var(--nx-accent-red)]' : 'text-[var(--nx-accent-green)]'}`}>{importStatus.text}</p>
            )}
          </Section>

          <Section id={`${uid}-connect`} title={t('connect.title')} icon={<Plug size={15} />}>
            <p className="text-[12px] leading-snug text-text-secondary">{t('connect.intro')}</p>
            <div className="mt-2.5 grid grid-cols-1 gap-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-text-muted">{t('connect.url')}</span>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-primary)] px-2.5 py-2 font-mono text-[12px] text-text-primary">{url}</code>
                <CopyButton text={url} label={t('connect.copy')} doneLabel={t('connect.copied')} />
              </div>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-1.5">
              {([
                ['claude', t('connect.claudeSteps')],
                ['chatgpt', t('connect.chatgptSteps')],
              ] as const).map(([k, steps]) => (
                <details key={k} className="group rounded-lg border border-[var(--nx-border-muted)] px-2.5 py-1.5">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-[12.5px] font-medium text-text-primary [&::-webkit-details-marker]:hidden">
                    {t(`connect.${k}`)}
                    <ChevronDown size={14} className="text-text-muted transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="mt-1.5 text-[12px] leading-snug text-text-secondary">{steps}</p>
                </details>
              ))}
              <details className="group rounded-lg border border-[var(--nx-border-muted)] px-2.5 py-1.5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[12.5px] font-medium text-text-primary [&::-webkit-details-marker]:hidden">
                  {t('connect.others')}
                  <ChevronDown size={14} className="text-text-muted transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-1.5 text-[12px] leading-snug text-text-secondary">
                  {t('connect.othersSteps', { command: `claude mcp add --transport http tradingproof-open ${url}` })}
                </p>
                <pre className="mt-1.5 overflow-x-auto rounded-md bg-[var(--nx-bg-primary)] p-2 font-mono text-[11px] leading-4 text-text-primary">{JSON.stringify({ mcpServers: { 'tradingproof-open': { type: 'http', url } } }, null, 2)}</pre>
              </details>
            </div>
            <div className="mt-2.5 rounded-lg bg-[var(--nx-bg-tertiary)] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-text-muted">{t('connect.tryPrompt')}</span>
                <CopyButton text={t('connect.prompt')} label={t('connect.copyPrompt')} doneLabel={t('connect.copied')} />
              </div>
              <p className="mt-1.5 text-[12px] italic leading-snug text-text-primary">{t('connect.prompt')}</p>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-text-muted">{t('connect.tools')}</p>
          </Section>
        </div>
      </div>
    </div>
  )
}
