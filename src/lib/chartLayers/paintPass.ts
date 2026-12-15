import type { ChartPalette } from '@/lib/chartTheme';
import { listChartLayers } from './registry';
import { scalesForFrame } from './scales';
import { clipRect } from './hit';
import type { ChartFrame, ChartScales, LayerCtx, LayerSlot } from './types';
export const LAYER_PAINT_BUDGET_MS = 1.5;
export const DPR_CAP = 2;
export interface PaintSurface {
    width: number;
    height: number;
    style: {
        width: string;
        height: string;
    };
    getContext(contextId: '2d'): CanvasRenderingContext2D | null;
}
export interface PaintPassEnv {
    slot: LayerSlot;
    dpr: () => number;
    palette: () => ChartPalette;
    symbol: () => string;
    timeframe: () => string;
    isDev: boolean;
    warn: (layerId: string, msg: string, err?: unknown) => void;
    scalesFor?: (frame: ChartFrame) => ChartScales;
    now?: () => number;
}
export interface PaintPassState {
    hasInk: boolean;
}
export type PaintPassOutcome = {
    kind: 'idle';
    lc: null;
} | {
    kind: 'skipped';
    lc: null;
} | {
    kind: 'inactive';
    lc: LayerCtx;
} | {
    kind: 'painted';
    lc: LayerCtx;
    painted: number;
};
const IDLE: PaintPassOutcome = Object.freeze({ kind: 'idle', lc: null }) as PaintPassOutcome;
const SKIPPED: PaintPassOutcome = Object.freeze({ kind: 'skipped', lc: null }) as PaintPassOutcome;
function clearAll(surface: PaintSurface, ctx: CanvasRenderingContext2D): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, surface.width, surface.height);
}
export function runPaintPass(surface: PaintSurface, frame: ChartFrame, env: PaintPassEnv, state: PaintPassState): PaintPassOutcome {
    const layers = listChartLayers(env.slot);
    if (layers.length === 0) {
        if (state.hasInk) {
            const ctx = surface.getContext('2d');
            if (ctx)
                clearAll(surface, ctx);
            state.hasInk = false;
        }
        return IDLE;
    }
    const { W, H } = frame.layout;
    if (!(W >= 1) || !(H >= 1))
        return SKIPPED;
    const ctx = surface.getContext('2d');
    if (!ctx)
        return SKIPPED;
    const dpr = Math.min(env.dpr() || 1, DPR_CAP);
    const bw = Math.round(W * dpr);
    const bh = Math.round(H * dpr);
    if (surface.width !== bw || surface.height !== bh) {
        surface.width = bw;
        surface.height = bh;
        surface.style.width = `${W}px`;
        surface.style.height = `${H}px`;
        state.hasInk = false;
    }
    const lc: LayerCtx = {
        frame,
        scales: (env.scalesFor ?? scalesForFrame)(frame),
        palette: env.palette(),
        dpr,
        symbol: env.symbol(),
        timeframe: env.timeframe(),
    };
    const now = env.now ?? (() => performance.now());
    let painted = 0;
    for (let i = 0; i < layers.length; i++) {
        const layer = layers[i];
        let active = true;
        try {
            active = !layer.isActive || layer.isActive(lc);
        }
        catch (err) {
            active = false;
            env.warn(layer.id, 'isActive threw', err);
        }
        if (!active)
            continue;
        if (painted === 0) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);
        }
        painted++;
        const r = clipRect(layer.clip, frame.layout);
        ctx.save();
        ctx.beginPath();
        ctx.rect(r.x, r.y, r.w, r.h);
        ctx.clip();
        const t0 = env.isDev ? now() : 0;
        try {
            layer.paint(ctx, lc);
        }
        catch (err) {
            env.warn(layer.id, 'paint threw', err);
        }
        finally {
            ctx.restore();
        }
        if (env.isDev) {
            const dt = now() - t0;
            if (dt > LAYER_PAINT_BUDGET_MS) {
                env.warn(layer.id, `paint ${dt.toFixed(2)} ms > ${LAYER_PAINT_BUDGET_MS} ms budget (§2.6)`);
            }
        }
    }
    if (painted === 0) {
        if (state.hasInk) {
            clearAll(surface, ctx);
            state.hasInk = false;
        }
        return { kind: 'inactive', lc };
    }
    state.hasInk = true;
    return { kind: 'painted', lc, painted };
}
