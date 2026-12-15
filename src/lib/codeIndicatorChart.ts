import type { CustomIndicatorDef, CustomIndicatorStyle } from '@tp/indicators';
import type { ActiveIndicator } from '@/stores/chartStore';
import { parseCodeError, formatLineCol } from '@/lib/codeAlgorithm';
import { isN3ErrorCode, n3ErrorText, type N3ErrorBody } from '@/lib/n3Errors';
import { buildCustomActiveIndicator, type FreeSubPaneInput } from '@/lib/customIndicatorLive';
export interface CustomRowLike {
    id: string;
    name: string;
    formula?: string | null;
    params?: Record<string, number> | null;
    style?: CustomIndicatorStyle | null;
    origin?: string | null;
    kind?: 'formula' | 'code' | string | null;
    outputs?: unknown;
}
export function isCodeKindRow(row: Pick<CustomRowLike, 'kind'> | null | undefined): boolean {
    return !!row && row.kind === 'code';
}
export function toCustomIndicatorDef(row: CustomRowLike): CustomIndicatorDef {
    const base: CustomIndicatorDef = {
        id: row.id,
        name: row.name,
        formula: typeof row.formula === 'string' ? row.formula : '',
        params: row.params ?? undefined,
        style: row.style ?? undefined,
        origin: row.origin ?? undefined,
    };
    if (!isCodeKindRow(row))
        return base;
    const outputs = Array.isArray(row.outputs)
        ? row.outputs.filter((o): o is string => typeof o === 'string')
        : [];
    return { ...base, kind: 'code', outputs };
}
export type AddCustomFailReason = 'sandboxOff' | 'noOutputs' | 'formula';
export type AddCustomPlan = {
    action: 'add';
    payload: Omit<ActiveIndicator, 'instanceId'>;
} | {
    action: 'cap';
} | {
    action: 'failed';
    reason: AddCustomFailReason;
};
export interface PlanAddCustomInput {
    row: CustomRowLike;
    fullId: string;
    meta: {
        params: ReadonlyArray<{
            key: string;
            default: number | boolean | string;
        }>;
    } | undefined;
    sandboxOn: boolean;
    activeCount: number;
    cap: number;
    fallbackColor: string;
    active?: ReadonlyArray<FreeSubPaneInput>;
}
export function planAddCustom(input: PlanAddCustomInput): AddCustomPlan {
    const code = isCodeKindRow(input.row);
    if (code && !input.sandboxOn)
        return { action: 'failed', reason: 'sandboxOff' };
    if (!input.meta)
        return { action: 'failed', reason: code ? 'noOutputs' : 'formula' };
    if (input.activeCount >= input.cap)
        return { action: 'cap' };
    return {
        action: 'add',
        payload: buildCustomActiveIndicator({
            fullId: input.fullId,
            metaParams: input.meta.params,
            style: input.row.style ?? null,
            fallbackColor: input.fallbackColor,
            codePlacement: { isCode: code, active: input.active ?? [] },
        }),
    };
}
export type CodeChartTranslate = (key: string, values?: Record<string, string | number>) => string;
export const CODE_SERIES_I18N_PREFIX = 'indicators.custom.codeSeries' as const;
export const CODE_SERIES_I18N_KEYS: readonly string[] = [
    'failed',
    'addFailed',
    'reasons.sandboxOff',
    'reasons.noOutputs',
    'reasons.formula',
    'reasons.noCandles',
    'reasons.session',
    'reasons.transient',
] as const;
export function addCustomFailureText(t: CodeChartTranslate, name: string, reason: AddCustomFailReason): string {
    return t(`${CODE_SERIES_I18N_PREFIX}.addFailed`, {
        name,
        reason: t(`${CODE_SERIES_I18N_PREFIX}.reasons.${reason}`),
    });
}
export interface CodeSeriesFailure {
    code: string | null;
    error: N3ErrorBody | null;
    reason: 'no_token' | 'off' | 'unauthorized' | 'client' | 'server' | 'network' | 'invalid' | 'exception';
}
export function codeSeriesFailureReason(t: CodeChartTranslate, failure: CodeSeriesFailure): string {
    if (failure.code === 'sandbox_error') {
        const view = parseCodeError(failure.error);
        if (view) {
            const label = t(`indicators.custom.editor.codeErrors.${view.code}`);
            const where = formatLineCol(view);
            return where ? t('indicators.custom.editor.codeErrorAt', { code: label, where }) : label;
        }
    }
    if (failure.code === 'no_candles')
        return t(`${CODE_SERIES_I18N_PREFIX}.reasons.noCandles`);
    if (failure.code && isN3ErrorCode(failure.code))
        return n3ErrorText((k) => t(k), { code: failure.code });
    if (failure.reason === 'off')
        return n3ErrorText((k) => t(k), { code: 'feature_disabled' });
    if (failure.reason === 'unauthorized' || failure.reason === 'no_token') {
        return t(`${CODE_SERIES_I18N_PREFIX}.reasons.session`);
    }
    return t(`${CODE_SERIES_I18N_PREFIX}.reasons.transient`);
}
export function codeSeriesFailureText(t: CodeChartTranslate, name: string, failure: CodeSeriesFailure): string {
    return t(`${CODE_SERIES_I18N_PREFIX}.failed`, { name, reason: codeSeriesFailureReason(t, failure) });
}
