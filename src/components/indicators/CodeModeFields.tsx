'use client';
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { useUser } from '@clerk/nextjs';
import { Check, Copy, Loader2 } from 'lucide-react';
import { cssVars, fonts, radius } from '@/lib/designTokens';
import { getClerkToken } from '@/lib/layoutsClient';
import type { N3ClientDeps } from '@/lib/n3Client';
import { CODE_LIMITS, CODE_SNIPPETS, CODE_VALIDATE_DEBOUNCE_MS, codeAlgorithmDts, codeByteLength, formatKb, formatLineCol, previewCode, validateCode, type CodePreviewData, type CodeValidation, } from '@/lib/codeAlgorithm';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]';
export type EditorMode = 'formula' | 'code';
export function EditorModeSwitch({ mode, onChange }: {
    mode: EditorMode;
    onChange: (m: EditorMode) => void;
}) {
    const t = useTranslations('common');
    return (<div role="group" aria-label={t('indicators.custom.editor.modeAria')} data-nx-editor-mode={mode} style={{ display: 'inline-flex', borderRadius: radius.lg, overflow: 'hidden', border: `1px solid ${cssVars.border}`, alignSelf: 'flex-start' }}>
      {(['formula', 'code'] as const).map((m) => (<button key={m} type="button" aria-pressed={mode === m} data-nx-editor-mode-option={m} onClick={() => onChange(m)} className={FOCUS_RING} style={{
                border: 'none', cursor: 'pointer', minHeight: 40, padding: '6px 14px', fontSize: 12, fontWeight: 600,
                background: mode === m ? `color-mix(in srgb, ${cssVars.blue} 16%, transparent)` : 'transparent',
                color: mode === m ? cssVars.blue : cssVars.textSec,
            }}>
          {t(m === 'code' ? 'indicators.custom.editor.codeMode' : 'indicators.custom.editor.formulaMode')}
        </button>))}
    </div>);
}
export interface CodeModeViewProps {
    code: string;
    onCodeChange: (code: string) => void;
    onInsertSnippet: (text: string) => void;
    validation: CodeValidation;
    completions: string[];
    onApplyCompletion: (name: string) => void;
    onCopyTypes: () => void;
    typesCopied: boolean;
    editingCode?: boolean;
    textareaRef?: RefObject<HTMLTextAreaElement>;
    onCaretChange?: (caret: number) => void;
}
export function CodeModeView(p: CodeModeViewProps) {
    const t = useTranslations('common');
    const bytes = codeByteLength(p.code);
    const over = bytes > CODE_LIMITS.maxCodeBytes;
    const v = p.validation;
    const label: CSSProperties = {
        display: 'block', fontSize: 11, fontWeight: 700, color: cssVars.textSec,
        textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6,
    };
    const chip: CSSProperties = {
        padding: '4px 10px', borderRadius: radius.full, border: `1px solid ${cssVars.border}`,
        background: cssVars.surfaceHover, color: cssVars.textSec, fontSize: 11, cursor: 'pointer', minHeight: 32,
    };
    const caret = (e: {
        currentTarget: HTMLTextAreaElement;
    }) => p.onCaretChange?.(e.currentTarget.selectionStart ?? 0);
    return (<div data-nx-code-mode style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 11, color: cssVars.textMuted }}>{t('indicators.custom.editor.codeSnippets')}</span>
        {CODE_SNIPPETS.map((s) => (<button key={s.id} type="button" data-nx-code-snippet={s.id} onClick={() => p.onInsertSnippet(s.text)} className={FOCUS_RING} style={chip}>
            {t(`indicators.custom.editor.${s.labelKey}`)}
          </button>))}
      </div>

      
      <div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
          <label htmlFor="nx-custom-code" style={label}>{t('indicators.custom.editor.code')}</label>
          <span data-nx-code-bytes style={{ fontSize: 10.5, fontFamily: fonts.mono, color: over ? cssVars.red : cssVars.textMuted, fontVariantNumeric: 'tabular-nums' }}>
            {t('indicators.custom.editor.codeBytes', { used: formatKb(bytes), max: formatKb(CODE_LIMITS.maxCodeBytes) })}
          </span>
        </div>
        <textarea id="nx-custom-code" ref={p.textareaRef} value={p.code} onChange={(e) => { p.onCodeChange(e.target.value); caret(e); }} onKeyUp={caret} onClick={caret} placeholder={String(t.raw('indicators.custom.editor.codePlaceholder'))} rows={12} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-invalid={v.status === 'invalid' || over} aria-describedby="nx-custom-code-status nx-custom-code-limits" className={FOCUS_RING} style={{
            width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: radius.lg,
            background: cssVars.bg, color: cssVars.text, fontFamily: fonts.mono, fontSize: 12.5, lineHeight: 1.55,
            resize: 'vertical', minHeight: 200, tabSize: 2,
            border: v.status === 'invalid' || over
                ? `1px solid color-mix(in srgb, ${cssVars.red} 60%, transparent)`
                : `1px solid ${cssVars.border}`,
        }}/>

        
        {p.completions.length > 0 && (<div data-nx-code-completions style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 }}>
            <span style={{ fontSize: 11, color: cssVars.textMuted }}>{t('indicators.custom.editor.codeCompletions')}</span>
            {p.completions.map((c) => (<button key={c} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => p.onApplyCompletion(c)} className={FOCUS_RING} style={{ ...chip, fontFamily: fonts.mono, color: cssVars.blue }}>
                {c}
              </button>))}
          </div>)}

        
        <div id="nx-custom-code-status" aria-live="polite" style={{ marginTop: 6, minHeight: 16 }}>
          {v.status === 'validating' && (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: cssVars.textMuted }}>
              <Loader2 size={11} className="animate-spin" aria-hidden/>
              {t('indicators.custom.editor.validating')}
            </span>)}
          {v.status === 'valid' && (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: cssVars.green, flexWrap: 'wrap' }}>
              <Check size={11} aria-hidden/>
              {t('indicators.custom.editor.codeValid')}
              {v.declared && v.declared.outputs.length > 0 && (<span data-nx-code-outputs style={{ color: cssVars.textMuted, fontFamily: fonts.mono }}>
                  {t('indicators.custom.editor.codeOutputs', { names: v.declared.outputs.join(', ') })}
                </span>)}
            </span>)}
          {v.status === 'error' && (<span style={{ fontSize: 11, color: cssVars.amber }}>{t('indicators.custom.editor.validateError')}</span>)}
          {v.status === 'unavailable' && (<span data-nx-code-unavailable style={{ fontSize: 11, color: cssVars.amber }}>{t('n3.errors.sandbox_unavailable')}</span>)}
          {v.status === 'invalid' && (<div role="alert" data-nx-code-error={v.error.code} style={{ fontSize: 11, color: cssVars.red, lineHeight: 1.5 }}>
              {formatLineCol(v.error)
                ? t('indicators.custom.editor.codeErrorAt', {
                    code: t(`indicators.custom.editor.codeErrors.${v.error.code}`),
                    where: formatLineCol(v.error),
                })
                : t(`indicators.custom.editor.codeErrors.${v.error.code}`)}
              {v.error.message && (<div style={{ fontFamily: fonts.mono, color: cssVars.textSec, marginTop: 2, wordBreak: 'break-word' }}>
                  {v.error.message}
                </div>)}
            </div>)}
        </div>
      </div>

      
      <div id="nx-custom-code-limits" style={{ borderRadius: radius.lg, border: `1px solid ${cssVars.border}`, background: cssVars.surface, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span data-nx-code-recalc style={{ fontSize: 11.5, color: cssVars.text, lineHeight: 1.5 }}>
          {t('indicators.custom.editor.codeRecalcNotice')}
        </span>
        <span style={{ fontSize: 10.5, fontWeight: 700, color: cssVars.textSec, textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 2 }}>
          {t('indicators.custom.editor.limits.title')}
        </span>
        <ul data-nx-code-limits style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: cssVars.textMuted, lineHeight: 1.6 }}>
          <li>{t('indicators.custom.editor.limits.source', { kb: CODE_LIMITS.maxCodeBytes / 1024 })}</li>
          <li>{t('indicators.custom.editor.limits.outputs', { count: CODE_LIMITS.maxOutputs })}</li>
          <li>{t('indicators.custom.editor.limits.host', { count: CODE_LIMITS.maxHostSeries })}</li>
          <li>{t('indicators.custom.editor.limits.htf', { count: CODE_LIMITS.maxHtf })}</li>
          <li>{t('indicators.custom.editor.limits.preview', { bars: CODE_LIMITS.maxPreviewBars, ms: CODE_LIMITS.previewBudgetMs })}</li>
        </ul>
      </div>

      
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" data-nx-code-types onClick={p.onCopyTypes} className={FOCUS_RING} title={t('indicators.custom.editor.codeTypesHint')} style={{ ...chip, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {p.typesCopied ? <Check size={12} aria-hidden/> : <Copy size={12} aria-hidden/>}
          {p.typesCopied ? t('indicators.custom.editor.codeTypesCopied') : t('indicators.custom.editor.codeTypes')}
        </button>
        {p.editingCode && (<span style={{ fontSize: 11, color: cssVars.textMuted }}>{t('indicators.custom.editor.codeReadOnlyKind')}</span>)}
      </div>
    </div>);
}
export function CodeRowLockedView({ code }: {
    code: string;
}) {
    const t = useTranslations('common');
    return (<div data-nx-code-locked style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div role="status" style={{
            fontSize: 12, color: cssVars.amber, lineHeight: 1.5,
            border: `1px solid color-mix(in srgb, ${cssVars.amber} 40%, transparent)`,
            borderRadius: radius.lg, padding: '8px 10px',
        }}>
        {t('indicators.custom.editor.codeLocked')}
      </div>
      <label htmlFor="nx-custom-code-locked" style={{
            display: 'block', fontSize: 11, fontWeight: 700, color: cssVars.textSec,
            textTransform: 'uppercase', letterSpacing: '0.06em',
        }}>
        {t('indicators.custom.editor.code')}
      </label>
      <textarea id="nx-custom-code-locked" value={code} readOnly aria-readonly="true" rows={10} spellCheck={false} className={FOCUS_RING} style={{
            width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: radius.lg,
            background: cssVars.bg, color: cssVars.textSec, fontFamily: fonts.mono, fontSize: 12.5, lineHeight: 1.55,
            resize: 'vertical', minHeight: 160, tabSize: 2, border: `1px solid ${cssVars.border}`,
        }}/>
    </div>);
}
export async function copyCodeTypes(locale: string): Promise<boolean> {
    try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(codeAlgorithmDts(locale));
            return true;
        }
    }
    catch { }
    return false;
}
export type CodePreviewState = {
    status: 'idle';
} | {
    status: 'loading';
} | {
    status: 'ready';
    tail: CodePreviewData['tail'];
    stats: CodePreviewData['stats'];
} | {
    status: 'error';
};
export function useCodeValidation(active: boolean, code: string, symbol: string, timeframe: string): {
    validation: CodeValidation;
    preview: CodePreviewState;
} {
    const { user } = useUser();
    const userRef = useRef<typeof user>(user);
    userRef.current = user;
    const depsRef = useRef<N3ClientDeps>({ getToken: () => getClerkToken(userRef.current) });
    const seqRef = useRef(0);
    const [validation, setValidation] = useState<CodeValidation>({ status: 'idle' });
    const [preview, setPreview] = useState<CodePreviewState>({ status: 'idle' });
    const symRef = useRef({ symbol, timeframe });
    symRef.current = { symbol, timeframe };
    useEffect(() => {
        const seq = ++seqRef.current;
        if (!active || code.trim().length === 0) {
            setValidation((prev) => (prev.status === 'idle' ? prev : { status: 'idle' }));
            setPreview((prev) => (prev.status === 'idle' ? prev : { status: 'idle' }));
            return;
        }
        setValidation({ status: 'validating' });
        const timer = window.setTimeout(async () => {
            const v = await validateCode(depsRef.current, code);
            if (seqRef.current !== seq)
                return;
            if (v.status !== 'valid') {
                setValidation(v);
                setPreview({ status: 'idle' });
                return;
            }
            setValidation(v);
            setPreview({ status: 'loading' });
            const pv = await previewCode(depsRef.current, { code, symbol: symRef.current.symbol, timeframe: symRef.current.timeframe });
            if (seqRef.current !== seq)
                return;
            if (pv.status === 'ready') {
                setPreview({ status: 'ready', tail: pv.data.tail, stats: pv.data.stats });
            }
            else if (pv.status === 'invalid') {
                setValidation({ status: 'invalid', error: pv.error });
                setPreview({ status: 'idle' });
            }
            else if (pv.status === 'unavailable') {
                setValidation({ status: 'unavailable' });
                setPreview({ status: 'idle' });
            }
            else {
                setPreview({ status: 'error' });
            }
        }, CODE_VALIDATE_DEBOUNCE_MS);
        return () => window.clearTimeout(timer);
    }, [active, code]);
    return { validation, preview };
}
