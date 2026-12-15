import type { TimeframeId } from '@tp/types';
import type { ActiveIndicator, ChartType } from '@/stores/chartStore';
import { sanitizeBinBySymbol, type OrderFlow2Settings } from '@/stores/orderFlow2Store';
import { sanitizeOrderFlow2Settings } from '@/lib/orderflow2/layout';
import { LAYOUT_CHART_TYPES, sanitizeIndicator } from '@/lib/workspaceLayouts';
import { sanitizeChartTimezone } from '@/lib/chartTimezone';
import { sanitizeFavorites } from '@/lib/timeframeFavorites';
export function parseSettingsSync(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        settingsSync?: unknown;
    }).settingsSync === true;
}
export const SETTINGS_SYNC_VERSION = 1;
export const SETTINGS_SYNC_PATH = '/api/users/me/preferences';
export const SETTINGS_SYNC_DEBOUNCE_MS = 1500;
export const SETTINGS_SYNC_REFETCH_MS = 60000;
export type SyncedTheme = 'dark' | 'light' | 'system';
export interface SyncedChartSettings {
    chartType: ChartType;
    logScale: boolean;
    percentScale: boolean;
    chartTimezone: string;
    bullColor: string;
    bearColor: string;
    showVolume: boolean;
    showAlertMarkers: boolean;
    autoShowAiIndicators: boolean;
    activeIndicators: ActiveIndicator[];
    tfFavorites: TimeframeId[];
}
export interface SyncedSettings {
    v: typeof SETTINGS_SYNC_VERSION;
    chart: SyncedChartSettings;
    orderflow2: {
        settings: OrderFlow2Settings;
        binBySymbol: Record<string, number>;
    };
    theme?: SyncedTheme;
}
export interface SyncedSettingsPatch {
    chart: Partial<SyncedChartSettings>;
    orderflow2?: {
        settings: OrderFlow2Settings;
        binBySymbol: Record<string, number>;
    };
    theme?: SyncedTheme;
}
const CHART_KEYS = [
    'chartType', 'logScale', 'percentScale', 'chartTimezone', 'bullColor', 'bearColor', 'showVolume',
    'showAlertMarkers', 'autoShowAiIndicators', 'activeIndicators', 'tfFavorites',
] as const satisfies readonly (keyof SyncedChartSettings)[];
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const THEMES: readonly string[] = ['dark', 'light', 'system'];
function isPlainObject(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}
export function isSyncedTheme(v: unknown): v is SyncedTheme {
    return typeof v === 'string' && THEMES.includes(v);
}
export function captureSyncedSettings(chart: SyncedChartSettings, of2: {
    settings: OrderFlow2Settings;
    binBySymbol: Record<string, number>;
}, theme: unknown): SyncedSettings {
    const out: SyncedSettings = {
        v: SETTINGS_SYNC_VERSION,
        chart: Object.fromEntries(CHART_KEYS.map((k) => [k, chart[k]])) as unknown as SyncedChartSettings,
        orderflow2: { settings: of2.settings, binBySymbol: of2.binBySymbol },
    };
    if (isSyncedTheme(theme))
        out.theme = theme;
    return out;
}
function sanitizeOrderFlow2(raw: unknown): SyncedSettingsPatch['orderflow2'] | undefined {
    if (!isPlainObject(raw) || !isPlainObject(raw.settings))
        return undefined;
    const settings = sanitizeOrderFlow2Settings(raw.settings);
    const op = raw.settings.heatOpacity;
    if (typeof op === 'number' && Number.isFinite(op) && op >= 0.1 && op <= 1)
        settings.heatOpacity = op;
    return { settings, binBySymbol: sanitizeBinBySymbol(raw.binBySymbol) };
}
export function sanitizeSyncedSettings(raw: unknown): SyncedSettingsPatch | null {
    if (!isPlainObject(raw) || raw.v !== SETTINGS_SYNC_VERSION)
        return null;
    const c = isPlainObject(raw.chart) ? raw.chart : {};
    const chart: Partial<SyncedChartSettings> = {};
    if (LAYOUT_CHART_TYPES.includes(c.chartType as ChartType))
        chart.chartType = c.chartType as ChartType;
    if (typeof c.logScale === 'boolean')
        chart.logScale = c.logScale;
    if (typeof c.percentScale === 'boolean')
        chart.percentScale = c.percentScale && chart.logScale !== true;
    if (typeof c.chartTimezone === 'string')
        chart.chartTimezone = sanitizeChartTimezone(c.chartTimezone);
    if (typeof c.bullColor === 'string' && HEX_RE.test(c.bullColor))
        chart.bullColor = c.bullColor;
    if (typeof c.bearColor === 'string' && HEX_RE.test(c.bearColor))
        chart.bearColor = c.bearColor;
    for (const k of ['showVolume', 'showAlertMarkers', 'autoShowAiIndicators'] as const) {
        if (typeof c[k] === 'boolean')
            chart[k] = c[k] as boolean;
    }
    if (Array.isArray(c.activeIndicators)) {
        chart.activeIndicators = c.activeIndicators.map(sanitizeIndicator).filter((i): i is ActiveIndicator => i !== null);
    }
    if (Array.isArray(c.tfFavorites))
        chart.tfFavorites = sanitizeFavorites(c.tfFavorites);
    const out: SyncedSettingsPatch = { chart };
    const of2 = sanitizeOrderFlow2(raw.orderflow2);
    if (of2)
        out.orderflow2 = of2;
    if (isSyncedTheme(raw.theme))
        out.theme = raw.theme;
    return out;
}
export function decideSettingsSync(remoteUpdatedAt: number | null, lastSyncedAt: number | null, localDirty: boolean): 'apply' | 'push' | 'none' {
    if (remoteUpdatedAt === null)
        return 'push';
    if (localDirty)
        return 'push';
    if (lastSyncedAt === null || remoteUpdatedAt > lastSyncedAt)
        return 'apply';
    return 'none';
}
