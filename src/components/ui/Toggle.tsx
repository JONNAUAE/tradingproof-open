'use client';
import React from 'react';
import { cssVars } from '@/lib/designTokens';
export interface ToggleProps {
    checked: boolean;
    onChange: (next: boolean) => void;
    disabled?: boolean;
    'aria-label'?: string;
    id?: string;
    stopPropagation?: boolean;
    buttonRef?: React.Ref<HTMLButtonElement>;
    'aria-expanded'?: boolean;
    'aria-controls'?: string;
    busy?: boolean;
}
export const TOGGLE_W = 32;
export const TOGGLE_H = 18;
const KNOB = 14;
const PAD = 2;
export const Toggle: React.FC<ToggleProps> = ({ checked, onChange, disabled = false, id, stopPropagation = true, buttonRef, busy = false, ...rest }) => {
    const inert = disabled || busy;
    return (<button ref={buttonRef} id={id} type="button" role="switch" aria-checked={checked} aria-label={rest['aria-label']} aria-expanded={rest['aria-expanded']} aria-controls={rest['aria-controls']} aria-disabled={busy ? true : undefined} disabled={disabled} onClick={(e) => {
            if (stopPropagation)
                e.stopPropagation();
            if (!inert)
                onChange(!checked);
        }} style={{
            width: TOGGLE_W,
            height: TOGGLE_H,
            padding: 0,
            border: 'none',
            borderRadius: TOGGLE_H / 2,
            background: checked ? cssVars.blue : 'var(--nx-bg-hover)',
            position: 'relative',
            cursor: inert ? 'not-allowed' : 'pointer',
            opacity: inert ? 0.5 : 1,
            flexShrink: 0,
            transition: 'background 0.15s',
        }}>
      <span aria-hidden style={{
            position: 'absolute',
            top: PAD,
            left: checked ? TOGGLE_W - KNOB - PAD : PAD,
            width: KNOB,
            height: KNOB,
            borderRadius: '50%',
            background: '#fff',
            transition: 'left 0.15s',
        }}/>
    </button>);
};
export default Toggle;
