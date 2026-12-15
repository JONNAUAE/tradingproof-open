'use client';
import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronUp, ChevronDown } from 'lucide-react';
import type { LayerPlacement } from '@tp/types';
import { indicatorVisibleForSymbol, useChartStore, type ActiveIndicator } from '@/stores/chartStore';
import { usePaneLayoutStore, usePlacementPaneKey } from '@/stores/paneLayoutStore';
import { useN3Capability } from '@/stores/n3CapabilitiesStore';
import { cssVars, radius } from '@/lib/designTokens';
import { Toggle } from '@/components/ui/Toggle';
import { applyPaneLayoutInput, applyPlacementInput, effectivePaneStack, isPlaceableChartLayer, isProfileIndicatorId, movePaneInStack, nextFreePane, parsePaneKey, subPaneIdsFor, DEFAULT_SUB_PANE_H, DEFAULT_VOL_H, PANE_HEIGHT_MAX, PANE_HEIGHT_MIN, VOLUME_POSITIONS, WIDTH_PCT_MAX, WIDTH_PCT_MIN, Z_OVERRIDE_MAX, Z_OVERRIDE_MIN, type PaneApplyResult, type PaneLayoutReason, type PaneLayoutTarget, type PlacementChartTarget, type VolumePosition, } from '@/lib/paneLayout';
type T = ReturnType<typeof useTranslations>;
const label: React.CSSProperties = {
    fontSize: 11, color: cssVars.textSec, textTransform: 'uppercase', letterSpacing: '0.05em',
};
const hint: React.CSSProperties = { fontSize: 10, color: cssVars.textMuted };
function chip(active: boolean, disabled = false): React.CSSProperties {
    return {
        flex: 1, padding: '4px 2px', fontSize: 10, lineHeight: 1.3, textAlign: 'center',
        background: active ? `color-mix(in srgb, ${cssVars.blue} 13.3%, transparent)` : cssVars.surfaceHover,
        border: `${active ? 2 : 1}px solid ${active ? cssVars.blue : cssVars.border}`,
        borderRadius: radius.sm,
        color: active ? cssVars.blue : cssVars.textSec,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
    };
}
const iconBtn: React.CSSProperties = {
    width: 26, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center',
    border: `1px solid ${cssVars.border}`, borderRadius: radius.sm,
    background: cssVars.surfaceHover, color: cssVars.textSec, cursor: 'pointer',
};
function stores() {
    return { target: usePaneLayoutStore.getState(), chart: useChartStore.getState() };
}
function reasonText(t: T, reason: PaneLayoutReason | undefined): string {
    switch (reason) {
        case 'invalid_params':
        case 'invalid_value':
        case 'unknown_layer':
        case 'not_placeable':
        case 'unsupported_pane':
        case 'z_conflict':
        case 'not_active':
        case 'cap_reached':
            return t(`placement.reason.${reason}`);
        default:
            return t('placement.reason.generic');
    }
}
export function paneLabel(t: T, pane: 'main' | 'vol' | number | string): string {
    if (pane === 'main' || pane === 0)
        return t('placement.paneSelector.main');
    if (pane === 'vol')
        return t('placement.paneSelector.vol');
    return t('placement.paneSelector.sub', { n: String(pane) });
}
function RangeRow({ title, value, min, max, step = 1, display, onChange, ariaLabel, }: {
    title: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    display: string;
    onChange: (v: number) => void;
    ariaLabel: string;
}) {
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={label}>{title}</span>
        <span style={{ fontSize: 11, color: cssVars.text }}>{display}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={ariaLabel} onChange={(e) => onChange(Number(e.target.value))} style={{ width: '100%', accentColor: cssVars.blue, margin: 0 }}/>
    </div>);
}
function useSubPanes(extra: readonly number[]): number[] {
    const activeIndicators = useChartStore((s) => s.activeIndicators);
    const symbol = useChartStore((s) => s.symbol);
    const paneKey = usePlacementPaneKey();
    const list = Array.isArray(activeIndicators) ? activeIndicators : [];
    return subPaneIdsFor(list, (i) => indicatorVisibleForSymbol(i, symbol), [...parsePaneKey(paneKey), ...extra]);
}
function PaneStackControls({ paneId, subPanes, onResult }: {
    paneId: string;
    subPanes: readonly number[];
    onResult: (r: PaneApplyResult) => void;
}) {
    const t = useTranslations('common');
    const paneLayout = usePaneLayoutStore((s) => s.paneLayout);
    const showVolume = useChartStore((s) => s.showVolume);
    const stack = effectivePaneStack(paneLayout, subPanes, showVolume);
    const k = stack.indexOf(paneId);
    const height = paneLayout?.heights[paneId] ?? DEFAULT_SUB_PANE_H;
    const move = (dir: -1 | 1) => {
        const next = movePaneInStack(stack, paneId, dir);
        if (!next)
            return;
        const { target, chart } = stores();
        onResult(applyPaneLayoutInput({ order: next }, target, chart));
    };
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {k >= 0 && (<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={label}>{t('placement.order.title')}</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={hint}>{t('placement.order.position', { index: String(k + 1), total: String(stack.length) })}</span>
            <button type="button" style={iconBtn} disabled={k <= 0} aria-label={t('placement.order.up')} title={t('placement.order.up')} onClick={() => move(-1)}>
              <ChevronUp size={13}/>
            </button>
            <button type="button" style={iconBtn} disabled={k >= stack.length - 1} aria-label={t('placement.order.down')} title={t('placement.order.down')} onClick={() => move(1)}>
              <ChevronDown size={13}/>
            </button>
          </span>
        </div>)}
      <RangeRow title={t('placement.height.title')} value={height} min={PANE_HEIGHT_MIN} max={PANE_HEIGHT_MAX} display={t('placement.height.value', { px: String(height) })} ariaLabel={t('placement.height.title')} onChange={(px) => {
            const { target, chart } = stores();
            onResult(applyPaneLayoutInput({ heights: { [paneId]: px } }, target, chart));
        }}/>
      {paneLayout?.heights[paneId] !== undefined && (<button type="button" onClick={() => {
                const { target, chart } = stores();
                onResult(applyPaneLayoutInput({ heights: { [paneId]: null } }, target, chart));
            }} style={{ alignSelf: 'flex-start', border: 'none', background: 'transparent', color: cssVars.blue, fontSize: 11, cursor: 'pointer', padding: 0 }}>
          {t('placement.height.reset')}
        </button>)}
    </div>);
}
function VolumeControls({ onResult }: {
    onResult: (r: PaneApplyResult) => void;
}) {
    const t = useTranslations('common');
    const paneLayout = usePaneLayoutStore((s) => s.paneLayout);
    const showVolume = useChartStore((s) => s.showVolume);
    const position: VolumePosition = paneLayout?.volume.position ?? 'top';
    const heightPx = paneLayout?.volume.heightPx ?? DEFAULT_VOL_H;
    const apply = (volume: Record<string, unknown>) => {
        const { target, chart } = stores();
        onResult(applyPaneLayoutInput({ volume }, target, chart));
    };
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={label}>{t('placement.volumePosition.visible')}</span>
        <Toggle checked={showVolume} onChange={(v) => apply({ visible: v })} aria-label={t('placement.volumePosition.visible')}/>
      </div>
      <span style={label}>{t('placement.volumePosition.title')}</span>
      <div role="radiogroup" aria-label={t('placement.volumePosition.title')} style={{ display: 'flex', gap: 4 }}>
        {VOLUME_POSITIONS.map((p) => (<button key={p} type="button" role="radio" aria-checked={position === p} disabled={!showVolume} onClick={() => apply({ position: p })} style={chip(position === p, !showVolume)}>
            {t(`placement.volumePosition.${p}`)}
          </button>))}
      </div>
      <RangeRow title={t('placement.volumePosition.height')} value={heightPx} min={PANE_HEIGHT_MIN} max={PANE_HEIGHT_MAX} display={t('placement.height.value', { px: String(heightPx) })} ariaLabel={t('placement.volumePosition.height')} onChange={(px) => apply({ heightPx: px })}/>
    </div>);
}
export function applyProfileWidth(args: {
    instanceId: string;
    pane: number;
    profileSide?: string;
    widthPct: number;
    onPaneChange: (pane: number) => void;
}, target: PaneLayoutTarget, chart: PlacementChartTarget): PaneApplyResult {
    const r = applyPlacementInput({
        layer: args.instanceId, pane: 'main',
        side: args.profileSide === 'left' ? 'left' : 'right', widthPct: args.widthPct,
    }, target, chart);
    if (r.applied && args.pane !== 0)
        args.onPaneChange(0);
    return r;
}
export interface IndicatorPlacementControlsProps {
    indicator: ActiveIndicator;
    pane: number;
    onPaneChange: (pane: number) => void;
    profileSide?: string;
}
export const IndicatorPlacementControls: React.FC<IndicatorPlacementControlsProps> = ({ indicator, pane, onPaneChange, profileSide, }) => {
    const t = useTranslations('common');
    const [error, setError] = useState<string | null>(null);
    const onResult = (r: PaneApplyResult) => setError(r.applied ? null : reasonText(t, r.reason));
    const subPanes = useSubPanes(pane > 0 ? [pane] : []);
    const isProfile = isProfileIndicatorId(indicator.id);
    const placement = usePaneLayoutStore((s) => s.placements[indicator.instanceId]);
    const fresh = nextFreePane(subPanes);
    const options: number[] = [0, ...subPanes];
    const showWidth = isProfile && indicator.id !== 'sd_volume_profile';
    const widthPct = placement?.widthPct ?? 28;
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={label}>{t('placement.paneSelector.title')}</span>
        <div role="radiogroup" aria-label={t('placement.paneSelector.aria')} style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {options.map((p) => {
            const disabled = isProfile && p !== 0;
            return (<button key={p} type="button" role="radio" aria-checked={pane === p} disabled={disabled} onClick={() => { setError(null); onPaneChange(p); }} style={{ ...chip(pane === p, disabled), flex: '1 0 64px' }}>
                {paneLabel(t, p)}
              </button>);
        })}
          {!isProfile && fresh !== null && (<button type="button" title={t('placement.paneSelector.newHint')} onClick={() => { setError(null); onPaneChange(fresh); }} style={{ ...chip(false), flex: '1 0 64px' }}>
              {t('placement.paneSelector.new')}
            </button>)}
        </div>
        <span style={hint}>{isProfile ? t('placement.paneSelector.profileMainOnly') : paneLabel(t, pane)}</span>
      </div>

      {pane > 0 && <PaneStackControls paneId={String(pane)} subPanes={subPanes} onResult={onResult}/>}

      {showWidth && (<RangeRow title={t('placement.width.title')} value={widthPct} min={WIDTH_PCT_MIN} max={WIDTH_PCT_MAX} display={t('placement.width.value', { pct: String(widthPct) })} ariaLabel={t('placement.width.title')} onChange={(pct) => {
                const { target, chart } = stores();
                onResult(applyProfileWidth({ instanceId: indicator.instanceId, pane, profileSide, widthPct: pct, onPaneChange }, target, chart));
            }}/>)}

      <VolumeControls onResult={onResult}/>

      {error && <span role="alert" style={{ fontSize: 11, color: cssVars.red }}>{error}</span>}
    </div>);
};
const DEFAULT_LAYER_PLACEMENT: LayerPlacement = { pane: 'main', side: 'right', widthPct: 100 };
export const LayerPlacementControls: React.FC<{
    layer: string;
}> = ({ layer }) => {
    const on = useN3Capability('paneLayout');
    if (!on || !isPlaceableChartLayer(layer))
        return null;
    return <LayerPlacementControlsOn layer={layer}/>;
};
const LayerPlacementControlsOn: React.FC<{
    layer: string;
}> = ({ layer }) => {
    const t = useTranslations('common');
    const [error, setError] = useState<string | null>(null);
    const stored = usePaneLayoutStore((s) => s.placements[layer]);
    const cur = stored ?? DEFAULT_LAYER_PLACEMENT;
    const subPanes = useSubPanes(typeof cur.pane === 'number' ? [cur.pane] : []);
    const fresh = nextFreePane(subPanes);
    const zStored = cur.zOverride !== undefined ? String(cur.zOverride) : '';
    const [zDraft, setZDraft] = useState<string>(zStored);
    useEffect(() => { setZDraft(zStored); }, [zStored]);
    const place = (patch: Omit<Partial<LayerPlacement>, 'zOverride'> & {
        zOverride?: number | null;
    }) => {
        const next: Record<string, unknown> = {
            layer, pane: patch.pane ?? cur.pane, side: patch.side ?? cur.side, widthPct: patch.widthPct ?? cur.widthPct,
        };
        const z = patch.zOverride === undefined ? cur.zOverride : patch.zOverride;
        if (z !== null && z !== undefined)
            next.zOverride = z;
        const { target, chart } = stores();
        const r = applyPlacementInput(next, target, chart);
        setError(r.applied ? null : reasonText(t, r.reason));
        return r;
    };
    const paneOptions: Array<'main' | 'vol' | number> = ['main', 'vol', ...subPanes];
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8, borderTop: `1px solid ${cssVars.border}` }}>
      <span style={label}>{t('placement.layer.title')}</span>
      <div role="radiogroup" aria-label={t('placement.layer.pane')} style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {paneOptions.map((p) => (<button key={String(p)} type="button" role="radio" aria-checked={cur.pane === p} onClick={() => place({ pane: p })} style={{ ...chip(cur.pane === p), flex: '1 0 56px' }}>
            {paneLabel(t, p)}
          </button>))}
        {fresh !== null && (<button type="button" title={t('placement.paneSelector.newHint')} onClick={() => place({ pane: fresh })} style={{ ...chip(false), flex: '1 0 56px' }}>
            {t('placement.paneSelector.new')}
          </button>)}
      </div>
      <div role="radiogroup" aria-label={t('placement.side.title')} style={{ display: 'flex', gap: 4 }}>
        {(['left', 'right'] as const).map((s) => (<button key={s} type="button" role="radio" aria-checked={cur.side === s} onClick={() => place({ side: s })} style={chip(cur.side === s)}>
            {t(`placement.side.${s}`)}
          </button>))}
      </div>
      <RangeRow title={t('placement.width.title')} value={cur.widthPct} min={WIDTH_PCT_MIN} max={WIDTH_PCT_MAX} display={t('placement.width.value', { pct: String(cur.widthPct) })} ariaLabel={t('placement.width.title')} onChange={(pct) => place({ widthPct: pct })}/>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={label} title={t('placement.z.hint')}>{t('placement.z.title')}</span>
        <input type="number" inputMode="numeric" min={Z_OVERRIDE_MIN} max={Z_OVERRIDE_MAX} step={1} value={zDraft} placeholder={t('placement.z.auto')} aria-label={t('placement.z.title')} onChange={(e) => setZDraft(e.target.value)} onBlur={() => {
            const s = zDraft.trim();
            const r = place({ zOverride: s === '' ? null : Number(s) });
            if (!r.applied)
                setZDraft(zStored);
        }} style={{
            width: 72, padding: '2px 6px', fontSize: 12, background: cssVars.surfaceHover,
            border: `1px solid ${cssVars.border}`, borderRadius: radius.sm, color: cssVars.text, textAlign: 'right',
        }}/>
      </div>
      {error && <span role="alert" style={{ fontSize: 11, color: cssVars.red }}>{error}</span>}
    </div>);
};
