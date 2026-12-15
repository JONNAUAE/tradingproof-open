'use client';
import { useCallback, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from '@/i18n/cookie';
export type Locale = 'en' | 'es';
export function useLocaleToggle() {
    const locale = useLocale() as Locale;
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const setLocale = useCallback((next: Locale) => {
        const secure = window.location.protocol === 'https:' ? '; Secure' : '';
        document.cookie =
            `${LOCALE_COOKIE}=${next}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
        document.documentElement.lang = next;
        startTransition(() => router.refresh());
    }, [router]);
    const toggle = useCallback(() => {
        setLocale(locale === 'es' ? 'en' : 'es');
    }, [locale, setLocale]);
    return { locale, setLocale, toggle, isPending };
}
