import type { ChartPalette } from '@/lib/chartTheme';
import type { ChartFrame } from './types';
export interface CoreCandleArgs {
    readonly ctx: CanvasRenderingContext2D;
    readonly frame: ChartFrame;
    readonly pToY: (p: number) => number;
    readonly yToP: (y: number) => number;
    readonly palette: ChartPalette;
    readonly bull: string;
    readonly bear: string;
    readonly dpr: number;
    readonly symbol: string;
    readonly timeframe: string;
    readonly chartType: string;
}
export interface CoreCandlePainter {
    readonly id: string;
    candles: (a: CoreCandleArgs) => boolean;
    afterCandles?: (a: CoreCandleArgs) => void;
    volumePane?: (a: CoreCandleArgs) => boolean;
}
let painter: CoreCandlePainter | null = null;
export function setCoreCandlePainter(p: CoreCandlePainter): () => void {
    painter = p;
    requestCoreRedraw();
    return () => {
        if (painter === p) {
            painter = null;
            requestCoreRedraw();
        }
    };
}
export function getCoreCandlePainter(): CoreCandlePainter | null {
    return painter;
}
export interface CoreBackdropPainter {
    readonly id: string;
    backdrop: (a: CoreCandleArgs) => void;
}
let backdrop: CoreBackdropPainter | null = null;
export function setCoreBackdrop(p: CoreBackdropPainter): () => void {
    backdrop = p;
    requestCoreRedraw();
    return () => {
        if (backdrop === p) {
            backdrop = null;
            requestCoreRedraw();
        }
    };
}
export function getCoreBackdrop(): CoreBackdropPainter | null {
    return backdrop;
}
export function runCoreBackdrop(p: CoreBackdropPainter, a: CoreCandleArgs): void {
    a.ctx.save();
    try {
        a.ctx.beginPath();
        a.ctx.rect(0, 0, a.frame.layout.chartW, a.frame.layout.mainH);
        a.ctx.clip();
        p.backdrop(a);
    }
    catch (err) {
        console.error(`[TradingProof] ${p.id}: backdrop() falló`, err);
    }
    finally {
        a.ctx.restore();
    }
}
let redraw: (() => void) | null = null;
export function setCoreRedraw(fn: () => void): () => void {
    redraw = fn;
    return () => {
        if (redraw === fn)
            redraw = null;
    };
}
export function requestCoreRedraw(): void {
    const fn = redraw;
    if (fn === null)
        return;
    try {
        fn();
    }
    catch (err) {
        console.error('[TradingProof] coreCandles: el redibujo pedido falló', err);
    }
}
export function runCoreCandles(p: CoreCandlePainter, a: CoreCandleArgs): boolean {
    a.ctx.save();
    try {
        return p.candles(a) === true;
    }
    catch (err) {
        console.error(`[TradingProof] ${p.id}: candles() falló; el gráfico pinta sus velas`, err);
        return false;
    }
    finally {
        a.ctx.restore();
    }
}
export function runCoreAfterCandles(p: CoreCandlePainter, a: CoreCandleArgs): void {
    if (!p.afterCandles)
        return;
    a.ctx.save();
    try {
        p.afterCandles(a);
    }
    catch (err) {
        console.error(`[TradingProof] ${p.id}: afterCandles() falló`, err);
    }
    finally {
        a.ctx.restore();
    }
}
export function runCoreVolumePane(p: CoreCandlePainter, a: CoreCandleArgs): boolean {
    if (!p.volumePane)
        return false;
    a.ctx.save();
    try {
        return p.volumePane(a) === true;
    }
    catch (err) {
        console.error(`[TradingProof] ${p.id}: volumePane() falló; el gráfico pinta su volumen`, err);
        return false;
    }
    finally {
        a.ctx.restore();
    }
}
export function _resetCoreCandles(): void {
    painter = null;
    backdrop = null;
    redraw = null;
}
