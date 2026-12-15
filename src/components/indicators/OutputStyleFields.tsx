'use client';
import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff, Loader2, Plus, Trash2 } from 'lucide-react';
import { colors, cssVars, fonts, radius } from '@/lib/designTokens';
import { DRAW_PLACEMENTS, DRAW_TYPE_KINDS, OUTPUT_DASH_KINDS, OUTPUT_RENDER_KINDS, OUTPUT_WIDTHS, ZONE_LIMITS, effectiveRenderKind, histogramOwnerOf, newZoneDraft, parseZoneExtend, renderKindAvailability, strokeControls, zoneIssues, type DrawPlacement, type DrawTypeKind, type OutputRenderKind, type OutputStyleDraft, type OutputUnavailableReason, type ZoneDraft, } from '@/lib/indicatorOutputStyle';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-accent-blue)]';
const K = 'indicators.custom.editor';
const sectionLabel: CSSProperties = {
    display: 'block', fontSize: 11, fontWeight: 700, color: cssVars.textSec,
    textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4,
};
const hintStyle: CSSProperties = { fontSize: 11, color: cssVars.textMuted, lineHeight: 1.5, margin: '0 0 8px' };
const card: CSSProperties = {
    borderRadius: radius.lg, border: `1px solid ${cssVars.border}`, background: cssVars.bg,
    padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 8,
};
const rowLabel: CSSProperties = { fontSize: 10.5, color: cssVars.textMuted, minWidth: 52 };
const selectStyle: CSSProperties = {
    minHeight: 32, padding: '4px 8px', borderRadius: radius.md, fontSize: 12,
    background: cssVars.surface, color: cssVars.text, border: `1px solid ${cssVars.border}`,
};
function segBtn(active: boolean, disabled: boolean): CSSProperties {
    return {
        border: 'none', minHeight: 32, padding: '4px 10px', fontSize: 11.5, fontWeight: 600,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.45 : 1,
        background: active ? `color-mix(in srgb, ${cssVars.blue} 16%, transparent)` : 'transparent',
        color: active ? cssVars.blue : cssVars.textSec,
    };
}
const segGroup: CSSProperties = {
    display: 'inline-flex', flexWrap: 'wrap', borderRadius: radius.md, overflow: 'hidden',
    border: `1px solid ${cssVars.border}`,
};
function ColorField({ value, fallbackLabel, label, disabled, reason, onChange, dataAttr, }: {
    value: string | null;
    fallbackLabel: string;
    label: string;
    disabled: boolean;
    reason?: string;
    onChange: (v: string | null) => void;
    dataAttr: string;
}) {
    return (<span {...{ [dataAttr]: value ?? 'default' }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, opacity: disabled ? 0.45 : 1 }} title={disabled ? reason : undefined}>
      <span style={{
            width: 22, height: 22, borderRadius: radius.full, position: 'relative', overflow: 'hidden', display: 'inline-block',
            border: `1.5px solid ${cssVars.borderLight}`,
            background: value ?? `repeating-linear-gradient(45deg, ${cssVars.surfaceHover} 0 4px, ${cssVars.border} 4px 8px)`,
        }}>
        <input type="color" value={value ?? colors.violet} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.value)} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: disabled ? 'not-allowed' : 'pointer' }}/>
      </span>
      {value !== null && !disabled ? (<button type="button" onClick={() => onChange(null)} className={FOCUS_RING} style={{ border: 'none', background: 'transparent', color: cssVars.textMuted, fontSize: 11, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 2, minHeight: 32, padding: '0 4px' }}>
          {fallbackLabel}
        </button>) : (<span style={{ fontSize: 11, color: cssVars.textMuted }}>{value === null ? fallbackLabel : ''}</span>)}
    </span>);
}
export interface OutputStylesSectionProps {
    names: readonly string[];
    drafts: Readonly<Record<string, OutputStyleDraft>>;
    display: 'overlay' | 'pane';
    onChange: (draft: OutputStyleDraft) => void;
}
export function OutputStylesSection({ names, drafts, display, onChange }: OutputStylesSectionProps) {
    const t = useTranslations('common');
    const owner = histogramOwnerOf(names, drafts, display);
    const reasonText = (r: OutputUnavailableReason) => t(`${K}.outputs.reason.${r}`);
    return (<section data-nx-output-styles aria-labelledby="nx-output-styles-title">
      <div id="nx-output-styles-title" style={sectionLabel}>{t(`${K}.outputs.title`)}</div>
      <p style={hintStyle}>{t(`${K}.outputs.hint`)}</p>
      {names.length === 0 ? (<div data-nx-output-styles-empty style={{ fontSize: 11.5, color: cssVars.textMuted }}>{t(`${K}.outputs.empty`)}</div>) : (<div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {names.map((name) => {
                const d = drafts[name];
                if (!d)
                    return null;
                const kind = effectiveRenderKind(d, display, owner);
                const stroke = strokeControls(kind, display);
                const blocked = new Map<OutputUnavailableReason, OutputRenderKind[]>();
                for (const k of OUTPUT_RENDER_KINDS) {
                    const a = renderKindAvailability(k, display, name, owner);
                    if (!a.ok)
                        blocked.set(a.reason, [...(blocked.get(a.reason) ?? []), k]);
                }
                const strokeReason = !stroke.color.ok ? reasonText(stroke.color.reason) : undefined;
                return (<div key={name} data-nx-output-style={name} style={card}>
                <span style={{ fontFamily: fonts.mono, fontSize: 12, color: cssVars.text }}>{name}</span>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={rowLabel}>{t(`${K}.outputs.type`)}</span>
                  <div role="group" aria-label={`${name} · ${t(`${K}.outputs.type`)}`} style={segGroup}>
                    {OUTPUT_RENDER_KINDS.map((k) => {
                        const a = renderKindAvailability(k, display, name, owner);
                        return (<button key={k} type="button" data-nx-render-kind={k} aria-pressed={kind === k} disabled={!a.ok} title={a.ok ? undefined : reasonText(a.reason)} {...(a.ok ? {} : { 'data-nx-render-reason': a.reason })} onClick={() => onChange({ ...d, render: k })} className={FOCUS_RING} style={segBtn(kind === k, !a.ok)}>
                          {t(`${K}.outputs.render.${k}`)}
                        </button>);
                    })}
                  </div>
                </div>
                {blocked.size > 0 && (<div data-nx-render-reasons style={{ fontSize: 10.5, color: cssVars.textMuted, lineHeight: 1.5 }}>
                    {[...blocked.entries()].map(([r, ks]) => (<div key={r}>{ks.map((k) => t(`${K}.outputs.render.${k}`)).join(', ')} · {reasonText(r)}</div>))}
                  </div>)}

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={rowLabel}>{t(`${K}.outputs.color`)}</span>
                    <ColorField value={d.color} label={`${name} · ${t(`${K}.outputs.color`)}`} fallbackLabel={t(`${K}.outputs.colorDefault`)} disabled={!stroke.color.ok} reason={strokeReason} onChange={(c) => onChange({ ...d, color: c })} dataAttr="data-nx-output-color"/>
                  </span>

                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={rowLabel}>{t(`${K}.outputs.width`)}</span>
                    <span role="group" aria-label={`${name} · ${t(`${K}.outputs.width`)}`} style={segGroup} title={stroke.width.ok ? undefined : reasonText(stroke.width.reason)}>
                      {[...OUTPUT_WIDTHS, ...(d.width !== null && !(OUTPUT_WIDTHS as readonly number[]).includes(d.width) ? [d.width] : [])].map((w) => (<button key={w} type="button" data-nx-output-width={w} aria-pressed={d.width === w} disabled={!stroke.width.ok} onClick={() => onChange({ ...d, width: d.width === w ? null : w })} className={FOCUS_RING} style={{ ...segBtn(d.width === w, !stroke.width.ok), minWidth: 32 }}>
                          {w}
                        </button>))}
                    </span>
                  </span>

                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={rowLabel}>{t(`${K}.outputs.dash`)}</span>
                    <span role="group" aria-label={`${name} · ${t(`${K}.outputs.dash`)}`} style={segGroup} title={stroke.dash.ok ? undefined : reasonText(stroke.dash.reason)}>
                      {[...OUTPUT_DASH_KINDS, ...(d.dash === 'custom' ? (['custom'] as const) : [])].map((k) => (<button key={k} type="button" data-nx-output-dash={k} aria-pressed={d.dash === k} disabled={!stroke.dash.ok || k === 'custom'} onClick={() => { if (k !== 'custom')
                        onChange({ ...d, dash: k }); }} className={FOCUS_RING} style={segBtn(d.dash === k, !stroke.dash.ok)}>
                          {t(`${K}.outputs.dashKind.${k}`)}
                        </button>))}
                    </span>
                  </span>
                </div>
                {strokeReason && kind !== 'hidden' && (<div data-nx-stroke-reason style={{ fontSize: 10.5, color: cssVars.textMuted }}>
                    {t(`${K}.outputs.color`)}, {t(`${K}.outputs.width`).toLowerCase()}, {t(`${K}.outputs.dash`).toLowerCase()} · {strokeReason}
                  </div>)}
              </div>);
            })}
        </div>)}
    </section>);
}
export interface ZonesSectionProps {
    zones: readonly ZoneDraft[];
    outputs: readonly string[];
    onChange: (zones: ZoneDraft[]) => void;
}
export function ZonesSection({ zones, outputs, onChange }: ZonesSectionProps) {
    const t = useTranslations('common');
    const canAdd = outputs.length > 0 && zones.length < ZONE_LIMITS.maxZones;
    const set = (i: number, patch: Partial<ZoneDraft>) => onChange(zones.map((z, j) => (j === i ? { ...z, ...patch } : z)));
    const pick = (i: number, field: 'trigger' | 'top' | 'bottom' | 'until', value: string, bad: boolean) => {
        const id = `nx-zone-${i}-${field}`;
        const opts = value !== '' && !outputs.includes(value) ? [value, ...outputs] : outputs;
        return (<label htmlFor={id} style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
        <span style={rowLabel}>{t(`${K}.zones.${field}`)}</span>
        <select id={id} value={value} aria-invalid={bad} data-nx-zone-field={field} onChange={(e) => set(i, { [field]: e.target.value } as Partial<ZoneDraft>)} className={FOCUS_RING} style={{ ...selectStyle, fontFamily: fonts.mono, ...(bad ? { border: `1px solid color-mix(in srgb, ${cssVars.red} 60%, transparent)` } : {}) }}>
          {field === 'until' && <option value="">{t(`${K}.zones.untilNone`)}</option>}
          {field !== 'until' && value === '' && <option value="" disabled>—</option>}
          {opts.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </label>);
    };
    return (<section data-nx-zones aria-labelledby="nx-zones-title">
      <div id="nx-zones-title" style={sectionLabel}>{t(`${K}.zones.title`)}</div>
      <p style={hintStyle}>{t(`${K}.zones.hint`)}</p>
      {outputs.length === 0 && (<div data-nx-zones-need-outputs style={{ fontSize: 11.5, color: cssVars.textMuted, marginBottom: 8 }}>{t(`${K}.zones.needOutputs`)}</div>)}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {zones.map((z, i) => {
            const issues = zoneIssues(z, outputs);
            const n = i + 1;
            return (<div key={i} data-nx-zone={i} style={card}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: cssVars.text }}>{t(`${K}.zones.item`, { n })}</span>
                <button type="button" data-nx-zone-remove={i} onClick={() => onChange(zones.filter((_, j) => j !== i))} aria-label={t(`${K}.zones.remove`, { n })} className={FOCUS_RING} style={{ border: 'none', background: 'transparent', color: cssVars.textMuted, cursor: 'pointer', minWidth: 32, minHeight: 32, borderRadius: radius.md, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Trash2 size={13} aria-hidden/>
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {pick(i, 'trigger', z.trigger, issues.includes('trigger'))}
                {pick(i, 'top', z.top, issues.includes('top'))}
                {pick(i, 'bottom', z.bottom, issues.includes('bottom'))}
                {pick(i, 'until', z.until, issues.includes('until'))}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
                <label htmlFor={`nx-zone-${i}-extend`} style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
                  <span style={rowLabel}>{t(`${K}.zones.extend`)}</span>
                  <input id={`nx-zone-${i}-extend`} type="number" inputMode="numeric" min={1} max={ZONE_LIMITS.maxExtend} step={1} value={z.extend === null || Number.isNaN(z.extend) ? '' : z.extend} placeholder="—" aria-invalid={issues.includes('extend')} title={t(`${K}.zones.extendHint`, { max: ZONE_LIMITS.maxExtend })} data-nx-zone-field="extend" onChange={(e) => set(i, { extend: parseZoneExtend(e.target.value) })} className={FOCUS_RING} style={{ ...selectStyle, width: 88, fontVariantNumeric: 'tabular-nums' }}/>
                </label>
                <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
                  <span style={rowLabel}>{t(`${K}.zones.kind`)}</span>
                  <span role="group" aria-label={`${t(`${K}.zones.item`, { n })} · ${t(`${K}.zones.kind`)}`} style={segGroup}>
                    {(['bull', 'bear'] as const).map((k) => (<button key={k} type="button" data-nx-zone-kind={k} aria-pressed={z.kind === k} onClick={() => set(i, { kind: k })} className={FOCUS_RING} style={segBtn(z.kind === k, false)}>
                        {t(`${K}.zones.${k}`)}
                      </button>))}
                  </span>
                </span>
                <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
                  <span style={rowLabel}>{t(`${K}.zones.color`)}</span>
                  <ColorField value={z.color} label={`${t(`${K}.zones.item`, { n })} · ${t(`${K}.zones.color`)}`} fallbackLabel={t(`${K}.zones.colorDefault`)} disabled={false} onChange={(c) => set(i, { color: c })} dataAttr="data-nx-zone-color"/>
                </span>
                <label htmlFor={`nx-zone-${i}-label`} style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
                  <span style={rowLabel}>{t(`${K}.zones.label`)}</span>
                  <input id={`nx-zone-${i}-label`} type="text" value={z.label} maxLength={ZONE_LIMITS.maxLabel} aria-invalid={issues.includes('label')} data-nx-zone-field="label" onChange={(e) => set(i, { label: e.target.value })} className={FOCUS_RING} style={{ ...selectStyle, width: 96 }}/>
                </label>
              </div>
              {issues.length > 0 && (<div role="alert" data-nx-zone-invalid={issues.join(' ')} style={{ fontSize: 11, color: cssVars.red, lineHeight: 1.5 }}>
                  {t(`${K}.zones.invalid`, { n, max: ZONE_LIMITS.maxExtend, label: ZONE_LIMITS.maxLabel })}
                </div>)}
            </div>);
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
        <button type="button" data-nx-zone-add disabled={!canAdd} onClick={() => onChange([...zones, newZoneDraft(outputs)])} className={FOCUS_RING} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '4px 12px',
            borderRadius: radius.full, border: `1px solid ${cssVars.border}`, background: cssVars.surfaceHover,
            color: canAdd ? cssVars.textSec : cssVars.textMuted, fontSize: 11.5, cursor: canAdd ? 'pointer' : 'not-allowed',
            opacity: canAdd ? 1 : 0.6,
        }}>
          <Plus size={12} aria-hidden/>
          {t(`${K}.zones.add`)}
        </button>
        <span data-nx-zones-max style={{ fontSize: 10.5, color: cssVars.textMuted }}>{t(`${K}.zones.max`, { max: ZONE_LIMITS.maxZones })}</span>
      </div>
    </section>);
}
export interface DrawObjectsSectionProps {
    kinds: readonly DrawTypeKind[];
    hidden: readonly DrawTypeKind[];
    onToggle: (kind: DrawTypeKind) => void;
}
export function DrawObjectsSection({ kinds, hidden, onToggle }: DrawObjectsSectionProps) {
    const t = useTranslations('common');
    const listed = DRAW_TYPE_KINDS.filter((k) => kinds.includes(k) || hidden.includes(k));
    return (<section data-nx-draw-objects aria-labelledby="nx-draw-objects-title">
      <div id="nx-draw-objects-title" style={sectionLabel}>{t(`${K}.draw.title`)}</div>
      <p style={hintStyle}>{t(`${K}.draw.hint`)}</p>
      {listed.length === 0 ? (<div data-nx-draw-empty style={{ fontSize: 11.5, color: cssVars.textMuted }}>{t(`${K}.draw.empty`)}</div>) : (<div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {listed.map((k) => {
                const visible = !hidden.includes(k);
                const label = t(`${K}.draw.kind.${k}`);
                return (<button key={k} type="button" data-nx-draw-kind={k} aria-pressed={visible} aria-label={t(visible ? `${K}.draw.hide` : `${K}.draw.show`, { kind: label })} onClick={() => onToggle(k)} className={FOCUS_RING} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '4px 12px',
                        borderRadius: radius.full, fontSize: 11.5, cursor: 'pointer',
                        border: `1px solid ${visible ? `color-mix(in srgb, ${cssVars.blue} 45%, transparent)` : cssVars.border}`,
                        background: visible ? `color-mix(in srgb, ${cssVars.blue} 12%, transparent)` : 'transparent',
                        color: visible ? cssVars.text : cssVars.textMuted,
                        textDecoration: visible ? 'none' : 'line-through',
                    }}>
                {visible ? <Eye size={12} aria-hidden/> : <EyeOff size={12} aria-hidden/>}
                {label}
              </button>);
            })}
        </div>)}
      <div data-nx-draw-visual style={{ fontSize: 10.5, color: cssVars.textMuted, marginTop: 8 }}>{t(`${K}.draw.visual`)}</div>
    </section>);
}
export interface DrawPlacementSectionProps {
    value: DrawPlacement;
    onChange: (placement: DrawPlacement) => void;
    pending?: DrawPlacement | null;
    error?: string | null;
    note?: string | null;
    idPrefix?: string;
    title?: string | null;
}
export function DrawPlacementSection({ value, onChange, pending = null, error = null, note = null, idPrefix = 'nx-draw-placement', title = null }: DrawPlacementSectionProps) {
    const t = useTranslations('common');
    const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const busy = pending !== null;
    const titleId = `${idPrefix}-title`;
    const pick = (p: DrawPlacement) => {
        if (busy || p === value)
            return;
        onChange(p);
    };
    const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
        let j = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown')
            j = (i + 1) % DRAW_PLACEMENTS.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
            j = (i - 1 + DRAW_PLACEMENTS.length) % DRAW_PLACEMENTS.length;
        if (j < 0)
            return;
        e.preventDefault();
        btnRefs.current[j]?.focus();
        pick(DRAW_PLACEMENTS[j]);
    };
    return (<section data-nx-draw-placement={value} aria-labelledby={titleId}>
      <div id={titleId} style={sectionLabel}>{title ?? t(`${K}.placement.title`)}</div>
      <p style={hintStyle}>{t(`${K}.placement.hint`)}</p>
      {note ? <p data-nx-draw-placement-note style={hintStyle}>{note}</p> : null}
      <div role="radiogroup" aria-labelledby={titleId} aria-busy={busy || undefined} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 6 }}>
        {DRAW_PLACEMENTS.map((p, i) => {
            const selected = value === p;
            const descId = `${idPrefix}-${p}-desc`;
            return (<button key={p} ref={(el) => { btnRefs.current[i] = el; }} type="button" role="radio" aria-checked={selected} aria-describedby={descId} aria-disabled={busy || undefined} tabIndex={selected ? 0 : -1} data-nx-draw-placement-option={p} onClick={() => pick(p)} onKeyDown={(e) => onKey(e, i)} className={FOCUS_RING} style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, textAlign: 'left',
                    minHeight: 44, padding: '8px 12px', borderRadius: radius.md,
                    cursor: busy ? 'progress' : 'pointer',
                    border: `1px solid ${selected ? `color-mix(in srgb, ${cssVars.blue} 45%, transparent)` : cssVars.border}`,
                    background: selected ? `color-mix(in srgb, ${cssVars.blue} 12%, transparent)` : 'transparent',
                }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: selected ? cssVars.blue : cssVars.text }}>
                {pending === p ? <Loader2 size={12} className="animate-spin" aria-hidden/> : null}
                {t(`${K}.placement.${p}`)}
              </span>
              <span id={descId} style={{ fontSize: 10.5, color: cssVars.textMuted, lineHeight: 1.4 }}>{t(`${K}.placement.${p}Desc`)}</span>
            </button>);
        })}
      </div>
      {error ? (<div role="alert" data-nx-draw-placement-error style={{ fontSize: 11, color: cssVars.red, marginTop: 6 }}>{error}</div>) : null}
    </section>);
}
