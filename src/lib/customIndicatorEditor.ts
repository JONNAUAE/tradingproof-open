import { colors } from './designTokens';
export const VALIDATE_DEBOUNCE_MS = 400;
export const SPARKLINE_MAX_POINTS = 50;
export function applySuggestion(formula: string, position: number, token: string | undefined | null, suggestion: string): string {
    if (typeof formula !== 'string' || typeof suggestion !== 'string' || suggestion.length === 0) {
        return formula;
    }
    if (typeof token !== 'string' || token.length === 0)
        return formula;
    const pos = Number.isFinite(position) ? Math.max(0, Math.floor(position)) : 0;
    if (formula.startsWith(token, pos)) {
        return formula.slice(0, pos) + suggestion + formula.slice(pos + token.length);
    }
    const idx = formula.indexOf(token, pos);
    if (idx >= 0) {
        return formula.slice(0, idx) + suggestion + formula.slice(idx + token.length);
    }
    return formula;
}
export interface SparklinePoint {
    x: number;
    y: number;
}
export function sparklineSegments(tail: ReadonlyArray<{
    value: number | null;
}>, w: number, h: number, pad = 2): SparklinePoint[][] {
    if (!Array.isArray(tail) || tail.length === 0 || !(w > 0) || !(h > 0))
        return [];
    let min = Infinity;
    let max = -Infinity;
    for (const p of tail) {
        const v = p?.value;
        if (typeof v === 'number' && Number.isFinite(v)) {
            if (v < min)
                min = v;
            if (v > max)
                max = v;
        }
    }
    if (min === Infinity)
        return [];
    const innerW = Math.max(1, w - pad * 2);
    const innerH = Math.max(1, h - pad * 2);
    const span = max - min;
    const denomX = Math.max(1, tail.length - 1);
    const segments: SparklinePoint[][] = [];
    let current: SparklinePoint[] = [];
    for (let i = 0; i < tail.length; i++) {
        const v = tail[i]?.value;
        if (typeof v !== 'number' || !Number.isFinite(v)) {
            if (current.length > 0) {
                segments.push(current);
                current = [];
            }
            continue;
        }
        const x = pad + (i / denomX) * innerW;
        const yNorm = span > 0 ? (v - min) / span : 0.5;
        const y = pad + (1 - yNorm) * innerH;
        current.push({ x, y });
    }
    if (current.length > 0)
        segments.push(current);
    return segments;
}
export function originBadgeKey(origin: string | null | undefined): 'badgeMcp' | 'badgeUi' {
    return origin === 'mcp' ? 'badgeMcp' : 'badgeUi';
}
export const SHOW_MODEL_NAME: boolean = false;
export const CUSTOM_ORIGIN_KEYS = ['ui', 'proof', 'mcp', 'import'] as const;
export type CustomOriginKey = (typeof CUSTOM_ORIGIN_KEYS)[number];
export function originBadgeN3Key(origin: string | null | undefined): CustomOriginKey {
    return (CUSTOM_ORIGIN_KEYS as readonly string[]).includes(origin as string)
        ? (origin as CustomOriginKey)
        : 'ui';
}
export function isAiOrigin(key: CustomOriginKey): boolean {
    return key === 'proof' || key === 'mcp';
}
const MODEL_ID_RE = /^[A-Za-z0-9._/-]{1,64}$/;
export function originModelLabel(origin: string | null | undefined, originModel: unknown, showModelName: boolean = SHOW_MODEL_NAME): string | null {
    if (!showModelName)
        return null;
    if (originBadgeN3Key(origin) !== 'proof')
        return null;
    if (typeof originModel !== 'string' || !MODEL_ID_RE.test(originModel))
        return null;
    return originModel;
}
export function shouldShowMcpQuantNote(tier: string | null | undefined, mcpOpenTiers: boolean): boolean {
    return tier !== 'quant' && !mcpOpenTiers;
}
export interface AutoShowCopyKeys {
    hint: 'autoShow.hint' | 'autoShow.hintN3';
    toastAdded: 'autoShow.toastAdded' | 'autoShow.toastAddedN3';
    toastCap: 'autoShow.toastCap';
    toastFailed: 'autoShow.toastFailed' | 'autoShow.toastFailedN3';
}
export function autoShowCopyKeys(n3: boolean): AutoShowCopyKeys {
    return n3
        ? { hint: 'autoShow.hintN3', toastAdded: 'autoShow.toastAddedN3', toastCap: 'autoShow.toastCap', toastFailed: 'autoShow.toastFailedN3' }
        : { hint: 'autoShow.hint', toastAdded: 'autoShow.toastAdded', toastCap: 'autoShow.toastCap', toastFailed: 'autoShow.toastFailed' };
}
export function customIndicatorDefaultColor(n3: boolean): string {
    return n3 ? colors.violet : colors.blue;
}
export function formatStatNumber(v: number | null | undefined): string {
    if (v === null || v === undefined || !Number.isFinite(v))
        return '—';
    const abs = Math.abs(v);
    if (abs >= 1000) {
        return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    if (abs >= 1)
        return v.toFixed(2);
    if (abs === 0)
        return '0';
    return v.toPrecision(4);
}
export const CUSTOM_UI_I18N_KEYS: readonly string[] = [
    'section',
    'badgeMcp',
    'badgeUi',
    'new',
    'emptyTitle',
    'emptyBody',
    'askClaude',
    'askClaudePrompt',
    'editRow',
    'editLocked',
    'editor.titleNew',
    'editor.titleEdit',
    'editor.close',
    'editor.name',
    'editor.namePlaceholder',
    'editor.nameRequired',
    'editor.formula',
    'editor.formulaPlaceholder',
    'editor.writeMyself',
    'editor.askClaudeHint',
    'editor.askClaudePrompt',
    'editor.validating',
    'editor.valid',
    'editor.validateError',
    'editor.suggestion',
    'editor.preview',
    'editor.previewEmpty',
    'editor.previewError',
    'editor.previewStats',
    'editor.style',
    'editor.color',
    'editor.display',
    'editor.overlay',
    'editor.pane',
    'editor.create',
    'editor.save',
    'editor.saving',
    'editor.cancel',
    'editor.delete',
    'editor.confirmDelete',
    'editor.deleteInUse',
    'editor.forceDelete',
    'editor.errorSave',
    'editor.capReached',
    'emptyBodyN3',
    'editor.askProof',
    'editor.askProofHint',
    'editor.copyPrompt',
    'editor.copyPromptHint',
    'editor.mcpQuantNote',
    'editor.mcpQuantNoteNoProof',
    'origin.ui',
    'origin.proof',
    'origin.mcp',
    'origin.import',
    'autoShow.hint',
    'autoShow.hintN3',
    'autoShow.toastAdded',
    'autoShow.toastAddedN3',
    'autoShow.toastCap',
    'autoShow.toastFailed',
    'autoShow.toastFailedN3',
] as const;
export const PROMPT_CHIP_I18N_KEYS: readonly string[] = ['copied', 'copiedN3'] as const;
