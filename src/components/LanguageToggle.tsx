'use client';
import { Globe } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useLocaleToggle } from '@/hooks/useLocaleToggle';
export function LanguageToggle({ floating = true, bar = false, fitLabel }: {
    floating?: boolean;
    bar?: boolean;
    fitLabel?: {
        tier: string;
        className: string;
    };
} = {}) {
    const t = useTranslations('common');
    const { locale, toggle, isPending } = useLocaleToggle();
    const targetName = locale === 'es' ? t('language.english') : t('language.spanish');
    const label = t('language.switchTo', { language: targetName });
    if (bar) {
        return (<button type="button" onClick={toggle} disabled={isPending} aria-label={label} title={label} className="flex items-center gap-1 p-1.5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 transition-colors disabled:opacity-60 disabled:cursor-progress">
        <Globe size={14} aria-hidden/>
        <span data-tb-label={fitLabel?.tier} className={`${fitLabel ? fitLabel.className : 'hidden 2xl:inline'} text-[10px] font-bold`}>
          {locale.toUpperCase()}
        </span>
      </button>);
    }
    return (<button type="button" onClick={toggle} disabled={isPending} aria-label={label} title={label} style={{
            ...(floating && {
                position: 'fixed' as const,
                left: 16,
                bottom: `calc(114px + env(safe-area-inset-bottom, 0px))`,
                zIndex: 100000,
            }),
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            height: 36,
            padding: '0 12px',
            borderRadius: 8,
            background: 'var(--nx-glass-bg)',
            border: '1px solid var(--nx-glass-border)',
            color: 'var(--nx-text-primary)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.30)',
            cursor: isPending ? 'progress' : 'pointer',
            opacity: isPending ? 0.6 : 1,
            fontSize: 12,
            fontWeight: 500,
            whiteSpace: 'nowrap',
        }}>
      <Globe size={16} aria-hidden/>
      <span>{locale.toUpperCase()}</span>
    </button>);
}
