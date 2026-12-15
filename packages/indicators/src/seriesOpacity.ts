import type { IndicatorMeta } from './registry';
export const SERIES_OPACITY_FILL_PREFIX = 'fill:';
export const SERIES_OPACITY_KEY_RE = /^(?:[A-Za-z0-9_]{1,64}|fill:[A-Za-z0-9_]{1,64}:[A-Za-z0-9_]{1,64})$/;
export const SERIES_OPACITY_MAX_KEYS = 32;
export const DEFAULT_FILL_ALPHA = 0.08;
const LEGACY_BB_BAND_ALPHA = 0x88 / 255;
export function fillOpacityKey(upper: string, lower: string): string {
    return `${SERIES_OPACITY_FILL_PREFIX}${upper}:${lower}`;
}
export function normalizeSeriesOpacity(v: unknown): number | null {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1)
        return null;
    return Math.round(v * 100) / 100;
}
export interface SeriesOpacityTarget {
    key: string;
    kind: 'series' | 'fill';
    output?: string;
    upper?: string;
    lower?: string;
    designedAlpha: number;
}
type MetaLike = Pick<IndicatorMeta, 'id' | 'outputs' | 'render'>;
function isGeometryIndicator(id: string): boolean {
    return id.startsWith('pat_') || id === 'auto_patterns';
}
export const SERIES_OPACITY_LAYER_REPLACED: Readonly<Record<string, readonly string[]>> = Object.freeze({
    session_volume_profile: ['vah', 'val'],
});
export interface SeriesOpacityTargetOpts {
    pane?: number;
}
export function seriesOpacityTargets(meta: MetaLike | null | undefined, opts: SeriesOpacityTargetOpts = {}): SeriesOpacityTarget[] {
    if (!meta || isGeometryIndicator(meta.id))
        return [];
    const r = meta.render;
    const outputs = Array.isArray(meta.outputs) ? meta.outputs : [];
    if (typeof opts.pane === 'number' && opts.pane > 0) {
        const sub: SeriesOpacityTarget[] = [];
        for (const o of outputs) {
            if (!SERIES_OPACITY_KEY_RE.test(o) || r?.series?.[o]?.hidden)
                continue;
            sub.push({ key: o, kind: 'series', output: o, designedAlpha: 1 });
        }
        return sub;
    }
    const replaced = new Set(SERIES_OPACITY_LAYER_REPLACED[meta.id] ?? []);
    const dirLines = new Set((r?.directional ?? []).map((d) => d.key));
    const dirKeys = new Set((r?.directional ?? []).map((d) => d.dirKey));
    const out: SeriesOpacityTarget[] = [];
    for (const o of outputs) {
        if (!SERIES_OPACITY_KEY_RE.test(o))
            continue;
        const st = r?.series?.[o];
        if (dirKeys.has(o) && !dirLines.has(o))
            continue;
        if (st?.hidden && !dirLines.has(o))
            continue;
        if (replaced.has(o))
            continue;
        const legacyBand = !r && meta.id === 'bb' && o !== 'middle';
        const designed = dirLines.has(o) ? 1
            : typeof st?.alpha === 'number' ? st.alpha : (legacyBand ? LEGACY_BB_BAND_ALPHA : 1);
        out.push({ key: o, kind: 'series', output: o, designedAlpha: designed });
    }
    for (const b of r?.bands ?? []) {
        if (!outputs.includes(b.upper) || !outputs.includes(b.lower))
            continue;
        const key = fillOpacityKey(b.upper, b.lower);
        if (!SERIES_OPACITY_KEY_RE.test(key) || out.some((t) => t.key === key))
            continue;
        out.push({ key, kind: 'fill', upper: b.upper, lower: b.lower, designedAlpha: b.alpha ?? DEFAULT_FILL_ALPHA });
    }
    return out;
}
export function seriesOpacityKeys(meta: MetaLike | null | undefined): string[] {
    return seriesOpacityTargets(meta).map((t) => t.key);
}
export function seriesOpacityOverride(map: Readonly<Record<string, number>> | null | undefined, key: string): number | undefined {
    if (!map || typeof map !== 'object')
        return undefined;
    if (!Object.prototype.hasOwnProperty.call(map, key))
        return undefined;
    const v = normalizeSeriesOpacity(map[key]);
    return v === null ? undefined : v;
}
export function parseSeriesOpacityMap(v: unknown, opts: {
    allowNull?: boolean;
} = {}): Record<string, number | null> | null {
    if (typeof v !== 'object' || v === null || Array.isArray(v))
        return null;
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length > SERIES_OPACITY_MAX_KEYS)
        return null;
    const out: Record<string, number | null> = {};
    for (const [k, raw] of entries) {
        if (k === '__proto__' || !SERIES_OPACITY_KEY_RE.test(k))
            return null;
        if (raw === null && opts.allowNull) {
            out[k] = null;
            continue;
        }
        const n = normalizeSeriesOpacity(raw);
        if (n === null)
            return null;
        out[k] = n;
    }
    return out;
}
export function mergeSeriesOpacity(prev: Readonly<Record<string, number>> | null | undefined, patch: Readonly<Record<string, number | null>>): Record<string, number> | undefined {
    const out: Record<string, number> = {};
    if (prev && typeof prev === 'object') {
        for (const [k, v] of Object.entries(prev)) {
            const n = normalizeSeriesOpacity(v);
            if (n !== null && SERIES_OPACITY_KEY_RE.test(k))
                out[k] = n;
        }
    }
    for (const [k, v] of Object.entries(patch)) {
        if (v === null)
            delete out[k];
        else
            out[k] = v;
    }
    return Object.keys(out).length > 0 ? out : undefined;
}
