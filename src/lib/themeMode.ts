export const THEME_MODES = ['dark', 'light', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const DEFAULT_THEME_MODE: ThemeMode = 'dark';
export function normalizeThemeMode(raw: unknown): ThemeMode {
    return (THEME_MODES as readonly unknown[]).includes(raw)
        ? (raw as ThemeMode)
        : DEFAULT_THEME_MODE;
}
export function nextThemeMode(mode: ThemeMode): ThemeMode {
    const i = THEME_MODES.indexOf(mode);
    return THEME_MODES[(i + 1) % THEME_MODES.length];
}
export function resolveEffectiveTheme(mode: ThemeMode, systemPrefersDark: boolean): 'dark' | 'light' {
    if (mode === 'system')
        return systemPrefersDark ? 'dark' : 'light';
    return mode;
}
