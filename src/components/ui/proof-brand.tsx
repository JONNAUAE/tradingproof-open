'use client';
import React from 'react';
export function CalibrationCross({ size = 44, color = 'currentColor', animated = false }: {
    size?: number;
    color?: string;
    animated?: boolean;
}) {
    return (<svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={animated ? 'tp-cruz-anim' : undefined} aria-hidden="true" style={{ display: 'block' }}>
      <circle cx="50" cy="52" r="26" stroke={color} strokeWidth="8" pathLength={1}/>
      
      <path d="M50 6 V22" stroke={color} strokeWidth="5" pathLength={1}/>
      <rect x="45.5" y="14" width="9" height="14" fill={color}/>
      <path d="M50 28 V98" stroke={color} strokeWidth="5" pathLength={1}/>
      
      <path d="M8 52 H24" stroke={color} strokeWidth="5" pathLength={1}/>
      <path d="M76 52 H92" stroke={color} strokeWidth="5" pathLength={1}/>
      <path d="M34 52 H66" stroke={color} strokeWidth="5" pathLength={1}/>
    </svg>);
}
export function ProofWordmark({ scale = 1 }: {
    scale?: number;
}) {
    const base = 3.4 * scale;
    return (<div aria-label="TradingProof" role="img" style={{ fontFamily: 'var(--tp-display)', fontWeight: 900, lineHeight: 0.94, letterSpacing: '0.02em', userSelect: 'none' }}>
      <div style={{ fontSize: `${base}rem`, color: 'var(--tp-oro)' }}>TRADING</div>
      <div style={{ fontSize: `${base}rem`, color: 'var(--tp-champan)', display: 'flex', alignItems: 'center', gap: `${0.1 * scale}rem` }}>
        PR
        <span style={{ display: 'inline-flex', transform: 'translateY(2%)' }}>
          <CalibrationCross size={base * 15.2} animated/>
        </span>
        OF
      </div>
    </div>);
}
export function ProofLockup({ size = 22 }: {
    size?: number;
}) {
    return (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <CalibrationCross size={size}/>
      <span style={{ fontFamily: 'var(--tp-display)', fontWeight: 900, fontSize: size * 0.72, letterSpacing: '0.14em', color: 'var(--tp-oro)' }}>
        TRADINGPROOF
      </span>
    </span>);
}
