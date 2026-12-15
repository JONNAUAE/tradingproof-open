'use client';
import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { CHART_THEMES, type ChartPalette } from '@/lib/chartTheme';
export function getChartPalette(theme: 'dark' | 'light'): ChartPalette {
    return CHART_THEMES[theme];
}
export function useChartTheme(): {
    palette: ChartPalette;
    isLight: boolean;
} {
    const { resolvedTheme } = useTheme();
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    const isLight = mounted && resolvedTheme === 'light';
    return { palette: isLight ? CHART_THEMES.light : CHART_THEMES.dark, isLight };
}
