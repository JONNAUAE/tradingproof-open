'use client';
import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import { Sun, Moon, Monitor } from 'lucide-react';
import { normalizeThemeMode, nextThemeMode, type ThemeMode } from '@/lib/themeMode';
const MODE_ICON = { dark: Moon, light: Sun, system: Monitor } as const;
export function ThemeToggle({ floating = true, iconOnly = false, bar = false }: {
    floating?: boolean;
    iconOnly?: boolean;
    bar?: boolean;
} = {}) {
    const { theme, setTheme } = useTheme();
    const t = useTranslations('common.theme');
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    const mode: ThemeMode = mounted ? normalizeThemeMode(theme) : 'dark';
    const next = nextThemeMode(mode);
    const modeName = (m: ThemeMode) => t(m === 'system' ? 'auto' : m);
    const label = t('switchTo', { current: modeName(mode), next: modeName(next) });
    const Icon = MODE_ICON[mode];
    if (bar) {
        return (<button type="button" onClick={() => setTheme(next)} aria-label={label} title={label} className="p-1.5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 transition-colors">
        <Icon size={14} aria-hidden/>
      </button>);
    }
    return (<button type="button" onClick={() => setTheme(next)} aria-label={label} title={label} style={{
            ...(floating && {
                position: 'fixed' as const,
                left: 16,
                bottom: 72,
                zIndex: 100000,
            }),
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            height: 36,
            ...(iconOnly ? { width: 36, padding: 0 } : { padding: '0 12px' }),
            borderRadius: 8,
            background: 'var(--nx-glass-bg)',
            border: '1px solid var(--nx-glass-border)',
            color: 'var(--nx-text-primary)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.30)',
            cursor: 'pointer',
            fontSize: 12,
            fontWeight: 500,
            whiteSpace: 'nowrap',
        }}>
      <Icon size={16} aria-hidden/>
      {!iconOnly && <span>{modeName(mode)}</span>}
    </button>);
}
