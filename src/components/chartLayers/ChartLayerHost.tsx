'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useChartTheme } from '@/hooks/useChartTheme';
import { useChartStore } from '@/stores/chartStore';
import { useDrawingStore } from '@/stores/drawingStore';
import { dropLastChartFrame, getLastChartFrame, onChartFrame } from '@/lib/chartLayers/frameBus';
import { getChartLayer, invalidateChartLayers, listChartLayers, onInvalidateChartLayers, onLayersChange, setLastLayerCtx, } from '@/lib/chartLayers/registry';
import { runPaintPass, LAYER_PAINT_BUDGET_MS, type PaintPassState } from '@/lib/chartLayers/paintPass';
import { anyHitTestable, hitTopDown } from '@/lib/chartLayers/hit';
import type { ChartFrame, LayerCtx, LayerPointerEvent, LayerSlot, } from '@/lib/chartLayers/types';
export { LAYER_PAINT_BUDGET_MS };
const IS_DEV = process.env.NODE_ENV !== 'production';
const WARN_THROTTLE_MS = 5000;
function toLayerEvent(type: LayerPointerEvent['type'], e: MouseEvent, px: number, py: number): LayerPointerEvent {
    return {
        type, px, py,
        clientX: e.clientX, clientY: e.clientY,
        button: e.button,
        shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey,
    };
}
export interface ChartLayerHostProps {
    slot: LayerSlot;
}
export const ChartLayerHost: React.FC<ChartLayerHostProps> = ({ slot }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const { palette } = useChartTheme();
    const paletteRef = useRef(palette);
    useEffect(() => {
        if (paletteRef.current !== palette) {
            paletteRef.current = palette;
            invalidateChartLayers();
        }
    }, [palette]);
    const symbol = useChartStore((s) => s.symbol);
    const timeframe = useChartStore((s) => s.timeframe);
    const symbolRef = useRef(symbol);
    const tfRef = useRef<string>(timeframe);
    useEffect(() => {
        const changed = symbolRef.current !== symbol || tfRef.current !== timeframe;
        symbolRef.current = symbol;
        tfRef.current = timeframe;
        if (!changed)
            return;
        const c = canvasRef.current;
        const ctx = c?.getContext('2d');
        if (c && ctx) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, c.width, c.height);
        }
        inkRef.current.hasInk = false;
        lastCtxRef.current = null;
        setLastLayerCtx(null);
        dropLastChartFrame();
    }, [symbol, timeframe]);
    const activeTool = useDrawingStore((s) => s.activeTool);
    const [hitTestable, setHitTestable] = useState(() => anyHitTestable(listChartLayers(slot)));
    useEffect(() => onLayersChange(() => setHitTestable(anyHitTestable(listChartLayers(slot)))), [slot]);
    const lastCtxRef = useRef<LayerCtx | null>(null);
    const inkRef = useRef<PaintPassState>({ hasInk: false });
    const warnAtRef = useRef<Map<string, number>>(new Map());
    const warnThrottled = useCallback((layerId: string, msg: string, err?: unknown) => {
        if (!IS_DEV)
            return;
        const now = performance.now();
        const last = warnAtRef.current.get(layerId) ?? -Infinity;
        if (now - last < WARN_THROTTLE_MS)
            return;
        warnAtRef.current.set(layerId, now);
        if (err !== undefined)
            console.warn(`[ChartLayerHost:${slot}] ${layerId}: ${msg}`, err);
        else
            console.warn(`[ChartLayerHost:${slot}] ${layerId}: ${msg}`);
    }, [slot]);
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        let rafHandle: number | null = null;
        let disposed = false;
        const env = {
            slot,
            dpr: () => window.devicePixelRatio || 1,
            palette: () => paletteRef.current,
            symbol: () => symbolRef.current,
            timeframe: () => tfRef.current,
            isDev: IS_DEV,
            warn: warnThrottled,
        };
        const paint = (frame: ChartFrame) => {
            if (disposed)
                return;
            const c = canvasRef.current;
            if (!c)
                return;
            const out = runPaintPass(c, frame, env, inkRef.current);
            if (out.lc) {
                lastCtxRef.current = out.lc;
                setLastLayerCtx(out.lc);
            }
        };
        const repaintFromLast = () => {
            rafHandle = null;
            const f = getLastChartFrame();
            if (f)
                paint(f);
        };
        const schedule = () => {
            if (rafHandle !== null)
                return;
            rafHandle = window.requestAnimationFrame(repaintFromLast);
        };
        const offFrame = onChartFrame(paint);
        const offInval = onInvalidateChartLayers(schedule);
        const offChange = onLayersChange(schedule);
        const f0 = getLastChartFrame();
        if (f0)
            paint(f0);
        return () => {
            disposed = true;
            offFrame();
            offInval();
            offChange();
            if (rafHandle !== null)
                window.cancelAnimationFrame(rafHandle);
            rafHandle = null;
        };
    }, [slot, warnThrottled]);
    useEffect(() => {
        const canvas = canvasRef.current;
        const enabled = hitTestable && activeTool === 'none';
        if (!enabled) {
            if (canvas) {
                canvas.style.pointerEvents = 'none';
                canvas.style.cursor = '';
            }
            return;
        }
        let hoverLayerId: string | null = null;
        const onDocMove = (e: MouseEvent) => {
            const c = canvasRef.current;
            const lc = lastCtxRef.current;
            if (!c || !lc)
                return;
            const rect = c.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const inside = px >= 0 && py >= 0 && px <= rect.width && py <= rect.height;
            const hit = inside ? hitTopDown(listChartLayers(slot), px, py, lc) : null;
            c.style.pointerEvents = hit ? 'all' : 'none';
            c.style.cursor = hit ? (hit.cursor ?? 'pointer') : '';
            if (hoverLayerId && (!hit || hit.layerId !== hoverLayerId)) {
                const prev = getChartLayer(hoverLayerId);
                if (prev?.onPointer) {
                    try {
                        prev.onPointer(toLayerEvent('leave', e, px, py), null, lc);
                    }
                    catch { }
                }
            }
            if (hit) {
                const layer = getChartLayer(hit.layerId);
                if (layer?.onPointer) {
                    try {
                        layer.onPointer(toLayerEvent('move', e, px, py), hit, lc);
                    }
                    catch { }
                }
            }
            hoverLayerId = hit ? hit.layerId : null;
        };
        document.addEventListener('mousemove', onDocMove, { passive: true });
        return () => {
            document.removeEventListener('mousemove', onDocMove);
            const c = canvasRef.current;
            if (c) {
                c.style.pointerEvents = 'none';
                c.style.cursor = '';
            }
        };
    }, [hitTestable, activeTool, slot]);
    const dispatch = useCallback((type: 'down' | 'up' | 'dblclick' | 'contextmenu', e: React.MouseEvent<HTMLCanvasElement>) => {
        const c = canvasRef.current;
        const lc = lastCtxRef.current;
        if (!c)
            return;
        let consumed = false;
        if (lc) {
            const rect = c.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const hit = hitTopDown(listChartLayers(slot), px, py, lc);
            const layer = hit ? getChartLayer(hit.layerId) : undefined;
            if (hit && layer?.onPointer) {
                try {
                    consumed = layer.onPointer(toLayerEvent(type, e.nativeEvent, px, py), hit, lc) === true;
                }
                catch {
                    consumed = false;
                }
            }
        }
        if (consumed) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        c.style.pointerEvents = 'none';
        c.style.cursor = '';
        const under = document.elementFromPoint(e.clientX, e.clientY);
        if (under && under !== c) {
            e.stopPropagation();
            under.dispatchEvent(new MouseEvent(e.type, {
                clientX: e.clientX, clientY: e.clientY,
                button: e.button, buttons: e.buttons,
                shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey,
                bubbles: true, cancelable: true,
            }));
        }
    }, [slot]);
    const onMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => dispatch('down', e), [dispatch]);
    const onMouseUp = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => dispatch('up', e), [dispatch]);
    const onDoubleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => dispatch('dblclick', e), [dispatch]);
    const onContextMenu = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => dispatch('contextmenu', e), [dispatch]);
    return (<canvas ref={canvasRef} data-chart-layer-slot={slot} onMouseDown={onMouseDown} onMouseUp={onMouseUp} onDoubleClick={onDoubleClick} onContextMenu={onContextMenu} style={{
            position: 'absolute',
            top: 0,
            left: 0,
            display: 'block',
            pointerEvents: 'none',
        }}/>);
};
export default ChartLayerHost;
