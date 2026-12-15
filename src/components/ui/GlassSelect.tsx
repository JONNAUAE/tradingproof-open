'use client';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { portalToBody } from '@/components/portalToBody';
export interface GlassSelectOption {
    value: string;
    label: string;
}
interface GlassSelectProps {
    value: string;
    options: ReadonlyArray<GlassSelectOption>;
    onChange: (value: string) => void;
    ariaLabel?: string;
    ariaLabelledBy?: string;
    className?: string;
    style?: CSSProperties;
    listClassName?: string;
}
const GAP = 4;
const MARGIN = 8;
const MAX_LIST_H = 264;
const OPTION_H = 36;
export function glassSelectPlacement(rect: {
    top: number;
    bottom: number;
    left: number;
    width: number;
}, viewportH: number, listH: number): {
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
} {
    const below = viewportH - rect.bottom - GAP - MARGIN;
    const above = rect.top - GAP - MARGIN;
    const want = Math.min(listH, MAX_LIST_H);
    if (below >= want || below >= above) {
        return { top: rect.bottom + GAP, left: rect.left, width: rect.width, maxHeight: Math.max(0, Math.min(MAX_LIST_H, below)) };
    }
    return { bottom: viewportH - rect.top + GAP, left: rect.left, width: rect.width, maxHeight: Math.max(0, Math.min(MAX_LIST_H, above)) };
}
export function glassSelectMove(key: string, index: number, count: number): number | null {
    if (count === 0)
        return null;
    if (key === 'ArrowDown')
        return Math.min(count - 1, index + 1);
    if (key === 'ArrowUp')
        return Math.max(0, index - 1);
    if (key === 'Home' || key === 'PageUp')
        return 0;
    if (key === 'End' || key === 'PageDown')
        return count - 1;
    return null;
}
export function GlassSelect({ value, options, onChange, ariaLabel, ariaLabelledBy, className = '', style, listClassName = '' }: GlassSelectProps) {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [place, setPlace] = useState<ReturnType<typeof glassSelectPlacement> | null>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const listId = useId();
    const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
    const selected = options[selectedIndex];
    const optionId = (i: number) => `${listId}-o${i}`;
    const openList = () => {
        const r = buttonRef.current?.getBoundingClientRect();
        if (!r)
            return;
        buttonRef.current?.focus();
        setPlace(glassSelectPlacement(r, window.innerHeight, options.length * OPTION_H + 8));
        setActive(selectedIndex);
        setOpen(true);
    };
    const close = () => {
        setOpen(false);
        setPlace(null);
    };
    const pick = (i: number) => {
        const o = options[i];
        close();
        buttonRef.current?.focus();
        if (o && o.value !== value)
            onChange(o.value);
    };
    useEffect(() => {
        if (!open)
            return;
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node;
            if (buttonRef.current?.contains(t) || listRef.current?.contains(t))
                return;
            close();
        };
        const onScroll = (e: Event) => {
            if (listRef.current && e.target instanceof Node && listRef.current.contains(e.target))
                return;
            close();
        };
        document.addEventListener('pointerdown', onDown, true);
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', close);
        return () => {
            document.removeEventListener('pointerdown', onDown, true);
            window.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', close);
        };
    }, [open]);
    useEffect(() => {
        const list = listRef.current;
        const el = open ? document.getElementById(optionId(active)) : null;
        if (!list || !el)
            return;
        if (el.offsetTop < list.scrollTop)
            list.scrollTop = el.offsetTop;
        else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight)
            list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
    }, [open, active]);
    const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
        if (!open) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openList();
            }
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            close();
            return;
        }
        if (e.key === 'Tab') {
            close();
            return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            pick(active);
            return;
        }
        const next = glassSelectMove(e.key, active, options.length);
        if (next !== null) {
            e.preventDefault();
            setActive(next);
        }
    };
    return (<>
      <button ref={buttonRef} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-activedescendant={open ? optionId(active) : undefined} aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} data-hotkey-capture="" onClick={() => (open ? close() : openList())} onKeyDown={onKeyDown} style={style} className={`w-full flex items-center justify-between gap-2 rounded px-2 py-1.5 min-h-[36px] text-left bg-[var(--nx-glass-bg)] border border-[var(--nx-glass-border)] text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)] ${className}`}>
        <span className="min-w-0 truncate">{selected?.label}</span>
        <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" className={`shrink-0 text-[var(--nx-text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>
      {open && place && portalToBody(<div ref={listRef} id={listId} role="listbox" aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} data-glass-select-list onMouseDown={(e) => e.preventDefault()} style={place} className={`fixed z-[10510] overflow-y-auto overscroll-contain rounded-lg p-1 nx-glass-panel nx-glass-dense text-xs ${listClassName}`}>
          {options.map((o, i) => {
                const isSelected = i === selectedIndex;
                return (<div key={o.value} id={optionId(i)} role="option" aria-selected={isSelected} onClick={() => pick(i)} onPointerMove={() => { if (i !== active)
                    setActive(i); }} className={`flex items-center min-h-[36px] px-2 py-1 rounded cursor-pointer break-words ${i === active ? 'bg-[var(--nx-glass-bg-strong)]' : ''} ${isSelected ? 'font-semibold text-[var(--nx-accent-blue)]' : 'text-[var(--nx-text-primary)]'}`}>
                {o.label}
              </div>);
            })}
        </div>)}
    </>);
}
