'use client';
import { memo, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, } from 'react';
import { BottomBarContext } from '@/lib/frame/contract';
import { useTranslations } from 'next-intl';
import { useChartStore } from '@/stores/chartStore';
import { useChartTheme } from '@/hooks/useChartTheme';
import { portalToBody } from '@/components/portalToBody';
import { useTouchMenuDismiss } from '@/hooks/useTouchMenuDismiss';
import { cssVars, fonts } from '@/lib/designTokens';
import { CHART_TIMEZONE_CITIES, CHART_TZ_LOCAL, CHART_TZ_MENU_WIDTH, CHART_TZ_UTC, buildChartTimezoneRows, chartClockMode, chartTimezoneMenuPlacement, chartTimezoneOffsetMinutes, filterChartTimezoneRows, formatChartClock, formatUtcOffset, type ChartTimezoneMenuPlacement, type ChartTimezoneRegion, type ChartTimezoneRow, } from '@/lib/chartTimezone';
type T = ReturnType<typeof useTranslations>;
export const CHART_CLOCK_Z = 90;
export const OBJECT_TREE_BUTTON = { right: 88, width: 28 } as const;
const CLOCK_GAP = 6;
const COMPACT_H = 20;
const PAGE = 8;
const OFFSET_COL_W = 68;
export function chartTimezoneName(zone: string, t: T): string {
    if (zone === CHART_TZ_UTC)
        return t('chart.timezone.utc');
    const city = zone === CHART_TZ_LOCAL ? undefined : CHART_TIMEZONE_CITIES.find((c) => c.id === zone);
    return city ? t(`chart.timezone.cities.${city.city}`) : t('chart.timezone.local');
}
function rowName(row: ChartTimezoneRow, t: T): string {
    if (row.kind === 'local')
        return t('chart.timezone.local');
    if (row.kind === 'utc')
        return t('chart.timezone.utc');
    return t(`chart.timezone.cities.${row.city}`);
}
export interface ChartTimezoneClockProps {
    chartWidth: number;
    timeAxisH: number;
    priceAxisW: number;
    nowMs?: number;
    alwaysCompact?: boolean;
    touch?: boolean;
}
export const ChartTimezoneClock = memo(function ChartTimezoneClock(props: ChartTimezoneClockProps) {
    const zone = useChartStore((s) => s.chartTimezone);
    const setZone = useChartStore((s) => s.setChartTimezone);
    return <ChartTimezoneClockView {...props} zone={zone} onZone={setZone}/>;
});
export default ChartTimezoneClock;
export interface ChartTimezoneClockViewProps extends ChartTimezoneClockProps {
    zone: string;
    onZone: (zone: string) => void;
}
export function ChartTimezoneClockView({ chartWidth, timeAxisH, priceAxisW, nowMs, alwaysCompact, touch, zone, onZone }: ChartTimezoneClockViewProps) {
    const t = useTranslations('common');
    const { palette } = useChartTheme();
    const inBar = useContext(BottomBarContext);
    const [now, setNow] = useState<number | null>(nowMs ?? null);
    useEffect(() => {
        if (nowMs !== undefined) {
            setNow(nowMs);
            return;
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        const tick = () => {
            const ts = Date.now();
            setNow(ts);
            timer = setTimeout(tick, 1000 - (ts % 1000) + 4);
        };
        tick();
        return () => { if (timer !== undefined)
            clearTimeout(timer); };
    }, [nowMs]);
    const [coarse, setCoarse] = useState(touch ?? false);
    useEffect(() => {
        if (touch !== undefined) {
            setCoarse(touch);
            return;
        }
        setCoarse(typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
    }, [touch]);
    const [open, setOpen] = useState(false);
    const [hover, setHover] = useState(false);
    const [placement, setPlacement] = useState<ChartTimezoneMenuPlacement | null>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const btnRef = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!open) {
            setPlacement(null);
            return;
        }
        const place = () => {
            const r = wrapRef.current?.getBoundingClientRect();
            if (r)
                setPlacement(chartTimezoneMenuPlacement(r, { width: window.innerWidth, height: window.innerHeight }));
        };
        place();
        window.addEventListener('resize', place);
        return () => window.removeEventListener('resize', place);
    }, [open]);
    const close = useCallback((refocus: boolean) => {
        setOpen(false);
        if (refocus)
            btnRef.current?.focus();
    }, []);
    const pick = useCallback((id: string) => {
        onZone(id);
        close(true);
    }, [onZone, close]);
    useTouchMenuDismiss({ active: open, triggerRef: wrapRef, onDismiss: () => close(false) });
    const rows = useMemo(() => (open ? buildChartTimezoneRows(Date.now()) : []), [open]);
    const mode = alwaysCompact === undefined ? chartClockMode(chartWidth) : chartClockMode(chartWidth, alwaysCompact);
    const offset = now === null ? null : formatUtcOffset(chartTimezoneOffsetMinutes(zone, now));
    const clock = now === null ? null : formatChartClock(now, zone);
    const text = clock === null || offset === null
        ? (mode === 'full' ? '--:--:--' : '···')
        : mode === 'full' ? `${clock} (${offset})` : offset;
    const name = chartTimezoneName(zone, t);
    const label = offset === null ? t('chart.timezone.title') : t('chart.timezone.buttonLabel', { zone: name, offset });
    const title = clock === null || offset === null
        ? t('chart.timezone.title')
        : mode === 'compact'
            ? t('chart.timezone.buttonTitleTime', { time: clock, zone: name, offset })
            : t('chart.timezone.buttonTitle', { zone: name, offset });
    const fillCell = mode === 'compact' && coarse;
    const lit = open || hover;
    const wrap: CSSProperties = inBar
        ? {
            position: 'relative',
            zIndex: CHART_CLOCK_Z,
            display: 'flex',
            flexShrink: 0,
            borderRadius: 5,
            userSelect: 'none',
            padding: 2,
        }
        : {
            position: 'absolute',
            zIndex: CHART_CLOCK_Z,
            display: 'flex',
            background: palette.overlayBg85,
            border: '1px solid var(--nx-border-muted)',
            borderRadius: 5,
            boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
            userSelect: 'none',
            ...(mode === 'full'
                ? { bottom: timeAxisH + 4, right: priceAxisW + 8 + OBJECT_TREE_BUTTON.width + CLOCK_GAP, padding: 2 }
                : fillCell
                    ? { bottom: 0, right: 0, width: priceAxisW, height: timeAxisH, boxSizing: 'border-box', padding: 0 }
                    : { bottom: Math.max(0, Math.round((timeAxisH - COMPACT_H) / 2)), right: 4, maxWidth: Math.max(0, priceAxisW - 8), padding: 0 }),
        };
    return (<div ref={wrapRef} onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} style={wrap} data-testid="chart-timezone-clock" data-mode={mode}>
      <button ref={btnRef} type="button" onClick={() => setOpen((o) => !o)} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} title={title} aria-label={label} aria-haspopup="dialog" aria-expanded={open} style={{
            background: lit ? palette.blueActiveBg : 'transparent',
            border: 'none',
            color: lit ? 'var(--nx-accent-blue)' : 'var(--nx-text-secondary)',
            cursor: 'pointer',
            fontSize: 10,
            fontFamily: 'monospace',
            fontWeight: 600,
            padding: '3px 7px',
            borderRadius: 3,
            whiteSpace: 'nowrap',
            transition: 'background 0.12s, color 0.12s',
            ...(fillCell ? { width: '100%', height: '100%', padding: 0 } : null),
        }}>
        {text}
      </button>
      {open && placement && portalToBody(<>
          <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => close(false)} aria-hidden data-testid="chart-timezone-scrim"/>
          <ChartTimezoneMenu rows={rows} selectedId={zone} placement={placement} onPick={pick} onClose={() => close(true)} nowText={mode === 'compact' && clock !== null && offset !== null ? t('chart.timezone.nowLine', { time: clock, zone: name, offset }) : undefined}/>
        </>)}
    </div>);
}
export interface ChartTimezoneMenuProps {
    rows: readonly ChartTimezoneRow[];
    selectedId: string;
    placement: ChartTimezoneMenuPlacement;
    onPick: (id: string) => void;
    onClose: () => void;
    initialQuery?: string;
    nowText?: string;
}
export function ChartTimezoneMenu({ rows, selectedId, placement, onPick, onClose, initialQuery = '', nowText }: ChartTimezoneMenuProps) {
    const t = useTranslations('common');
    const listId = `${useId()}-zones`;
    const optionId = (i: number) => `${listId}-${i}`;
    const [query, setQuery] = useState(initialQuery);
    const visible = useMemo(() => filterChartTimezoneRows(rows, (r) => rowName(r, t), query), [rows, query, t]);
    const [active, setActive] = useState(() => Math.max(0, visible.findIndex((r) => r.id === selectedId)));
    const at = Math.min(active, Math.max(0, visible.length - 1));
    const panelRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    useEffect(() => {
        const fine = typeof window.matchMedia !== 'function' || window.matchMedia('(pointer: fine)').matches;
        (fine ? inputRef.current : panelRef.current)?.focus();
    }, []);
    useEffect(() => {
        document.getElementById(optionId(at))?.scrollIntoView({ block: 'nearest' });
    }, [at, visible]);
    const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
        const last = visible.length - 1;
        let handled = true;
        if (e.key === 'ArrowDown')
            setActive(Math.min(last, at + 1));
        else if (e.key === 'ArrowUp')
            setActive(Math.max(0, at - 1));
        else if (e.key === 'PageDown')
            setActive(Math.min(last, at + PAGE));
        else if (e.key === 'PageUp')
            setActive(Math.max(0, at - PAGE));
        else if (e.key === 'Enter') {
            const row = visible[at];
            if (row)
                onPick(row.id);
        }
        else if (e.key === 'Escape' || e.key === 'Tab')
            onClose();
        else
            handled = false;
        if (handled)
            e.preventDefault();
        e.stopPropagation();
    };
    const groups: Array<{
        region: ChartTimezoneRegion | null;
        items: Array<{
            row: ChartTimezoneRow;
            index: number;
        }>;
    }> = [];
    visible.forEach((row, index) => {
        const tail = groups[groups.length - 1];
        if (tail && tail.region === row.region)
            tail.items.push({ row, index });
        else
            groups.push({ region: row.region, items: [{ row, index }] });
    });
    const style: CSSProperties = {
        right: placement.right,
        ...(placement.bottom !== undefined ? { bottom: placement.bottom } : { top: placement.top }),
        width: CHART_TZ_MENU_WIDTH,
        maxWidth: 'calc(100vw - 16px)',
        maxHeight: placement.maxHeight,
        fontFamily: fonts.monoVar,
    };
    return (<div ref={panelRef} role="dialog" aria-label={t('chart.timezone.title')} tabIndex={-1} data-hotkey-capture="" data-testid="chart-timezone-menu" data-nx-touch-menu onKeyDown={onKeyDown} style={style} className="fixed z-[10500] rounded nx-glass-panel flex flex-col outline-none">
      {nowText !== undefined && (<div className="px-3 pt-2 text-xs whitespace-nowrap truncate" style={{ color: cssVars.textSec }} data-testid="chart-timezone-now">
          {nowText}
        </div>)}
      <div className="p-2">
        <input ref={inputRef} type="text" role="combobox" aria-expanded="true" aria-controls={listId} aria-autocomplete="list" aria-activedescendant={visible.length > 0 ? optionId(at) : undefined} aria-label={t('chart.timezone.searchLabel')} placeholder={t('chart.timezone.searchPlaceholder')} autoComplete="off" spellCheck={false} value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} className="w-full px-2 py-1.5 text-sm rounded" style={{
            background: 'var(--nx-bg-primary)',
            border: '1px solid var(--nx-border)',
            color: 'var(--nx-text-primary)',
            fontFamily: 'inherit',
            boxSizing: 'border-box',
        }}/>
      </div>
      <div id={listId} role="listbox" aria-label={t('chart.timezone.title')} onMouseDown={(e) => e.preventDefault()} className="flex-1 min-h-0 overflow-y-auto">
        {visible.length === 0 && (<div className="px-3 py-2 text-sm" style={{ color: cssVars.textMuted }}>
            {t('chart.timezone.noResults')}
          </div>)}
        {groups.map((group) => (<div key={group.region ?? 'top'} role="group" aria-label={group.region ? t(`chart.timezone.regions.${group.region}`) : undefined} className="py-1">
            {group.region && (<div aria-hidden className="px-3 pt-1 pb-0.5 text-[10px] uppercase tracking-wide" style={{ color: cssVars.textMuted }}>
                {t(`chart.timezone.regions.${group.region}`)}
              </div>)}
            {group.items.map(({ row, index }) => {
                const selected = row.id === selectedId;
                return (<div key={row.id} id={optionId(index)} role="option" aria-selected={selected} data-zone={row.id} data-active={index === at ? '' : undefined} onClick={() => onPick(row.id)} onMouseMove={() => { if (index !== at)
                    setActive(index); }} className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer ${selected ? 'text-[var(--nx-accent-blue)] font-bold' : 'text-[var(--nx-text-primary)]'}`} style={{ background: index === at ? cssVars.surfaceHover : 'transparent' }}>
                  <span className="shrink-0 text-xs whitespace-nowrap" style={{ color: selected ? cssVars.blue : cssVars.textSec, width: OFFSET_COL_W }}>
                    {row.offsetLabel}
                  </span>
                  <span className="flex-1 truncate">{rowName(row, t)}</span>
                </div>);
            })}
          </div>))}
      </div>
      <div className="px-3 py-1.5 text-[10px]" style={{ color: cssVars.textMuted, borderTop: '1px solid var(--nx-border-muted)' }}>
        {t('chart.timezone.hint')}
      </div>
    </div>);
}
