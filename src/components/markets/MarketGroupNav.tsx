'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { MarketGroup, MarketGroupState } from '@/lib/marketGroups';
import { MARKET_FILTERS, type MarketFilter } from '@/lib/watchlistGroups';
export interface MarketGroupNavProps {
    value: MarketFilter;
    onChange: (next: MarketFilter) => void;
    counts: Partial<Record<MarketFilter, number>>;
    states: Record<MarketGroup, MarketGroupState>;
    label: string;
    controls?: string;
    idPrefix: string;
    dense?: boolean;
    wrap?: boolean;
}
export const NAV_KEYS: ReadonlySet<string> = new Set(['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End']);
type Fade = 'none' | 'left' | 'right' | 'both';
function fadeMask(fade: Fade, px: number): string | undefined {
    if (fade === 'right')
        return `linear-gradient(to right, #000 calc(100% - ${px}px), transparent)`;
    if (fade === 'left')
        return `linear-gradient(to left, #000 calc(100% - ${px}px), transparent)`;
    if (fade === 'both')
        return `linear-gradient(to right, transparent, #000 ${px}px, #000 calc(100% - ${px}px), transparent)`;
    return undefined;
}
export const PILL_BORDER = 'color-mix(in srgb, var(--nx-text-muted) 45%, var(--nx-border))';
export const PILL_BORDER_SELECTED = 'color-mix(in srgb, var(--nx-text-primary) 35%, var(--nx-border))';
export function MarketGroupNav({ value, onChange, counts, states, label, controls, idPrefix, dense = false, wrap = false }: MarketGroupNavProps) {
    const t = useTranslations('common');
    const listRef = useRef<HTMLDivElement | null>(null);
    const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const [fade, setFade] = useState<Fade>('none');
    const measure = useCallback(() => {
        const box = listRef.current;
        if (!box)
            return;
        const more = box.scrollWidth - box.clientWidth;
        const left = more > 1 && box.scrollLeft > 1;
        const right = more > 1 && box.scrollLeft < more - 1;
        const next: Fade = left && right ? 'both' : left ? 'left' : right ? 'right' : 'none';
        setFade((cur) => (cur === next ? cur : next));
    }, []);
    useEffect(() => {
        const box = listRef.current;
        if (!box)
            return;
        measure();
        if (typeof ResizeObserver === 'undefined')
            return;
        const ro = new ResizeObserver(() => measure());
        ro.observe(box);
        return () => ro.disconnect();
    }, [measure]);
    useEffect(() => {
        const box = listRef.current;
        const el = tabRefs.current[MARKET_FILTERS.indexOf(value)];
        if (!box || !el)
            return;
        const left = el.offsetLeft - box.offsetLeft;
        if (left < box.scrollLeft || left + el.offsetWidth > box.scrollLeft + box.clientWidth) {
            box.scrollLeft = Math.max(0, left - (box.clientWidth - el.offsetWidth) / 2);
        }
        measure();
    }, [value, measure]);
    const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        const box = e.currentTarget;
        if (box.scrollWidth > box.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX))
            box.scrollLeft += e.deltaY;
    };
    const go = (i: number) => {
        const n = MARKET_FILTERS.length;
        const k = ((i % n) + n) % n;
        onChange(MARKET_FILTERS[k]!);
        tabRefs.current[k]?.focus();
    };
    const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
        if (NAV_KEYS.has(e.key))
            e.stopPropagation();
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            go(i + 1);
        }
        else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            go(i - 1);
        }
        else if (e.key === 'Home') {
            e.preventDefault();
            go(0);
        }
        else if (e.key === 'End') {
            e.preventDefault();
            go(MARKET_FILTERS.length - 1);
        }
    };
    return (<div ref={listRef} role="tablist" aria-label={label} aria-orientation="horizontal" data-markets-nav={idPrefix} data-hotkey-capture="" data-fade={fade} onScroll={measure} onWheel={onWheel} className={`flex items-center overflow-x-auto${wrap ? ' md:flex-wrap md:overflow-x-visible' : ''}`} style={{
            gap: dense ? 2 : 4, scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch',
            ...(fade !== 'none' ? { maskImage: fadeMask(fade, dense ? 40 : 28), WebkitMaskImage: fadeMask(fade, dense ? 40 : 28) } : {}),
        }}>
      {MARKET_FILTERS.map((f, i) => {
            const selected = f === value;
            const count = counts[f];
            const state: MarketGroupState = f === 'all' ? 'ready' : states[f];
            const showState = state !== 'ready' && !count;
            return (<button key={f} ref={(el) => { tabRefs.current[i] = el; }} type="button" role="tab" id={`${idPrefix}-tab-${f}`} aria-selected={selected} {...(controls ? { 'aria-controls': controls } : {})} tabIndex={selected ? 0 : -1} data-market={f} onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(f)} onKeyDown={(e) => onKeyDown(e, i)} className="group flex-shrink-0 flex items-center rounded-full outline-none focus-visible:outline-none transition-colors motion-reduce:transition-none" style={{ minHeight: 44, padding: '0 2px', background: 'transparent', border: 'none', cursor: 'pointer', outline: 'none' }}>
            
            <span className="flex items-center rounded-full whitespace-nowrap group-focus-visible:ring-2 group-focus-visible:ring-[var(--nx-accent-blue)]" style={{
                    gap: 5,
                    padding: dense ? '4px 8px' : '5px 10px',
                    fontSize: dense ? 10.5 : 11.5,
                    border: `1px solid ${selected ? PILL_BORDER_SELECTED : PILL_BORDER}`,
                    background: selected ? 'var(--nx-glass-bg-strong)' : 'transparent',
                    color: selected ? 'var(--nx-text-primary)' : 'var(--nx-text-secondary)',
                    fontWeight: selected ? 700 : 500,
                }}>
              {t(`markets.groups.${f}` as Parameters<typeof t>[0])}
              
              {showState ? (<span style={{ fontSize: dense ? 10 : 10.5, fontWeight: 500, color: 'var(--nx-text-secondary)' }}>
                  {t(`markets.groupState.${state}` as Parameters<typeof t>[0])}
                </span>) : count !== undefined ? (<span style={{ fontWeight: 400, color: selected ? 'var(--nx-text-primary)' : 'var(--nx-text-secondary)' }}>{count}</span>) : null}
            </span>
          </button>);
        })}
    </div>);
}
