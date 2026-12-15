'use client';
import { useState, useRef, useEffect, useMemo, useCallback, memo } from 'react';
import { useTouchMenuDismiss } from '@/hooks/useTouchMenuDismiss';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { SignedIn, SignedOut, UserButton } from '@clerk/nextjs';
import { CandlestickChart, BarChart2, LineChart, AreaChart, BarChart4, Waves, BrickWall, Square, Bot, Settings, LayoutGrid, TrendingUp, Activity, Bell, Download, Camera, MoreHorizontal, Plus, Grid3x3, Lock, Layers, Maximize2, Minimize2, Undo2, Redo2, FlaskConical, History, type LucideIcon, } from 'lucide-react';
const portalToBody = (node: ReactNode): ReactNode => createPortal(node, document.body) as unknown as ReactNode;
import { useTranslations } from 'next-intl';
import { useChartStore, type ChartType } from '@/stores/chartStore';
import { assetClassFor, isCoinGeckoPairSymbol, TF_MS } from '@tp/types';
import { isFootprintTfFactor } from '@/lib/footprint/mergeCandles';
import { autoQuotePrecisionFor, displayFor, shortDisplayFor } from '@/lib/symbolFormat';
import { CG_GROUP_TITLE, cgPinnedIds } from '@/lib/cgWatchlist';
import { CoinIcon } from '@/components/CoinIcon';
import { takeChartShot } from '@/stores/chartCameraStore';
import { ChartCameraHost } from '@/components/captures/ChartCameraHost';
import { useAvailableSymbols } from '@/hooks/useAvailableSymbols';
import { useTier } from '@/hooks/useTier';
import { LayoutsMenu, openLayoutsMenu } from '@/components/dashboard/LayoutsMenu';
import { ReplayControlBar } from '@/components/dashboard/ReplayControlBar';
import { ViewSwitcher } from '@/components/ViewSwitcher';
import { useDrawingStore } from '@/stores/drawingStore';
import { useN3Live } from '@/stores/n3CapabilitiesStore';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useMobileV2Store, selectMobileV2On } from '@/stores/mobileV2Store';
import { useFrameSlots } from '@/stores/frameStore';
import { useOrderPanelV2On } from '@/hooks/useQuickOrdersFlags';
import { useMarketsV2Store, selectMarketsV2On } from '@/stores/marketsV2Store';
import { useHotkeyLabels } from '@/hooks/useHotkeyLabels';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LanguageToggle } from '@/components/LanguageToggle';
import { FrameBrandMenu } from './FrameBrandMenu';
import { MarketStats, useHasMarketStats24h } from './MarketStats';
import { ChartErrorBoundary } from './ChartErrorBoundary';
import { useFrameStore } from '@/stores/frameStore';
import { MultiChartMenu } from './MultiChartMenu';
import { useGridStore } from '@/stores/gridStore';
import { panePriceScaleOf, paneMenuSymbols } from '@/lib/multichart/gridLayout';
import { useActivePane, useActivePaneChart } from '@/hooks/useActivePane';
import { TimeframeBar } from '@/components/timeframes/TimeframeBar';
import { CompareButton, COMPARE_OPEN_EVENT } from '@/components/compare/CompareButton';
import { OrderFlow2Slot } from '@/components/orderflow2/OrderFlow2Slot';
import { PhoneTimeframePicker, PhoneOrderFlowButton } from './PhoneBarControls';
import { useToolbarFit } from '@/hooks/useToolbarFit';
import { TB_FLUID_ATTR, TB_RIGHT_ATTR, TB_SENTINEL_ATTR, TOOLBAR_LABEL_TIER_OF as TIER } from '@/lib/frame/toolbarFit';
import { openRailPanel, toggleRailPanel } from '@/lib/frame/railPanels';
import { openSymbolLabel } from '@/open/labels';
import { MOBILE_VISIBLE_COUNT } from '@/lib/timeframeFavorites';
import { TB_BAR_GAP, TB_FLUID, TB_LABEL, TB_MORE, TB_PAD, TB_RIGHT_GROUP, TB_SEP, TB_TF_FIT, TB_VIEW_PAD } from './toolbarFitClasses';
import { frame0212Enabled } from '@/lib/frame/frame0212';
import { useLowScreen } from '@/lib/frame/lowScreen';
import { mobileSpace0303BuildEnabled } from '@/lib/mobileApp/flags';
import { enterReplayAtLastCandle } from '@/lib/replay/enterReplay';
import { useReplayStore } from '@/stores/replayStore';
const FOOTPRINT_STYLE_FLAG = process.env.NEXT_PUBLIC_FOOTPRINT_STYLE_ENABLED === 'true';
const CHART_TYPES: {
    type: ChartType;
    labelKey: string;
    Icon: LucideIcon;
    pro?: boolean;
    flag?: boolean;
}[] = [
    { type: 'candlestick', labelKey: 'candlestick', Icon: CandlestickChart },
    { type: 'heikin_ashi', labelKey: 'heikinAshi', Icon: BarChart2 },
    { type: 'hollow', labelKey: 'hollow', Icon: Square },
    { type: 'bars', labelKey: 'bars', Icon: BarChart4 },
    { type: 'line', labelKey: 'line', Icon: LineChart },
    { type: 'area', labelKey: 'area', Icon: AreaChart },
    { type: 'baseline', labelKey: 'baseline', Icon: Waves },
    { type: 'renko', labelKey: 'renko', Icon: BrickWall },
    { type: 'footprint', labelKey: 'footprint', Icon: Grid3x3, pro: true, flag: true },
];
export interface ChartToolbarProps {
    onMobileWatchlistToggle?: () => void;
    extraControls?: ReactNode;
    menuExtra?: (close: () => void) => ReactNode;
}
const TOOLBAR_KEY_IDS = ['panel.indicators', 'panel.strategy'] as const;
export function ChartToolbar({ onMobileWatchlistToggle, extraControls, menuExtra }: ChartToolbarProps = {}) {
    const phoneTfCap = extraControls ? MOBILE_VISIBLE_COUNT - 2 : undefined;
    const { symbol, setSymbol: setChartSymbol, timeframe, chartType, setChartType: setMainChartType, indicatorPanelOpen, setIndicatorPanelOpen, strategyPanelOpen, setStrategyPanelOpen, setStrategyPanelTab, orderBookOpen, alertsPanelOpen, aiEnabled, aiAnalysis, liveCandle, candles, logScale, setLogScale, percentScale, setPercentScale, chartSettingsOpen, setChartSettingsOpen, } = useChartStore();
    const toolbarKeys = useHotkeyLabels(TOOLBAR_KEY_IDS);
    const undoLastDrawing = useDrawingStore((s) => s.undoLastDrawing);
    const redoLastDrawing = useDrawingStore((s) => s.redoLastDrawing);
    const n3Live = useN3Live();
    const isDesktop = useIsDesktop();
    const m2On = useMobileV2Store(selectMobileV2On);
    const m2Hit = m2On ? ' nx-m2-hit' : '';
    const phoneSpace = m2On && mobileSpace0303BuildEnabled();
    const orderV2 = useOrderPanelV2On();
    const togglesHome = orderV2 && !m2On;
    const togglesRef = useCallback((el: HTMLSpanElement | null) => { useFrameSlots.getState().setSlot('toggles', el); }, []);
    const replayActive = useReplayStore((s) => s.active);
    const marketsV2 = useMarketsV2Store(selectMarketsV2On);
    const has24h = useHasMarketStats24h(symbol);
    const sideOpen = useFrameStore((s) => s.sideOpen);
    const deskBarRef = useRef<HTMLDivElement | null>(null);
    const frame0212 = frame0212Enabled();
    useToolbarFit(deskBarRef, isDesktop);
    const [deskMoreOpen, setDeskMoreOpen] = useState(false);
    const deskMoreRef = useRef<HTMLDivElement | null>(null);
    const deskMoreBtnRef = useRef<HTMLButtonElement | null>(null);
    useEffect(() => {
        if (!deskMoreOpen)
            return;
        const onDown = (e: PointerEvent) => {
            const el = e.target as Element | null;
            if (!el || deskMoreRef.current?.contains(el) || deskMoreBtnRef.current?.contains(el))
                return;
            if (el.closest?.('[role="menu"],[role="dialog"],[data-nx-touch-menu]'))
                return;
            setDeskMoreOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setDeskMoreOpen(false); };
        document.addEventListener('pointerdown', onDown, true);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onDown, true);
            document.removeEventListener('keydown', onKey);
        };
    }, [deskMoreOpen]);
    const [symbolOpen, setSymbolOpen] = useState(false);
    const [chartTypeOpen, setChartTypeOpen] = useState(false);
    const [moreOpen, setMoreOpen] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    useEffect(() => {
        const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', onFsChange);
        return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);
    const toggleFullscreen = () => {
        if (document.fullscreenElement) {
            void document.exitFullscreen?.();
            return;
        }
        void document.documentElement.requestFullscreen?.();
    };
    const { symbols: SYMBOLS } = useAvailableSymbols({ cgPairs: true });
    const { hasMinTier, openUpgrade } = useTier();
    const paneChart = useActivePaneChart();
    const topSymbol = paneChart ? paneChart.symbol.toUpperCase() : symbol;
    const topSymbolText = openSymbolLabel(topSymbol) ?? displayFor(topSymbol);
    const topChartType = paneChart ? paneChart.chartType : chartType;
    const paneSymbolList = useMemo(() => paneMenuSymbols(SYMBOLS), [SYMBOLS]);
    const menuSymbols = paneChart ? paneSymbolList : SYMBOLS;
    const isTopSymbol = (s: string) => (paneChart ? s.toUpperCase() === topSymbol : s === symbol);
    const setMainSymbol = (s: string) => { if (!(isCoinGeckoPairSymbol(s) && s === symbol))
        setChartSymbol(s); };
    const setSymbol = (s: string) => {
        if (paneChart)
            useGridStore.getState().setPaneSymbol(paneChart.index, s.toLowerCase());
        else
            setMainSymbol(s);
    };
    const setChartType = (type: ChartType) => {
        if (paneChart)
            useGridStore.getState().setPaneChartType(paneChart.index, type);
        else
            setMainChartType(type);
    };
    const chartTypesForFlag = FOOTPRINT_STYLE_FLAG
        ? CHART_TYPES
        : CHART_TYPES.filter(ct => !ct.flag);
    const visibleChartTypes = paneChart ? chartTypesForFlag.filter(ct => ct.type !== 'footprint') : chartTypesForFlag;
    const footprintTfSupported = isFootprintTfFactor(Math.round(((TF_MS as Record<string, number>)[timeframe] ?? 0) / 60000));
    const t = useTranslations('common');
    const symbolBtnRef = useRef<HTMLButtonElement | null>(null);
    const typeBtnRef = useRef<HTMLButtonElement | null>(null);
    const [symbolAnchor, setSymbolAnchor] = useState<{
        top: number;
        left: number;
    } | null>(null);
    const [typeAnchor, setTypeAnchor] = useState<{
        top: number;
        left: number;
    } | null>(null);
    useEffect(() => {
        if (!symbolOpen) {
            setSymbolAnchor(null);
            return;
        }
        const r = symbolBtnRef.current?.getBoundingClientRect();
        if (r)
            setSymbolAnchor({ top: r.bottom + 4, left: Math.max(8, r.left) });
    }, [symbolOpen]);
    useEffect(() => {
        if (!chartTypeOpen) {
            setTypeAnchor(null);
            return;
        }
        const r = typeBtnRef.current?.getBoundingClientRect();
        if (r)
            setTypeAnchor({ top: r.bottom + 4, left: Math.max(8, r.left) });
    }, [chartTypeOpen]);
    const moreBtnRef = useRef<HTMLButtonElement | null>(null);
    const [moreAnchor, setMoreAnchor] = useState<{
        top: number;
        right: number;
    } | null>(null);
    useEffect(() => {
        if (!moreOpen) {
            setMoreAnchor(null);
            return;
        }
        const r = moreBtnRef.current?.getBoundingClientRect();
        if (r)
            setMoreAnchor({ top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) });
    }, [moreOpen]);
    useEffect(() => {
        if (!symbolOpen && !chartTypeOpen)
            return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setSymbolOpen(false);
                setChartTypeOpen(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [symbolOpen, chartTypeOpen]);
    useEffect(() => {
        if (!moreOpen)
            return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape')
                return;
            setMoreOpen(false);
            moreBtnRef.current?.focus();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [moreOpen]);
    useTouchMenuDismiss({ active: moreOpen, triggerRef: moreBtnRef, onDismiss: () => setMoreOpen(false) });
    useTouchMenuDismiss({ active: symbolOpen, triggerRef: symbolBtnRef, onDismiss: () => setSymbolOpen(false) });
    useTouchMenuDismiss({ active: chartTypeOpen, triggerRef: typeBtnRef, onDismiss: () => setChartTypeOpen(false) });
    const chartTypeLabel = (key: string) => t(`chart.types.${key}` as Parameters<typeof t>[0]);
    const activeChartType = CHART_TYPES.find(ct => ct.type === topChartType);
    const symbolGroups = useMemo(() => {
        const buckets: Record<'crypto' | 'forex' | 'metals' | 'commodities' | 'indices' | 'stocks', string[]> = { crypto: [], forex: [], metals: [], commodities: [], indices: [], stocks: [] };
        const pinned = cgPinnedIds(menuSymbols);
        for (const s of menuSymbols) {
            if (pinned.includes(s))
                continue;
            const cls = assetClassFor(s);
            buckets[cls === 'forex' ? 'forex' : cls === 'metal' ? 'metals' : cls === 'commodity' ? 'commodities' : cls === 'index' ? 'indices' : cls === 'stock' ? 'stocks' : 'crypto'].push(s);
        }
        const groups: {
            key: 'cg' | keyof typeof buckets;
            items: string[];
        }[] = (['crypto', 'forex', 'metals', 'commodities', 'indices', 'stocks'] as const)
            .filter(k => buckets[k].length > 0)
            .map(k => ({ key: k, items: buckets[k] }));
        return pinned.length > 0 ? [{ key: 'cg' as const, items: pinned }, ...groups] : groups;
    }, [menuSymbols]);
    const symbolRow = (s: string) => (<button key={s} role="menuitemradio" aria-checked={isTopSymbol(s)} onClick={() => { setSymbol(s); setSymbolOpen(false); }} className={`w-full text-left px-3 py-2 text-sm hover:bg-[var(--nx-glass-bg-strong)] transition-colors ${isTopSymbol(s) ? 'text-[var(--nx-accent-blue)] font-bold' : 'text-[var(--nx-text-primary)]'}`}>
      {displayFor(s)}
    </button>);
    const exportCSV = () => {
        if (candles.length === 0)
            return;
        const header = 'time,open,high,low,close,volume';
        const rows = candles.map(c => `${new Date(c.time).toISOString()},${c.open},${c.high},${c.low},${c.close},${c.volume}`);
        const csv = [header, ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${symbol}_${timeframe}_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };
    const aiLabel = t(aiEnabled ? 'chart.toolbar.ai.on' : 'chart.toolbar.ai.off');
    const scaleShort = t(logScale ? 'chart.toolbar.scale.log' : 'chart.toolbar.scale.lin');
    const scaleModeShort = percentScale ? t('chart.toolbar.scale.percent') : scaleShort;
    const cycleScaleMode = () => {
        if (percentScale)
            setPercentScale(false);
        else if (logScale)
            setPercentScale(true);
        else
            setLogScale(true);
    };
    const compositesBtnRef = useRef<HTMLButtonElement | null>(null);
    const openComposites = () => {
        const r = compositesBtnRef.current?.getBoundingClientRect();
        openLayoutsMenu({ segment: 'composites', anchor: r ? { top: r.bottom + 6, left: r.left } : undefined });
    };
    const lowBar = useLowScreen();
    const alertTool = (<button onClick={() => openRailPanel('alerts')} title={t('frame.top.alert.title')} aria-label={t('frame.top.alert.title')} data-ui="top.alert" className={`flex items-center gap-1.5 ${TB_PAD[TIER.alert]} py-1.5 rounded text-xs font-semibold transition-all ${alertsPanelOpen
            ? 'bg-[#BC8CFF]/20 text-[var(--nx-accent-purple)] border border-[#BC8CFF]/40'
            : 'bg-[var(--nx-glass-bg)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]'}`}>
      <Bell size={13}/>
      <span data-tb-label={TIER.alert} className={TB_LABEL[TIER.alert]}>{t('frame.top.alert.label')}</span>
    </button>);
    const strategyTools = (<div data-ui="top.strategy" className="flex items-center gap-x-1 flex-shrink-0">
      <button onClick={() => setStrategyPanelOpen(!strategyPanelOpen)} title={toolbarKeys['panel.strategy']
            ? t('frame.rail.withKey', { label: t('chart.toolbar.strategy.title'), key: toolbarKeys['panel.strategy'] })
            : t('chart.toolbar.strategy.title')} className={`flex items-center gap-1.5 ${TB_PAD[TIER.strategy]} py-1.5 rounded text-xs font-semibold transition-all ${strategyPanelOpen
            ? 'bg-[#3FB950]/20 text-[var(--nx-accent-green)] border border-[#3FB950]/40'
            : 'bg-[var(--nx-glass-bg)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]'}`}>
        <LayoutGrid size={13}/>
        <span data-tb-label={TIER.strategy} className={TB_LABEL[TIER.strategy]}>{t('chart.toolbar.strategy.label')}</span>
      </button>
      <button onClick={() => { setStrategyPanelTab('backtest'); setStrategyPanelOpen(true); }} title={t('chart.toolbar.backtest.title')} aria-label={t('chart.toolbar.backtest.aria')} className={`flex items-center gap-1.5 ${TB_PAD[TIER.backtest]} py-1.5 rounded text-xs font-semibold transition-all text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5`}>
        <FlaskConical size={13}/>
        <span data-tb-label={TIER.backtest} className={TB_LABEL[TIER.backtest]}>{t('chart.toolbar.backtest.label')}</span>
      </button>
    </div>);
    const undoTools = (<div data-ui="top.undoRedo" className="flex items-center gap-0.5 flex-shrink-0">
      <button onClick={undoLastDrawing} title={t('chart.drawing.bar.undo')} aria-label={t('chart.drawing.bar.undo')} className="p-1.5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 transition-colors">
        <Undo2 size={14}/>
      </button>
      <button onClick={redoLastDrawing} title={t('chart.drawing.bar.redo')} aria-label={t('chart.drawing.bar.redo')} className="p-1.5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 transition-colors">
        <Redo2 size={14}/>
      </button>
    </div>);
    return (<>

      
      <div data-tour="top" className="md:hidden flex items-center gap-1.5 px-2 py-1.5 nx-glass-panel" style={{ borderRadius: 0, borderTopWidth: 0, borderInlineWidth: 0, boxShadow: 'none' }}>
        {onMobileWatchlistToggle && !phoneSpace && (<button data-nx-watchlist-toggle onClick={onMobileWatchlistToggle} title={t('chart.toolbar.watchlistToggle')} aria-label={t('chart.toolbar.watchlistToggle')} className={`p-2.5 text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 rounded transition-colors${m2Hit}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>)}
        <CoinIcon symbol={symbol || 'BTCUSDT'} size={15}/>
        <span className={`shrink-0 text-xs font-bold text-[var(--nx-text-primary)] truncate max-w-[64px]${phoneSpace ? ' ml-1' : ''}`}>{symbol ? shortDisplayFor(symbol) : 'BTC'}</span>
        {phoneSpace ? (<>
            
            <TimeframeBar variant="mobile" mobileCap={phoneTfCap}/>
            <div className="flex-1 min-w-[4px]"/>
            <button data-ui="top.phone.indicators" onClick={() => setIndicatorPanelOpen(!indicatorPanelOpen)} title={t('chart.menu.indicators')} aria-label={t('chart.menu.indicators')} aria-pressed={indicatorPanelOpen} className={`p-2.5 rounded transition-colors ${indicatorPanelOpen ? 'text-[var(--nx-accent-blue)] bg-white/5' : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}${m2Hit}`}>
              <Activity size={16}/>
            </button>
            <button data-ui="top.phone.manualBacktest" onClick={() => (replayActive ? useReplayStore.getState().exit() : enterReplayAtLastCandle())} title={replayActive ? t('replay.exit') : t('replay.title')} aria-label={replayActive ? t('replay.exit') : t('replay.title')} aria-pressed={replayActive} className={`p-2.5 rounded transition-colors ${replayActive ? 'text-[var(--nx-accent-blue)] bg-white/5' : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}${m2Hit}`}>
              <History size={16}/>
            </button>
          </>) : null}
        {!phoneSpace && <span className={`min-w-0 truncate text-xs font-mono ${liveCandle && liveCandle.close >= liveCandle.open ? 'text-[var(--nx-accent-green)]' : 'text-[var(--nx-accent-red)]'}`}>
          {liveCandle
                ? (() => {
                    const fxDigits = symbol ? autoQuotePrecisionFor(symbol) : null;
                    return fxDigits != null
                        ? liveCandle.close.toLocaleString(undefined, { minimumFractionDigits: fxDigits, maximumFractionDigits: fxDigits })
                        : liveCandle.close.toLocaleString(undefined, { maximumFractionDigits: 2 });
                })()
                : '–'}
        </span>}
        {!phoneSpace && <div className="flex-1 min-w-[4px]"/>}
        
        {!phoneSpace && <PhoneTimeframePicker />}
        {!phoneSpace && <PhoneOrderFlowButton />}
        
        {togglesHome && <span ref={togglesRef} data-nx-toggles-slot="" className="flex-shrink-0 flex items-center empty:hidden"/>}
        {extraControls && <div data-ui="top.phone.extra" className="flex-shrink-0 flex items-center">{extraControls}</div>}
        <div className="relative shrink-0">
          <button ref={moreBtnRef} onClick={() => setMoreOpen(!moreOpen)} title={t('chart.toolbar.moreOptions')} aria-label={t('chart.toolbar.moreOptions')} aria-expanded={moreOpen} aria-haspopup="menu" className={`p-2.5 text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 rounded transition-colors${m2Hit}`}>
            <MoreHorizontal size={16}/>
          </button>
          
          {moreOpen && moreAnchor && portalToBody(<>
              <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => setMoreOpen(false)} aria-hidden/>
              <div data-nx-touch-menu role="menu" aria-label={t('chart.toolbar.chartControls')} style={{ top: moreAnchor.top, right: moreAnchor.right }} className="fixed z-[10500] w-52 max-h-[70vh] overflow-y-auto rounded-lg py-1 flex flex-col origin-top-right nx-glass-panel">
                {([
                { ui: 'menu.indicators', Icon: Activity, label: t('chart.menu.indicators'), on: () => setIndicatorPanelOpen(true) },
                { ui: 'menu.compare', Icon: Plus, label: t('chart.compare.button'), on: () => window.dispatchEvent(new Event(COMPARE_OPEN_EVENT)) },
                { ui: 'menu.scale', Icon: LineChart, label: `${t('chart.menu.scale')} ${scaleModeShort}`, on: cycleScaleMode },
                { ui: 'menu.settings', Icon: Settings, label: t('chart.menu.settings'), on: () => setChartSettingsOpen(true) },
                { ui: 'menu.exportCsv', Icon: Download, label: t('chart.menu.exportCsv'), on: () => exportCSV() },
                { ui: 'menu.screenshot', Icon: Camera, label: t('chart.menu.screenshot'), on: () => takeChartShot(symbol, timeframe) },
            ] as const).map(({ ui, Icon, label, on }) => (<button key={label} data-ui={ui} role="menuitem" onClick={() => { on(); setMoreOpen(false); }} className="flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] text-xs text-left text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 transition-colors">
                    <Icon size={15} className="shrink-0"/>
                    <span className="truncate">{label}</span>
                  </button>))}
                
                <OrderFlow2Slot where="menu" onDone={() => setMoreOpen(false)}/>
                {menuExtra?.(() => setMoreOpen(false))}
              </div>
            </>)}
        </div>
      </div>
      
      {!isDesktop && <div className="hidden"><CompareButton /></div>}
      
      <ChartCameraHost />
    
    {isDesktop && (<div ref={deskBarRef} role="group" aria-label={t('frame.top.label')} data-tour="top" className={`hidden md:flex flex-wrap items-center ${TB_BAR_GAP} gap-y-1 px-2 py-1.5 select-none nx-glass-panel rounded-xl relative${deskMoreOpen ? ' z-[60]' : ''}`}>
      
      <div {...{ [TB_SENTINEL_ATTR]: '' }} aria-hidden className="absolute inset-x-0 top-0 h-0 pointer-events-none"/>

      
      <ToolbarViews />

      <div className={TB_SEP}/>

      
      
      <div className="relative" data-ui="top.symbol">
        
        {marketsV2 ? (<button ref={symbolBtnRef} onClick={() => useChartStore.getState().setSymbolSearch(true)} title={t('chart.toolbar.symbol.title')} aria-label={t('chart.toolbar.symbol.aria', { symbol: topSymbolText })} aria-haspopup="dialog" className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)] text-sm font-bold text-[var(--nx-text-primary)] transition-colors">
            <CoinIcon symbol={topSymbol} size={17}/>
            {topSymbolText}
          </button>) : (<button ref={symbolBtnRef} onClick={() => setSymbolOpen(!symbolOpen)} title={t('chart.toolbar.symbol.title')} aria-label={t('chart.toolbar.symbol.aria', { symbol: topSymbolText })} aria-expanded={symbolOpen} aria-haspopup="menu" className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)] text-sm font-bold text-[var(--nx-text-primary)] transition-colors">
          <CoinIcon symbol={topSymbol} size={17}/>
          {topSymbolText}
        </button>)}
        {symbolOpen && symbolAnchor && portalToBody(<>
            <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => setSymbolOpen(false)} aria-hidden/>
            <div data-nx-touch-menu role="menu" aria-label={t('chart.toolbar.symbol.menu')} style={{ top: symbolAnchor.top, left: symbolAnchor.left }} className="fixed z-[10500] rounded min-w-[140px] max-h-[70vh] overflow-y-auto origin-top nx-glass-panel">
              
              {symbolGroups.length <= 1
                    ? menuSymbols.map(symbolRow)
                    : symbolGroups.map(g => (<div key={g.key} role="group" aria-label={g.key === 'cg' ? CG_GROUP_TITLE : t(`chart.symbolGroups.${g.key}` as Parameters<typeof t>[0])}>
                      <div className="px-3 pt-2 pb-1 text-[9px] font-bold uppercase tracking-wide text-[var(--nx-text-muted)]">
                        {g.key === 'cg' ? CG_GROUP_TITLE : t(`chart.symbolGroups.${g.key}` as Parameters<typeof t>[0])}
                      </div>
                      {g.items.map(symbolRow)}
                    </div>))}
            </div>
          </>)}
      </div>

      
      <div data-ui="top.compare" className="flex-shrink-0">
        <CompareButton fit={{ tier: TIER.compare, label: TB_LABEL[TIER.compare], pad: TB_PAD[TIER.compare] }}/>
      </div>

      <div className={TB_SEP}/>

      
      <div data-ui="top.timeframes" className="min-w-0">
        <TimeframeBar fit={TB_TF_FIT}/>
      </div>

      <div className={TB_SEP}/>

      
      
      <div className="relative" data-ui="top.chartType">
        <button ref={typeBtnRef} onClick={() => setChartTypeOpen(!chartTypeOpen)} title={t('chart.toolbar.chartType.title')} aria-label={t('chart.toolbar.chartType.aria', { type: activeChartType ? chartTypeLabel(activeChartType.labelKey) : topChartType })} aria-expanded={chartTypeOpen} aria-haspopup="menu" className="flex items-center gap-1 px-2 py-1.5 rounded bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)] text-xs text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] transition-colors">
          {activeChartType ? <activeChartType.Icon size={13}/> : <CandlestickChart size={13}/>}
          <span data-tb-label={TIER.chartType} className={TB_LABEL[TIER.chartType]}>{activeChartType ? chartTypeLabel(activeChartType.labelKey) : topChartType}</span>
        </button>
        {chartTypeOpen && typeAnchor && portalToBody(<>
            <div className="fixed inset-0 z-[10490] nx-touch-veil" onClick={() => setChartTypeOpen(false)} aria-hidden/>
            <div data-nx-touch-menu role="menu" aria-label={t('chart.toolbar.chartType.menu')} style={{ top: typeAnchor.top, left: typeAnchor.left }} className="fixed z-[10500] rounded min-w-[150px] max-h-[70vh] overflow-y-auto origin-top nx-glass-panel">
              {visibleChartTypes.map(({ type, labelKey, Icon, pro }) => {
                    const locked = !!pro && !hasMinTier('pro');
                    const tfBlocked = type === 'footprint' && !footprintTfSupported;
                    const disabled = tfBlocked;
                    return (<button key={type} role="menuitemradio" aria-checked={type === topChartType} disabled={disabled} aria-disabled={disabled} title={tfBlocked ? t('chart.footprintTfUnsupported') : undefined} onClick={() => {
                            if (disabled)
                                return;
                            if (locked) {
                                openUpgrade('default');
                                setChartTypeOpen(false);
                                return;
                            }
                            setChartType(type);
                            setChartTypeOpen(false);
                        }} className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm transition-colors ${disabled ? 'opacity-40 cursor-not-allowed' : 'hover:bg-[var(--nx-glass-bg-strong)]'} ${type === topChartType ? 'text-[var(--nx-accent-blue)] font-bold' : 'text-[var(--nx-text-primary)]'} ${locked && !disabled ? 'opacity-70' : ''}`}>
                    <span className="flex items-center gap-2"><Icon size={13}/> {chartTypeLabel(labelKey)}</span>
                    {tfBlocked
                            ? <Lock size={11} className="text-[var(--nx-text-muted)]" aria-hidden/>
                            : locked && <Lock size={11} className="text-[var(--nx-pro-gold,var(--nx-accent-orange))]" aria-hidden/>}
                  </button>);
                })}
            </div>
          </>)}
      </div>

      
      <OrderFlow2Slot where="toolbar"/>
      {extraControls && <div data-ui="top.extra" className="flex-shrink-0 flex items-center">{extraControls}</div>}

      
      <button onClick={() => setIndicatorPanelOpen(!indicatorPanelOpen)} title={toolbarKeys['panel.indicators']
                ? t('frame.rail.withKey', { label: t('chart.toolbar.indicators.title'), key: toolbarKeys['panel.indicators'] })
                : t('chart.toolbar.indicators.title')} data-ui="top.indicators" className={`flex items-center gap-1.5 ${TB_PAD[TIER.indicators]} py-1.5 rounded text-xs font-semibold transition-all ${indicatorPanelOpen
                ? 'bg-[#8B79D4]/20 text-[var(--nx-accent-blue)] border border-[#8B79D4]/40'
                : 'bg-[var(--nx-glass-bg)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]'}`}>
        <TrendingUp size={13}/>
        <span data-tb-label={TIER.indicators} className={TB_LABEL[TIER.indicators]}>{t('chart.toolbar.indicators.label')}</span>
      </button>

      
      {n3Live && (<button ref={compositesBtnRef} onClick={openComposites} title={t('frame.top.composites.title')} aria-label={t('frame.top.composites.title')} data-ui="top.composites" className={`flex items-center gap-1.5 ${TB_PAD[TIER.composites]} py-1.5 rounded text-xs font-semibold transition-all bg-[var(--nx-glass-bg)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]`}>
          <Layers size={13}/>
          <span data-tb-label={TIER.composites} className={TB_LABEL[TIER.composites]}>{t('frame.top.composites.label')}</span>
        </button>)}

      
      {!lowBar && alertTool}

      
      <div data-ui="top.replay" className="flex-shrink-0">
        <ReplayControlBar inline/>
      </div>

      
      {!lowBar && strategyTools}
      {!lowBar && undoTools}

      
      
      {sideOpen || paneChart || !has24h ? (<div className="flex-1"/>) : (<div data-ui="top.stats24h" {...{ [TB_FLUID_ATTR]: '' }} className={`flex-1 ${TB_FLUID} overflow-hidden flex justify-center`}>
          <ChartErrorBoundary><MarketStats variant="top"/></ChartErrorBoundary>
        </div>)}

      
      <div {...{ [TB_RIGHT_ATTR]: '' }} className={TB_RIGHT_GROUP}>
        
        <ToolbarMoreSet on={frame0212} open={deskMoreOpen} setRef={deskMoreRef}>

        
        {lowBar && alertTool}
        {lowBar && strategyTools}
        {lowBar && undoTools}

        
        <button onClick={() => toggleRailPanel('ai')} title={aiLabel} data-ui="top.ai" className={`flex items-center gap-1.5 ${TB_PAD[TIER.ai]} py-1.5 rounded text-xs font-semibold transition-all ${aiEnabled
                ? 'bg-[#BC8CFF]/20 text-[var(--nx-accent-purple)] border border-[#BC8CFF]/40'
                : 'bg-[var(--nx-glass-bg)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]'}`}>
          <Bot size={13}/>
          <span data-tb-label={TIER.ai} className={TB_LABEL[TIER.ai]}>{aiLabel}</span>
          {aiEnabled && aiAnalysis && (<span className={`ml-1 font-bold ${aiAnalysis.recommendation.includes('long') ? 'text-[var(--nx-accent-green)]' :
                    aiAnalysis.recommendation.includes('short') ? 'text-[var(--nx-accent-red)]' :
                        'text-[var(--nx-accent-yellow)]'}`}>
              {Math.round(aiAnalysis.confluence_score)}
            </span>)}
        </button>

        
        <div className="flex">
          <MultiChartMenu />
        </div>

        
        <div data-ui="top.layouts" className="flex flex-shrink-0">
          <LayoutsMenu inline/>
        </div>

        
        <button onClick={() => setChartSettingsOpen(!chartSettingsOpen)} title={t('chart.toolbar.settings.title')} aria-label={t('chart.toolbar.settings.aria')} data-ui="top.settings" className={`p-1.5 rounded transition-all ${chartSettingsOpen
                ? 'text-[var(--nx-accent-orange)] bg-[#E3B341]/10'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}`}>
          <Settings size={14}/>
        </button>

        
        <div role="group" aria-label={t('frame.top.capture.title')} className="flex items-center gap-x-1" data-ui="top.capture">
          <button onClick={() => takeChartShot(symbol, timeframe)} title={t('chart.toolbar.screenshot')} aria-label={t('chart.toolbar.screenshot')} className="p-1.5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 transition-colors">
            <Camera size={14}/>
          </button>
          <button onClick={exportCSV} disabled={candles.length === 0} title={t('chart.toolbar.exportCsv.title', { symbol, timeframe })} aria-label={t('chart.toolbar.exportCsv.aria')} className="p-1.5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 transition-colors disabled:opacity-50">
            <Download size={14}/>
          </button>
        </div>

        
        <button onClick={toggleFullscreen} title={t(isFullscreen ? 'chart.toolbar.fullscreen.exitTitle' : 'chart.toolbar.fullscreen.enterTitle')} aria-label={t(isFullscreen ? 'chart.toolbar.fullscreen.exitAria' : 'chart.toolbar.fullscreen.enterAria')} data-ui="top.fullscreen" className="p-1.5 rounded text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5 transition-colors">
          {isFullscreen ? <Minimize2 size={14}/> : <Maximize2 size={14}/>}
        </button>

        
        
        <div data-ui="top.prefs" className="contents"><ToolbarPrefs /></div>
        </ToolbarMoreSet>

        
        {frame0212 && (<button ref={deskMoreBtnRef} type="button" onClick={() => setDeskMoreOpen((o) => !o)} title={t('frame.top.moreTools')} aria-label={t('frame.top.moreTools')} aria-expanded={deskMoreOpen} aria-haspopup="true" data-ui="top.more" className={`${TB_MORE.btn} items-center p-1.5 rounded transition-colors ${deskMoreOpen
                    ? 'text-[var(--nx-text-primary)] bg-[var(--nx-glass-bg-strong)]'
                    : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}`}>
            <MoreHorizontal size={14}/>
          </button>)}

        
        <ToolbarAccount />
      </div>
    </div>)}
    </>);
}
function ToolbarMoreSet({ on, open, setRef, children }: {
    on: boolean;
    open: boolean;
    setRef: React.MutableRefObject<HTMLDivElement | null>;
    children: React.ReactNode;
}) {
    if (!on)
        return <>{children}</>;
    return (<div ref={setRef} data-tb-overflow="" {...(open ? { 'data-open': '' } : {})} className={TB_MORE.set}>
      {children}
    </div>);
}
const ToolbarViews = memo(function ToolbarViews() {
    return (<div data-tour="views" className="flex items-center gap-x-1 flex-shrink-0">
      <FrameBrandMenu />
      <div data-ui="views.menu" className="flex-shrink-0">
        <ViewSwitcher current="chart" compact compactPad={TB_VIEW_PAD}/>
      </div>
    </div>);
});
const ToolbarPrefs = memo(function ToolbarPrefs() {
    return (<div className="flex items-center gap-x-1 flex-shrink-0">
      <div data-ui="views.theme" className="flex flex-shrink-0">
        <ThemeToggle floating={false} bar/>
      </div>
      <div data-ui="views.language" className="flex flex-shrink-0">
        <LanguageToggle floating={false} bar fitLabel={{ tier: TIER.language, className: TB_LABEL[TIER.language] }}/>
      </div>
    </div>);
});
const ToolbarAccount = memo(function ToolbarAccount() {
    const t = useTranslations('common');
    return (<div data-ui="top.account" className="flex items-center flex-shrink-0 pl-0.5">
      <SignedOut>
        <Link href="/sign-in" title={t('appShell.signInTitle')} className="hidden sm:flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-all bg-[var(--nx-glass-bg)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-glass-bg-strong)]">
          <span>○</span>
          <span data-tb-label={TIER.signIn} className={TB_LABEL[TIER.signIn]}>{t('appShell.signIn')}</span>
        </Link>
      </SignedOut>
      <SignedIn>
        <UserButton afterSignOutUrl="/" appearance={{
            elements: {
                avatarBox: 'h-7 w-7 ring-1 ring-white/10 hover:ring-[#8B79D4]/50',
            },
        }}>
          
          <UserButton.MenuItems>
            <UserButton.Link label={t('settings.title')} labelIcon={<Settings size={15}/>} href="/settings"/>
          </UserButton.MenuItems>
        </UserButton>
      </SignedIn>
    </div>);
});
export function ChartScaleButtons() {
    const t = useTranslations('common');
    const mainLog = useChartStore((s) => s.logScale);
    const setMainLog = useChartStore((s) => s.setLogScale);
    const mainPercent = useChartStore((s) => s.percentScale);
    const setMainPercent = useChartStore((s) => s.setPercentScale);
    const paneIndex = useActivePane();
    const paneMode = useGridStore((s) => (paneIndex === null ? null : panePriceScaleOf(s.panes[paneIndex])));
    const onPane = paneIndex !== null && paneMode !== null;
    const logScale = onPane ? paneMode === 'log' : mainLog;
    const percentScale = onPane ? paneMode === 'percent' : mainPercent;
    const setLogScale = (on: boolean) => {
        if (onPane)
            useGridStore.getState().setPanePriceScale(paneIndex!, on ? 'log' : 'linear');
        else
            setMainLog(on);
    };
    const setPercentScale = (on: boolean) => {
        if (onPane)
            useGridStore.getState().setPanePriceScale(paneIndex!, on ? 'percent' : 'linear');
        else
            setMainPercent(on);
    };
    const scaleShort = t(logScale ? 'chart.toolbar.scale.log' : 'chart.toolbar.scale.lin');
    return (<>
      
      <button onClick={() => setPercentScale(!percentScale)} title={t(percentScale ? 'chart.toolbar.scale.fromPercent' : 'chart.toolbar.scale.toPercent')} aria-label={t(percentScale ? 'chart.toolbar.scale.ariaPercent' : 'chart.toolbar.scale.ariaPercentOff')} aria-pressed={percentScale} data-nx-scale-percent className={`px-2 py-1 rounded text-[10px] font-bold font-mono transition-all ${percentScale
            ? 'bg-[#8B79D4]/20 text-[var(--nx-accent-blue)] border border-[#8B79D4]/40'
            : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}`}>
        {t('chart.toolbar.scale.percent')}
      </button>

      
      
      <button onClick={() => setLogScale(!logScale)} title={t(logScale ? 'chart.toolbar.scale.toLinear' : 'chart.toolbar.scale.toLog')} aria-label={t(logScale ? 'chart.toolbar.scale.ariaLog' : percentScale ? 'chart.toolbar.scale.toLog' : 'chart.toolbar.scale.ariaLinear')} aria-pressed={logScale} data-nx-scale-linlog className={`px-2 py-1 rounded text-[10px] font-bold font-mono transition-all ${logScale
            ? 'bg-[#8B79D4]/20 text-[var(--nx-accent-blue)] border border-[#8B79D4]/40'
            : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-white/5'}`}>
        {scaleShort}
      </button>
    </>);
}
