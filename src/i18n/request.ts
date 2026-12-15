import { getRequestConfig } from 'next-intl/server';
import { cookies, headers } from 'next/headers';
import { LOCALE_COOKIE } from './cookie';
import { resolveLocale, type Locale } from './detectLocale';
import { withFuturesMessagesGate } from './futuresMessages';
import { withCgPairsMessagesGate } from './cgPairsMessages';
import { loadOpenMessages } from './openMessages';
export { LOCALES, DEFAULT_LOCALE, isLocale } from './detectLocale';
export type { Locale } from './detectLocale';
export { LOCALE_COOKIE };
export { OPEN_NAMESPACES, OPEN_ALL_NAMESPACES } from './openMessages';
export default getRequestConfig(async () => {
    const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
    const locale: Locale = resolveLocale(cookieLocale, (await headers()).get('accept-language'));
    const messages = withCgPairsMessagesGate(withFuturesMessagesGate(await loadOpenMessages(locale), false), true);
    return { locale, messages };
});
