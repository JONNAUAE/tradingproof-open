'use client';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { portalToBody } from '@/components/portalToBody';
import { useLocale, useTranslations } from 'next-intl';
import { useMobileV2Store, selectMobileV2On } from '@/stores/mobileV2Store';
import { ReplayDragGrip, useReplayCompact, useReplayPanelDrag } from '@/components/dashboard/useReplayPanelDrag';
import { PaperQuickActions } from '@/components/dashboard/PaperTradingPanel';
import { usePaperTicketStore } from '@/stores/paperTicketStore';
import { ChevronDown, ChevronUp, Crosshair, History, Pause, Play, StepBack, StepForward, X } from 'lucide-react';
import { useChartStore } from '@/stores/chartStore';
import { useReplayStore } from '@/stores/replayStore';
import { useReplayPlayback } from '@/hooks/useReplayPlayback';
import { useTier } from '@/hooks/useTier';
import { TB_LABEL, TB_PAD } from '@/components/chart/toolbarFitClasses';
import { cssVars } from '@/lib/designTokens';
import { TOOLBAR_LABEL_TIER_OF as TIER } from '@/lib/frame/toolbarFit';
import { enterReplayAtLastCandle } from '@/lib/replay/enterReplay';
import { ov2FloaterBottom } from '@/lib/phoneKeyboard';
import { getChartDayGrid, selectChartLabelZone } from '@/lib/chartTimezone';
import { earliestReplayTs, replayHistoryDays, replayUpgradeFeature, } from '@/lib/replayEngine';
import { formatCandlesPerSecond, msToDateInputValue, msToSpeedSlider, nextReplaySpeedPreset, replayCursorIdxForDate, replayCursorLabel, replayCursorShortLabel, replayStartFromDateInput, REPLAY_SPEED_SLIDER_MAX, speedSliderToMs, } from '@/lib/replayUi';
const DOCK_LEFT = 16;
const TRIGGER_BOTTOM = ov2FloaterBottom(52);
const iconBtn: CSSProperties = {
    width: 44,
    height: 44,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    background: 'transparent',
    border: `1px solid ${cssVars.border}`,
    color: cssVars.text,
    cursor: 'pointer',
    flex: '0 0 auto',
};
function IconButton(props: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    pressed?: boolean;
    accent?: boolean;
    children: ReactNode;
    dataProps?: Record<`data-${string}`, string>;
    size?: CSSProperties;
}) {
    const { label, onClick, disabled, pressed, accent, children, dataProps, size } = props;
    return (<button type="button" {...dataProps} onClick={onClick} disabled={disabled} aria-label={label} title={label} {...(pressed !== undefined ? { 'aria-pressed': pressed } : {})} style={{
            ...iconBtn,
            ...size,
            ...(accent ? { background: cssVars.blue, border: '1px solid transparent', color: '#fff' } : {}),
            ...(pressed ? { border: `2px solid ${cssVars.blue}`, background: 'var(--nx-bg-tertiary)' } : {}),
            ...(disabled ? { opacity: 0.45, cursor: 'not-allowed' } : {}),
        }}>
      {children}
    </button>);
}
const noticeStyle: CSSProperties = {
    padding: '6px 12px',
    borderRadius: 10,
    fontSize: 12,
    color: cssVars.textSec,
    maxWidth: '100%',
    textAlign: 'center',
    alignSelf: 'center',
};
export const REPLAY_MORE_STORAGE_KEY = 'tradingproof_replay_more_v1';
export const REPLAY_ROW_BODY_ATTR = 'data-nx-replay-row';
function readMore(): boolean {
    try {
        return typeof window !== 'undefined' && window.localStorage.getItem(REPLAY_MORE_STORAGE_KEY) === '1';
    }
    catch {
        return false;
    }
}
function MobileReplayRow(props: {
    t: ReturnType<typeof useTranslations<'common'>>;
    playing: boolean;
    speedMs: number;
    speedCps: string;
    cursorIdx: number;
    selectingStart: boolean;
    cursorTime: number | undefined;
    cursorLabel: string;
    locale: string;
    labelZone: string;
    timeframe: string;
    dayGrid: string | null;
    dateInput: ReactNode;
    notices: ReactNode;
    hasNotice: boolean;
    onStepForward: () => void;
    onExit: () => void;
}) {
    const { t, playing, speedMs, speedCps, cursorIdx, selectingStart, cursorTime, cursorLabel, locale, labelZone, timeframe, dayGrid } = props;
    const [more, setMore] = useState<boolean>(readMore);
    useEffect(() => {
        document.body.setAttribute(REPLAY_ROW_BODY_ATTR, 'on');
        return () => document.body.removeAttribute(REPLAY_ROW_BODY_ATTR);
    }, []);
    const toggleMore = () => {
        const next = !more;
        setMore(next);
        try {
            window.localStorage.setItem(REPLAY_MORE_STORAGE_KEY, next ? '1' : '0');
        }
        catch { }
    };
    const short = cursorTime !== undefined ? replayCursorShortLabel(cursorTime, locale, labelZone, timeframe, dayGrid) : null;
    const glassRow: CSSProperties = {
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: 4,
        borderRadius: 12,
        touchAction: 'manipulation',
        overscrollBehavior: 'contain',
    };
    return portalToBody(<div data-replay-row="" style={{
            position: 'fixed',
            left: 8,
            right: 8,
            bottom: 'calc(max(var(--nx-mtb-h, 0px), env(safe-area-inset-bottom, 0px)) + 6px)',
            zIndex: 100000,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            pointerEvents: 'none',
        }}>
      
      <div role="status" data-replay-mode="" className="nx-glass-panel" style={{ ...noticeStyle, alignSelf: 'flex-start', textAlign: 'left', lineHeight: '16px', pointerEvents: 'none' }}>
        <span style={{ color: cssVars.text, fontWeight: 600 }}>{t('replay.title')}</span>
        {selectingStart && <span>{' · '}{t('replay.selectingHintTouch')}</span>}
      </div>
      {props.hasNotice && (<div style={{ display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'auto', alignSelf: 'center', maxWidth: '100%' }}>{props.notices}</div>)}

      
      {more && (<div data-replay-more-panel="" className="nx-glass-panel" style={{ ...glassRow, flexWrap: 'wrap', justifyContent: 'center', gap: 6, padding: 6, pointerEvents: 'auto' }}>
          <IconButton label={t('replay.jumpTo')} pressed={selectingStart} onClick={() => useReplayStore.getState().setSelectingStart(!selectingStart)}>
            <Crosshair size={18} aria-hidden/>
          </IconButton>
          {props.dateInput}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
            <input type="range" min={0} max={REPLAY_SPEED_SLIDER_MAX} step={1} value={msToSpeedSlider(speedMs)} onChange={(e) => useReplayStore.getState().setSpeed(speedSliderToMs(Number(e.target.value)))} aria-label={t('replay.speed')} aria-valuetext={t('replay.speedValue', { cps: speedCps })} title={t('replay.speed')} style={{ width: 120, accentColor: cssVars.blue, cursor: 'pointer', touchAction: 'pan-y' }}/>
            <span aria-hidden style={{ fontSize: 11, color: cssVars.textSec, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {t('replay.speedValue', { cps: speedCps })}
            </span>
          </div>
        </div>)}

      <div role="toolbar" aria-label={t('replay.title')} className="nx-glass-panel" style={{ ...glassRow, pointerEvents: 'auto' }}>
        <IconButton label={t('replay.stepBack')} disabled={cursorIdx <= 0} onClick={() => useReplayStore.getState().stepBack()}>
          <StepBack size={18} aria-hidden/>
        </IconButton>
        <IconButton label={playing ? t('replay.pause') : t('replay.play')} accent onClick={() => {
            const s = useReplayStore.getState();
            if (playing)
                s.pause();
            else
                s.play();
        }}>
          {playing ? <Pause size={18} aria-hidden/> : <Play size={18} aria-hidden/>}
        </IconButton>
        <IconButton label={t('replay.stepForward')} onClick={props.onStepForward}>
          <StepForward size={18} aria-hidden/>
        </IconButton>
        <button type="button" data-replay-speed="" onClick={() => useReplayStore.getState().setSpeed(nextReplaySpeedPreset(speedMs))} aria-label={t('replay.speedNext', { cps: speedCps })} title={t('replay.speedNext', { cps: speedCps })} style={{
            ...iconBtn,
            width: 'auto',
            minWidth: 48,
            padding: '0 6px',
            fontSize: 11,
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
        }}>
          {t('replay.speedShort', { cps: speedCps })}
        </button>
        
        <button type="button" data-replay-arm="" aria-label={t('replay.cursorArm', { date: cursorLabel })} aria-pressed={selectingStart} title={cursorLabel} onClick={() => useReplayStore.getState().setSelectingStart(!selectingStart)} style={{
            flex: '1 1 0',
            minWidth: 0,
            height: 44,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 10,
            background: selectingStart ? 'var(--nx-bg-tertiary)' : 'transparent',
            border: selectingStart ? `2px solid ${cssVars.blue}` : '1px solid transparent',
            fontSize: 11,
            lineHeight: '13px',
            color: selectingStart ? cssVars.text : cssVars.textSec,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            cursor: 'pointer',
        }}>
          <span style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{short ? short.date : '—'}</span>
          {short?.time && <span>{short.time}</span>}
        </button>
        <IconButton label={more ? t('replay.less') : t('replay.more')} pressed={more} onClick={toggleMore} dataProps={{ 'data-replay-more': '' }}>
          {more ? <ChevronDown size={18} aria-hidden/> : <ChevronUp size={18} aria-hidden/>}
        </IconButton>
        <IconButton label={t('replay.exit')} onClick={props.onExit}>
          <X size={18} aria-hidden/>
        </IconButton>
      </div>
    </div>);
}
const compactBtn: CSSProperties = { width: 40, height: 42, border: '1px solid transparent' };
function CompactReplayBar(props: Parameters<typeof MobileReplayRow>[0] & {
    top: boolean;
}) {
    const { t, playing, speedMs, speedCps, cursorIdx, selectingStart, cursorTime, cursorLabel, locale, labelZone, timeframe, dayGrid } = props;
    const [more, setMore] = useState<boolean>(readMore);
    const drag = useReplayPanelDrag();
    useEffect(() => {
        document.body.setAttribute(REPLAY_ROW_BODY_ATTR, 'on');
        return () => document.body.removeAttribute(REPLAY_ROW_BODY_ATTR);
    }, []);
    useEffect(() => () => usePaperTicketStore.getState().setOpen(false), []);
    const setMoreSaved = (next: boolean) => {
        setMore(next);
        try {
            window.localStorage.setItem(REPLAY_MORE_STORAGE_KEY, next ? '1' : '0');
        }
        catch { }
    };
    const short = cursorTime !== undefined ? replayCursorShortLabel(cursorTime, locale, labelZone, timeframe, dayGrid) : null;
    const panelW = 'min(300px, calc(100vw - 104px))';
    return portalToBody(<div data-replay-row="" ref={drag.ref} style={{
            position: 'fixed',
            ...(props.top
                ? { top: 100, left: '50%', transform: `translateX(-50%) ${drag.translate}`, flexDirection: 'column-reverse' }
                : { left: 8, bottom: 'calc(max(var(--nx-mtb-h, 0px), env(safe-area-inset-bottom, 0px)) + 6px)', transform: drag.translate, flexDirection: 'column' }),
            maxWidth: 'calc(100vw - 104px)',
            zIndex: 100000,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 6,
            pointerEvents: 'none',
        }}>
      {selectingStart && (<div role="status" className="nx-glass-panel" style={{ ...noticeStyle, alignSelf: 'flex-start', textAlign: 'left', pointerEvents: 'none' }}>
          {t('replay.selectingHintTouch')}
        </div>)}
      {props.hasNotice && (<div style={{ display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'auto', maxWidth: '100%' }}>{props.notices}</div>)}

      {more && (<div data-replay-more-panel="" className="nx-glass-panel" style={{ width: panelW, display: 'flex', flexDirection: 'column', gap: 6, padding: 6, borderRadius: 12, pointerEvents: 'auto', touchAction: 'manipulation', overscrollBehavior: 'contain' }}>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <IconButton label={t('replay.stepBack')} disabled={cursorIdx <= 0} onClick={() => useReplayStore.getState().stepBack()} dataProps={{ 'data-replay-stepback': '' }}>
              <StepBack size={18} aria-hidden/>
            </IconButton>
            <button type="button" data-replay-arm="" aria-label={t('replay.cursorArm', { date: cursorLabel })} aria-pressed={selectingStart} title={cursorLabel} onClick={() => useReplayStore.getState().setSelectingStart(!selectingStart)} style={{
                ...iconBtn,
                width: 'auto',
                padding: '0 8px',
                flexDirection: 'column',
                gap: 0,
                fontSize: 11,
                lineHeight: '13px',
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
                color: selectingStart ? cssVars.text : cssVars.textSec,
                ...(selectingStart ? { border: `2px solid ${cssVars.blue}`, background: 'var(--nx-bg-tertiary)' } : {}),
            }}>
              <span>{short ? short.date : '—'}</span>
              {short?.time && <span>{short.time}</span>}
            </button>
            {props.dateInput}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
            <input type="range" min={0} max={REPLAY_SPEED_SLIDER_MAX} step={1} value={msToSpeedSlider(speedMs)} onChange={(e) => useReplayStore.getState().setSpeed(speedSliderToMs(Number(e.target.value)))} aria-label={t('replay.speed')} aria-valuetext={t('replay.speedValue', { cps: speedCps })} title={t('replay.speed')} style={{ flex: '1 1 0', minWidth: 0, accentColor: cssVars.blue, cursor: 'pointer', touchAction: 'pan-y' }}/>
            <span aria-hidden style={{ fontSize: 11, color: cssVars.textSec, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {t('replay.speedValue', { cps: speedCps })}
            </span>
          </div>
          <PaperQuickActions onPick={() => setMoreSaved(false)}/>
        </div>)}

      <div role="toolbar" aria-label={t('replay.title')} data-replay-compact="" className="nx-glass-panel" style={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            height: 44,
            padding: '0 2px',
            borderRadius: 12,
            maxWidth: '100%',
            pointerEvents: 'auto',
            touchAction: 'manipulation',
            overscrollBehavior: 'contain',
        }}>
        <ReplayDragGrip label={t('replay.dragPanel')} dragging={drag.dragging} handleProps={drag.handleProps} style={{ width: 24, height: 42 }}/>
        <IconButton label={playing ? t('replay.pause') : t('replay.play')} accent size={compactBtn} dataProps={{ 'data-replay-play': '' }} onClick={() => {
            const s = useReplayStore.getState();
            if (playing)
                s.pause();
            else
                s.play();
        }}>
          {playing ? <Pause size={18} aria-hidden/> : <Play size={18} aria-hidden/>}
        </IconButton>
        <IconButton label={t('replay.stepForward')} size={compactBtn} dataProps={{ 'data-replay-step': '' }} onClick={props.onStepForward}>
          <StepForward size={18} aria-hidden/>
        </IconButton>
        <button type="button" data-replay-speed="" onClick={() => useReplayStore.getState().setSpeed(nextReplaySpeedPreset(speedMs))} aria-label={t('replay.speedNext', { cps: speedCps })} title={t('replay.speedNext', { cps: speedCps })} style={{ ...iconBtn, ...compactBtn, width: 'auto', minWidth: 44, padding: '0 4px', fontSize: 11, fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {t('replay.speedShort', { cps: speedCps })}
        </button>
        <button type="button" data-replay-more="" onClick={() => setMoreSaved(!more)} aria-label={more ? t('replay.less') : t('replay.moreCompact')} aria-pressed={more} title={t('replay.title')} style={{
            ...iconBtn,
            ...compactBtn,
            width: 'auto',
            minWidth: 0,
            padding: '0 6px',
            gap: 2,
            fontSize: 11,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            ...(more ? { background: 'var(--nx-bg-tertiary)' } : {}),
        }}>
          {t('replay.short')}
          {more ? <ChevronDown size={14} aria-hidden/> : <ChevronUp size={14} aria-hidden/>}
        </button>
        <IconButton label={t('replay.exit')} size={compactBtn} dataProps={{ 'data-replay-exit': '' }} onClick={props.onExit}>
          <X size={18} aria-hidden/>
        </IconButton>
      </div>
    </div>);
}
export function ReplayControlBar({ inline = false }: {
    inline?: boolean;
} = {}) {
    const t = useTranslations('common');
    const m2On = useMobileV2Store(selectMobileV2On);
    const locale = useLocale();
    useReplayPlayback();
    const compact = useReplayCompact();
    const active = useReplayStore((s) => s.active);
    const playing = useReplayStore((s) => s.playing);
    const speedMs = useReplayStore((s) => s.speedMs);
    const cursorIdx = useReplayStore((s) => s.cursorIdx);
    const startTs = useReplayStore((s) => s.startTs);
    const selectingStart = useReplayStore((s) => s.selectingStart);
    const cursorTime = useChartStore((s) => s.candles[cursorIdx]?.time as number | undefined);
    const labelZone = useChartStore(selectChartLabelZone);
    const timeframe = useChartStore((s) => s.timeframe);
    const dayGrid = getChartDayGrid();
    const { tier, openUpgrade } = useTier();
    const [dateNotice, setDateNotice] = useState<'tier' | 'future' | null>(null);
    const enterReplay = () => {
        enterReplayAtLastCandle();
        setDateNotice(null);
    };
    const exitReplay = () => {
        useReplayStore.getState().exit();
        setDateNotice(null);
    };
    const onDateChange = (value: string) => {
        if (!value)
            return;
        const res = replayStartFromDateInput(value, tier, Date.now(), labelZone);
        if (!res.ok) {
            if (res.reason === 'tier')
                setDateNotice('tier');
            else if (res.reason === 'future')
                setDateNotice('future');
            return;
        }
        setDateNotice(null);
        const { candles } = useChartStore.getState();
        const idx = replayCursorIdxForDate(candles, value, res.ts, timeframe, dayGrid);
        if (idx < 0)
            return;
        useReplayStore.getState().jumpTo(idx, res.ts);
    };
    const stepForward = () => {
        const total = useChartStore.getState().candles.length;
        useReplayStore.getState().stepFwd(total);
    };
    if (!active) {
        if (inline) {
            return (<button type="button" onClick={enterReplay} aria-label={t('replay.title')} title={t('replay.enter')} className={`flex items-center gap-1.5 ${TB_PAD[TIER.replay]} py-1.5 rounded text-xs font-semibold transition-all text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5`}>
          <History size={13} aria-hidden/>
          <span data-tb-label={TIER.replay} className={TB_LABEL[TIER.replay]}>{t('replay.title')}</span>
        </button>);
        }
        return (<button type="button" onClick={enterReplay} aria-label={t('replay.title')} title={t('replay.enter')} className={m2On ? 'nx-m2-dock-item nx-m2-dock-2' : undefined} style={{
                position: 'fixed',
                left: DOCK_LEFT,
                bottom: TRIGGER_BOTTOM,
                zIndex: 100000,
                width: 44,
                height: 44,
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 10,
                background: 'var(--nx-glass-bg)',
                border: `1px solid var(--nx-glass-border)`,
                color: cssVars.text,
                boxShadow: '0 2px 12px rgba(0,0,0,0.5)',
                cursor: 'pointer',
            }}>
        <History size={18} aria-hidden/>
      </button>);
    }
    const earliest = earliestReplayTs(tier, Date.now());
    const days = replayHistoryDays(tier);
    const cps = formatCandlesPerSecond(speedMs);
    const cursorLabel = cursorTime !== undefined
        ? replayCursorLabel(cursorTime, locale, labelZone, timeframe, dayGrid)
        : '—';
    const phoneProps: Parameters<typeof MobileReplayRow>[0] = {
        t,
        playing,
        speedMs,
        cursorIdx,
        selectingStart,
        cursorTime,
        cursorLabel,
        locale,
        labelZone,
        timeframe,
        dayGrid,
        dateInput: (<input type="date" aria-label={t('replay.startDate')} title={t('replay.startDate')} value={startTs !== null ? msToDateInputValue(startTs, labelZone, timeframe, dayGrid) : ''} min={earliest > 0 && isFinite(earliest) ? msToDateInputValue(earliest, labelZone, timeframe, dayGrid) : undefined} max={msToDateInputValue(Date.now(), labelZone)} onChange={(e) => onDateChange(e.target.value)} style={{
                height: 44,
                padding: '0 8px',
                borderRadius: 10,
                border: `1px solid ${cssVars.border}`,
                background: 'var(--nx-bg-elevated)',
                color: cssVars.text,
                fontSize: 16,
                flex: '0 0 auto',
            }}/>),
        notices: (<>
        {dateNotice === 'future' && (<div role="status" className="nx-glass-panel" style={noticeStyle}>{t('replay.dateFuture')}</div>)}
        {dateNotice === 'tier' && (<div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, borderRadius: 10, border: `1px solid ${cssVars.amber}`, background: cssVars.amberDim, maxWidth: 320, alignSelf: 'center' }}>
            <span style={{ fontSize: 12, color: cssVars.text }}>{t('replay.historyLocked', { days })}</span>
            <button type="button" onClick={() => { setDateNotice(null); openUpgrade(replayUpgradeFeature(tier)); }} style={{ minHeight: 44, borderRadius: 8, border: '1px solid transparent', background: cssVars.gradientGold, color: cssVars.onAccent, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
              {t('replay.upgradeCta')}
            </button>
          </div>)}
      </>),
        hasNotice: dateNotice !== null,
        onStepForward: stepForward,
        onExit: exitReplay,
        speedCps: cps,
    };
    if (compact) {
        return <CompactReplayBar {...phoneProps} top={inline}/>;
    }
    if (!inline) {
        return <MobileReplayRow {...phoneProps}/>;
    }
    return portalToBody(<div style={{
            position: 'fixed',
            top: 100,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 100000,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            width: 'max-content',
            maxWidth: 'calc(100vw - 16px)',
        }}>
      <div role="toolbar" aria-label={t('replay.title')} className="nx-glass-panel" style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 6,
            padding: '6px 10px',
            borderRadius: 12,
            maxWidth: '100%',
        }}>
        
        <span data-replay-mode="" style={{ fontSize: 12, fontWeight: 600, color: cssVars.text, whiteSpace: 'nowrap', padding: '0 4px' }}>
          {t('replay.title')}
        </span>

        
        <IconButton label={t('replay.jumpTo')} pressed={selectingStart} onClick={() => useReplayStore.getState().setSelectingStart(!selectingStart)}>
          <Crosshair size={18} aria-hidden/>
        </IconButton>

        
        <input type="date" aria-label={t('replay.startDate')} title={t('replay.startDate')} value={startTs !== null ? msToDateInputValue(startTs, labelZone, timeframe, dayGrid) : ''} min={earliest > 0 && isFinite(earliest) ? msToDateInputValue(earliest, labelZone, timeframe, dayGrid) : undefined} max={msToDateInputValue(Date.now(), labelZone)} onChange={(e) => onDateChange(e.target.value)} style={{
            height: 44,
            padding: '0 8px',
            borderRadius: 10,
            border: `1px solid ${cssVars.border}`,
            background: 'var(--nx-bg-elevated)',
            color: cssVars.text,
            fontSize: 12,
            flex: '0 0 auto',
        }}/>

        
        <IconButton label={t('replay.stepBack')} disabled={cursorIdx <= 0} onClick={() => useReplayStore.getState().stepBack()}>
          <StepBack size={18} aria-hidden/>
        </IconButton>
        <IconButton label={playing ? t('replay.pause') : t('replay.play')} accent onClick={() => {
            const s = useReplayStore.getState();
            if (playing)
                s.pause();
            else
                s.play();
        }}>
          {playing ? <Pause size={18} aria-hidden/> : <Play size={18} aria-hidden/>}
        </IconButton>
        <IconButton label={t('replay.stepForward')} onClick={stepForward}>
          <StepForward size={18} aria-hidden/>
        </IconButton>

        
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
          <input type="range" min={0} max={REPLAY_SPEED_SLIDER_MAX} step={1} value={msToSpeedSlider(speedMs)} onChange={(e) => useReplayStore.getState().setSpeed(speedSliderToMs(Number(e.target.value)))} aria-label={t('replay.speed')} aria-valuetext={t('replay.speedValue', { cps })} title={t('replay.speed')} style={{ width: 88, accentColor: cssVars.blue, cursor: 'pointer' }}/>
          <span aria-hidden style={{
            fontSize: 10,
            color: cssVars.textSec,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            minWidth: 58,
        }}>
            {t('replay.speedValue', { cps })}
          </span>
        </div>

        
        <span aria-label={t('replay.cursorLabel')} title={t('replay.cursorLabel')} style={{
            fontSize: 11,
            color: cssVars.textSec,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            minWidth: 108,
            textAlign: 'center',
        }}>
          {cursorLabel}
        </span>

        
        <IconButton label={t('replay.exit')} onClick={exitReplay}>
          <X size={18} aria-hidden/>
        </IconButton>
      </div>

      
      {selectingStart && (<div role="status" className="nx-glass-panel" style={{
                padding: '6px 12px',
                borderRadius: 10,
                fontSize: 12,
                color: cssVars.textSec,
                maxWidth: '100%',
                textAlign: 'center',
            }}>
          {t('replay.selectingHint')}
        </div>)}

      
      {dateNotice === 'future' && (<div role="status" className="nx-glass-panel" style={{
                padding: '6px 12px',
                borderRadius: 10,
                fontSize: 12,
                color: cssVars.textSec,
                maxWidth: '100%',
                textAlign: 'center',
            }}>
          {t('replay.dateFuture')}
        </div>)}

      
      {dateNotice === 'tier' && (<div role="status" style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: 10,
                borderRadius: 10,
                border: `1px solid ${cssVars.amber}`,
                background: cssVars.amberDim,
                maxWidth: 320,
            }}>
          <span style={{ fontSize: 12, color: cssVars.text }}>
            {t('replay.historyLocked', { days })}
          </span>
          <button type="button" onClick={() => {
                setDateNotice(null);
                openUpgrade(replayUpgradeFeature(tier));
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
            {t('replay.upgradeCta')}
          </button>
        </div>)}
    </div>);
}
