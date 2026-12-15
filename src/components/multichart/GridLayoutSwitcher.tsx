'use client';
import { useEffect, useRef, useState } from 'react';
import { useTouchMenuDismiss } from '@/hooks/useTouchMenuDismiss';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
const portalToBody = (node: ReactNode): ReactNode => createPortal(node, document.body) as unknown as ReactNode;
import { useTranslations } from 'next-intl';
import { LayoutGrid, Lock } from 'lucide-react';
import { useGridStore } from '@/stores/gridStore';
import { useReplayStore } from '@/stores/replayStore';
import { useTier } from '@/hooks/useTier';
import { GRID_LAYOUTS, LAYOUT_LABEL_KEY, gridDimsFor, isLayoutAllowed, layoutDisplay, type GridLayout, } from '@/lib/multichart/gridLayout';
const GLYPH_W = 22;
const GLYPH_H = 16;
const GLYPH_GAP = 2;
function LayoutGlyph({ layout }: {
    layout: GridLayout;
}) {
    const { rows, cols } = gridDimsFor(layout);
    const cw = (GLYPH_W - (cols - 1) * GLYPH_GAP) / cols;
    const ch = (GLYPH_H - (rows - 1) * GLYPH_GAP) / rows;
    const cells = Array.from({ length: rows * cols }, (_, i) => ({
        x: (i % cols) * (cw + GLYPH_GAP),
        y: Math.floor(i / cols) * (ch + GLYPH_GAP),
    }));
    return (<svg width={GLYPH_W} height={GLYPH_H} viewBox={`0 0 ${GLYPH_W} ${GLYPH_H}`} aria-hidden className="shrink-0">
      {cells.map((c, i) => (<rect key={i} x={c.x} y={c.y} width={cw} height={ch} rx={rows >= 3 ? 1 : 2} fill="none" stroke="currentColor" strokeWidth={rows >= 3 ? 1 : 1.5}/>))}
    </svg>);
}
export function GridLayoutSwitcher({ section = false, onDone }: {
    section?: boolean;
    onDone?: () => void;
} = {}) {
    const t = useTranslations('common');
    const [open, setOpen] = useState(false);
    const layout = useGridStore((s) => s.layout);
    const syncCrosshair = useGridStore((s) => s.syncCrosshair);
    const syncCrosshairPrice = useGridStore((s) => s.syncCrosshairPrice);
    const replayActive = useReplayStore((s) => s.active);
    const { limits, openUpgrade } = useTier();
    const maxPanes = limits.multi_chart_panes;
    const [isDesktop, setIsDesktop] = useState(true);
    useEffect(() => {
        const mq = window.matchMedia('(min-width: 768px)');
        const update = () => setIsDesktop(mq.matches);
        update();
        mq.addEventListener('change', update);
        return () => mq.removeEventListener('change', update);
    }, []);
    useEffect(() => { if (replayActive)
        setOpen(false); }, [replayActive]);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const [anchor, setAnchor] = useState<{
        top: number;
        right: number;
    } | null>(null);
    useEffect(() => {
        if (!open) {
            setAnchor(null);
            return;
        }
        const r = triggerRef.current?.getBoundingClientRect();
        if (r)
            setAnchor({ top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) });
    }, [open]);
    useTouchMenuDismiss({ active: open, triggerRef, onDismiss: () => setOpen(false) });
    if (!isDesktop)
        return null;
    const choose = (target: GridLayout) => {
        if (replayActive)
            return;
        if (!isLayoutAllowed(target, maxPanes)) {
            setOpen(false);
            onDone?.();
            openUpgrade('multi_chart_custom');
            return;
        }
        useGridStore.getState().setLayout(target, maxPanes);
        setOpen(false);
        onDone?.();
    };
    const triggerTitle = replayActive ? t('multichart.replayBlocked') : t('multichart.switcherLabel');
    const body = (<>
      <div className="col-span-2 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[var(--nx-text-muted)]">
        {t('multichart.title')}
      </div>

      {GRID_LAYOUTS.map((l) => {
            const allowed = isLayoutAllowed(l, maxPanes);
            const active = l === layout;
            const label = t(`multichart.${LAYOUT_LABEL_KEY[l]}`);
            return (<button key={l} type="button" role="menuitemradio" aria-checked={active} onClick={() => choose(l)} title={allowed ? label : t('multichart.locked')} className={`flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] rounded text-xs text-left transition-colors ${active
                    ? 'bg-[#8B79D4]/20 text-[var(--nx-accent-blue)] font-bold'
                    : allowed
                        ? 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'
                        : 'text-[var(--nx-text-muted)] hover:bg-white/5'}`}>
            <LayoutGlyph layout={l}/>
            <span className="flex-1 truncate">{label}</span>
            {!allowed && <Lock size={13} aria-hidden className="shrink-0 text-[var(--nx-accent-yellow)]"/>}
          </button>);
        })}

      
      <div className="col-span-2 mt-1 pt-2 border-t border-[var(--nx-border-muted)]">
        <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wide text-[var(--nx-text-muted)]">
          {t('multichart.syncGroupLabel')}
        </div>
        <label className="flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded text-xs cursor-pointer select-none hover:bg-white/5 text-[var(--nx-text-secondary)]">
          <input type="checkbox" checked={syncCrosshair} onChange={(e) => useGridStore.getState().setSyncCrosshair(e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--nx-accent-blue)', cursor: 'pointer' }}/>
          {t('multichart.syncCrosshair')}
        </label>
        <label className={`flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded text-xs select-none ${syncCrosshair
            ? 'cursor-pointer hover:bg-white/5 text-[var(--nx-text-secondary)]'
            : 'cursor-not-allowed opacity-50 text-[var(--nx-text-muted)]'}`}>
          <input type="checkbox" checked={syncCrosshairPrice} disabled={!syncCrosshair} onChange={(e) => useGridStore.getState().setSyncCrosshairPrice(e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--nx-accent-blue)', cursor: syncCrosshair ? 'pointer' : 'not-allowed' }}/>
          {t('multichart.syncCrosshairPrice')}
        </label>
        <div className="px-3 pt-0.5 text-[10px] leading-snug text-[var(--nx-text-muted)]">
          {t('multichart.syncCrosshairPriceHint')}
        </div>
      </div>
    </>);
    if (section) {
        return (<div role="menu" aria-label={t('multichart.title')} data-ui="top.multichart.grid">
        {replayActive && (<div role="status" className="px-2 pb-1 text-[10px] leading-snug text-[var(--nx-text-muted)]">
            {t('multichart.replayBlocked')}
          </div>)}
        <fieldset disabled={replayActive} className={`grid grid-cols-2 gap-1 border-0 m-0 p-0 min-w-0 ${replayActive ? 'opacity-60' : ''}`}>
          {body}
        </fieldset>
      </div>);
    }
    return (<div className="relative">
      
      <button type="button" ref={triggerRef} onClick={() => { if (!replayActive)
        setOpen((v) => !v); }} aria-label={triggerTitle} aria-expanded={open} aria-haspopup="menu" aria-disabled={replayActive} title={triggerTitle} className={`flex items-center gap-1.5 px-2 py-1.5 rounded transition-colors ${replayActive
            ? 'text-[var(--nx-text-muted)] cursor-not-allowed opacity-60'
            : layout !== '1'
                ? 'bg-[#8B79D4]/20 text-[var(--nx-accent-blue)]'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}`}>
        <LayoutGrid size={15} aria-hidden/>
        {layout !== '1' && (<span className="text-[10px] font-bold tracking-wide">{layoutDisplay(layout)}</span>)}
      </button>

      {open && anchor && portalToBody(<>
          
          <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => setOpen(false)} aria-hidden/>

          
          <div data-nx-touch-menu role="menu" aria-label={t('multichart.title')} style={{ top: anchor.top, right: anchor.right }} className="fixed z-[10500] w-[26rem] rounded-lg p-2 grid grid-cols-2 gap-1 origin-top-right nx-glass-panel">
            {body}
          </div>
        </>)}
    </div>);
}
