'use client';
import { useEffect, useRef, useState } from 'react';
import { useTouchMenuDismiss } from '@/hooks/useTouchMenuDismiss';
import { useTranslations } from 'next-intl';
import { ChevronDown, Grid2x2 } from 'lucide-react';
import { portalToBody } from '@/components/portalToBody';
import { GridLayoutSwitcher } from '@/components/multichart/GridLayoutSwitcher';
import { WindowSyncFlags } from '@/components/dashboard/WindowSyncFlags';
import { useGridStore } from '@/stores/gridStore';
import { useSyncStore } from '@/stores/syncStore';
import { layoutDisplay } from '@/lib/multichart/gridLayout';
import { SYNC_FLAG_CSS } from '@/lib/windowSyncUi';
export function MultiChartMenu() {
    const t = useTranslations('common');
    const layout = useGridStore((s) => s.layout);
    const activeGroup = useSyncStore((s) => s.activeGroup);
    const [open, setOpen] = useState(false);
    const btnRef = useRef<HTMLButtonElement | null>(null);
    const [anchor, setAnchor] = useState<{
        top: number;
        right: number;
    } | null>(null);
    useEffect(() => {
        if (!open) {
            setAnchor(null);
            return;
        }
        const r = btnRef.current?.getBoundingClientRect();
        if (r)
            setAnchor({ top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) });
    }, [open]);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);
    const close = () => setOpen(false);
    useTouchMenuDismiss({ active: open, triggerRef: btnRef, onDismiss: close });
    const title = t('frame.top.multichart.title');
    return (<div className="relative">
      <button ref={btnRef} type="button" onClick={() => setOpen((v) => !v)} title={title} aria-label={title} aria-expanded={open} aria-haspopup="dialog" data-ui="top.multichart" className={`relative flex items-center gap-1 px-2 py-1.5 rounded transition-colors ${layout !== '1'
            ? 'bg-[color-mix(in_srgb,var(--nx-accent-blue)_20%,transparent)] text-[var(--nx-accent-blue)]'
            : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}`}>
        <Grid2x2 size={14} aria-hidden/>
        {layout !== '1' && <span className="text-[10px] font-bold tracking-wide">{layoutDisplay(layout)}</span>}
        <ChevronDown size={11} aria-hidden className="opacity-60"/>
        {activeGroup && (<span aria-hidden className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full" style={{ background: SYNC_FLAG_CSS[activeGroup] }}/>)}
      </button>
      {open && anchor && portalToBody(<>
          <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={close} aria-hidden/>
          <div data-nx-touch-menu role="dialog" aria-label={title} style={{ top: anchor.top, right: anchor.right }} className="fixed z-[10500] w-[26rem] max-w-[calc(100vw-16px)] max-h-[80vh] overflow-y-auto rounded-lg p-2 flex flex-col gap-2 origin-top-right nx-glass-panel">
            <GridLayoutSwitcher section onDone={close}/>
            <div className="border-t border-[var(--nx-border-muted)]"/>
            <WindowSyncFlags section onDone={close}/>
          </div>
        </>)}
    </div>);
}
