export const LOCALES = ['en', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export function isLocale(value: string | null | undefined): value is Locale {
    return value === 'en' || value === 'es';
}
export function firstAcceptLanguage(header: string | null | undefined): string {
    return header?.split(',')[0]?.trim().toLowerCase() ?? '';
}
export function detectFromAcceptLanguage(header: string | null | undefined): Locale {
    return firstAcceptLanguage(header).startsWith('es') ? 'es' : DEFAULT_LOCALE;
}
export function resolveLocale(cookieValue: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
    return isLocale(cookieValue) ? cookieValue : detectFromAcceptLanguage(acceptLanguage);
}
