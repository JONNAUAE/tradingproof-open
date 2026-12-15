import { useSyncExternalStore } from 'react';
import enErrors from './messages/en/errorScreens.json';
import esErrors from './messages/es/errorScreens.json';
import { LOCALE_COOKIE } from './cookie';
import { resolveLocale, type Locale } from './detectLocale';
export type ErrorScreenTexts = typeof enErrors;
const TEXTS: Record<Locale, ErrorScreenTexts> = { en: enErrors, es: esErrors };
export function clientLocale(): Locale {
    if (typeof document === 'undefined')
        return 'en';
    const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]*)`));
    const nav = typeof navigator !== 'undefined' ? navigator.language : '';
    return resolveLocale(m?.[1], nav);
}
export function errorScreenTexts(locale: Locale): ErrorScreenTexts {
    return TEXTS[locale] ?? TEXTS.en;
}
const noopSubscribe = () => () => { };
const serverLocale = (): Locale => 'en';
export function useErrorScreenTexts(): ErrorScreenTexts {
    return errorScreenTexts(useSyncExternalStore(noopSubscribe, clientLocale, serverLocale));
}
