'use client';
import React, { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff, X } from 'lucide-react';
import { isBrokerSecondsTimeframe } from '@tp/types';
import { useChartStore, type CompareOverlay } from '@/stores/chartStore';
import { useCompareStatusStore } from '@/hooks/useCompareFeeds';
import { chartTypeSupportsCompare } from '@/lib/compareOverlay';
import { displayFor } from '@/lib/symbolFormat';
import { cssVars, glass, motion } from '@/lib/designTokens';
const iconBtn: React.CSSProperties = {
    display: 'flex', padding: 1, border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer',
};
const CompareRow: React.FC<{
    o: CompareOverlay;
    mainSymbol: string;
    unsupported: string | null;
}> = ({ o, mainSymbol, unsupported }) => {
    const t = useTranslations('common');
    const update = useChartStore(s => s.updateCompareOverlay);
    const remove = useChartStore(s => s.removeCompareOverlay);
    const status = useCompareStatusStore(s => s.statuses[o.symbol]);
    const [hov, setHov] = useState(false);
    const colorRef = useRef<HTMLInputElement>(null);
    const label = displayFor(o.symbol).toUpperCase();
    const same = o.symbol === mainSymbol;
    const note = unsupported
        ?? (same ? t('chart.compare.sameAsChart')
            : status === 'loading' ? t('chart.compare.loading')
                : status === 'empty' || status === 'error' ? t('chart.compare.noData')
                    : null);
    return (<div data-nx-compare-chip={o.symbol} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{
            pointerEvents: 'auto',
            display: 'inline-flex', alignItems: 'center', gap: 5,
            alignSelf: 'flex-start',
            padding: '1px 5px', borderRadius: 5,
            background: hov ? glass.bg : 'transparent',
            fontSize: 10, lineHeight: '15px',
            fontFamily: 'var(--font-mono, monospace)',
            color: o.visible ? cssVars.textSec : cssVars.textMuted,
            opacity: o.visible ? 1 : 0.6,
            transition: `background ${motion.durFast} ${motion.easeOut}`,
        }}>
      <button type="button" onClick={() => colorRef.current?.click()} title={t('chart.compare.color', { symbol: label })} aria-label={t('chart.compare.color', { symbol: label })} style={{ ...iconBtn, padding: 0 }}>
        <span style={{ width: 8, height: 2, borderRadius: 1, background: o.color, flexShrink: 0 }}/>
      </button>
      <input ref={colorRef} type="color" value={o.color} onChange={e => update(o.symbol, { color: e.target.value })} tabIndex={-1} aria-hidden style={{ position: 'absolute', opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}/>
      <span style={{ whiteSpace: 'nowrap' }}>
        {label}
        <span style={{ marginLeft: 5, color: cssVars.textMuted }}>%</span>
        {note && <span style={{ marginLeft: 5, color: cssVars.textMuted }}>{note}</span>}
      </span>
      {hov && (<span style={{ display: 'inline-flex', gap: 2, marginLeft: 2 }}>
          <button type="button" onClick={() => update(o.symbol, { visible: !o.visible })} title={t(o.visible ? 'chart.compare.hide' : 'chart.compare.show', { symbol: label })} aria-label={t(o.visible ? 'chart.compare.hide' : 'chart.compare.show', { symbol: label })} style={iconBtn}>
            {o.visible ? <Eye size={10}/> : <EyeOff size={10}/>}
          </button>
          <button type="button" onClick={() => remove(o.symbol)} title={t('chart.compare.remove', { symbol: label })} aria-label={t('chart.compare.remove', { symbol: label })} style={iconBtn}>
            <X size={10}/>
          </button>
        </span>)}
    </div>);
};
export const CompareChips: React.FC = () => {
    const t = useTranslations('common');
    const overlays = useChartStore(s => s.compareOverlays);
    const symbol = useChartStore(s => s.symbol);
    const chartType = useChartStore(s => s.chartType);
    const timeframe = useChartStore(s => s.timeframe);
    if (!Array.isArray(overlays) || overlays.length === 0)
        return null;
    const unsupported = !chartTypeSupportsCompare(chartType)
        ? t('chart.compare.unsupportedRenko')
        : isBrokerSecondsTimeframe(timeframe) ? t('chart.compare.unsupportedSeconds') : null;
    const main = (symbol ?? '').toLowerCase();
    return (<>
      {overlays.map(o => <CompareRow key={o.symbol} o={o} mainSymbol={main} unsupported={unsupported}/>)}
    </>);
};
