'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy } from 'lucide-react';
import { cssVars } from '@/lib/designTokens';
import { CalibrationCross } from '@/components/ui/proof-brand';
import { shouldShowMcpQuantNote } from '@/lib/customIndicatorEditor';
const TOAST_MS = 1800;
async function copyToClipboard(text: string): Promise<void> {
    try {
        await navigator.clipboard.writeText(text);
        return;
    }
    catch { }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
        }
        catch { }
        document.body.removeChild(ta);
    }
    catch { }
}
export interface PromptChipProps {
    prompt: string;
    label?: string;
    primary?: boolean;
    style?: React.CSSProperties;
    glyph?: ReactNode;
    copiedLabel?: string;
    title?: string;
}
export function PromptChip({ prompt, label, primary = false, style, glyph, copiedLabel, title }: PromptChipProps) {
    const t = useTranslations('common');
    const [copied, setCopied] = useState(false);
    const timerRef = useRef<number | null>(null);
    useEffect(() => () => {
        if (timerRef.current !== null)
            window.clearTimeout(timerRef.current);
    }, []);
    const onCopy = useCallback(async () => {
        await copyToClipboard(prompt);
        setCopied(true);
        if (timerRef.current !== null)
            window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setCopied(false), TOAST_MS);
    }, [prompt]);
    return (<span style={{ position: 'relative', display: 'inline-flex', ...style }}>
      <button type="button" onClick={onCopy} title={title} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]" style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            minHeight: 44,
            padding: '10px 16px',
            borderRadius: 999,
            cursor: 'pointer',
            background: primary
                ? 'color-mix(in srgb, var(--nx-pro-gold) 14%, var(--nx-glass-bg-strong))'
                : 'var(--nx-glass-bg)',
            border: `1px solid ${primary ? 'color-mix(in srgb, var(--nx-pro-gold) 45%, transparent)' : 'var(--nx-glass-border)'}`,
            boxShadow: 'var(--nx-glass-shadow)',
            backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            color: primary ? cssVars.proGold : cssVars.text,
            fontSize: 12, fontWeight: 600, textAlign: 'left',
            transition: 'background var(--nx-dur-fast) var(--nx-ease-out), border-color var(--nx-dur-fast) var(--nx-ease-out)',
        }}>
        {glyph !== undefined
            ? <span aria-hidden style={{ display: 'inline-flex', lineHeight: 1, flexShrink: 0 }}>{glyph}</span>
            : <span aria-hidden style={{ fontSize: 13, lineHeight: 1, color: cssVars.proGold, flexShrink: 0 }}>✦</span>}
        <span style={{ minWidth: 0 }}>{label ?? prompt}</span>
      </button>

      
      <span role="status" aria-live="polite" style={{
            position: 'absolute', left: '50%', bottom: 'calc(100% + 8px)', zIndex: 250,
            transform: `translateX(-50%) translateY(${copied ? 0 : 6}px)`,
            opacity: copied ? 1 : 0,
            pointerEvents: 'none',
            transition: copied
                ? 'opacity var(--nx-dur-base) var(--nx-ease-out), transform var(--nx-dur-base) var(--nx-ease-out)'
                : 'opacity var(--nx-dur-fast) ease-in, transform var(--nx-dur-fast) ease-in',
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '6px 12px', borderRadius: 10,
            background: 'var(--nx-glass-bg-strong)',
            backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            border: '1px solid var(--nx-glass-border)',
            boxShadow: 'var(--nx-glass-shadow)',
            color: cssVars.text, fontSize: 11, fontWeight: 600,
            whiteSpace: 'nowrap',
        }}>
        {glyph !== undefined
            ? <Check size={11} aria-hidden style={{ color: cssVars.green }}/>
            : <span aria-hidden style={{ color: cssVars.proGold }}>✦</span>}
        {copied ? (copiedLabel ?? t('promptChip.copied')) : ''}
      </span>
    </span>);
}
export interface ProofPromptActionsProps {
    prompt: string;
    canAskProof: boolean;
    onAskProof: () => void;
    tier: string;
    mcpOpenTiers: boolean;
    emphasis?: 'primary' | 'secondary';
}
export function ProofPromptActions({ prompt, canAskProof, onAskProof, tier, mcpOpenTiers, emphasis = 'secondary', }: ProofPromptActionsProps) {
    const t = useTranslations('common');
    const hero = emphasis === 'primary';
    const showNote = shouldShowMcpQuantNote(tier, mcpOpenTiers);
    return (<div data-nx-proof-prompt-actions="" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
      {canAskProof && (<button type="button" onClick={onAskProof} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]" style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                minHeight: 44, padding: '10px 18px', borderRadius: 999,
                cursor: 'pointer', fontSize: 12, fontWeight: 700,
                background: hero
                    ? cssVars.violet
                    : `color-mix(in srgb, ${cssVars.violet} 14%, var(--nx-glass-bg-strong))`,
                border: `1px solid ${hero ? cssVars.violet : `color-mix(in srgb, ${cssVars.violet} 45%, transparent)`}`,
                color: hero ? cssVars.onAccent : cssVars.violet,
                transition: 'background var(--nx-dur-fast) var(--nx-ease-out), border-color var(--nx-dur-fast) var(--nx-ease-out)',
            }}>
          <CalibrationCross size={16}/>
          <span>{t('indicators.custom.editor.askProof')}</span>
        </button>)}
      <PromptChip prompt={prompt} label={t('indicators.custom.editor.copyPrompt')} glyph={<Copy size={13} style={{ color: cssVars.textSec }}/>} copiedLabel={t('promptChip.copiedN3')} title={prompt}/>
      {showNote && (<div style={{ fontSize: 11, lineHeight: 1.5, color: cssVars.textMuted, maxWidth: 280 }}>
          {canAskProof
                ? t('indicators.custom.editor.mcpQuantNote')
                : t('indicators.custom.editor.mcpQuantNoteNoProof')}
        </div>)}
    </div>);
}
