import type { FibTemplate } from '@/stores/drawingStore';
import { sanitizeToolDefault, type ToolDefault } from '@/stores/drawingViewStore';
import { sanitizeFibLevels } from '@/lib/fibLevelsEdit';
export const TOOL_PRESETS_SYNC_KEY = 'tradingproof_tool_presets_sync_v1';
export const TOOL_PRESETS_PATH = '/api/drawings/presets';
export const TOOL_PRESETS_CHANGED_EVENT = 'tool_presets:changed';
export const DEFAULT_PRESET_NAME = 'Default';
export const FIB_TEMPLATE_TOOL = 'fibonacci';
const FIB_TEMPLATE_TOOLS: ReadonlySet<string> = new Set(['fibonacci', 'fib_extension']);
const TOOL_ID = /^[a-z][a-z0-9_]{0,39}$/;
const NAME_MAX = 60;
const OWNER_ID = /^[A-Za-z0-9_-]{1,128}$/;
export interface ServerPreset {
    id: string;
    tool: string;
    name: string;
    config: Record<string, unknown>;
    is_default: boolean;
}
export interface PresetUpsert {
    tool: string;
    name: string;
    config: Record<string, unknown>;
    is_default: boolean;
}
export interface LocalPresets {
    templates: readonly FibTemplate[];
    defaults: Readonly<Record<string, ToolDefault>>;
}
export interface SyncBase {
    t: Record<string, string>;
    d: Record<string, string>;
    at: number;
}
function canonical(v: unknown): string {
    const norm = (x: unknown): unknown => {
        if (Array.isArray(x))
            return x.map(norm);
        if (x !== null && typeof x === 'object') {
            const o = x as Record<string, unknown>;
            const out: Record<string, unknown> = {};
            for (const k of Object.keys(o).sort())
                if (o[k] !== undefined)
                    out[k] = norm(o[k]);
            return out;
        }
        return x;
    };
    return JSON.stringify(norm(v ?? null));
}
export function presetHash(v: unknown): string {
    const s = canonical(v);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return `${s.length.toString(36)}.${h.toString(36)}`;
}
export function templateToConfig(t: FibTemplate): Record<string, unknown> {
    const out: Record<string, unknown> = { fibLevels: t.levels.map((l) => ({ value: l.value, visible: l.visible, color: l.color, lineWidth: l.lineWidth })) };
    if (typeof t.bandAlpha === 'number')
        out.fibBandAlpha = t.bandAlpha;
    out.fibSingleColor = t.singleColor ?? null;
    out.fibGradient = t.gradient === true;
    return out;
}
export function configToTemplate(name: string, cfg: Record<string, unknown>): FibTemplate | null {
    const levels = sanitizeFibLevels(cfg.fibLevels);
    if (!levels || levels.length === 0)
        return null;
    const t: FibTemplate = { name, levels };
    if (typeof cfg.fibBandAlpha === 'number' && Number.isFinite(cfg.fibBandAlpha) && cfg.fibBandAlpha >= 0 && cfg.fibBandAlpha <= 1)
        t.bandAlpha = cfg.fibBandAlpha;
    t.singleColor = typeof cfg.fibSingleColor === 'string' ? cfg.fibSingleColor : null;
    t.gradient = cfg.fibGradient === true;
    return t;
}
export function defaultToConfig(d: ToolDefault): Record<string, unknown> {
    const { savedAt: _s, ...rest } = d;
    void _s;
    return { ...rest };
}
export function configToDefault(cfg: Record<string, unknown>): ToolDefault | null {
    return sanitizeToolDefault(cfg);
}
const templateHash = (t: FibTemplate) => presetHash(templateToConfig(t));
const defaultHash = (d: ToolDefault) => presetHash(defaultToConfig(d));
const CONTROL_RE = /[\u0000-\u001f\u007f]/;
export function isSyncableTemplateName(name: unknown): name is string {
    if (typeof name !== 'string')
        return false;
    const n = name.trim();
    return n.length > 0 && n.length <= NAME_MAX && n !== DEFAULT_PRESET_NAME && !CONTROL_RE.test(n);
}
export function syncableTemplate(t: FibTemplate | null | undefined): {
    name: string;
    norm: FibTemplate;
} | null {
    if (!t || !isSyncableTemplateName(t.name) || !Array.isArray(t.levels) || t.levels.length === 0)
        return null;
    const name = t.name.trim();
    const norm = configToTemplate(name, templateToConfig(t));
    return norm ? { name, norm } : null;
}
export interface ServerView {
    templates: Map<string, {
        preset: ServerPreset;
        template: FibTemplate;
    }>;
    defaults: Map<string, {
        preset: ServerPreset;
        def: ToolDefault;
    }>;
}
export function serverView(presets: readonly ServerPreset[]): ServerView {
    const templates: ServerView['templates'] = new Map();
    const defaults: ServerView['defaults'] = new Map();
    const sorted = [...presets].sort((a, b) => (a.tool === FIB_TEMPLATE_TOOL ? -1 : 0) - (b.tool === FIB_TEMPLATE_TOOL ? -1 : 0));
    for (const p of sorted) {
        if (!p || typeof p.tool !== 'string' || typeof p.name !== 'string' || !p.config || typeof p.config !== 'object')
            continue;
        if (FIB_TEMPLATE_TOOLS.has(p.tool) && p.name !== DEFAULT_PRESET_NAME && !templates.has(p.name)) {
            const template = configToTemplate(p.name, p.config);
            if (template)
                templates.set(p.name, { preset: p, template });
        }
        if (p.is_default && TOOL_ID.test(p.tool)) {
            const def = configToDefault(p.config);
            if (def)
                defaults.set(p.tool, { preset: p, def });
        }
    }
    return { templates, defaults };
}
export function baseFromServer(presets: readonly ServerPreset[], now: number): SyncBase {
    const v = serverView(presets);
    const t: Record<string, string> = {};
    const d: Record<string, string> = {};
    for (const [name, x] of v.templates)
        t[name] = templateHash(x.template);
    for (const [tool, x] of v.defaults)
        d[tool] = defaultHash(x.def);
    return { t, d, at: now };
}
export function baseFromLocal(local: LocalPresets, now: number): SyncBase {
    const t: Record<string, string> = {};
    const d: Record<string, string> = {};
    const seen = new Map<string, FibTemplate>();
    const held = new Set<string>();
    for (const tpl of local.templates) {
        const s = syncableTemplate(tpl);
        if (s) {
            if (!seen.has(s.name) && !held.has(s.name))
                seen.set(s.name, s.norm);
        }
        else if (tpl && typeof tpl.name === 'string' && tpl.name.trim())
            held.add(tpl.name.trim());
    }
    for (const n of held)
        seen.delete(n);
    for (const [n, norm] of seen)
        t[n] = templateHash(norm);
    for (const [tool, def] of Object.entries(local.defaults))
        if (TOOL_ID.test(tool) && def)
            d[tool] = defaultHash(def);
    return { t, d, at: now };
}
export function upsertBaseKey(u: PresetUpsert): {
    kind: 't' | 'd';
    key: string;
} | null {
    if (u.is_default)
        return { kind: 'd', key: u.tool };
    if (FIB_TEMPLATE_TOOLS.has(u.tool) && u.name !== DEFAULT_PRESET_NAME)
        return { kind: 't', key: u.name };
    return null;
}
export function plannedBase(server: readonly ServerPreset[], plan: SyncPlan, now: number): SyncBase {
    const b = baseFromServer(server, now);
    for (const u of plan.upserts) {
        const k = upsertBaseKey(u);
        if (!k)
            continue;
        if (k.kind === 'd') {
            const def = configToDefault(u.config);
            if (def)
                b.d[k.key] = defaultHash(def);
        }
        else {
            const tpl = configToTemplate(u.name, u.config);
            if (tpl)
                b.t[k.key] = templateHash(tpl);
        }
    }
    for (const x of plan.deleteTemplates)
        delete b.t[x.name];
    for (const tool of plan.clearDefaults)
        delete b.d[tool];
    return b;
}
export interface FailedKeys {
    t: ReadonlySet<string>;
    d: ReadonlySet<string>;
}
export function rejectedIndexes(body: unknown): Set<number> {
    const out = new Set<number>();
    const list = body && typeof body === 'object' ? (body as {
        rejected?: unknown;
    }).rejected : null;
    if (Array.isArray(list))
        for (const r of list) {
            const i = r && typeof r === 'object' ? (r as {
                index?: unknown;
            }).index : null;
            if (typeof i === 'number' && Number.isInteger(i) && i >= 0)
                out.add(i);
        }
    return out;
}
export function settleBase(prev: SyncBase, planned: SyncBase, local: LocalPresets, fresh: readonly ServerPreset[], failed: FailedKeys, now: number): SyncBase {
    const S = baseFromServer(fresh, now);
    const L = baseFromLocal(local, now);
    const pick = (kind: 't' | 'd'): Record<string, string> => {
        const out: Record<string, string> = {};
        const keys = new Set([...Object.keys(prev[kind]), ...Object.keys(planned[kind]), ...Object.keys(S[kind]), ...Object.keys(L[kind])]);
        for (const k of keys) {
            const s = S[kind][k] ?? '';
            const v = s === (L[kind][k] ?? '') ? s : failed[kind].has(k) ? prev[kind][k] : planned[kind][k];
            if (v)
                out[k] = v;
        }
        return out;
    };
    return { t: pick('t'), d: pick('d'), at: now };
}
export interface SyncPlan {
    merge: PresetUpsert[];
    upserts: PresetUpsert[];
    deleteTemplates: Array<{
        tool: string;
        name: string;
    }>;
    clearDefaults: string[];
    nextTemplates: FibTemplate[] | null;
    defaultChanges: Record<string, ToolDefault | null>;
}
const freeName = (base: string, taken: ReadonlySet<string>): string => {
    if (!taken.has(base))
        return base;
    for (let i = 2; i < 1000; i++) {
        const suffix = ` (${i})`;
        const n = base.slice(0, NAME_MAX - suffix.length).trimEnd() + suffix;
        if (!taken.has(n))
            return n;
    }
    return base;
};
export interface ForeignKeys {
    t: ReadonlySet<string>;
    d: ReadonlySet<string>;
}
export const NO_FOREIGN: ForeignKeys = { t: new Set<string>(), d: new Set<string>() };
export function foreignLocalKeys(local: LocalPresets, others: readonly SyncBase[], own: SyncBase | null): ForeignKeys {
    if (others.length === 0)
        return NO_FOREIGN;
    const L = baseFromLocal(local, 0);
    const t = new Set<string>();
    const d = new Set<string>();
    for (const [name, h] of Object.entries(L.t))
        if (own?.t[name] !== h && others.some((b) => b.t[name] === h))
            t.add(name);
    for (const [tool, h] of Object.entries(L.d))
        if (own?.d[tool] !== h && others.some((b) => b.d[tool] === h))
            d.add(tool);
    return t.size === 0 && d.size === 0 ? NO_FOREIGN : { t, d };
}
export function localUploads(local: LocalPresets, foreign: ForeignKeys = NO_FOREIGN): PresetUpsert[] {
    const out: PresetUpsert[] = [];
    const seen = new Set<string>();
    for (const t of local.templates) {
        const s = syncableTemplate(t);
        if (!s || seen.has(s.name))
            continue;
        seen.add(s.name);
        if (foreign.t.has(s.name))
            continue;
        out.push({ tool: FIB_TEMPLATE_TOOL, name: s.name, config: templateToConfig(t), is_default: false });
    }
    for (const [tool, d] of Object.entries(local.defaults)) {
        if (!TOOL_ID.test(tool) || !d || foreign.d.has(tool))
            continue;
        const config = defaultToConfig(d);
        if (Object.keys(config).length === 0)
            continue;
        out.push({ tool, name: DEFAULT_PRESET_NAME, config, is_default: true });
    }
    return out;
}
export interface PlanOptions {
    localObserved?: boolean;
    foreign?: ForeignKeys;
    restoreMissing?: boolean;
}
export function planToolPresetsSync(base: SyncBase | null, local: LocalPresets, server: readonly ServerPreset[], opts: PlanOptions = {}): SyncPlan {
    const plan: SyncPlan = { merge: [], upserts: [], deleteTemplates: [], clearDefaults: [], nextTemplates: null, defaultChanges: {} };
    const foreign = opts.foreign ?? NO_FOREIGN;
    if (base === null) {
        plan.merge = localUploads(local, foreign);
        return plan;
    }
    const sv = serverView(server);
    const localT = new Map<string, {
        raw: FibTemplate;
        norm: FibTemplate;
    }>();
    const held = new Set<string>();
    for (const t of local.templates) {
        const s = syncableTemplate(t);
        if (s) {
            if (!localT.has(s.name) && !held.has(s.name))
                localT.set(s.name, { raw: t, norm: s.norm });
        }
        else if (t && typeof t.name === 'string' && t.name.trim())
            held.add(t.name.trim());
    }
    for (const n of held)
        localT.delete(n);
    const localEmpty = local.templates.length === 0 && Object.keys(local.defaults).length === 0;
    const baseEmpty = Object.keys(base.t).length === 0 && Object.keys(base.d).length === 0;
    const lostLocal = opts.localObserved !== true && localEmpty && !baseEmpty;
    const next = new Map<string, FibTemplate>();
    for (const [n, x] of localT)
        next.set(n, x.raw);
    let templatesChanged = false;
    const takenServer = new Set<string>([...sv.templates.keys(), ...held]);
    for (const name of new Set([...localT.keys(), ...sv.templates.keys(), ...Object.keys(base.t)])) {
        if (name === DEFAULT_PRESET_NAME || held.has(name))
            continue;
        const LX = localT.get(name);
        const L = LX?.raw;
        const S = sv.templates.get(name);
        const hL = LX ? templateHash(LX.norm) : '';
        const hS = S ? templateHash(S.template) : '';
        const hB = base.t[name] ?? '';
        if (hL === hS)
            continue;
        if (L && foreign.t.has(name)) {
            if (S) {
                next.set(name, S.template);
                templatesChanged = true;
            }
            continue;
        }
        if (hL === hB || lostLocal) {
            if (S)
                next.set(name, S.template);
            else
                next.delete(name);
            templatesChanged = true;
        }
        else if (hS === hB) {
            if (L)
                plan.upserts.push({ tool: S?.preset.tool ?? FIB_TEMPLATE_TOOL, name, config: templateToConfig(L), is_default: false });
            else if (S && opts.restoreMissing === true) {
                next.set(name, S.template);
                templatesChanged = true;
            }
            else if (S)
                plan.deleteTemplates.push({ tool: S.preset.tool, name });
        }
        else {
            if (S)
                next.set(name, S.template);
            else
                next.delete(name);
            templatesChanged = true;
            if (L) {
                const alt = freeName(name, new Set([...takenServer, ...next.keys()]));
                takenServer.add(alt);
                next.set(alt, { ...L, name: alt });
                plan.upserts.push({ tool: FIB_TEMPLATE_TOOL, name: alt, config: templateToConfig(L), is_default: false });
            }
        }
    }
    if (templatesChanged) {
        const out: FibTemplate[] = [];
        const used = new Set<string>();
        for (const t of local.templates) {
            const s = syncableTemplate(t);
            if (s && localT.get(s.name)?.raw === t) {
                const n = next.get(s.name);
                if (n)
                    out.push(n);
                used.add(s.name);
            }
            else
                out.push(t);
        }
        for (const [n, t] of next)
            if (!used.has(n))
                out.push(t);
        plan.nextTemplates = out;
    }
    for (const tool of new Set([...Object.keys(local.defaults), ...sv.defaults.keys(), ...Object.keys(base.d)])) {
        if (!TOOL_ID.test(tool))
            continue;
        const L = local.defaults[tool];
        const S = sv.defaults.get(tool);
        const hL = L ? defaultHash(L) : '';
        const hS = S ? defaultHash(S.def) : '';
        const hB = base.d[tool] ?? '';
        if (hL === hS)
            continue;
        if (L && foreign.d.has(tool)) {
            if (S)
                plan.defaultChanges[tool] = S.def;
            continue;
        }
        if (hL === hB || lostLocal) {
            plan.defaultChanges[tool] = S ? S.def : null;
        }
        else if (hS === hB) {
            if (L)
                plan.upserts.push({ tool, name: DEFAULT_PRESET_NAME, config: defaultToConfig(L), is_default: true });
            else if (S && opts.restoreMissing === true)
                plan.defaultChanges[tool] = S.def;
            else
                plan.clearDefaults.push(tool);
        }
        else {
            plan.defaultChanges[tool] = S ? S.def : null;
            if (L) {
                const taken = new Set(server.filter((p) => p.tool === tool).map((p) => p.name));
                plan.upserts.push({ tool, name: freeName(DEFAULT_PRESET_NAME, taken), config: defaultToConfig(L), is_default: false });
            }
        }
    }
    return plan;
}
export function planAdoptServer(local: LocalPresets, server: readonly ServerPreset[]): SyncPlan {
    const plan: SyncPlan = { merge: [], upserts: [], deleteTemplates: [], clearDefaults: [], nextTemplates: null, defaultChanges: {} };
    const sv = serverView(server);
    const next: FibTemplate[] = [];
    const seen = new Set<string>();
    let changed = false;
    for (const t of local.templates) {
        const name = typeof t?.name === 'string' ? t.name.trim() : '';
        const s = syncableTemplate(t);
        const S = s && !seen.has(s.name) ? sv.templates.get(s.name) : undefined;
        if (s && S && templateHash(S.template) !== templateHash(s.norm)) {
            next.push(S.template);
            changed = true;
        }
        else
            next.push(t);
        if (name)
            seen.add(name);
    }
    for (const [name, S] of sv.templates)
        if (!seen.has(name)) {
            next.push(S.template);
            changed = true;
        }
    if (changed)
        plan.nextTemplates = next;
    for (const [tool, S] of sv.defaults) {
        const L = local.defaults[tool];
        if (!L || defaultHash(L) !== defaultHash(S.def))
            plan.defaultChanges[tool] = S.def;
    }
    return plan;
}
export const planHasServerWrites = (p: SyncPlan): boolean => p.merge.length > 0 || p.upserts.length > 0 || p.deleteTemplates.length > 0 || p.clearDefaults.length > 0;
export const planHasLocalWrites = (p: SyncPlan): boolean => p.nextTemplates !== null || Object.keys(p.defaultChanges).length > 0;
export interface StorageLike {
    getItem(k: string): string | null;
    setItem(k: string, v: string): void;
}
function readAll(storage: StorageLike | null): Record<string, SyncBase> {
    if (!storage)
        return {};
    try {
        const raw = storage.getItem(TOOL_PRESETS_SYNC_KEY);
        const j = raw ? JSON.parse(raw) : null;
        const users = j && typeof j === 'object' && j.v === 1 && j.users && typeof j.users === 'object' ? j.users : {};
        const out: Record<string, SyncBase> = {};
        for (const [k, b] of Object.entries(users as Record<string, any>)) {
            if (!OWNER_ID.test(k) || !b || typeof b !== 'object')
                continue;
            const t = b.t && typeof b.t === 'object' ? b.t : {};
            const d = b.d && typeof b.d === 'object' ? b.d : {};
            out[k] = { t: { ...t }, d: { ...d }, at: typeof b.at === 'number' ? b.at : 0 };
        }
        return out;
    }
    catch {
        return {};
    }
}
export function readSyncBase(storage: StorageLike | null, userId: string): SyncBase | null {
    return readAll(storage)[userId] ?? null;
}
export function readOtherSyncBases(storage: StorageLike | null, userId: string): SyncBase[] {
    return Object.entries(readAll(storage)).filter(([owner]) => owner !== userId).map(([, b]) => b);
}
export function writeSyncBase(storage: StorageLike | null, userId: string, base: SyncBase): void {
    if (!storage || !OWNER_ID.test(userId))
        return;
    try {
        const all = readAll(storage);
        all[userId] = base;
        storage.setItem(TOOL_PRESETS_SYNC_KEY, JSON.stringify({ v: 1, users: all }));
    }
    catch { }
}
export const INDICATOR_PRESET_PREFIX = 'indicator:';
export interface IndicatorDefaultStyle {
    params?: Record<string, number | boolean | string>;
    color?: string;
    lineWidth?: number;
    hiddenOutputs?: string[];
    pane?: number;
}
const IND_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const OUTPUT_RE = /^[A-Za-z0-9_]{1,64}$/;
const PARAM_KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
export function sanitizeIndicatorDefault(cfg: Record<string, unknown>): IndicatorDefaultStyle | null {
    const out: IndicatorDefaultStyle = {};
    if (cfg.params && typeof cfg.params === 'object' && !Array.isArray(cfg.params)) {
        const params: Record<string, number | boolean | string> = {};
        for (const [k, v] of Object.entries(cfg.params as Record<string, unknown>)) {
            if (!PARAM_KEY_RE.test(k))
                continue;
            if ((typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean' || (typeof v === 'string' && v.length <= 64))
                params[k] = v;
        }
        if (Object.keys(params).length > 0)
            out.params = params;
    }
    if (typeof cfg.color === 'string' && IND_COLOR_RE.test(cfg.color))
        out.color = cfg.color;
    if (typeof cfg.lineWidth === 'number' && Number.isFinite(cfg.lineWidth) && cfg.lineWidth >= 1 && cfg.lineWidth <= 10)
        out.lineWidth = cfg.lineWidth;
    if (Array.isArray(cfg.hiddenOutputs) && cfg.hiddenOutputs.length <= 32 && cfg.hiddenOutputs.every((o) => typeof o === 'string' && OUTPUT_RE.test(o)))
        out.hiddenOutputs = [...cfg.hiddenOutputs as string[]];
    if (typeof cfg.pane === 'number' && Number.isInteger(cfg.pane) && cfg.pane >= 0 && cfg.pane <= 32)
        out.pane = cfg.pane;
    return Object.keys(out).length > 0 ? out : null;
}
export function indicatorDefaultsFromServer(presets: readonly ServerPreset[]): Record<string, IndicatorDefaultStyle> {
    const out: Record<string, IndicatorDefaultStyle> = {};
    for (const p of presets) {
        if (!p.is_default || typeof p.tool !== 'string' || !p.tool.startsWith(INDICATOR_PRESET_PREFIX))
            continue;
        const id = p.tool.slice(INDICATOR_PRESET_PREFIX.length);
        if (!/^[a-z][a-z0-9_]{0,63}$/.test(id))
            continue;
        const s = sanitizeIndicatorDefault(p.config);
        if (s)
            out[id] = s;
    }
    return out;
}
export function applyIndicatorDefault<T extends {
    params: Record<string, unknown>;
    color?: string;
    pane?: number;
}>(base: T, def: IndicatorDefaultStyle | null | undefined, knownParams: readonly string[]): T & {
    lineWidth?: number;
    hiddenOutputs?: string[];
} {
    if (!def)
        return base;
    const params = { ...base.params };
    for (const [k, v] of Object.entries(def.params ?? {}))
        if (knownParams.includes(k))
            params[k] = v;
    return {
        ...base,
        params,
        ...(def.color !== undefined ? { color: def.color } : {}),
        ...(def.pane !== undefined ? { pane: def.pane } : {}),
        ...(def.lineWidth !== undefined ? { lineWidth: def.lineWidth } : {}),
        ...(def.hiddenOutputs !== undefined ? { hiddenOutputs: [...def.hiddenOutputs] } : {}),
    };
}
export function parsePresetList(body: unknown): ServerPreset[] | null {
    const list = body && typeof body === 'object' ? (body as {
        presets?: unknown;
    }).presets : null;
    if (!Array.isArray(list))
        return null;
    const out: ServerPreset[] = [];
    for (const p of list) {
        if (!p || typeof p !== 'object')
            continue;
        const r = p as Record<string, unknown>;
        if (typeof r.id !== 'string' || typeof r.tool !== 'string' || typeof r.name !== 'string')
            continue;
        if (!r.config || typeof r.config !== 'object' || Array.isArray(r.config))
            continue;
        out.push({ id: r.id, tool: r.tool, name: r.name, config: r.config as Record<string, unknown>, is_default: r.is_default === true });
    }
    return out;
}
