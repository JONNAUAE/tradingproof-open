'use client';
import type React from 'react';
import { motion } from '@/lib/designTokens';
interface SpringCollapseProps {
    open: boolean;
    children: React.ReactNode;
    id?: string;
}
export function SpringCollapse({ open, children, id }: SpringCollapseProps) {
    return (<div id={id} aria-hidden={!open} style={{
            display: 'grid',
            gridTemplateRows: open ? '1fr' : '0fr',
            transition: `grid-template-rows ${open ? motion.durSlow : motion.durBase} ${motion.springSoft}`,
        }}>
      <div style={{ overflow: 'hidden', minHeight: 0 }}>
        <div style={{
            opacity: open ? 1 : 0,
            transform: open ? 'translateY(0)' : 'translateY(-4px)',
            transition: open
                ? `opacity ${motion.durBase} ${motion.easeOut} 80ms, transform ${motion.durBase} ${motion.easeOut} 80ms`
                : `opacity ${motion.durFast} ease-in, transform ${motion.durFast} ease-in`,
        }}>
          {children}
        </div>
      </div>
    </div>);
}
