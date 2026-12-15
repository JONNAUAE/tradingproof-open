import type { HotkeyAction, HotkeyGateEnv } from './types';
import { DRAWING_TV_RAIL_BUILD, tvDrawingFlagOn } from '@/lib/tvDrawingFlags';
import { useDrawingPreviewStore } from '@/stores/drawingPreviewStore';
const label = (id: string) => `shortcuts.actions.${id}`;
const LEGACY: ReadonlyArray<HotkeyAction> = [
    {
        id: 'drawing.undo', category: 'drawing', labelKey: label('drawing.undo'), defaultCombo: 'mod+KeyZ',
        matchByKey: true,
        ownerNote: 'Único dueño: este motor. Con el riel, deshace la última acción (historial de drawingStore).',
    },
    {
        id: 'drawing.redo', category: 'drawing', labelKey: label('drawing.redo'), defaultCombo: 'mod+shift+KeyZ',
        altCombos: ['mod+KeyY'], matchByKey: true,
        ownerNote: 'Único dueño: este motor. Ctrl+Y (mod+KeyY, combo del navegador: nadie más lo toma) vale mientras rehacer conserve Ctrl+Shift+Z.',
    },
    { id: 'drawing.selectAll', category: 'drawing', labelKey: label('drawing.selectAll'), defaultCombo: 'mod+KeyA' },
    { id: 'drawing.copy', category: 'drawing', labelKey: label('drawing.copy'), defaultCombo: 'mod+KeyC' },
    { id: 'drawing.paste', category: 'drawing', labelKey: label('drawing.paste'), defaultCombo: 'mod+KeyV' },
    { id: 'global.help', category: 'global', labelKey: label('global.help'), defaultCombo: 'mod+Slash' },
    { id: 'drawing.trendline', category: 'drawing', labelKey: label('drawing.trendline'), defaultCombo: 'alt+KeyT' },
    { id: 'drawing.hline', category: 'drawing', labelKey: label('drawing.hline'), defaultCombo: 'alt+KeyH' },
    { id: 'drawing.vline', category: 'drawing', labelKey: label('drawing.vline'), defaultCombo: 'alt+KeyV' },
    { id: 'drawing.crossline', category: 'drawing', labelKey: label('drawing.crossline'), defaultCombo: 'alt+KeyC' },
    { id: 'drawing.fibonacci', category: 'drawing', labelKey: label('drawing.fibonacci'), defaultCombo: 'alt+KeyF' },
    { id: 'drawing.rectangle', category: 'drawing', labelKey: label('drawing.rectangle'), defaultCombo: 'alt+KeyR' },
    { id: 'drawing.cancelTool', category: 'drawing', labelKey: label('drawing.cancelTool'), defaultCombo: 'alt+Escape' },
    { id: 'view.invertScale', category: 'view', labelKey: label('view.invertScale'), defaultCombo: 'alt+KeyI' },
    { id: 'symbol.next', category: 'global', labelKey: label('symbol.next'), defaultCombo: 'Space' },
    { id: 'symbol.prev', category: 'global', labelKey: label('symbol.prev'), defaultCombo: 'shift+Space' },
    { id: 'panel.indicatorSearch', category: 'global', labelKey: label('panel.indicatorSearch'), defaultCombo: 'Slash' },
    { id: 'panel.indicators', category: 'global', labelKey: label('panel.indicators'), defaultCombo: 'KeyI' },
    { id: 'panel.strategy', category: 'global', labelKey: label('panel.strategy'), defaultCombo: 'KeyS' },
    { id: 'panel.orderBook', category: 'global', labelKey: label('panel.orderBook'), defaultCombo: 'KeyB' },
    { id: 'panel.alerts', category: 'global', labelKey: label('panel.alerts'), defaultCombo: 'KeyL' },
    { id: 'view.toggleAi', category: 'view', labelKey: label('view.toggleAi'), defaultCombo: 'KeyA' },
    { id: 'view.toggleCrosshair', category: 'view', labelKey: label('view.toggleCrosshair'), defaultCombo: 'KeyC' },
    { id: 'chart.tf1D', category: 'chart', labelKey: label('chart.tf1D'), defaultCombo: 'KeyD' },
    { id: 'chart.tf1W', category: 'chart', labelKey: label('chart.tf1W'), defaultCombo: 'KeyW' },
    { id: 'chart.tfPrev', category: 'chart', labelKey: label('chart.tfPrev'), defaultCombo: 'BracketLeft' },
    { id: 'chart.tfNext', category: 'chart', labelKey: label('chart.tfNext'), defaultCombo: 'BracketRight' },
];
export const LOCKED_IDS: readonly string[] = [];
export const RESERVED_OWNER_IDS = [
    'global.escape',
    'drawing.deleteSelected',
    'chart.crosshairArrows',
    'global.commandPalette',
    'global.confirm',
] as const;
const RESERVED: ReadonlyArray<HotkeyAction> = [
    {
        id: 'global.escape', category: 'global', labelKey: label('global.escape'), defaultCombo: 'Escape',
        reserved: true, displayKeys: ['Esc'],
        ownerNote: 'El hook cierra paneles + cancela tool (legacy) SIN stopPropagation: DrawingCanvas/overlays también escuchan Escape.',
    },
    {
        id: 'drawing.deleteSelected', category: 'drawing', labelKey: label('drawing.deleteSelected'), defaultCombo: 'Delete',
        reserved: true, altCombos: ['Backspace'], displayKeys: ['Del'],
        ownerNote: 'Dueño: DrawingCanvas.tsx (deleteSelectedDrawings). El hook no interviene.',
    },
    {
        id: 'chart.crosshairArrows', category: 'chart', labelKey: label('chart.crosshairArrows'), defaultCombo: 'ArrowLeft',
        reserved: true, altCombos: ['ArrowRight', 'ArrowUp', 'ArrowDown'], displayKeys: ['←', '→', '↑', '↓'],
        ownerNote: 'Dueño: TradingChart.tsx (mueve el crosshair vela a vela). El hook no interviene.',
    },
    {
        id: 'global.commandPalette', category: 'global', labelKey: label('global.commandPalette'), defaultCombo: 'mod+KeyK',
        reserved: true,
        ownerNote: 'Dueño: CommandPalette.tsx (⌘K / Ctrl+K). El hook no interviene.',
    },
    {
        id: 'global.confirm', category: 'global', labelKey: label('global.confirm'), defaultCombo: 'Enter',
        reserved: true, altCombos: ['NumpadEnter', 'Tab', 'shift+Tab'], displayKeys: ['Enter', 'Tab'],
        ownerNote: 'Enter/Tab son de formularios, paleta y navegación por foco. Nunca se remapean.',
    },
];
const BUILTIN: ReadonlyArray<HotkeyAction> = [
    {
        id: 'chart.tfDigits', category: 'chart', labelKey: label('chart.tfDigits'), defaultCombo: null,
        kind: 'digits', reserved: true, displayKeys: ['1', '3', '5', '15', '30', '60', '120', '240', '360', '720'],
        ownerNote: 'Buffer TV (500 ms). Mapa DIGIT_TO_TF (minutos → TF) en lib/hotkeys/defaults.ts — #4 lo extendió al catálogo de 13 TFs.',
    },
    {
        id: 'symbol.searchLetter', category: 'global', labelKey: label('symbol.searchLetter'), defaultCombo: null,
        kind: 'letter', reserved: true, displayKeys: ['A–Z'],
        ownerNote: 'Cualquier letra sin binding (sin mod/alt) abre la búsqueda de símbolo precargada (TV F44).',
    },
];
export const OLA_PENDING_RUNNER_IDS = [
    'layouts.applyFavorite',
    'view.toggleMagnifier',
    'chart.toggleFootprint',
    'chart.footprintToCandles',
    'tpo.toggleLayout',
] as const;
const OLA: ReadonlyArray<HotkeyAction> = [
    { id: 'layouts.applyFavorite', category: 'view', labelKey: label('layouts.applyFavorite'), defaultCombo: 'alt+KeyL', ownerNote: '#6 registra el runner (LayoutsMenu / gridStore.applyGrid).' },
    { id: 'view.toggleMagnifier', category: 'view', labelKey: label('view.toggleMagnifier'), defaultCombo: 'alt+KeyM', ownerNote: '#9 registra el runner (ClusterMagnifierLayer).' },
    { id: 'chart.toggleFootprint', category: 'chart', labelKey: label('chart.toggleFootprint'), defaultCombo: 'shift+KeyK', ownerNote: '#11 registra el runner (estilo footprint + requestChartView). ATAS F16 L376.' },
    { id: 'chart.footprintToCandles', category: 'chart', labelKey: label('chart.footprintToCandles'), defaultCombo: 'shift+KeyC', ownerNote: '#11 registra el runner (vuelve a candlestick). ATAS F16 L385-386.' },
    { id: 'tpo.toggleLayout', category: 'view', labelKey: label('tpo.toggleLayout'), defaultCombo: null, ownerNote: '#8 registra el runner (letras ↔ bloques). Sin binding por default.' },
];
export const TRADING_PENDING_RUNNER_IDS = [
    'trading.cancelAllOrders',
    'trading.closeAllPositions',
] as const;
const TRADING: ReadonlyArray<HotkeyAction> = [
    { id: 'trading.cancelAllOrders', category: 'trading', labelKey: label('trading.cancelAllOrders'), defaultCombo: null, risk: 'simulated', ownerNote: 'Runner no-op hasta que exista el ejecutor (paper / #16). Sin binding por default.' },
    { id: 'trading.closeAllPositions', category: 'trading', labelKey: label('trading.closeAllPositions'), defaultCombo: null, risk: 'simulated', ownerNote: 'Runner no-op hasta que exista el ejecutor (paper / #16). Sin binding por default.' },
];
export const REPLAY_IDS = [
    'replay.togglePlay',
    'replay.stepForward',
    'replay.stepBack',
    'replay.exit',
] as const;
export const GLOBAL_PENDING_RUNNER_IDS = ['backtest.open'] as const;
const REPLAY: ReadonlyArray<HotkeyAction> = [
    { id: 'replay.togglePlay', category: 'global', labelKey: label('replay.togglePlay'), defaultCombo: null, ownerNote: 'replayStore.play/pause — no-op si el replay no está activo. Sin binding por default.' },
    { id: 'replay.stepForward', category: 'global', labelKey: label('replay.stepForward'), defaultCombo: null, ownerNote: 'replayStore.stepFwd(chartStore.candles.length) — anti-lookahead del store. Sin binding por default.' },
    { id: 'replay.stepBack', category: 'global', labelKey: label('replay.stepBack'), defaultCombo: null, ownerNote: 'replayStore.stepBack — no-op si el replay no está activo. Sin binding por default.' },
    { id: 'replay.exit', category: 'global', labelKey: label('replay.exit'), defaultCombo: null, ownerNote: 'replayStore.exit — no-op si el replay no está activo. Sin binding por default.' },
    { id: 'backtest.open', category: 'global', labelKey: label('backtest.open'), defaultCombo: null, ownerNote: 'Runner no-op hasta cablear el BacktestPanel (estado en TradingChart, chart/**). Sin binding por default.' },
];
export const AGENT_IDS = ['agent.toggle'] as const;
const AGENT: ReadonlyArray<HotkeyAction> = [
    {
        id: 'agent.toggle', category: 'global', labelKey: label('agent.toggle'), defaultCombo: 'alt+KeyP',
        gate: 'agent',
        ownerNote: 'AgentDock (components/agent) registra el runner solo con NEXT_PUBLIC_AGENT_ENABLED=true; sin flag: fila oculta, default null, Alt+P libre.',
    },
];
export const DRAWING_TOOL_IDS = ['drawing.brush'] as const;
const DRAWING_TOOLS_NEW: ReadonlyArray<HotkeyAction> = [
    { id: 'drawing.brush', category: 'drawing', labelKey: label('drawing.brush'), defaultCombo: 'alt+KeyB' },
];
export const DRAWING_TV_RAIL_IDS = ['drawing.hideAll', 'drawing.rectangleTv'] as const;
const DRAWING_TV_RAIL: ReadonlyArray<HotkeyAction> = [
    {
        id: 'drawing.hideAll', category: 'drawing', labelKey: label('drawing.hideAll'), defaultCombo: 'shift+alt+KeyH',
        gate: 'drawingTvRail', yieldsToUser: true,
        ownerNote: 'Ocultar todos (drawingViewStore.hideAll, solo en el navegador; el lienzo lo pinta en 357-A2). Alt+H (línea horizontal al instante) no cambia.',
    },
    {
        id: 'drawing.rectangleTv', category: 'drawing', labelKey: label('drawing.rectangleTv'), defaultCombo: 'shift+alt+KeyR',
        gate: 'drawingTvRail', yieldsToUser: true,
        ownerNote: 'Rectángulo con el atajo de TradingView (Alt+Shift+R); Alt+R (drawing.rectangle) sigue igual.',
    },
];
export const HOTKEY_ACTIONS: ReadonlyArray<HotkeyAction> = Object.freeze([
    ...LEGACY,
    ...RESERVED,
    ...BUILTIN,
    ...OLA,
    ...TRADING,
    ...REPLAY,
    ...AGENT,
    ...DRAWING_TOOLS_NEW,
    ...DRAWING_TV_RAIL,
]);
const BY_ID: ReadonlyMap<string, HotkeyAction> = new Map(HOTKEY_ACTIONS.map(a => [a.id, a]));
export const YIELDING_ACTIONS: ReadonlyArray<HotkeyAction> = HOTKEY_ACTIONS.filter(a => a.yieldsToUser === true);
function drawingTvRailGateOpen(): boolean {
    try {
        return tvDrawingFlagOn(DRAWING_TV_RAIL_BUILD, useDrawingPreviewStore.getState().previewDrawing === true);
    }
    catch {
        return false;
    }
}
export function readHotkeyGateEnv(): HotkeyGateEnv {
    return { NEXT_PUBLIC_AGENT_ENABLED: process.env.NEXT_PUBLIC_AGENT_ENABLED, DRAWING_TV_RAIL: drawingTvRailGateOpen() };
}
export function isActionGateOpen(a: HotkeyAction, env: HotkeyGateEnv = readHotkeyGateEnv()): boolean {
    if (!a.gate)
        return true;
    if (a.gate === 'agent')
        return env.NEXT_PUBLIC_AGENT_ENABLED === 'true';
    if (a.gate === 'drawingTvRail')
        return env.DRAWING_TV_RAIL === true;
    return false;
}
export function registryDefaultCombo(id: string): string | null {
    return BY_ID.get(id)?.defaultCombo ?? null;
}
export function isActionAvailable(id: string, env: HotkeyGateEnv = readHotkeyGateEnv()): boolean {
    const a = BY_ID.get(id);
    return !!a && isActionGateOpen(a, env);
}
export function getAction(id: string): HotkeyAction | undefined {
    return BY_ID.get(id);
}
export function isKnownActionId(id: string): boolean {
    return BY_ID.has(id);
}
export function isRemappable(id: string): boolean {
    const a = BY_ID.get(id);
    return !!a && !a.reserved && !a.locked && (a.kind ?? 'combo') === 'combo';
}
export function isFixedAction(a: HotkeyAction): boolean {
    return !!a.reserved || !!a.locked;
}
export const HOTKEY_CATEGORIES: ReadonlyArray<HotkeyAction['category']> = ['global', 'chart', 'drawing', 'view', 'trading'];
export function actionsByCategory(env: HotkeyGateEnv = readHotkeyGateEnv()): ReadonlyArray<{
    category: HotkeyAction['category'];
    actions: HotkeyAction[];
}> {
    return HOTKEY_CATEGORIES.map(category => ({
        category,
        actions: HOTKEY_ACTIONS.filter(a => a.category === category && isActionGateOpen(a, env)),
    })).filter(g => g.actions.length > 0);
}
