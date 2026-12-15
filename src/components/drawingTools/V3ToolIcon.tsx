import React from 'react';
import type { V3IconSpec } from '@/lib/drawingTools/v3Registry';
export const V3ToolIcon: React.FC<{
    spec: V3IconSpec;
    size?: number;
}> = ({ spec, size = 16 }) => (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {spec.paths.map((p, i) => (<path key={i} d={p.d} fill={p.fill ? 'currentColor' : 'none'} stroke={p.fill ? 'none' : 'currentColor'} {...(p.width !== undefined ? { strokeWidth: p.width } : {})} {...(p.opacity !== undefined ? (p.fill ? { fillOpacity: p.opacity } : { strokeOpacity: p.opacity }) : {})} {...(p.dash !== undefined ? { strokeDasharray: p.dash } : {})}/>))}
  </svg>);
