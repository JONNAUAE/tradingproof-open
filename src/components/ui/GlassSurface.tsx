'use client';
import type React from 'react';
import { glass } from '@/lib/designTokens';
interface GlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
    strong?: boolean;
    rounded?: 'lg' | 'xl';
    noBlur?: boolean;
    children?: React.ReactNode;
}
export function GlassSurface({ strong = false, rounded = 'lg', noBlur = false, style, children, ...rest }: GlassSurfaceProps) {
    return (<div {...rest} style={{
            position: 'relative',
            background: strong ? glass.bgStrong : glass.bg,
            border: `1px solid ${glass.border}`,
            borderRadius: rounded === 'xl' ? 16 : 12,
            boxShadow: glass.shadow,
            ...(noBlur ? {} : {
                backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
                WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            }),
            ...style,
        }}>
      
      <div aria-hidden style={{
            position: 'absolute',
            left: '10%',
            right: '10%',
            top: 0,
            height: 1,
            background: `linear-gradient(90deg, transparent, ${glass.highlight}, transparent)`,
            pointerEvents: 'none',
            borderRadius: 1,
        }}/>
      {children}
    </div>);
}
