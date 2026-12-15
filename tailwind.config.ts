import type { Config } from 'tailwindcss';
const config: Config = {
    darkMode: 'class',
    content: [
        './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
        './src/components/**/*.{js,ts,jsx,tsx,mdx}',
        './src/app/**/*.{js,ts,jsx,tsx,mdx}',
        './src/open/**/*.{js,ts,jsx,tsx,mdx}',
        './src/lib/**/*.{js,ts,jsx,tsx,mdx}',
        './src/hooks/**/*.{js,ts,jsx,tsx,mdx}',
        './src/stores/**/*.{js,ts,jsx,tsx,mdx}',
    ],
    theme: {
        extend: {
            screens: {
                xs: '480px',
            },
            colors: {
                bg: {
                    primary: 'var(--nx-bg-primary)',
                    secondary: 'var(--nx-bg-secondary)',
                    tertiary: 'var(--nx-bg-tertiary)',
                    hover: 'var(--nx-bg-hover)',
                },
                border: 'var(--nx-border)',
                text: {
                    primary: 'var(--nx-text-primary)',
                    secondary: 'var(--nx-text-secondary)',
                    muted: 'var(--nx-text-muted)',
                },
                accent: {
                    blue: 'var(--nx-accent-blue)',
                    green: 'var(--nx-accent-green)',
                    red: 'var(--nx-accent-red)',
                    yellow: 'var(--nx-accent-yellow)',
                    purple: 'var(--nx-accent-purple)',
                    orange: 'var(--nx-accent-orange)',
                },
                candle: {
                    bull: 'var(--nx-candle-bull)',
                    bear: 'var(--nx-candle-bear)',
                    wick: 'var(--nx-candle-wick)',
                },
            },
            fontFamily: {
                mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
                sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
            },
            animation: {
                'pulse-fast': 'pulse 0.5s ease-in-out infinite',
                'fade-in': 'fadeIn 0.15s ease-in-out',
            },
            keyframes: {
                fadeIn: {
                    from: { opacity: '0', transform: 'translateY(-4px)' },
                    to: { opacity: '1', transform: 'translateY(0)' },
                },
            },
        },
    },
    plugins: [],
};
export default config;
