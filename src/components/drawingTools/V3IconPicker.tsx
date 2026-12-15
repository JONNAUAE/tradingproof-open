'use client';
import React, { useRef } from 'react';
import { useTranslations } from 'next-intl';
import type { Drawing } from '@/stores/drawingStore';
import { useChartTheme } from '@/hooks/useChartTheme';
import { radius, spacing } from '@/lib/designTokens';
import { ICON_GLYPH_IDS, iconGlyphLabelKey, iconGlyphPaths, type IconGlyphId } from '@/lib/drawingTools/iconGlyphs';
import { ICON_SIZE_MAX, ICON_SIZE_MIN, clampIconSize, iconOf } from '@/lib/drawingTools/icon';
export const ICON_PICKER_COLUMNS = 5;
const CELL = 44;
const GAP = spacing.sm;
export function iconGridNextIndex(index: number, key: string, count: number, cols: number = ICON_PICKER_COLUMNS): number | null {
    if (count <= 0)
        return null;
    switch (key) {
        case 'ArrowRight': return (index + 1) % count;
        case 'ArrowLeft': return (index - 1 + count) % count;
        case 'ArrowDown': return index + cols < count ? index + cols : index;
        case 'ArrowUp': return index - cols >= 0 ? index - cols : index;
        case 'Home': return 0;
        case 'End': return count - 1;
        default: return null;
    }
}
export interface V3IconPickerProps {
    drawing: Pick<Drawing, 'icon'>;
    onChange: (updates: Partial<Drawing>) => void;
}
export const V3IconPicker: React.FC<V3IconPickerProps> = ({ drawing, onChange }) => {
    const t = useTranslations('common');
    const { palette } = useChartTheme();
    const { glyph, size } = iconOf(drawing);
    const buttons = useRef<(HTMLButtonElement | null)[]>([]);
    const pickLabel = t('chart.drawing.icon.pick');
    const sizeLabel = t('chart.drawing.icon.size');
    const pick = (id: IconGlyphId) => {
        if (id !== glyph)
            onChange({ icon: { glyph: id, size } });
    };
    const onGridKey = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
        const next = iconGridNextIndex(i, e.key, ICON_GLYPH_IDS.length);
        if (next === null)
            return;
        e.preventDefault();
        e.stopPropagation();
        pick(ICON_GLYPH_IDS[next]);
        buttons.current[next]?.focus();
    };
    return (<div data-v3-icon-picker="" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: 11, color: 'var(--nx-text-secondary)' }}>{pickLabel}</div>
      <div role="radiogroup" aria-label={pickLabel} style={{ display: 'grid', gridTemplateColumns: `repeat(${ICON_PICKER_COLUMNS}, ${CELL}px)`, gap: GAP }}>
        {ICON_GLYPH_IDS.map((id, i) => {
            const active = id === glyph;
            const label = t(iconGlyphLabelKey(id) as Parameters<typeof t>[0]);
            return (<button key={id} ref={(el) => { buttons.current[i] = el; }} type="button" role="radio" aria-checked={active} aria-label={label} title={label} data-icon-glyph={id} tabIndex={active ? 0 : -1} onClick={() => pick(id)} onKeyDown={(e) => onGridKey(e, i)} className="transition-colors duration-150 hover:bg-[var(--nx-bg-hover)] active:scale-95" style={{
                    width: CELL, height: CELL, padding: 0, borderRadius: radius.md, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: `1px solid ${active ? 'var(--nx-accent-blue)' : 'var(--nx-border)'}`,
                    color: active ? 'var(--nx-accent-blue)' : 'var(--nx-text-primary)',
                    ...(active ? { background: palette.blueActiveBg } : {}),
                }}>
              <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {iconGlyphPaths(id).map((d, k) => <path key={k} d={d}/>)}
              </svg>
            </button>);
        })}
      </div>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
          <span style={{ color: 'var(--nx-text-secondary)' }}>{sizeLabel}</span>
          <span style={{ color: 'var(--nx-text-primary)', fontFamily: 'var(--font-mono, monospace)', fontVariantNumeric: 'tabular-nums' }}>
            {t('chart.drawing.icon.sizeValue', { size })}
          </span>
        </div>
        <input type="range" min={ICON_SIZE_MIN} max={ICON_SIZE_MAX} step={1} value={size} aria-label={sizeLabel} onChange={(e) => onChange({ icon: { glyph, size: clampIconSize(Number(e.target.value)) } })} style={{ width: '100%' }}/>
      </div>
    </div>);
};
