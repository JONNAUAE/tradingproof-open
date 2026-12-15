'use client';
import { useEffect, useRef, useState } from 'react';
import { useTouchMenuDismiss } from '@/hooks/useTouchMenuDismiss';
import { useTranslations } from 'next-intl';
import { ChevronDown, Compass, Keyboard } from 'lucide-react';
import { CalibrationCross } from '@/components/ui/proof-brand';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LanguageToggle } from '@/components/LanguageToggle';
import { portalToBody } from '@/components/portalToBody';
import { useChartStore } from '@/stores/chartStore';
import { FRAME_EVENTS } from '@/lib/frame/contract';
import { TB_BRAND_PAD } from './toolbarFitClasses';
export function FrameBrandMenu() {
    const t = useTranslations('common');
    const setShortcutsHelpOpen = useChartStore((s) => s.setShortcutsHelpOpen);
    const [open, setOpen] = useState(false);
    const btnRef = useRef<HTMLButtonElement | null>(null);
    const [anchor, setAnchor] = useState<{
        top: number;
        left: number;
    } | null>(null);
    useEffect(() => {
        if (!open) {
            setAnchor(null);
            return;
        }
        const r = btnRef.current?.getBoundingClientRect();
        if (r)
            setAnchor({ top: r.bottom + 4, left: Math.max(8, r.left) });
    }, [open]);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);
    useTouchMenuDismiss({ active: open, triggerRef: btnRef, onDismiss: () => setOpen(false) });
    const startTour = () => {
        setOpen(false);
        window.dispatchEvent(new Event(FRAME_EVENTS.tourStart));
    };
    const openHelp = () => {
        setOpen(false);
        setShortcutsHelpOpen(true);
    };
    const row = 'flex items-center justify-between gap-3 px-3 py-2 min-h-[44px] text-xs text-[var(--nx-text-secondary)]';
    const item = `${row} w-full text-left hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)] transition-colors`;
    return (<div className="relative flex-shrink-0">
      <button ref={btnRef} type="button" onClick={() => setOpen((v) => !v)} title={t('frame.brand.menu')} aria-label={t('frame.brand.menu')} aria-expanded={open} aria-haspopup="menu" data-ui="top.brand" className={`flex items-center gap-1 ${TB_BRAND_PAD} py-1 rounded hover:bg-[var(--nx-glass-bg-strong)] transition-colors`}>
        <CalibrationCross size={20} color="var(--nx-accent-blue)"/>
        <ChevronDown size={11} aria-hidden className="text-[var(--nx-text-muted)]"/>
      </button>
      {open && anchor && portalToBody(<>
          <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => setOpen(false)} aria-hidden/>
          <div data-nx-touch-menu role="menu" aria-label={t('frame.brand.menu')} style={{ top: anchor.top, left: anchor.left }} className="fixed z-[10500] w-60 rounded-lg py-1 flex flex-col origin-top-left nx-glass-panel">
            <div className={row} data-ui="views.theme">
              <span>{t('frame.brand.theme')}</span>
              <ThemeToggle floating={false} iconOnly/>
            </div>
            <div className={row} data-ui="views.language">
              <span>{t('frame.brand.language')}</span>
              <LanguageToggle floating={false}/>
            </div>
            <div className="border-t border-[var(--nx-border)] my-1"/>
            <button type="button" role="menuitem" onClick={startTour} className={item} data-ui="top.brand.tour">
              <span>{t('frame.brand.tour')}</span>
              <Compass size={14} aria-hidden/>
            </button>
            <button type="button" role="menuitem" onClick={openHelp} className={item} data-ui="top.brand.help">
              <span>{t('frame.brand.help')}</span>
              <Keyboard size={14} aria-hidden/>
            </button>
          </div>
        </>)}
    </div>);
}
