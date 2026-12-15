'use client';
import { useEffect, useRef, useState } from 'react';
import { portalToBody } from '@/components/portalToBody';
import { useTranslations } from 'next-intl';
import { useMobileV2Store, selectMobileV2On } from '@/stores/mobileV2Store';
import { MonitorUp, X } from 'lucide-react';
import { useChartStore } from '@/stores/chartStore';
import { useSyncStore } from '@/stores/syncStore';
import { useTier } from '@/hooks/useTier';
import { cssVars } from '@/lib/designTokens';
import { ov2FloaterBottom } from '@/lib/phoneKeyboard';
import { buildSecondaryWindowTarget, isBroadcastSupported, SYNC_FLAG_COLORS, type SyncFlagColor, } from '@/lib/windowSync';
import { canOpenSyncedWindow, openFlagFor, syncWindowCapFor, windowsInGroupCount, SYNC_FLAG_CSS, } from '@/lib/windowSyncUi';
const DOCK_LEFT = 16;
const TRIGGER_BOTTOM = ov2FloaterBottom(0);
const PANEL_BOTTOM = ov2FloaterBottom(52);
export function WindowSyncFlags({ inline = false, section = false, onDone }: {
    inline?: boolean;
    section?: boolean;
    onDone?: () => void;
} = {}) {
    const t = useTranslations('common');
    const m2On = useMobileV2Store(selectMobileV2On);
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const [anchor, setAnchor] = useState<{
        top: number;
        left: number;
    } | null>(null);
    useEffect(() => {
        if (!inline || !open) {
            setAnchor(null);
            return;
        }
        const r = triggerRef.current?.getBoundingClientRect();
        if (r)
            setAnchor({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 280 - 8)) });
    }, [inline, open]);
    const [capNotice, setCapNotice] = useState(false);
    const [supported, setSupported] = useState(true);
    useEffect(() => { setSupported(isBroadcastSupported()); }, []);
    const activeGroup = useSyncStore((s) => s.activeGroup);
    const role = useSyncStore((s) => s.role);
    const peers = useSyncStore((s) => s.peers);
    const followTimeframe = useSyncStore((s) => s.followTimeframe);
    const expelledCap = useSyncStore((s) => s.capExceeded);
    const { tier, openUpgrade } = useTier();
    const cap = syncWindowCapFor(tier);
    const windowsCount = windowsInGroupCount(activeGroup, peers.length);
    const canOpen = canOpenSyncedWindow(tier, activeGroup, peers.length);
    useEffect(() => { if (canOpen)
        setCapNotice(false); }, [canOpen]);
    const panelRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);
    const selectFlag = (flag: SyncFlagColor) => {
        const s = useSyncStore.getState();
        if (s.activeGroup === flag)
            s.leaveGroup();
        else
            s.joinGroup(flag);
    };
    const openSyncedWindow = () => {
        if (!supported)
            return;
        if (!canOpen) {
            setCapNotice(true);
            return;
        }
        const flag = openFlagFor(activeGroup);
        if (!activeGroup)
            useSyncStore.getState().joinGroup(flag);
        const { symbol, timeframe } = useChartStore.getState();
        const { url, name } = buildSecondaryWindowTarget(symbol, timeframe, flag);
        window.open(url, name);
    };
    const triggerLabel = supported ? t('sync.flagLabel') : t('sync.unsupported');
    const body = (<>
      
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: cssVars.text }}>
          {t('sync.flagLabel')}
        </span>
        {activeGroup && (<span style={{
                fontSize: 11,
                fontWeight: 500,
                color: role === 'primary' ? cssVars.blue : cssVars.textSec,
                border: `1px solid ${cssVars.border}`,
                borderRadius: 6,
                padding: '2px 8px',
                whiteSpace: 'nowrap',
            }}>
            {t(role === 'primary' ? 'sync.rolePrimary' : 'sync.roleSecondary')}
          </span>)}
      </div>

      
      <div role="group" aria-label={t('sync.flagAria')} style={{ display: 'flex', gap: 8 }}>
        {SYNC_FLAG_COLORS.map((flag) => {
            const active = activeGroup === flag;
            return (<button key={flag} type="button" onClick={() => selectFlag(flag)} aria-label={t(`sync.flags.${flag}`)} aria-pressed={active} title={t(`sync.flags.${flag}`)} style={{
                    width: 44,
                    height: 44,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 10,
                    background: active ? 'var(--nx-bg-tertiary)' : 'transparent',
                    border: active
                        ? `2px solid ${SYNC_FLAG_CSS[flag]}`
                        : `1px solid ${cssVars.border}`,
                    cursor: 'pointer',
                }}>
              <span aria-hidden style={{
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    background: SYNC_FLAG_CSS[flag],
                    boxShadow: active ? `0 0 8px ${SYNC_FLAG_CSS[flag]}` : 'none',
                }}/>
            </button>);
        })}
        <button type="button" onClick={() => useSyncStore.getState().leaveGroup()} aria-label={t('sync.none')} aria-pressed={activeGroup === null} title={t('sync.none')} style={{
            width: 44,
            height: 44,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 10,
            background: activeGroup === null ? 'var(--nx-bg-tertiary)' : 'transparent',
            border: activeGroup === null
                ? `2px solid ${cssVars.ctlBorder}`
                : `1px solid ${cssVars.border}`,
            color: cssVars.textSec,
            cursor: 'pointer',
        }}>
          <X size={16} aria-hidden/>
        </button>
      </div>

      
      {activeGroup && (<div style={{ fontSize: 12, color: cssVars.textSec }}>
          {t('sync.windowsInGroup', { count: windowsCount })}
        </div>)}

      
      <label style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            minHeight: 44,
            fontSize: 12,
            color: cssVars.text,
            cursor: 'pointer',
            userSelect: 'none',
        }}>
        <input type="checkbox" checked={followTimeframe} onChange={(e) => useSyncStore.getState().setFollowTimeframe(e.target.checked)} style={{ width: 16, height: 16, accentColor: cssVars.blue, cursor: 'pointer' }}/>
        {t('sync.followTimeframe')}
      </label>

      
      <button type="button" onClick={openSyncedWindow} aria-label={t('sync.openWindow')} aria-disabled={!supported} title={supported ? t('sync.openWindow') : t('sync.unsupported')} style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            minHeight: 44,
            borderRadius: 10,
            background: supported ? cssVars.blue : 'var(--nx-bg-tertiary)',
            border: '1px solid transparent',
            color: supported ? '#fff' : cssVars.textMuted,
            fontSize: 13,
            fontWeight: 600,
            cursor: supported ? 'pointer' : 'not-allowed',
            opacity: supported ? 1 : 0.7,
        }}>
        <MonitorUp size={16} aria-hidden/>
        {t('sync.openWindow')}
      </button>

      
      {(capNotice || expelledCap !== null) && (<div role="status" style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: 10,
                borderRadius: 10,
                border: `1px solid ${cssVars.amber}`,
                background: cssVars.amberDim,
            }}>
          <span style={{ fontSize: 12, color: cssVars.text }}>
            {t('sync.windowCapReached', { cap: expelledCap ?? cap })}
          </span>
          <button type="button" onClick={() => {
                setOpen(false);
                onDone?.();
                openUpgrade('multi_chart_custom');
            }} style={{
                minHeight: 44,
                borderRadius: 8,
                border: '1px solid transparent',
                background: cssVars.gradientGold,
                color: cssVars.onAccent,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
            }}>
            {t('sync.upgradeCta')}
          </button>
        </div>)}
    </>);
    if (section) {
        return (<div role="group" aria-label={t('sync.flagLabel')} data-ui="top.multichart.sync" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '4px 6px' }}>
        {!supported && (<div role="status" style={{ fontSize: 11, color: cssVars.textMuted }}>
            {t('sync.unsupported')}
          </div>)}
        <fieldset disabled={!supported} style={{ display: 'flex', flexDirection: 'column', gap: 12, border: 0, margin: 0, padding: 0, minWidth: 0, opacity: supported ? 1 : 0.55 }}>
          {body}
        </fieldset>
      </div>);
    }
    return (<>
      
      <button ref={triggerRef} type="button" onClick={() => { if (supported)
        setOpen((v) => !v); }} aria-label={triggerLabel} title={triggerLabel} aria-disabled={!supported} aria-expanded={open} aria-haspopup="dialog" className={!inline && m2On ? 'nx-m2-dock-item nx-m2-dock-1' : undefined} style={{
            ...(inline ? {} : { position: 'fixed' as const, left: DOCK_LEFT, bottom: TRIGGER_BOTTOM }),
            ...(inline ? {} : { zIndex: 100000 }),
            width: inline ? 30 : 44,
            height: inline ? 30 : 44,
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 10,
            background: 'var(--nx-glass-bg)',
            border: `1px solid ${activeGroup ? SYNC_FLAG_CSS[activeGroup] : 'var(--nx-glass-border)'}`,
            color: supported ? cssVars.text : cssVars.textMuted,
            boxShadow: inline ? 'none' : '0 2px 12px rgba(0,0,0,0.5)',
            cursor: supported ? 'pointer' : 'not-allowed',
            opacity: supported ? 1 : 0.55,
        }}>
        <MonitorUp size={18} aria-hidden/>
        {activeGroup && (<span aria-hidden style={{
                position: 'absolute',
                top: 6,
                right: 6,
                width: 9,
                height: 9,
                borderRadius: '50%',
                background: SYNC_FLAG_CSS[activeGroup],
                boxShadow: '0 0 0 2px var(--nx-bg-elevated)',
            }}/>)}
      </button>

      {open && portalToBody(<>
          
          <div onClick={() => setOpen(false)} aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 100000, background: 'transparent' }}/>
          
          <div ref={panelRef} role="dialog" aria-label={t('sync.flagLabel')} className="nx-glass-panel" style={{
                position: 'fixed',
                ...(inline && anchor
                    ? { top: anchor.top, left: anchor.left }
                    : { left: DOCK_LEFT, bottom: PANEL_BOTTOM }),
                zIndex: 100001,
                width: 272,
                maxWidth: 'calc(100vw - 32px)',
                borderRadius: 12,
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
            }}>
            {body}
          </div>
        </>)}
    </>);
}
