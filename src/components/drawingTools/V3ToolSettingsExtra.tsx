'use client';
import React from 'react';
import { useTranslations } from 'next-intl';
import type { Drawing } from '@/stores/drawingStore';
import { patternFillAlpha } from '@/lib/drawingTools/chartPatterns';
import { V3IconPicker } from './V3IconPicker';
export interface V3ToolSettingsExtraProps {
    drawing: Drawing;
    onChange: (updates: Partial<Drawing>) => void;
}
export function hasV3ToolSettingsExtra(tool: unknown): boolean {
    return tool === 'icon' || tool === 'xabcd_pattern' || tool === 'head_shoulders';
}
export function v3SettingsHidesStroke(tool: unknown): boolean {
    return tool === 'icon';
}
const PatternFillOpacity: React.FC<V3ToolSettingsExtraProps> = ({ drawing, onChange }) => {
    const t = useTranslations('common');
    const label = t('chart.drawing.v2.fillOpacity');
    const pct = Math.round(patternFillAlpha(drawing) * 100);
    return (<div data-v3-fill-opacity="">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11, marginBottom: 4 }}>
        <span style={{ color: 'var(--nx-text-secondary)' }}>{label}</span>
        <span style={{ color: 'var(--nx-text-primary)', fontVariantNumeric: 'tabular-nums' }}>{pct}%</span>
      </div>
      <input type="range" min={0} max={100} step={5} value={pct} aria-label={label} onChange={(e) => onChange({ zoneFillAlpha: Math.max(0, Math.min(1, Number(e.target.value) / 100)) })} style={{ width: '100%' }}/>
    </div>);
};
export const V3ToolSettingsExtra: React.FC<V3ToolSettingsExtraProps> = ({ drawing, onChange }) => {
    if (drawing.tool === 'icon')
        return <V3IconPicker drawing={drawing} onChange={onChange}/>;
    if (drawing.tool === 'xabcd_pattern' || drawing.tool === 'head_shoulders')
        return <PatternFillOpacity drawing={drawing} onChange={onChange}/>;
    return null;
};
