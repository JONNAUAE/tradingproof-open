const enabled = (v: string | undefined): boolean => v === 'true' || v === '1' || v === 'on';
const COMPILED = {
    preload: enabled(process.env.NEXT_PUBLIC_CHART_PRELOAD_ENABLED),
    cache: enabled(process.env.NEXT_PUBLIC_CHART_CACHE_ENABLED),
    race: enabled(process.env.NEXT_PUBLIC_CHART_RACE_ENABLED),
    tailReconcile: enabled(process.env.NEXT_PUBLIC_CHART_TAIL_RECONCILE_ENABLED),
    neighborPrefetch: enabled(process.env.NEXT_PUBLIC_CHART_NEIGHBOR_PREFETCH_ENABLED),
    blocks: enabled(process.env.NEXT_PUBLIC_CHART_BLOCKS_ENABLED),
};
export type ChartSpeedFlags = typeof COMPILED;
export let CHART_PRELOAD_ENABLED = COMPILED.preload;
export let CHART_CACHE_ENABLED = COMPILED.cache;
export let CHART_RACE_ENABLED = COMPILED.race;
export let CHART_TAIL_RECONCILE_ENABLED = COMPILED.tailReconcile;
export let CHART_NEIGHBOR_PREFETCH_ENABLED = COMPILED.neighborPrefetch;
export let CHART_BLOCKS_ENABLED = COMPILED.blocks;
export function chartSavedSeriesOn(): boolean {
    return CHART_CACHE_ENABLED || CHART_NEIGHBOR_PREFETCH_ENABLED;
}
export const CHART_RACE_AFTER_MS = 800;
export const CHART_RACE_BACKEND_TIMEOUT_MS = 8000;
export const CHART_TAIL_LIMIT = 30;
export const CHART_TAIL_FULL_EVERY = 60;
export const _compiledChartSpeedFlags: Readonly<ChartSpeedFlags> = COMPILED;
export function _setChartSpeedFlagsForTests(next: Partial<ChartSpeedFlags> | null): void {
    const f = { ...COMPILED, ...(next ?? {}) };
    CHART_PRELOAD_ENABLED = f.preload;
    CHART_CACHE_ENABLED = f.cache;
    CHART_RACE_ENABLED = f.race;
    CHART_TAIL_RECONCILE_ENABLED = f.tailReconcile;
    CHART_NEIGHBOR_PREFETCH_ENABLED = f.neighborPrefetch;
    CHART_BLOCKS_ENABLED = f.blocks;
}
export const _flagParsers = { enabled };
