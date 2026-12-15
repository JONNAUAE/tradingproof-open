'use client';
import { useTranslations } from 'next-intl';
import { cssVars } from '@/lib/designTokens';
import { CalibrationCross } from '@/components/ui/proof-brand';
import { SHOW_MODEL_NAME, isAiOrigin, originBadgeN3Key, originModelLabel, } from '@/lib/customIndicatorEditor';
export interface CustomOriginBadgeProps {
    origin: string | null | undefined;
    originModel?: unknown;
    showModelName?: boolean;
}
export function CustomOriginBadge({ origin, originModel, showModelName = SHOW_MODEL_NAME }: CustomOriginBadgeProps) {
    const t = useTranslations('common');
    const key = originBadgeN3Key(origin);
    const ai = isAiOrigin(key);
    const label = t(`indicators.custom.origin.${key}`);
    const model = originModelLabel(origin, originModel, showModelName);
    return (<span data-nx-origin={key} title={model ? `${label} · ${model}` : label} style={{
            flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 3,
            padding: '1px 6px', borderRadius: 999,
            fontSize: 9, fontWeight: 700, letterSpacing: '0.02em',
            color: ai ? cssVars.violet : cssVars.textMuted,
            border: `1px solid ${ai
                ? `color-mix(in srgb, ${cssVars.violet} 45%, transparent)`
                : cssVars.border}`,
            background: ai ? `color-mix(in srgb, ${cssVars.violet} 14%, transparent)` : 'transparent',
        }}>
      {key === 'proof' && <CalibrationCross size={12}/>}
      {label}
    </span>);
}
export default CustomOriginBadge;
