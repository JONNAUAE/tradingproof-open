'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Check, Loader2, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { portalToBody } from '@/components/portalToBody';
import { PromptChip, ProofPromptActions } from './PromptChip';
import { useChartStore } from '@/stores/chartStore';
import { useTier } from '@/hooks/useTier';
import { useAskProof } from '@/hooks/useAskProof';
import { useN3Capability } from '@/stores/n3CapabilitiesStore';
import { cssVars, fonts } from '@/lib/designTokens';
import type { CustomIndicatorRow, UseCustomIndicatorsReturn } from '@/hooks/useCustomIndicators';
import { VALIDATE_DEBOUNCE_MS, applySuggestion, sparklineSegments, formatStatNumber, customIndicatorDefaultColor, } from '@/lib/customIndicatorEditor';
import { applyCompletion, buildCodeIndicatorPayload, codeCompletions, completionContext, formatLineCol, insertSnippet, isCodeRow, parseCodeError, } from '@/lib/codeAlgorithm';
import { parseN3Error, n3ErrorText } from '@/lib/n3Errors';
import { CodeModeView, CodeRowLockedView, EditorModeSwitch, copyCodeTypes, useCodeValidation, type EditorMode } from './CodeModeFields';
import { invalidateCodeSeries } from '@/hooks/useCodeIndicatorSeries';
import { compileFormula, PUBLIC_REGISTRY } from '@tp/indicators';
import { toCatalogTimeframe } from '@tp/types';
import { detectDrawKinds, drawHiddenKinds, drawPlacementOf, mergeStyleForSave, outputDraftFromStored, toggleDrawKind, zoneDraftFromStored, zoneIssues, type DrawPlacement, type DrawTypeKind, type OutputStyleDraft, type ZoneDraft, } from '@/lib/indicatorOutputStyle';
import { DrawObjectsSection, DrawPlacementSection, OutputStylesSection, ZonesSection } from './OutputStyleFields';
function formulaOutputs(src: string): string[] | null {
    const trimmed = typeof src === 'string' ? src.trim() : '';
    if (trimmed.length === 0)
        return null;
    try {
        const r = compileFormula(trimmed, PUBLIC_REGISTRY);
        return r.ok ? r.formula.outputNames.slice() : null;
    }
    catch {
        return null;
    }
}
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]';
const SPARK_W = 260;
const SPARK_H = 56;
interface FormulaErrorView {
    code?: string;
    position?: number;
    token?: string;
    hint?: string;
    suggestions?: string[];
}
interface PreviewStats {
    min: number | null;
    max: number | null;
    nulls: number;
    last: number | null;
}
type ValidationState = {
    status: 'idle';
} | {
    status: 'validating';
} | {
    status: 'valid';
} | {
    status: 'invalid';
    error: FormulaErrorView;
} | {
    status: 'error';
};
type PreviewState = {
    status: 'idle';
} | {
    status: 'loading';
} | {
    status: 'ready';
    tail: Array<{
        time: number;
        value: number | null;
    }>;
    stats: PreviewStats;
} | {
    status: 'error';
};
export interface CustomIndicatorEditorProps {
    open: boolean;
    editing: CustomIndicatorRow | null;
    api: UseCustomIndicatorsReturn;
    onClose: () => void;
}
export function CustomIndicatorEditor({ open, editing, api, onClose }: CustomIndicatorEditorProps) {
    const t = useTranslations('common');
    const locale = useLocale();
    const { canAccessCustomScripting, tier } = useTier();
    const symbol = useChartStore(s => s.symbol);
    const timeframe = toCatalogTimeframe(useChartStore(s => s.timeframe));
    const n3 = useN3Capability('composites');
    const mcpOpenTiers = useN3Capability('mcpOpenTiers');
    const { canAskProof, askProof } = useAskProof();
    const defaultColor = customIndicatorDefaultColor(n3);
    const sandbox = useN3Capability('sandbox');
    const [name, setName] = useState('');
    const [formula, setFormula] = useState('');
    const [color, setColor] = useState<string>(defaultColor);
    const [display, setDisplay] = useState<'overlay' | 'pane'>('pane');
    const [revealForm, setRevealForm] = useState(false);
    const [validation, setValidation] = useState<ValidationState>({ status: 'idle' });
    const [preview, setPreview] = useState<PreviewState>({ status: 'idle' });
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<{
        key: string;
        values?: Record<string, any>;
    } | null>(null);
    const [deleteArm, setDeleteArm] = useState(false);
    const [inUseNames, setInUseNames] = useState<string[] | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [mode, setMode] = useState<EditorMode>('formula');
    const [code, setCode] = useState('');
    const [codeCaret, setCodeCaret] = useState(0);
    const [typesCopied, setTypesCopied] = useState(false);
    const [codeSaveError, setCodeSaveError] = useState<string | null>(null);
    const [outputDrafts, setOutputDrafts] = useState<Record<string, OutputStyleDraft>>({});
    const [zoneDrafts, setZoneDrafts] = useState<ZoneDraft[]>([]);
    const [drawHidden, setDrawHidden] = useState<DrawTypeKind[]>([]);
    const [drawPlacement, setDrawPlacement] = useState<DrawPlacement>('overlay');
    const [knownOutputs, setKnownOutputs] = useState<string[]>([]);
    const nameInputRef = useRef<HTMLInputElement>(null);
    const formulaRef = useRef<HTMLTextAreaElement>(null);
    const codeRef = useRef<HTMLTextAreaElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const seqRef = useRef(0);
    const isEditing = editing !== null;
    const codeMode = sandbox && mode === 'code';
    const codeRowLocked = isEditing && isCodeRow(editing) && !sandbox;
    const { validation: codeValidation, preview: codePreview } = useCodeValidation(open && codeMode, code, symbol, timeframe);
    useEffect(() => {
        if (!open)
            return;
        setName(editing?.name ?? '');
        setFormula(editing?.formula ?? '');
        setColor(editing?.style?.color ?? defaultColor);
        setDisplay(editing?.style?.display === 'overlay' ? 'overlay' : 'pane');
        setRevealForm(editing !== null);
        setValidation({ status: 'idle' });
        setPreview({ status: 'idle' });
        setSaving(false);
        setSaveError(null);
        setDeleteArm(false);
        setInUseNames(null);
        setDeleting(false);
        setMode(isCodeRow(editing) ? 'code' : 'formula');
        setCode(isCodeRow(editing) && typeof editing?.code === 'string' ? editing.code : '');
        setCodeCaret(0);
        setTypesCopied(false);
        setCodeSaveError(null);
        const st = editing?.style ?? null;
        const storedOutputs = st && typeof st.outputs === 'object' && st.outputs !== null ? st.outputs : {};
        const drafts: Record<string, OutputStyleDraft> = {};
        for (const [n, v] of Object.entries(storedOutputs))
            drafts[n] = outputDraftFromStored(n, v);
        setOutputDrafts(drafts);
        setZoneDrafts(Array.isArray(st?.zones) ? st!.zones!.map(zoneDraftFromStored) : []);
        setDrawHidden(drawHiddenKinds(st));
        setDrawPlacement(drawPlacementOf(st));
        setKnownOutputs(isCodeRow(editing)
            ? (Array.isArray(editing?.outputs) ? editing!.outputs!.filter((o): o is string => typeof o === 'string') : [])
            : (formulaOutputs(editing?.formula ?? '') ?? []));
        seqRef.current++;
        const id = window.setTimeout(() => {
            if (editing !== null)
                nameInputRef.current?.focus();
        }, 50);
        return () => window.clearTimeout(id);
    }, [open, editing]);
    useEffect(() => {
        if (!open)
            return;
        if (codeMode)
            return;
        if (codeRowLocked)
            return;
        const src = formula.trim();
        if (src.length === 0) {
            setValidation({ status: 'idle' });
            setPreview({ status: 'idle' });
            return;
        }
        const seq = ++seqRef.current;
        setValidation({ status: 'validating' });
        const timer = window.setTimeout(async () => {
            const res = await api.validate(src);
            if (seqRef.current !== seq)
                return;
            if (res.status !== 200) {
                setValidation({ status: 'error' });
                setPreview({ status: 'idle' });
                return;
            }
            if (res.body?.valid !== true) {
                const err: FormulaErrorView = (res.body?.error && typeof res.body.error === 'object') ? res.body.error : {};
                setValidation({ status: 'invalid', error: err });
                setPreview({ status: 'idle' });
                return;
            }
            setValidation({ status: 'valid' });
            setPreview({ status: 'loading' });
            const pv = await api.preview(src, symbol, timeframe, { limit: 300 });
            if (seqRef.current !== seq)
                return;
            if (pv.status === 200 && pv.body?.ok === true && Array.isArray(pv.body?.tail)) {
                setPreview({ status: 'ready', tail: pv.body.tail, stats: pv.body.stats ?? { min: null, max: null, nulls: 0, last: null } });
            }
            else {
                setPreview({ status: 'error' });
            }
        }, VALIDATE_DEBOUNCE_MS);
        return () => window.clearTimeout(timer);
    }, [open, formula, api.validate, api.preview, codeMode, codeRowLocked]);
    const activePreview: PreviewState = codeMode ? codePreview : preview;
    const stylesOn = (sandbox || n3) && !codeRowLocked;
    const liveOutputs = useMemo<string[] | null>(() => {
        if (!open || !stylesOn)
            return null;
        if (codeMode) {
            return codeValidation.status === 'valid' && codeValidation.declared ? codeValidation.declared.outputs : null;
        }
        return formulaOutputs(formula);
    }, [open, stylesOn, codeMode, codeValidation, formula]);
    useEffect(() => {
        if (liveOutputs === null)
            return;
        setKnownOutputs((prev) => (sameList(prev, liveOutputs) ? prev : liveOutputs.slice()));
    }, [liveOutputs]);
    const shownDrafts = useMemo(() => {
        const out: Record<string, OutputStyleDraft> = {};
        for (const n of knownOutputs)
            out[n] = outputDrafts[n] ?? outputDraftFromStored(n, null);
        return out;
    }, [knownOutputs, outputDrafts]);
    const drawKinds = useMemo(() => (codeMode ? detectDrawKinds(code) : []), [codeMode, code]);
    const zonesValid = !stylesOn || zoneDrafts.every((z) => zoneIssues(z, knownOutputs).length === 0);
    const placementShown = stylesOn && codeMode;
    const paneForced = placementShown && drawPlacement === 'pane';
    const effectiveDisplay: 'overlay' | 'pane' = paneForced ? 'pane' : display;
    const buildStyle = () => mergeStyleForSave(editing?.style, {
        color,
        display: effectiveDisplay,
        ...(stylesOn ? { outputs: { names: knownOutputs, drafts: shownDrafts }, zones: zoneDrafts } : {}),
        ...(placementShown ? { drawHide: drawHidden, drawPlacement } : {}),
    });
    const canSave = (codeMode ? codeValidation.status === 'valid' : validation.status === 'valid') && zonesValid;
    const saveEnabled = canSave && !codeRowLocked;
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const ctx = canvas.getContext('2d');
        if (!ctx)
            return;
        const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
        canvas.width = SPARK_W * dpr;
        canvas.height = SPARK_H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, SPARK_W, SPARK_H);
        if (activePreview.status !== 'ready')
            return;
        const segments = sparklineSegments(activePreview.tail, SPARK_W, SPARK_H, 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        for (const seg of segments) {
            if (seg.length === 0)
                continue;
            ctx.beginPath();
            ctx.moveTo(seg[0].x, seg[0].y);
            for (let i = 1; i < seg.length; i++)
                ctx.lineTo(seg[i].x, seg[i].y);
            if (seg.length === 1)
                ctx.lineTo(seg[0].x + 0.5, seg[0].y);
            ctx.stroke();
        }
    }, [activePreview, color, open, revealForm]);
    const handleSave = useCallback(async () => {
        if (saving)
            return;
        if (codeRowLocked)
            return;
        if (!zonesValid)
            return;
        setSaveError(null);
        const trimmedName = name.trim();
        if (trimmedName.length === 0) {
            setSaveError({ key: 'editor.nameRequired' });
            nameInputRef.current?.focus();
            return;
        }
        if (codeMode) {
            setCodeSaveError(null);
            if (codeValidation.status !== 'valid') {
                codeRef.current?.focus();
                return;
            }
            setSaving(true);
            const payload = buildCodeIndicatorPayload({ name: trimmedName, code, color, display: effectiveDisplay, style: buildStyle() });
            const res = isEditing
                ? await api.update(editing!.id, payload)
                : await api.create(payload);
            setSaving(false);
            if (res.status === 200 || res.status === 201) {
                if (isEditing)
                    invalidateCodeSeries(editing!.id);
                onClose();
                return;
            }
            if (res.status === 409 && res.body?.error === 'custom_indicator_cap_reached') {
                setSaveError({ key: 'editor.capReached', values: { cap: res.body?.cap ?? 25 } });
                return;
            }
            const n3err = parseN3Error(res.body);
            const codeErr = n3err?.code === 'sandbox_error' ? parseCodeError(n3err) : null;
            if (codeErr) {
                const where = formatLineCol(codeErr);
                const label = t(`indicators.custom.editor.codeErrors.${codeErr.code}`);
                setCodeSaveError(where ? t('indicators.custom.editor.codeErrorAt', { code: label, where }) : label);
                return;
            }
            if (n3err) {
                setCodeSaveError(n3ErrorText(t, n3err));
                return;
            }
            setSaveError({ key: 'editor.errorSave' });
            return;
        }
        if (validation.status !== 'valid') {
            formulaRef.current?.focus();
            return;
        }
        setSaving(true);
        const payload = {
            name: trimmedName,
            formula: formula.trim(),
            style: buildStyle(),
        };
        const res = isEditing
            ? await api.update(editing!.id, payload)
            : await api.create(payload);
        setSaving(false);
        if (res.status === 200 || res.status === 201) {
            onClose();
            return;
        }
        if (res.status === 409 && res.body?.error === 'custom_indicator_cap_reached') {
            setSaveError({ key: 'editor.capReached', values: { cap: res.body?.cap ?? 25 } });
            return;
        }
        if (res.status === 400 && res.body?.error === 'formula_invalid') {
            const err: FormulaErrorView = (res.body?.formulaError && typeof res.body.formulaError === 'object') ? res.body.formulaError : {};
            setValidation({ status: 'invalid', error: err });
            return;
        }
        setSaveError({ key: 'editor.errorSave' });
    }, [saving, name, formula, color, display, validation.status, isEditing, editing, api, onClose, codeMode, codeValidation.status, code, t, codeRowLocked, stylesOn, knownOutputs, shownDrafts, zoneDrafts, drawHidden, drawPlacement, effectiveDisplay, zonesValid]);
    const focusCodeAt = useCallback((caret: number) => {
        window.setTimeout(() => {
            const el = codeRef.current;
            if (!el)
                return;
            el.focus();
            try {
                el.setSelectionRange(caret, caret);
            }
            catch { }
        }, 0);
    }, []);
    const onInsertSnippet = useCallback((text: string) => {
        const next = insertSnippet(code, codeCaret, text);
        setCode(next.code);
        setCodeCaret(next.caret);
        focusCodeAt(next.caret);
    }, [code, codeCaret, focusCodeAt]);
    const completion = completionContext(code, codeCaret);
    const completions = codeMode && completion.prefix.length >= 2 ? codeCompletions(completion.prefix) : [];
    const onApplyCompletion = useCallback((nameToInsert: string) => {
        const ctx = completionContext(code, codeCaret);
        const next = applyCompletion(code, ctx.start, codeCaret, nameToInsert);
        setCode(next.code);
        setCodeCaret(next.caret);
        focusCodeAt(next.caret);
    }, [code, codeCaret, focusCodeAt]);
    const onCopyTypes = useCallback(() => {
        void copyCodeTypes(locale).then((ok) => {
            if (!ok)
                return;
            setTypesCopied(true);
            window.setTimeout(() => setTypesCopied(false), 2000);
        });
    }, [locale]);
    const handleDelete = useCallback(async (force: boolean) => {
        if (!isEditing || deleting)
            return;
        setDeleting(true);
        const res = await api.remove(editing!.id, { force });
        setDeleting(false);
        if (res.status === 200) {
            invalidateCodeSeries(editing!.id);
            onClose();
            return;
        }
        if (res.status === 409 && Array.isArray(res.body?.strategies)) {
            setInUseNames(res.body.strategies);
            setDeleteArm(false);
            return;
        }
        setSaveError({ key: 'editor.errorSave' });
    }, [isEditing, deleting, api, editing, onClose]);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);
    if (!open)
        return null;
    if (!canAccessCustomScripting)
        return null;
    const formulaError = validation.status === 'invalid' ? validation.error : null;
    const emptyMode = !isEditing && !revealForm && formula.trim().length === 0;
    const labelStyle: React.CSSProperties = {
        display: 'block', fontSize: 11, fontWeight: 700, color: cssVars.textSec,
        textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6,
    };
    const inputStyle: React.CSSProperties = {
        width: '100%', boxSizing: 'border-box',
        padding: '10px 12px', minHeight: 44,
        borderRadius: 8,
        background: cssVars.bg,
        border: `1px solid ${cssVars.border}`,
        color: cssVars.text, fontSize: 13,
    };
    return portalToBody(<div role="dialog" aria-modal="true" aria-labelledby="nx-custom-editor-title" style={{
            position: 'fixed', inset: 0, zIndex: 260,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 16,
        }}>
      
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)' }}/>

      <GlassSurface strong rounded="xl" style={{
            position: 'relative', width: '100%', maxWidth: 480,
            maxHeight: 'min(88vh, 720px)', overflowY: 'auto',
            padding: 20,
        }}>
        
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div id="nx-custom-editor-title" style={{ fontSize: 15, fontWeight: 700, color: cssVars.text, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span aria-hidden style={{ color: n3 ? cssVars.violet : cssVars.proGold }}>✦</span>
            {isEditing ? t('indicators.custom.editor.titleEdit') : t('indicators.custom.editor.titleNew')}
          </div>
          <button onClick={onClose} className={FOCUS_RING} aria-label={t('indicators.custom.editor.close')} style={{
            width: 32, height: 32, border: 'none', background: 'transparent',
            color: cssVars.textSec, cursor: 'pointer', borderRadius: 6,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
            <X size={16}/>
          </button>
        </div>

        {emptyMode ? (<div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '18px 6px 10px', textAlign: 'center' }}>
            <div style={{ fontSize: 13, color: cssVars.textSec, lineHeight: 1.5, maxWidth: 360 }}>
              {n3
                ? t(canAskProof ? 'indicators.custom.editor.askProofHint' : 'indicators.custom.editor.copyPromptHint')
                : t('indicators.custom.editor.askClaudeHint')}
            </div>
            {n3 ? (<ProofPromptActions emphasis="primary" prompt={t('indicators.custom.editor.askClaudePrompt')} canAskProof={canAskProof} onAskProof={() => {
                    if (!askProof(t('indicators.custom.editor.askClaudePrompt')))
                        return;
                    onClose();
                    useChartStore.getState().setIndicatorPanelOpen(false);
                }} tier={tier} mcpOpenTiers={mcpOpenTiers}/>) : (<PromptChip primary prompt={t('indicators.custom.editor.askClaudePrompt')} label={t('indicators.custom.askClaude')}/>)}
            <button onClick={() => {
                setRevealForm(true);
                window.setTimeout(() => formulaRef.current?.focus(), 50);
            }} className={FOCUS_RING} style={{
                border: 'none', background: 'transparent',
                color: cssVars.textMuted, fontSize: 12, cursor: 'pointer',
                textDecoration: 'underline', textUnderlineOffset: 3,
                minHeight: 44, padding: '4px 12px', borderRadius: 6,
            }}>
              {t('indicators.custom.editor.writeMyself')}
            </button>
            
            {sandbox && (<button type="button" data-nx-write-code onClick={() => {
                    setMode('code');
                    setRevealForm(true);
                    window.setTimeout(() => codeRef.current?.focus(), 50);
                }} className={FOCUS_RING} style={{
                    border: 'none', background: 'transparent',
                    color: cssVars.textMuted, fontSize: 12, cursor: 'pointer',
                    textDecoration: 'underline', textUnderlineOffset: 3,
                    minHeight: 44, padding: '4px 12px', borderRadius: 6,
                }}>
                {t('indicators.custom.editor.writeCode')}
              </button>)}
          </div>) : (<div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            
            <div>
              <label htmlFor="nx-custom-name" style={labelStyle}>
                {t('indicators.custom.editor.name')}
              </label>
              <input id="nx-custom-name" ref={nameInputRef} type="text" value={name} maxLength={120} onChange={e => setName(e.target.value)} placeholder={t('indicators.custom.editor.namePlaceholder')} className={FOCUS_RING} style={inputStyle}/>
            </div>

            
            {sandbox && !isEditing && (<EditorModeSwitch mode={mode} onChange={setMode}/>)}

            {codeRowLocked ? (<CodeRowLockedView code={typeof editing?.code === 'string' ? editing.code : ''}/>) : codeMode ? (<CodeModeView code={code} onCodeChange={(v) => { setCode(v); setCodeSaveError(null); }} onInsertSnippet={onInsertSnippet} validation={codeValidation} completions={completions} onApplyCompletion={onApplyCompletion} onCopyTypes={onCopyTypes} typesCopied={typesCopied} editingCode={isEditing} textareaRef={codeRef} onCaretChange={setCodeCaret}/>) : (<div>
              <label htmlFor="nx-custom-formula" style={labelStyle}>
                {t('indicators.custom.editor.formula')}
              </label>
              <textarea id="nx-custom-formula" ref={formulaRef} value={formula} onChange={e => setFormula(e.target.value)} placeholder={t('indicators.custom.editor.formulaPlaceholder')} rows={3} spellCheck={false} aria-invalid={validation.status === 'invalid'} aria-describedby="nx-custom-formula-status" className={FOCUS_RING} style={{
                    ...inputStyle,
                    fontFamily: fonts.mono,
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    resize: 'vertical',
                    minHeight: 72,
                    ...(validation.status === 'invalid'
                        ? { border: `1px solid color-mix(in srgb, ${cssVars.red} 60%, transparent)` }
                        : {}),
                }}/>
              
              <div id="nx-custom-formula-status" aria-live="polite" style={{ marginTop: 6, minHeight: 16 }}>
                {validation.status === 'validating' && (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: cssVars.textMuted }}>
                    <Loader2 size={11} className="animate-spin" aria-hidden/>
                    {t('indicators.custom.editor.validating')}
                  </span>)}
                {validation.status === 'valid' && (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: cssVars.green }}>
                    <Check size={11} aria-hidden/>
                    {t('indicators.custom.editor.valid')}
                  </span>)}
                {validation.status === 'error' && (<span style={{ fontSize: 11, color: cssVars.amber }}>
                    {t('indicators.custom.editor.validateError')}
                  </span>)}
                {formulaError && (<div style={{ fontSize: 11, color: cssVars.red, lineHeight: 1.5 }}>
                    <span style={{ fontFamily: fonts.mono }}>
                      {typeof formulaError.position === 'number' ? `[${formulaError.position}] ` : ''}
                    </span>
                    {formulaError.hint ?? formulaError.code ?? 'invalid formula'}
                    {Array.isArray(formulaError.suggestions) && formulaError.suggestions.length > 0 && (<div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 }}>
                        <span style={{ color: cssVars.textMuted }}>
                          {t('indicators.custom.editor.suggestion')}
                        </span>
                        {formulaError.suggestions.slice(0, 5).map(sug => (<button key={sug} onClick={() => {
                                setFormula(f => applySuggestion(f, formulaError.position ?? 0, formulaError.token, sug));
                                formulaRef.current?.focus();
                            }} className={FOCUS_RING} style={{
                                padding: '3px 10px', borderRadius: 999,
                                border: `1px solid ${cssVars.border}`,
                                background: cssVars.surfaceHover,
                                color: cssVars.blue, fontSize: 11, fontFamily: fonts.mono,
                                cursor: 'pointer',
                            }}>
                            {sug}
                          </button>))}
                      </div>)}
                  </div>)}
              </div>
            </div>)}

            
            <div>
              <div style={labelStyle}>
                {t('indicators.custom.editor.preview')}
                <span style={{ marginLeft: 6, textTransform: 'none', letterSpacing: 0, fontWeight: 500, color: cssVars.textMuted }}>
                  {symbol.toUpperCase()} · {timeframe}
                </span>
              </div>
              <div style={{
                borderRadius: 8,
                border: `1px solid ${cssVars.border}`,
                background: cssVars.bg,
                padding: '8px 10px',
                display: 'flex', flexDirection: 'column', gap: 6,
            }}>
                {activePreview.status === 'ready' ? (<>
                    <canvas ref={canvasRef} style={{ width: '100%', maxWidth: SPARK_W, height: SPARK_H, display: 'block' }} role="img" aria-label={t('indicators.custom.editor.preview')}/>
                    <div style={{ fontSize: 10.5, color: cssVars.textMuted, fontVariantNumeric: 'tabular-nums' }}>
                      {t('indicators.custom.editor.previewStats', {
                    min: formatStatNumber(activePreview.stats.min),
                    max: formatStatNumber(activePreview.stats.max),
                    last: formatStatNumber(activePreview.stats.last),
                })}
                    </div>
                  </>) : (<div style={{ fontSize: 11, color: cssVars.textMuted, minHeight: SPARK_H, display: 'flex', alignItems: 'center', gap: 6 }}>
                    {activePreview.status === 'loading' && <Loader2 size={11} className="animate-spin" aria-hidden/>}
                    {activePreview.status === 'error'
                    ? t('indicators.custom.editor.previewError')
                    : t('indicators.custom.editor.previewEmpty')}
                  </div>)}
              </div>
            </div>

            
            <div>
              <div style={labelStyle}>{t('indicators.custom.editor.style')}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <label style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                fontSize: 12, color: cssVars.textSec, cursor: 'pointer',
                minHeight: 44,
            }}>
                  <span style={{
                width: 22, height: 22, borderRadius: '50%',
                background: color,
                border: '1.5px solid rgba(255,255,255,0.25)',
                display: 'inline-block', position: 'relative', overflow: 'hidden',
            }}>
                    <input type="color" value={color} onChange={e => setColor(e.target.value)} aria-label={t('indicators.custom.editor.color')} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}/>
                  </span>
                  {t('indicators.custom.editor.color')}
                </label>

                <div role="group" aria-label={t('indicators.custom.editor.display')} style={{
                display: 'inline-flex', borderRadius: 8, overflow: 'hidden',
                border: `1px solid ${cssVars.border}`,
            }}>
                  {(['overlay', 'pane'] as const).map(opt => {
                const lockedOut = paneForced && opt === 'overlay';
                return (<button key={opt} type="button" onClick={() => { if (!lockedOut)
                    setDisplay(opt); }} aria-pressed={effectiveDisplay === opt} disabled={lockedOut} data-nx-display-option={opt} title={lockedOut ? t('indicators.custom.editor.placement.paneForcesDisplay') : undefined} className={FOCUS_RING} style={{
                        border: 'none', cursor: lockedOut ? 'not-allowed' : 'pointer',
                        opacity: lockedOut ? 0.45 : 1,
                        minHeight: 44, padding: '8px 14px',
                        fontSize: 12, fontWeight: 600,
                        background: effectiveDisplay === opt
                            ? `color-mix(in srgb, ${cssVars.blue} 16%, transparent)`
                            : 'transparent',
                        color: effectiveDisplay === opt ? cssVars.blue : cssVars.textSec,
                    }}>
                      {t(`indicators.custom.editor.${opt}`)}
                    </button>);
            })}
                </div>
              </div>
              {paneForced && (<div data-nx-pane-forces-display style={{ fontSize: 11, color: cssVars.textMuted, marginTop: 6 }}>
                  {t('indicators.custom.editor.placement.paneForcesDisplay')}
                </div>)}
            </div>

            
            {stylesOn && (<OutputStylesSection names={knownOutputs} drafts={shownDrafts} display={effectiveDisplay} onChange={(d) => setOutputDrafts((prev) => ({ ...prev, [d.name]: d }))}/>)}
            {stylesOn && (<ZonesSection zones={zoneDrafts} outputs={knownOutputs} onChange={setZoneDrafts}/>)}
            {stylesOn && codeMode && (<DrawObjectsSection kinds={drawKinds} hidden={drawHidden} onToggle={(k) => setDrawHidden((prev) => toggleDrawKind(prev, k))}/>)}
            {placementShown && (<DrawPlacementSection value={drawPlacement} onChange={setDrawPlacement} idPrefix="nx-editor-draw-placement"/>)}

            
            {saveError && (<div role="alert" style={{ fontSize: 12, color: cssVars.red }}>
                {t(`indicators.custom.${saveError.key}`, saveError.values as any)}
              </div>)}
            {codeMode && codeSaveError && (<div role="alert" data-nx-code-save-error style={{ fontSize: 12, color: cssVars.red }}>
                {codeSaveError}
              </div>)}
            {inUseNames && (<div role="alert" style={{
                    fontSize: 12, color: cssVars.amber, lineHeight: 1.5,
                    border: `1px solid color-mix(in srgb, ${cssVars.amber} 40%, transparent)`,
                    borderRadius: 8, padding: '8px 10px',
                    display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start',
                }}>
                {t('indicators.custom.editor.deleteInUse', { names: inUseNames.join(', ') })}
                <button onClick={() => void handleDelete(true)} disabled={deleting} className={FOCUS_RING} style={{
                    border: `1px solid color-mix(in srgb, ${cssVars.red} 55%, transparent)`,
                    background: 'transparent', color: cssVars.red,
                    borderRadius: 8, minHeight: 44, padding: '8px 14px',
                    fontSize: 12, fontWeight: 600, cursor: deleting ? 'wait' : 'pointer',
                }}>
                  {t('indicators.custom.editor.forceDelete')}
                </button>
              </div>)}

            
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 2 }}>
              {isEditing && (deleteArm ? (<button onClick={() => void handleDelete(false)} disabled={deleting} className={FOCUS_RING} style={{
                    border: `1px solid color-mix(in srgb, ${cssVars.red} 55%, transparent)`,
                    background: `color-mix(in srgb, ${cssVars.red} 12%, transparent)`,
                    color: cssVars.red, borderRadius: 8,
                    minHeight: 44, padding: '8px 14px',
                    fontSize: 12, fontWeight: 700, cursor: deleting ? 'wait' : 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                }}>
                    <Trash2 size={13} aria-hidden/>
                    {t('indicators.custom.editor.confirmDelete')}
                  </button>) : (<button onClick={() => setDeleteArm(true)} className={FOCUS_RING} aria-label={t('indicators.custom.editor.delete')} style={{
                    border: 'none', background: 'transparent',
                    color: cssVars.textMuted, borderRadius: 8,
                    minHeight: 44, minWidth: 44, padding: '8px 10px',
                    fontSize: 12, cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                }}>
                    <Trash2 size={13} aria-hidden/>
                    {t('indicators.custom.editor.delete')}
                  </button>))}
              <div style={{ flex: 1 }}/>
              <button onClick={onClose} className={FOCUS_RING} style={{
                border: `1px solid ${cssVars.border}`, background: 'transparent',
                color: cssVars.textSec, borderRadius: 8,
                minHeight: 44, padding: '8px 16px',
                fontSize: 12, fontWeight: 600, cursor: 'pointer',
            }}>
                {t('indicators.custom.editor.cancel')}
              </button>
              <button onClick={() => void handleSave()} disabled={saving || !saveEnabled} data-nx-editor-save className={FOCUS_RING} style={{
                border: 'none',
                background: saveEnabled && !saving
                    ? cssVars.blue
                    : `color-mix(in srgb, ${cssVars.blue} 35%, transparent)`,
                color: cssVars.onAccent, borderRadius: 8,
                minHeight: 44, padding: '8px 18px',
                fontSize: 12, fontWeight: 700,
                cursor: saving || !saveEnabled ? 'not-allowed' : 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 6,
            }}>
                {saving && <Loader2 size={13} className="animate-spin" aria-hidden/>}
                {saving
                ? t('indicators.custom.editor.saving')
                : isEditing ? t('indicators.custom.editor.save') : t('indicators.custom.editor.create')}
              </button>
            </div>
          </div>)}
      </GlassSurface>
    </div>);
}
