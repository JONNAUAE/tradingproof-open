'use client';
import React, { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { useAlertStore } from '@/stores/alertStore';
import type { PriceAlert } from '@/stores/alertStore';
import { cssVars } from '@/lib/designTokens';
import { useChartTheme } from '@/hooks/useChartTheme';
import { priceToPy, setAlertScaleMode } from './alertGeometry';
import { useChartStore } from '@/stores/chartStore';
import { axisPriceText } from '@/lib/percentPriceScale';
import { OBJECT_ALERTS_ENABLED } from '@/lib/tvParityFlags';
import { alertDisplayPrice, liveBarOpenOf } from '@/lib/objectAlertClient';
import { drawingTimeframe } from '@/lib/trendlineTools';
import { alertIsForSymbol } from '@/lib/alertSymbol';
import { alertsUnavailableFor } from '@/lib/alertMarket';
import { IndexAlertsUnavailable } from '@/components/alerts/IndexAlertsUnavailable';
import type { AxisLabelRegistry } from '@/lib/chart/axisLabelLayout';
import { useOrderPanelV2On } from '@/hooks/useQuickOrdersFlags';
interface AlertCanvasProps {
    size: {
        w: number;
        h: number;
    };
    view: {
        start: number;
        end: number;
        priceOffset: number;
    };
    PRICE_W: number;
    TIME_H: number;
    VOL_H: number;
    symbol: string;
    minPrice: number;
    maxPrice: number;
    percentBase?: number | null;
    axisLabels?: AxisLabelRegistry | null;
}
const ALERT_PILL_H = 18;
function fmt(n: number): string {
    if (n == null || !Number.isFinite(n))
        return '—';
    if (n === 0)
        return '0';
    if (Math.abs(n) >= 100000)
        return n.toFixed(0);
    if (Math.abs(n) >= 1000)
        return n.toFixed(1);
    if (Math.abs(n) >= 10)
        return n.toFixed(2);
    if (Math.abs(n) >= 1)
        return n.toFixed(4);
    return n.toFixed(6);
}
export const AlertCanvas: React.FC<AlertCanvasProps> = ({ size, view, PRICE_W, TIME_H, VOL_H, symbol, minPrice, maxPrice, percentBase = null, axisLabels = null, }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const orderV2 = useOrderPanelV2On();
    const axisReg = orderV2 ? axisLabels : null;
    const paintedAxisRef = useRef<Map<string, number>>(new Map());
    const [axisTick, setAxisTick] = useState(0);
    useEffect(() => {
        if (!axisReg)
            return;
        return axisReg.subscribe(() => {
            for (const [key, y] of Array.from(paintedAxisRef.current.entries())) {
                const p = axisReg.placed(key);
                const ny = p && !p.hidden ? p.y : NaN;
                if (!(Math.abs(ny - y) <= 0.5) && !(Number.isNaN(ny) && Number.isNaN(y))) {
                    setAxisTick((t) => t + 1);
                    return;
                }
            }
        });
    }, [axisReg]);
    useEffect(() => {
        if (axisLabels && !axisReg)
            axisLabels.clear('alerts');
        return () => { axisLabels?.clear('alerts'); };
    }, [axisLabels, axisReg]);
    const alerts = useAlertStore((s) => s.alerts);
    const removeAlert = useAlertStore((s) => s.removeAlert);
    const { palette } = useChartTheme();
    const chartW = size.w - PRICE_W;
    const mainH = size.h - TIME_H - VOL_H;
    const liveBarOpen = useChartStore((s) => liveBarOpenOf(s.candles, s.liveCandle));
    const chartCandles = useChartStore((s) => s.candles);
    const chartTf = useChartStore((s) => s.timeframe);
    const shown = useMemo(() => alerts
        .filter((a) => alertIsForSymbol(a.symbol, symbol) && !a.osc)
        .flatMap((a) => {
        if (!OBJECT_ALERTS_ENABLED || !a.anchor)
            return [a];
        const price = alertDisplayPrice(a, liveBarOpen, true, { tf: drawingTimeframe(chartTf), candles: chartCandles });
        if (price === null)
            return [];
        return [price === a.price ? a : { ...a, price }];
    }), [alerts, symbol, liveBarOpen, chartCandles, chartTf]);
    const hoveredRef = useRef<string | null>(null);
    const alertLogScale = useChartStore((s) => s.logScale);
    const alertInvertScale = useChartStore((s) => s.invertScale);
    useEffect(() => {
        setAlertScaleMode(alertLogScale, alertInvertScale);
        return () => setAlertScaleMode(false, false);
    }, [alertLogScale, alertInvertScale]);
    useEffect(() => {
        if (canvasRef.current) {
            canvasRef.current.width = size.w;
            canvasRef.current.height = size.h;
        }
    }, [size.w, size.h]);
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const ctx = canvas.getContext('2d');
        if (!ctx)
            return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const COLOR: Record<string, string> = {
            active: palette.alertActive,
            triggered: palette.alertTriggered,
            disabled: palette.alertDisabled,
        };
        const visible = shown;
        const painted = new Map<string, number>();
        if (axisReg) {
            axisReg.publish('alerts', visible.flatMap((a) => {
                const y = priceToPy(a.price, minPrice, maxPrice, mainH);
                return y < 0 || y > mainH ? [] : [{ key: `alerts:${a.id}`, y, h: ALERT_PILL_H, mergeKey: `a:${axisPriceText(a.price, percentBase, fmt)}` }];
            }), { top: 0, bottom: mainH });
        }
        for (const alert of visible) {
            const y = priceToPy(alert.price, minPrice, maxPrice, mainH);
            if (y < 0 || y > mainH)
                continue;
            const color = COLOR[alert.status] ?? COLOR.active;
            const isHovered = hoveredRef.current === alert.id;
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = isHovered ? 2 : 1.5;
            ctx.setLineDash([6, 4]);
            ctx.globalAlpha = alert.status === 'disabled' ? 0.4 : 1;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(chartW, y);
            ctx.stroke();
            ctx.restore();
            const label = axisPriceText(alert.price, percentBase, fmt);
            const placed = axisReg ? axisReg.placed(`alerts:${alert.id}`) : undefined;
            const labelY = placed ? placed.y : y;
            if (axisReg)
                painted.set(`alerts:${alert.id}`, placed && !placed.hidden ? labelY : NaN);
            if (!placed || !placed.hidden) {
                if (axisReg)
                    ctx.font = 'bold 11px monospace';
                const pillW = Math.min(PRICE_W - 3, ctx.measureText(label).width + 16);
                const pillH = ALERT_PILL_H;
                const pillX = chartW + 2;
                const pillY = labelY - pillH / 2;
                ctx.save();
                ctx.globalAlpha = alert.status === 'disabled' ? 0.5 : 1;
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.roundRect(pillX, pillY, axisReg ? pillW : ctx.measureText(label).width + 16, pillH, 3);
                ctx.fill();
                ctx.fillStyle = palette.inkOnBright;
                ctx.font = 'bold 11px monospace';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(label, pillX + 8, labelY);
                ctx.restore();
            }
            if (alert.label) {
                ctx.save();
                ctx.globalAlpha = alert.status === 'disabled' ? 0.4 : 0.8;
                ctx.fillStyle = color;
                ctx.font = '11px monospace';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'bottom';
                ctx.fillText(alert.label, 8, y - 2);
                ctx.restore();
            }
            if (isHovered) {
                const hx = chartW - 20;
                const hy = y;
                ctx.save();
                ctx.fillStyle = palette.alertDeleteFill;
                ctx.beginPath();
                ctx.arc(hx, hy, 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = palette.alertDeleteCross;
                ctx.lineWidth = 2;
                ctx.lineCap = 'round';
                ctx.setLineDash([]);
                ctx.beginPath();
                ctx.moveTo(hx - 4, hy - 4);
                ctx.lineTo(hx + 4, hy + 4);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(hx + 4, hy - 4);
                ctx.lineTo(hx - 4, hy + 4);
                ctx.stroke();
                ctx.restore();
            }
        }
        paintedAxisRef.current = painted;
    }, [shown, minPrice, maxPrice, mainH, chartW, view.priceOffset, palette, alertLogScale, alertInvertScale, percentBase, axisReg, axisTick, PRICE_W]);
    const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect)
            return;
        const py = e.clientY - rect.top;
        if (py > mainH)
            return;
        const visible = shown;
        let found: string | null = null;
        for (const alert of visible) {
            const y = priceToPy(alert.price, minPrice, maxPrice, mainH);
            if (Math.abs(py - y) < 6) {
                found = alert.id;
                break;
            }
        }
        if (found !== hoveredRef.current) {
            hoveredRef.current = found;
            const canvas = canvasRef.current;
            if (canvas)
                canvas.style.cursor = found ? 'pointer' : 'default';
        }
    }, [shown, minPrice, maxPrice, mainH, view.priceOffset, alertLogScale, alertInvertScale]);
    const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        if (!hoveredRef.current)
            return;
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect)
            return;
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const alert = shown.find((a) => a.id === hoveredRef.current);
        if (!alert)
            return;
        const y = priceToPy(alert.price, minPrice, maxPrice, mainH);
        const hx = chartW - 20;
        const dist = Math.sqrt(Math.pow(px - hx, 2) + Math.pow(py - y, 2));
        if (dist < 10) {
            removeAlert(alert.id);
            hoveredRef.current = null;
        }
    }, [shown, removeAlert, minPrice, maxPrice, mainH, chartW, view.priceOffset]);
    return (<canvas ref={canvasRef} style={{
            position: 'absolute',
            top: 0,
            left: 0,
            display: 'block',
            pointerEvents: 'none',
        }}/>);
};
interface AlertContextMenuProps {
    x: number;
    y: number;
    price: number;
    symbol: string;
    onClose: () => void;
}
export const AlertContextMenu: React.FC<AlertContextMenuProps> = ({ x, y, price, symbol, onClose, }) => {
    const addAlert = useAlertStore((s) => s.addAlert);
    const [label, setLabel] = useState('');
    const { palette } = useChartTheme();
    const t = useTranslations('common');
    const alertsOff = alertsUnavailableFor(symbol);
    const handleAdd = useCallback((condition: 'above' | 'below') => {
        addAlert({
            symbol,
            price,
            condition,
            label,
            sound: true,
            notify: true,
        });
        onClose();
    }, [addAlert, symbol, price, label, onClose]);
    return (<div className="nx-glass-panel" data-alert-ctx-menu="" style={{
            position: 'fixed',
            left: x,
            top: y,
            zIndex: 1000,
            borderRadius: 6,
            padding: '8px 0',
            minWidth: 180,
            fontFamily: 'monospace',
        }} onMouseLeave={onClose}>
      
      <div style={{ padding: '4px 12px 8px', borderBottom: '1px solid var(--nx-border)', marginBottom: 4 }}>
        <span style={{ color: palette.chromeGold, fontWeight: 'bold', fontSize: 13 }}>
          {t('chart.alertMenu.header', { price: fmt(price) })}
        </span>
      </div>

      
      {alertsOff ? (<div style={{ padding: '4px 12px 6px', maxWidth: 220 }}>
          <IndexAlertsUnavailable fontSize={11}/>
        </div>) : (<>
        
        <div style={{ padding: '4px 12px' }}>
          <input type="text" placeholder={t('chart.alertMenu.notePlaceholder')} value={label} onChange={(e) => setLabel(e.target.value)} style={{
                width: '100%',
                background: 'var(--nx-bg-primary)',
                border: '1px solid var(--nx-border)',
                borderRadius: 4,
                color: 'var(--nx-text-primary)',
                fontSize: 11,
                padding: '4px 8px',
                outline: 'none',
                fontFamily: 'monospace',
                boxSizing: 'border-box',
            }} autoFocus onKeyDown={(e) => { if (e.key === 'Escape')
            onClose(); }}/>
        </div>

        
        <div style={{ padding: '4px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <button onClick={() => handleAdd('above')} style={menuBtnStyle(cssVars.green)}>
            {t('chart.alertMenu.above')}
          </button>
          <button onClick={() => handleAdd('below')} style={menuBtnStyle(cssVars.red)}>
            {t('chart.alertMenu.below')}
          </button>
        </div>
      </>)}

      
      <div style={{ borderTop: '1px solid var(--nx-border)', marginTop: 4 }}>
        <button onClick={onClose} autoFocus={alertsOff} onKeyDown={alertsOff ? (e) => { if (e.key === 'Escape')
        onClose(); } : undefined} style={{ ...menuBtnStyle(cssVars.textMuted), width: '100%', textAlign: 'center' }}>
          {t('chart.alertMenu.cancel')}
        </button>
      </div>
    </div>);
};
function menuBtnStyle(color: string): React.CSSProperties {
    return {
        display: 'block',
        width: '100%',
        background: 'transparent',
        border: 'none',
        color: color,
        cursor: 'pointer',
        padding: '6px 0',
        fontSize: 11,
        fontFamily: 'monospace',
        textAlign: 'left',
    };
}
