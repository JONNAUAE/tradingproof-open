import { useChartStore } from '@/stores/chartStore';
import { drawingTvRailOn, useDrawingStore, type AnyDrawingTool, type PasteTarget } from '@/stores/drawingStore';
import { useDrawingViewStore } from '@/stores/drawingViewStore';
import { useDrawingCursorStore } from '@/stores/drawingCursorStore';
import { useReplayStore } from '@/stores/replayStore';
import { tryInstantPlace, type InstantTool } from '@/lib/instantPlace';
import { toggleRailPanel } from '@/lib/frame/railPanels';
import { getPaneDrawingActions } from '@/lib/multichart/paneDrawingActions';
import { getAction } from './registry';
import { DIGIT_TO_TF, TF_CYCLE } from './defaults';
import { getActivePaneKeys } from '@/lib/multichart/activePaneKeys';
function activePaneKeysNow() {
    const keys = getActivePaneKeys();
    const ap = keys?.active() ?? null;
    return keys && ap ? { keys, ap } : null;
}
export function pasteTargetNow(): PasteTarget | undefined {
    if (!drawingTvRailOn())
        return undefined;
    const pk = activePaneKeysNow();
    if (pk)
        return { symbol: pk.ap.symbol, tf: pk.ap.tf };
    const s = useChartStore.getState();
    return typeof s.symbol === 'string' && s.symbol ? { symbol: s.symbol, tf: s.timeframe } : undefined;
}
export interface RunnerContext {
    t?: (key: string) => string;
    toast?: (msg: string) => void;
    availableSymbols?: ReadonlyArray<string>;
}
export type ActionRunner = (ctx: RunnerContext) => boolean;
const toast = (ctx: RunnerContext, key: string) => {
    if (!ctx.t)
        return;
    const msg = ctx.t(key);
    (ctx.toast ?? useChartStore.getState().showHotkeyToast)(msg);
};
const toggleTool = (tool: AnyDrawingTool) => {
    const ds = useDrawingStore.getState();
    ds.setActiveTool(ds.activeTool === tool ? 'none' : tool);
    return true;
};
const instantOrArm = (tool: InstantTool, toastKey: string): ActionRunner => (ctx) => {
    if (tryInstantPlace(tool))
        toast(ctx, toastKey);
    else
        toggleTool(tool);
    return true;
};
const togglePanel = (which: 'indicator' | 'strategy' | 'orderBook' | 'alerts'): ActionRunner => () => {
    const s = useChartStore.getState();
    const open = {
        indicator: s.indicatorPanelOpen, strategy: s.strategyPanelOpen, orderBook: s.orderBookOpen, alerts: s.alertsPanelOpen,
    }[which];
    const setters = {
        indicator: s.setIndicatorPanelOpen, strategy: s.setStrategyPanelOpen, orderBook: s.setOrderBookOpen, alerts: s.setAlertsPanelOpen,
    };
    setters[which](!open);
    if (!open) {
        for (const k of Object.keys(setters) as Array<keyof typeof setters>)
            if (k !== which)
                setters[k](false);
        if ((which === 'orderBook' || which === 'alerts') && s.aiEnabled)
            s.setAIEnabled(false);
    }
    return true;
};
const cycleSymbol = (dir: 1 | -1): ActionRunner => (ctx) => {
    const list = ctx.availableSymbols ?? [];
    const pk = activePaneKeysNow();
    if (pk) {
        const opts = pk.keys.paneSymbols(list);
        if (opts.length > 0) {
            const cur = opts.findIndex(x => x.toUpperCase() === pk.ap.symbol.toUpperCase());
            const n = opts.length;
            const next = opts[(cur + dir + n) % n];
            if (next)
                pk.keys.setSymbol(pk.ap.index, next);
        }
        return true;
    }
    if (list.length > 0) {
        const s = useChartStore.getState();
        const cur = list.findIndex(x => x.toUpperCase() === s.symbol.toUpperCase());
        const n = list.length;
        const next = list[(cur + dir + n) % n];
        if (next)
            s.setSymbol(next);
    }
    return true;
};
const stepTf = (dir: 1 | -1): ActionRunner => () => {
    const pk = activePaneKeysNow();
    if (pk) {
        const idx = TF_CYCLE.indexOf(pk.ap.tf as (typeof TF_CYCLE)[number]);
        const next = idx + dir;
        if (idx >= 0 && next >= 0 && next < TF_CYCLE.length)
            pk.keys.setTf(pk.ap.index, TF_CYCLE[next]);
        return true;
    }
    const s = useChartStore.getState();
    const idx = TF_CYCLE.indexOf(s.timeframe);
    const next = idx + dir;
    if (idx >= 0 && next >= 0 && next < TF_CYCLE.length)
        s.setTimeframe(TF_CYCLE[next]);
    return true;
};
const LEGACY_RUNNERS: Readonly<Record<string, ActionRunner>> = {
    'drawing.undo': () => { useDrawingStore.getState().undoLastDrawing(); return true; },
    'drawing.redo': () => { useDrawingStore.getState().redoLastDrawing(); return true; },
    'drawing.selectAll': () => {
        if (getPaneDrawingActions()?.selectAll() === true)
            return true;
        useDrawingStore.getState().selectAllDrawings();
        return true;
    },
    'drawing.copy': () => { useDrawingStore.getState().copySelectedToClipboard(); return true; },
    'drawing.paste': () => {
        const target = pasteTargetNow();
        const pane = getPaneDrawingActions();
        if (pane)
            pane.paste(target);
        else
            useDrawingStore.getState().pasteClipboard(target);
        return true;
    },
    'global.help': () => {
        const s = useChartStore.getState();
        s.setShortcutsHelpOpen(!s.shortcutsHelpOpen);
        return true;
    },
    'drawing.trendline': () => toggleTool('trendline'),
    'drawing.hline': instantOrArm('hline', 'shortcuts.toastHline'),
    'drawing.vline': instantOrArm('vline', 'shortcuts.toastVline'),
    'drawing.crossline': () => toggleTool('crossline'),
    'drawing.fibonacci': () => toggleTool('fibonacci'),
    'drawing.rectangle': () => toggleTool('rectangle'),
    'drawing.cancelTool': () => { useDrawingStore.getState().setActiveTool('none'); return true; },
    'view.invertScale': (ctx) => {
        const s = useChartStore.getState();
        const next = !s.invertScale;
        s.setInvertScale(next);
        toast(ctx, next ? 'shortcuts.toastScaleInverted' : 'shortcuts.toastScaleNormal');
        return true;
    },
    'symbol.next': cycleSymbol(1),
    'symbol.prev': cycleSymbol(-1),
    'panel.indicatorSearch': () => {
        const s = useChartStore.getState();
        s.setIndicatorPanelOpen(true);
        s.setStrategyPanelOpen(false);
        s.setOrderBookOpen(false);
        s.setAlertsPanelOpen(false);
        if (typeof window !== 'undefined') {
            setTimeout(() => window.dispatchEvent(new CustomEvent('nx:focus-indicator-search')), 80);
        }
        return true;
    },
    'panel.indicators': togglePanel('indicator'),
    'panel.strategy': togglePanel('strategy'),
    'panel.orderBook': togglePanel('orderBook'),
    'panel.alerts': togglePanel('alerts'),
    'view.toggleAi': () => { toggleRailPanel('ai'); return true; },
    'view.toggleCrosshair': () => { const s = useChartStore.getState(); s.setCrosshairMode(!s.crosshairMode); return true; },
    'chart.tf1D': () => { const pk = activePaneKeysNow(); if (pk) {
        pk.keys.setTf(pk.ap.index, '1D');
        return true;
    } useChartStore.getState().setTimeframe('1D'); return true; },
    'chart.tf1W': () => { const pk = activePaneKeysNow(); if (pk) {
        pk.keys.setTf(pk.ap.index, '1W');
        return true;
    } useChartStore.getState().setTimeframe('1W'); return true; },
    'chart.tfPrev': stepTf(-1),
    'chart.tfNext': stepTf(1),
    'global.escape': () => {
        const s = useChartStore.getState();
        s.setIndicatorPanelOpen(false);
        s.setStrategyPanelOpen(false);
        s.setOrderBookOpen(false);
        s.setAlertsPanelOpen(false);
        const ds = useDrawingStore.getState();
        ds.setActiveTool('none');
        ds.setDraftDrawing(null);
        ds.clearSelection();
        useDrawingCursorStore.getState().setEraser(false);
        return true;
    },
};
const REPLAY_RUNNERS: Readonly<Record<string, ActionRunner>> = {
    'replay.togglePlay': () => {
        const r = useReplayStore.getState();
        if (!r.active)
            return false;
        if (r.playing)
            r.pause();
        else
            r.play();
        return true;
    },
    'replay.stepForward': () => {
        const r = useReplayStore.getState();
        if (!r.active)
            return false;
        r.stepFwd(useChartStore.getState().candles.length);
        return true;
    },
    'replay.stepBack': () => {
        const r = useReplayStore.getState();
        if (!r.active)
            return false;
        r.stepBack();
        return true;
    },
    'replay.exit': () => {
        const r = useReplayStore.getState();
        if (!r.active)
            return false;
        r.exit();
        return true;
    },
};
const DRAWING_TOOL_RUNNERS: Readonly<Record<string, ActionRunner>> = {
    'drawing.brush': () => toggleTool('brush'),
};
const DRAWING_TV_RAIL_RUNNERS: Readonly<Record<string, ActionRunner>> = {
    'drawing.hideAll': () => {
        if (!drawingTvRailOn())
            return false;
        const v = useDrawingViewStore.getState();
        v.setHideAll(!v.hideAll);
        return true;
    },
    'drawing.rectangleTv': () => (drawingTvRailOn() ? toggleTool('rectangle') : false),
};
const BUILTIN_RUNNERS: Readonly<Record<string, ActionRunner>> = { ...LEGACY_RUNNERS, ...REPLAY_RUNNERS, ...DRAWING_TOOL_RUNNERS, ...DRAWING_TV_RAIL_RUNNERS };
interface RegisteredRunner {
    readonly run: ActionRunner;
}
const REGISTERED = new Map<string, RegisteredRunner[]>();
function currentRunner(actionId: string): ActionRunner | undefined {
    const stack = REGISTERED.get(actionId);
    return stack && stack.length > 0 ? stack[stack.length - 1].run : undefined;
}
export function registerActionRunner(actionId: string, runner: ActionRunner): () => void {
    if (!getAction(actionId)) {
        if (process.env.NODE_ENV !== 'production')
            console.warn(`[TradingProof] hotkeys: acción desconocida "${actionId}"`);
        return () => { };
    }
    const entry: RegisteredRunner = { run: runner };
    let stack = REGISTERED.get(actionId);
    if (!stack) {
        stack = [];
        REGISTERED.set(actionId, stack);
    }
    stack.push(entry);
    return () => {
        const s = REGISTERED.get(actionId);
        if (!s)
            return;
        const i = s.indexOf(entry);
        if (i >= 0)
            s.splice(i, 1);
        if (s.length === 0)
            REGISTERED.delete(actionId);
    };
}
export function hasRunner(actionId: string): boolean {
    return currentRunner(actionId) !== undefined || actionId in BUILTIN_RUNNERS;
}
export function runAction(actionId: string, ctx: RunnerContext = {}): boolean {
    const runner = currentRunner(actionId) ?? BUILTIN_RUNNERS[actionId];
    if (!runner)
        return false;
    try {
        return runner(ctx) !== false;
    }
    catch (err) {
        if (process.env.NODE_ENV !== 'production')
            console.warn(`[TradingProof] hotkeys: runner "${actionId}" lanzó`, err);
        return false;
    }
}
export function runDigitBuffer(buffer: string): boolean {
    const tf = DIGIT_TO_TF[buffer];
    if (!tf)
        return false;
    const pk = activePaneKeysNow();
    if (pk)
        return pk.keys.setTf(pk.ap.index, tf);
    useChartStore.getState().setTimeframe(tf);
    return true;
}
export function runFreeLetter(letter: string): boolean {
    if (!/^[A-Za-z]$/.test(letter))
        return false;
    useChartStore.getState().setSymbolSearch(true, letter.toUpperCase());
    return true;
}
export function __resetRegisteredRunners(): void {
    REGISTERED.clear();
}
