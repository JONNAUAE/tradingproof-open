import shellEn from '@/open/shell/messages.en.json';
import shellEs from '@/open/shell/messages.es.json';
import codeEn from '@/open/code/messages.en.json';
import codeEs from '@/open/code/messages.es.json';
import liqEn from '@/open/liq/messages.en.json';
import liqEs from '@/open/liq/messages.es.json';
import barEn from '@/open/bar/messages.en.json';
import barEs from '@/open/bar/messages.es.json';
import pairsEn from '@/open/pairs/messages.en.json';
import pairsEs from '@/open/pairs/messages.es.json';
import coinEn from '@/open/coin/messages.en.json';
import coinEs from '@/open/coin/messages.es.json';
import type { Locale } from './detectLocale';
export const OPEN_NAMESPACES = ['common', 'orderflow', 'orderflow2', 'statusbar', 'start', 'open'] as const;
const FEATURE_MESSAGES: Record<Locale, Record<string, unknown>> = {
    en: { openShell: shellEn, openCode: codeEn.openCode, openLiq: liqEn, openBar: barEn, openPairs: pairsEn, openCoin: coinEn },
    es: { openShell: shellEs, openCode: codeEs.openCode, openLiq: liqEs, openBar: barEs, openPairs: pairsEs, openCoin: coinEs },
};
export const OPEN_ALL_NAMESPACES = [...OPEN_NAMESPACES, 'openShell', 'openCode', 'openLiq', 'openBar', 'openPairs', 'openCoin'] as const;
export async function loadOpenMessages(locale: Locale): Promise<Record<string, unknown>> {
    const entries = await Promise.all(OPEN_NAMESPACES.map(async (ns) => [ns, (await import(`./messages/${locale}/${ns}.json`)).default as unknown] as const));
    return { ...Object.fromEntries(entries), ...FEATURE_MESSAGES[locale] };
}
