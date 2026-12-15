'use client';
import React, { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { useN3Capability } from '@/stores/n3CapabilitiesStore';
import { getCodeLiveStatus, getCodeLiveVersion, onCodeLiveChange, type CodeLiveStatus } from '@/hooks/useCodeIndicatorSeries';
import { cssVars } from '@/lib/designTokens';
export interface CodeLiveBadgeProps {
    fullId: string;
    params?: Readonly<Record<string, unknown>> | null;
}
export const CodeLiveBadge: React.FC<CodeLiveBadgeProps> = ({ fullId, params }) => {
    const liveBar = useN3Capability('liveBar');
    useSyncExternalStore(onCodeLiveChange, getCodeLiveVersion, getCodeLiveVersion);
    if (!liveBar)
        return null;
    return <CodeLiveBadgeView status={getCodeLiveStatus(fullId, params)}/>;
};
export const CodeLiveBadgeView: React.FC<{
    status: CodeLiveStatus;
}> = ({ status }) => {
    const t = useTranslations('common');
    if (status === null)
        return null;
    const paused = status === 'paused';
    return (<span role="status" data-live-status={status} title={t(paused ? 'chart.n3Live.pausedTitle' : 'chart.n3Live.title')} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, marginLeft: 5, color: cssVars.textMuted }}>
      <span aria-hidden style={{ width: 5, height: 5, borderRadius: '50%', background: paused ? cssVars.amber : cssVars.green, flexShrink: 0 }}/>
      <span>{t(paused ? 'chart.n3Live.paused' : 'chart.n3Live.badge')}</span>
    </span>);
};
export default CodeLiveBadge;
