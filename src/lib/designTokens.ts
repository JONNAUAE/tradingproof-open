export const colors = {
    bg: '#0D1117',
    surface: '#161B22',
    surfaceEl: '#1C2333',
    surfaceHover: '#21262D',
    border: '#30363D',
    borderLight: '#3D444D',
    borderFocus: '#388BFD',
    ctlBorder: '#6E7681',
    text: '#E6EDF3',
    textSec: '#8B949E',
    textMuted: '#6E7681',
    blue: '#388BFD',
    blueHover: '#58A6FF',
    green: '#3FB950',
    greenDim: 'rgba(63,185,80,0.15)',
    red: '#F85149',
    redDim: 'rgba(248,81,73,0.15)',
    amber: '#D29922',
    amberDim: 'rgba(210,153,34,0.15)',
    purple: '#A371F7',
    purpleDim: 'rgba(163,113,247,0.15)',
    cyan: '#79C0FF',
    violet: '#8B79D4',
    indGold: '#E3B341',
    indSalmon: '#FF7B72',
    indLime: '#56D364',
    indOrange: '#FFA657',
    proGold: '#FFD27A',
    proGoldDeep: '#FFA94D',
    proGoldDim: 'rgba(255,210,122,0.15)',
    quant: '#7BB3FF',
    quantDeep: '#4D7FFF',
    onAccent: '#05080D',
    gradientAccent: 'linear-gradient(135deg, #388BFD, #A371F7)',
    gradientGreen: 'linear-gradient(135deg, #238636, #3FB950)',
    gradientRed: 'linear-gradient(135deg, #DA3633, #F85149)',
    gradientGold: 'linear-gradient(135deg, #FFD27A, #FFA94D)',
    gradientQuant: 'linear-gradient(135deg, #7BB3FF, #4D7FFF)',
} as const;
export const INDICATOR_PALETTE: readonly string[] = [
    colors.blue, colors.green, colors.red, colors.amber, colors.purple,
    colors.indGold, colors.cyan, colors.indSalmon, colors.indLime, colors.indOrange,
];
export const lightColors = {
    bg: '#FFFFFF',
    surface: '#F6F8FA',
    surfaceAlt: '#EFF2F5',
    frameBase: '#E7E9F1',
    border: '#D0D7DE',
    ctlBorder: '#818B98',
    text: '#1F2328',
    textSec: '#59636E',
    textMuted: '#656D76',
    violet: '#6A4FC4',
    violetHover: '#5A42B0',
    green: '#1A7F37',
    red: '#CF222E',
    amber: '#B07800',
    onAccent: '#FFFFFF',
    glow1: 'rgba(139,121,212,0.10)',
    glow2: 'rgba(40,120,110,0.06)',
    glassShadow: '0 8px 32px rgba(140,149,159,0.20)',
} as const;
export const LIGHT_COLOR_SOURCE: Readonly<Record<keyof typeof lightColors, string>> = {
    bg: '--nx-bg-primary',
    surface: '--nx-bg-secondary',
    surfaceAlt: '--nx-bg-tertiary',
    frameBase: '--nx-frame-base',
    border: '--nx-border',
    ctlBorder: '--nx-ctl-border',
    text: '--nx-text-primary',
    textSec: '--nx-text-secondary',
    textMuted: '--nx-text-muted',
    violet: '--nx-accent-blue',
    violetHover: '--nx-accent-blue-hover',
    green: '--nx-accent-green',
    red: '--nx-accent-red',
    amber: '--nx-accent-yellow',
    onAccent: '--nx-on-accent',
    glow1: '--nx-glow-1',
    glow2: '--nx-glow-2',
    glassShadow: '--nx-glass-shadow',
};
export const cssVars = {
    bg: 'var(--nx-bg-primary)',
    surface: 'var(--nx-bg-secondary)',
    surfaceEl: 'var(--nx-bg-elevated)',
    surfaceHover: 'var(--nx-bg-tertiary)',
    border: 'var(--nx-border)',
    borderLight: 'var(--nx-border-light)',
    borderFocus: 'var(--nx-accent-blue)',
    ctlBorder: 'var(--nx-ctl-border)',
    text: 'var(--nx-text-primary)',
    textSec: 'var(--nx-text-secondary)',
    textMuted: 'var(--nx-text-muted)',
    blue: 'var(--nx-accent-blue)',
    blueHover: 'var(--nx-accent-blue-hover)',
    accentFill: 'var(--nx-accent-fill)',
    accentFillHover: 'var(--nx-accent-fill-hover)',
    green: 'var(--nx-accent-green)',
    greenDim: 'var(--nx-accent-green-dim)',
    red: 'var(--nx-accent-red)',
    redDim: 'var(--nx-accent-red-dim)',
    amber: 'var(--nx-accent-yellow)',
    amberDim: 'var(--nx-accent-yellow-dim)',
    amberText: 'color-mix(in srgb, var(--nx-accent-yellow) var(--nx-ink-mix, 70%), var(--nx-text-primary))',
    greenText: 'color-mix(in srgb, var(--nx-accent-green) var(--nx-ink-mix, 70%), var(--nx-text-primary))',
    redText: 'color-mix(in srgb, var(--nx-accent-red) var(--nx-ink-mix, 70%), var(--nx-text-primary))',
    blueText: 'color-mix(in srgb, var(--nx-accent-blue) var(--nx-ink-mix, 70%), var(--nx-text-primary))',
    purpleText: 'color-mix(in srgb, var(--nx-purple) var(--nx-ink-mix, 70%), var(--nx-text-primary))',
    purple: 'var(--nx-purple)',
    purpleDim: 'var(--nx-purple-dim)',
    cyan: 'var(--nx-accent-cyan)',
    violet: 'var(--nx-accent-blue)',
    proGold: 'var(--nx-pro-gold)',
    proGoldDeep: 'var(--nx-pro-gold-deep)',
    proGoldDim: 'var(--nx-pro-gold-dim)',
    quant: 'var(--nx-quant)',
    quantDeep: 'var(--nx-quant-deep)',
    onAccent: 'var(--nx-on-accent)',
    gradientAccent: 'var(--nx-gradient-accent)',
    gradientGreen: 'var(--nx-gradient-green)',
    gradientRed: 'var(--nx-gradient-red)',
    gradientGold: 'var(--nx-gradient-gold)',
    gradientQuant: 'var(--nx-gradient-quant)',
} as const;
export const glass = {
    bg: 'var(--nx-glass-bg)',
    bgStrong: 'var(--nx-glass-bg-strong)',
    border: 'var(--nx-glass-border)',
    highlight: 'var(--nx-glass-highlight)',
    shadow: 'var(--nx-glass-shadow)',
    blur: 'var(--nx-glass-blur)',
} as const;
export const motion = {
    springSoft: 'var(--nx-spring-soft)',
    easeOut: 'var(--nx-ease-out)',
    durFast: 'var(--nx-dur-fast)',
    durBase: 'var(--nx-dur-base)',
    durSlow: 'var(--nx-dur-slow)',
} as const;
export const framerSprings = {
    panel: {
        ms: 531,
        linear: 'linear(0, 0.0354, 0.121, 0.2324, 0.3529, 0.4711, 0.58, 0.6761, 0.7577, 0.8249, 0.8786, 0.9203, 0.9517, 0.9747, 0.9907, 1.0014, 1.0081, 1.0117, 1.0132, 1.0133, 1.0125, 1.0111, 1.0096, 1.008, 1.0064, 1.005, 1.0038, 1.0028, 1.002, 1.0014, 1.0009, 1.0005, 1)',
        fallback: 'cubic-bezier(0.25, 1.1, 0.4, 1)',
    },
    row: {
        ms: 603,
        linear: 'linear(0, 0.0349, 0.1217, 0.2379, 0.3664, 0.4948, 0.6148, 0.7211, 0.8113, 0.8846, 0.9418, 0.9843, 1.014, 1.0333, 1.0441, 1.0485, 1.0483, 1.045, 1.0399, 1.0337, 1.0274, 1.0213, 1.0158, 1.011, 1.0071, 1.004, 1.0016, 0.9999, 0.9987, 0.998, 0.9977, 0.9976, 0.9977, 0.9979, 0.9982, 0.9985, 0.9988, 1)',
        fallback: 'cubic-bezier(0.25, 1.1, 0.4, 1)',
    },
} as const;
export const framerEaseOut = 'cubic-bezier(0, 0, 0.58, 1)';
export const fonts = {
    sans: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    mono: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'SF Mono', monospace",
    monoVar: 'var(--font-mono)',
} as const;
export const spacing = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
} as const;
export const radius = {
    sm: 4,
    md: 6,
    lg: 8,
    xl: 12,
    full: 9999,
} as const;
export const indicatorColors: Record<string, {
    bg: string;
    text: string;
    border: string;
}> = {
    RSI: { bg: 'rgba(163,113,247,0.15)', text: '#A371F7', border: 'rgba(163,113,247,0.3)' },
    EMA: { bg: 'rgba(56,139,253,0.15)', text: '#388BFD', border: 'rgba(56,139,253,0.3)' },
    SMA: { bg: 'rgba(56,139,253,0.15)', text: '#58A6FF', border: 'rgba(56,139,253,0.3)' },
    MACD: { bg: 'rgba(63,185,80,0.15)', text: '#3FB950', border: 'rgba(63,185,80,0.3)' },
    ATR: { bg: 'rgba(210,153,34,0.15)', text: '#D29922', border: 'rgba(210,153,34,0.3)' },
    BB: { bg: 'rgba(219,171,255,0.15)', text: '#DB9BFF', border: 'rgba(219,171,255,0.3)' },
    STOCH: { bg: 'rgba(255,123,114,0.15)', text: '#FF7B72', border: 'rgba(255,123,114,0.3)' },
    OBV: { bg: 'rgba(121,192,255,0.15)', text: '#79C0FF', border: 'rgba(121,192,255,0.3)' },
    STRUCTURE: { bg: 'rgba(227,179,65,0.15)', text: '#E3B341', border: 'rgba(227,179,65,0.3)' },
    MARKET: { bg: 'rgba(227,179,65,0.15)', text: '#E3B341', border: 'rgba(227,179,65,0.3)' },
    FAIR: { bg: 'rgba(188,140,255,0.15)', text: '#BC8CFF', border: 'rgba(188,140,255,0.3)' },
    FVG: { bg: 'rgba(188,140,255,0.15)', text: '#BC8CFF', border: 'rgba(188,140,255,0.3)' },
    AUTO: { bg: 'rgba(139,148,158,0.18)', text: '#9FA7B3', border: 'rgba(139,148,158,0.35)' },
    SUPPORT: { bg: 'rgba(139,148,158,0.18)', text: '#9FA7B3', border: 'rgba(139,148,158,0.35)' },
    PRICE: { bg: 'rgba(86,211,100,0.15)', text: '#56D364', border: 'rgba(86,211,100,0.3)' },
    DEFAULT: { bg: 'rgba(230,237,243,0.1)', text: '#E6EDF3', border: 'rgba(230,237,243,0.2)' },
};
export function indicatorInk(hex: string): string {
    return `color-mix(in srgb, ${hex} var(--nx-chip-ink-mix, 45%), var(--nx-text-primary))`;
}
export function getIndicatorColor(name: string) {
    const upper = name.toUpperCase();
    for (const key of Object.keys(indicatorColors)) {
        if (upper.includes(key))
            return indicatorColors[key];
    }
    return indicatorColors.DEFAULT;
}
export const styles = {
    card: {
        background: 'var(--nx-card-bg, var(--nx-glass-bg-strong))',
        backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
        WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
        border: '1px solid var(--nx-glass-border)',
        borderRadius: radius.lg,
        padding: spacing.lg,
        boxShadow: 'var(--nx-glass-shadow)',
    } as React.CSSProperties,
    cardElevated: {
        background: cssVars.surfaceEl,
        border: `1px solid ${cssVars.border}`,
        borderRadius: radius.lg,
        padding: spacing.lg,
        backdropFilter: 'blur(8px)',
    } as React.CSSProperties,
    input: {
        background: cssVars.bg,
        border: `1px solid ${cssVars.border}`,
        borderRadius: radius.md,
        padding: '8px 12px',
        color: cssVars.text,
        fontSize: 13,
        fontFamily: fonts.sans,
        outline: 'none',
        transition: 'border-color 0.2s',
    } as React.CSSProperties,
    inputFocused: {
        borderColor: cssVars.borderFocus,
        boxShadow: `0 0 0 1px ${cssVars.borderFocus}`,
    } as React.CSSProperties,
    buttonPrimary: {
        background: cssVars.gradientAccent,
        color: '#fff',
        border: 'none',
        borderRadius: radius.md,
        padding: '8px 16px',
        fontSize: 13,
        fontWeight: 600,
        cursor: 'pointer',
        transition: 'opacity 0.2s, transform 0.1s',
    } as React.CSSProperties,
    buttonSecondary: {
        background: cssVars.surfaceEl,
        color: cssVars.text,
        border: `1px solid ${cssVars.border}`,
        borderRadius: radius.md,
        padding: '8px 16px',
        fontSize: 13,
        fontWeight: 500,
        cursor: 'pointer',
        transition: 'background 0.2s',
    } as React.CSSProperties,
    buttonDanger: {
        background: colors.redDim,
        color: cssVars.red,
        border: `1px solid rgba(248,81,73,0.3)`,
        borderRadius: radius.md,
        padding: '8px 16px',
        fontSize: 13,
        fontWeight: 600,
        cursor: 'pointer',
    } as React.CSSProperties,
    badge: (color: string, bg: string) => ({
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: radius.full,
        fontSize: 11,
        fontWeight: 600,
        color,
        background: bg,
        letterSpacing: '0.02em',
    } as React.CSSProperties),
    monoNumber: {
        fontFamily: fonts.mono,
        fontVariantNumeric: 'tabular-nums',
    } as React.CSSProperties,
    sectionTitle: {
        fontSize: 11,
        fontWeight: 600,
        textTransform: 'uppercase' as const,
        letterSpacing: '0.05em',
        color: cssVars.textSec,
        marginBottom: spacing.sm,
    } as React.CSSProperties,
} as const;
export const glowHelpers = {
    glowGoldCss: `
    @supports (filter: drop-shadow(0 0 1px)) {
      @media (prefers-reduced-motion: no-preference) {
        [data-glow="gold"] {
          filter: drop-shadow(0 0 12px color-mix(in srgb, ${cssVars.proGold} 30%, transparent));
        }
      }
    }
  `,
    glowQuantCss: `
    @supports (filter: drop-shadow(0 0 1px)) {
      @media (prefers-reduced-motion: no-preference) {
        [data-glow="quant"] {
          filter: drop-shadow(0 0 12px color-mix(in srgb, ${cssVars.quant} 25%, transparent));
        }
      }
    }
  `,
    glowGreenCss: `
    @supports (filter: drop-shadow(0 0 1px)) {
      @media (prefers-reduced-motion: no-preference) {
        [data-glow="verified"] {
          filter: drop-shadow(0 0 12px color-mix(in srgb, ${cssVars.green} 25%, transparent));
        }
      }
    }
  `,
} as const;
import type React from 'react';
