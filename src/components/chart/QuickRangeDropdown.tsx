'use client';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { useChartTheme } from '@/hooks/useChartTheme';
import { useActivePane } from '@/hooks/useActivePane';
import { runPaneCommand } from '@/lib/multichart/paneCommands';
import { QUICK_RANGE_KEYS } from '@/lib/multichart/quickRangeKeys';
export function rangeGestureMoved(before: string | null, after: string | null): boolean {
    return before !== null && after !== null && before !== after;
}
export function QuickRangeDropdown({ onPick, bottom, viewKey = null, disabled = false, inline = false }: {
    onPick: (range: string) => void;
    bottom: number;
    inline?: boolean;
    viewKey?: string | null;
    disabled?: boolean;
}) {
    const t = useTranslations('common');
    const { palette } = useChartTheme();
    const activePane = useActivePane();
    const [open, setOpen] = useState(false);
    const [current, setCurrent] = useState<string | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const viewKeyRef = useRef(viewKey);
    viewKeyRef.current = viewKey;
    const paneRef = useRef(activePane);
    paneRef.current = activePane;
    const labelOf = (r: string) => (r === 'All' ? t('chart.quickRange.all') : r);
    const pick = (r: string) => {
        setCurrent(r);
        setOpen(false);
        if (activePane !== null && runPaneCommand(activePane, { kind: 'quickRange', rangeKey: r }))
            return;
        onPick(r);
    };
    useEffect(() => {
        if (current === null)
            return;
        const host = rootRef.current?.parentElement;
        if (!host)
            return;
        const onCanvas = (e: Event) => (e.target as Element | null)?.tagName === 'CANVAS';
        const legacy = () => paneRef.current !== null || viewKeyRef.current === null;
        let snap: string | null = null;
        let raf = 0;
        const checkLater = (before: string | null) => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => { if (rangeGestureMoved(before, viewKeyRef.current))
                setCurrent(null); });
        };
        const onDown = (e: Event) => {
            if (!onCanvas(e))
                return;
            if (legacy()) {
                setCurrent(null);
                return;
            }
            if (snap === null)
                snap = viewKeyRef.current;
        };
        const onUp = () => {
            if (snap === null)
                return;
            const before = snap;
            snap = null;
            if (rangeGestureMoved(before, viewKeyRef.current))
                setCurrent(null);
            else
                checkLater(before);
        };
        const onWheel = (e: Event) => {
            if (!onCanvas(e))
                return;
            if (legacy()) {
                setCurrent(null);
                return;
            }
            checkLater(viewKeyRef.current);
        };
        host.addEventListener('pointerdown', onDown, true);
        host.addEventListener('wheel', onWheel, { capture: true, passive: true });
        document.addEventListener('pointerup', onUp, true);
        document.addEventListener('pointercancel', onUp, true);
        return () => {
            cancelAnimationFrame(raf);
            host.removeEventListener('pointerdown', onDown, true);
            host.removeEventListener('wheel', onWheel, true);
            document.removeEventListener('pointerup', onUp, true);
            document.removeEventListener('pointercancel', onUp, true);
        };
    }, [current]);
    useEffect(() => {
        if (!open)
            return;
        const onDown = (e: PointerEvent) => {
            const tgt = e.target as Node | null;
            if (tgt && rootRef.current?.contains(tgt))
                return;
            setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setOpen(false); };
        document.addEventListener('pointerdown', onDown, true);
        window.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onDown, true);
            window.removeEventListener('keydown', onKey);
        };
    }, [open]);
    const shown = current ? labelOf(current) : t('chart.quickRange.label');
    const box: React.CSSProperties = {
        background: palette.overlayBg85,
        border: '1px solid var(--nx-border-muted)',
        borderRadius: 5,
        boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
    };
    const text: React.CSSProperties = { fontSize: 10, fontFamily: 'monospace', fontWeight: 600 };
    return (<div ref={rootRef} onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} data-ui="range.ranges" data-range-dropdown="" style={inline
            ? { position: 'relative', zIndex: open ? 101 : undefined, userSelect: 'none', fontFamily: 'inherit' }
            : { position: 'absolute', bottom, left: 8, zIndex: open ? 101 : 90, userSelect: 'none', fontFamily: 'inherit' }}>
      {open && (<div role="group" aria-label={t('chart.quickRange.listAria')} data-range-list="" style={{
                ...box,
                position: 'absolute', bottom: 'calc(100% + 4px)', left: 0,
                display: 'grid', gridTemplateColumns: 'repeat(5, minmax(44px, auto))', gap: 2, padding: 2,
            }}>
          {QUICK_RANGE_KEYS.map((r) => {
                const on = r === current;
                return (<button key={r} type="button" onClick={() => pick(r)} aria-pressed={on} title={r === 'All' ? t('chart.quickRange.showAll') : t('chart.quickRange.showLast', { range: r })} style={{
                        ...text,
                        minHeight: 32,
                        background: on ? palette.blueActiveBg : 'transparent',
                        border: 'none',
                        borderRadius: 3,
                        color: on ? 'var(--nx-accent-blue)' : 'var(--nx-text-secondary)',
                        cursor: 'pointer',
                        padding: '3px 7px',
                    }}>
                {labelOf(r)}
              </button>);
            })}
        </div>)}
      <button type="button" onClick={() => { if (!disabled)
        setOpen((v) => !v); }} disabled={disabled} aria-expanded={open} aria-haspopup="true" aria-label={t('chart.quickRange.menuAria', { range: shown })} className="nx-m2-hit nx-m2-press" style={{
            ...box,
            ...text,
            display: 'flex', alignItems: 'center', gap: 2,
            color: open ? 'var(--nx-accent-blue)' : disabled ? 'var(--nx-text-muted)' : 'var(--nx-text-secondary)',
            padding: '3px 5px 3px 7px',
            cursor: disabled ? 'default' : 'pointer',
        }}>
        <span>{shown}</span>
        {open ? <ChevronDown size={11} aria-hidden/> : <ChevronUp size={11} aria-hidden/>}
      </button>
    </div>);
}
export default QuickRangeDropdown;
