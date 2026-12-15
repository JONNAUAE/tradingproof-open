export const N3_ERROR_CODES = [
    'feature_disabled',
    'tool_denied_for_channel',
    'custom_indicator_missing',
    'custom_indicator_invalid',
    'custom_ref_malformed',
    'cap_reached',
    'name_taken',
    'payload_too_large',
    'strategy_armed',
    'confirmation_required',
    'confirmation_stale',
    'confirmation_expired',
    'confirmation_rejected',
    'code_invalid',
    'market_unsupported',
    'tier_required',
    'phone_required',
    'sandbox_unavailable',
    'sandbox_error',
    'action_not_found',
    'action_already_undone',
    'proof_brain_erased',
    'idempotency_key_reused',
    'rate_limited',
    'usage_cap_reached',
    'usage_store_unavailable',
] as const;
export type N3ErrorCode = (typeof N3_ERROR_CODES)[number];
export interface N3ErrorBody {
    code: N3ErrorCode;
    message: string;
    hint: string;
    field?: string;
    details?: Record<string, unknown>;
}
export const N3_ERROR_I18N_PREFIX = 'n3.errors' as const;
export const N3_ERROR_FALLBACK_KEY = 'n3.errorFallback' as const;
export type N3ErrorI18nKey = `${typeof N3_ERROR_I18N_PREFIX}.${N3ErrorCode}`;
const CODE_SET: ReadonlySet<string> = new Set(N3_ERROR_CODES);
export function isN3ErrorCode(v: unknown): v is N3ErrorCode {
    return typeof v === 'string' && CODE_SET.has(v);
}
export function n3ErrorI18nKey(code: N3ErrorCode): N3ErrorI18nKey {
    return `${N3_ERROR_I18N_PREFIX}.${code}`;
}
export function n3ErrorKeyFor(code: unknown): N3ErrorI18nKey | typeof N3_ERROR_FALLBACK_KEY {
    return isN3ErrorCode(code) ? n3ErrorI18nKey(code) : N3_ERROR_FALLBACK_KEY;
}
const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export function parseN3Error(body: unknown): N3ErrorBody | null {
    if (!isPlainObject(body))
        return null;
    const { code, message, hint, field, details } = body;
    if (!isN3ErrorCode(code))
        return null;
    if (typeof message !== 'string' || typeof hint !== 'string')
        return null;
    const out: N3ErrorBody = { code, message, hint };
    if (typeof field === 'string')
        out.field = field;
    if (isPlainObject(details))
        out.details = details;
    return out;
}
export type N3Translate = (key: string) => string;
export function n3ErrorText(t: N3Translate, err: {
    code?: unknown;
} | null | undefined): string {
    return t(n3ErrorKeyFor(err?.code));
}
