'use client';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GripVertical, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cssVars, radius } from '@/lib/designTokens';
import { UI_ATTR } from '@/lib/frame/contract';
import { FRAME_LEGEND_CHIPS_TOP } from '@/lib/frame/layout';
import { RAIL_UI } from '@/lib/drawingRailGroups';
import { useDrawingFavoritesStore, type FavBarPos } from '@/stores/drawingFavoritesStore';
import { RAIL_ACTIVE_BG, RAIL_GLASS } from './DrawingRailMenus';
export interface FavBarItem {
    tool: string;
    icon: React.ReactNode;
    label: string;
    active: boolean;
}
const EDGE = 4;
const TOP_GAP = FRAME_LEGEND_CHIPS_TOP;
const NUDGE = 16;
export interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
}
function chartBox(): Box {
    if (typeof document !== 'undefined') {
        const el = document.querySelector('.chart-container');
        if (el) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0)
                return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        }
    }
    const w = typeof window !== 'undefined' ? window.innerWidth : 0;
    const h = typeof window !== 'undefined' ? window.innerHeight : 0;
    return { left: 0, top: 0, right: w, bottom: h };
}
export function clampToBox(p: FavBarPos, w: number, h: number, box: Box): FavBarPos {
    const maxX = Math.max(box.left + EDGE, box.right - w - EDGE);
    const maxY = Math.max(box.top + EDGE, box.bottom - h - EDGE);
    return {
        x: Math.round(Math.min(Math.max(p.x, box.left + EDGE), maxX)),
        y: Math.round(Math.min(Math.max(p.y, box.top + EDGE), maxY)),
    };
}
export function defaultBarPos(w: number, box: Box): FavBarPos {
    return { x: Math.round(box.left + (box.right - box.left) / 2 - w / 2), y: Math.round(box.top + TOP_GAP) };
}
export function resetBarAt(w: number, h: number, box: Box): FavBarPos {
    return clampToBox(defaultBarPos(w, box), w, h, box);
}
export function DrawingFavoritesBar({ items, onPick, onHide }: {
    items: FavBarItem[];
    onPick: (tool: string) => void;
    onHide: () => void;
}) {
    const t = useTranslations('common');
    const barPos = useDrawingFavoritesStore((s) => s.barPos);
    const setBarPos = useDrawingFavoritesStore((s) => s.setBarPos);
    const rootRef = useRef<HTMLDivElement>(null);
    const [at, setAt] = useState<FavBarPos | null>(null);
    const [dragging, setDragging] = useState(false);
    const dragRef = useRef<{
        dx: number;
        dy: number;
        sx: number;
        sy: number;
        x: number;
        y: number;
        moved: boolean;
        raf: number;
        prevUserSelect: string;
    } | null>(null);
    const place = useCallback(() => {
        const el = rootRef.current;
        if (!el)
            return;
        const r = el.getBoundingClientRect();
        const box = chartBox();
        const want = barPos ?? defaultBarPos(r.width, box);
        const next = clampToBox(want, r.width, r.height, box);
        setAt((cur) => (cur && cur.x === next.x && cur.y === next.y ? cur : next));
    }, [barPos]);
    useLayoutEffect(() => {
        place();
        window.addEventListener('resize', place);
        let ro: ResizeObserver | null = null;
        const chart = document.querySelector('.chart-container');
        if (chart && typeof ResizeObserver !== 'undefined') {
            ro = new ResizeObserver(() => place());
            ro.observe(chart);
        }
        return () => { window.removeEventListener('resize', place); ro?.disconnect(); };
    }, [place, items.length]);
    useEffect(() => () => {
        const d = dragRef.current;
        if (d) {
            document.body.style.userSelect = d.prevUserSelect;
            if (d.raf)
                cancelAnimationFrame(d.raf);
            dragRef.current = null;
        }
    }, []);
    const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0)
            return;
        const el = rootRef.current;
        if (!el)
            return;
        e.preventDefault();
        const r = el.getBoundingClientRect();
        dragRef.current = {
            dx: e.clientX - r.left, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY,
            x: r.left, y: r.top, moved: false, raf: 0, prevUserSelect: document.body.style.userSelect,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        document.body.style.userSelect = 'none';
    }, []);
    const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        const el = rootRef.current;
        if (!d || !el)
            return;
        if (Math.abs(e.clientX - d.sx) > 2 || Math.abs(e.clientY - d.sy) > 2)
            d.moved = true;
        const r = el.getBoundingClientRect();
        const c = clampToBox({ x: e.clientX - d.dx, y: e.clientY - d.dy }, r.width, r.height, chartBox());
        d.x = c.x;
        d.y = c.y;
        if (!d.raf) {
            d.raf = requestAnimationFrame(() => {
                d.raf = 0;
                if (rootRef.current) {
                    rootRef.current.style.left = `${d.x}px`;
                    rootRef.current.style.top = `${d.y}px`;
                }
            });
        }
    }, []);
    const endDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        if (!d)
            return;
        dragRef.current = null;
        if (d.raf)
            cancelAnimationFrame(d.raf);
        try {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
        catch { }
        document.body.style.userSelect = d.prevUserSelect;
        setDragging(false);
        if (!d.moved)
            return;
        setAt({ x: d.x, y: d.y });
        setBarPos({ x: d.x, y: d.y });
    }, [setBarPos]);
    const onKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
        let dx = 0, dy = 0;
        if (e.key === 'ArrowLeft')
            dx = -NUDGE;
        else if (e.key === 'ArrowRight')
            dx = NUDGE;
        else if (e.key === 'ArrowUp')
            dy = -NUDGE;
        else if (e.key === 'ArrowDown')
            dy = NUDGE;
        else
            return;
        e.preventDefault();
        const el = rootRef.current;
        if (!el)
            return;
        const r = el.getBoundingClientRect();
        const c = clampToBox({ x: r.left + dx, y: r.top + dy }, r.width, r.height, chartBox());
        setAt(c);
        setBarPos(c);
    }, [setBarPos]);
    if (items.length === 0)
        return null;
    return (<div ref={rootRef} role="toolbar" aria-label={t('drawingFav.bar')} {...{ [UI_ATTR]: RAIL_UI.favoritesBar }} style={{
            position: 'fixed',
            left: at?.x ?? 0,
            top: at?.y ?? 0,
            visibility: at ? 'visible' : 'hidden',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            padding: '3px 4px',
            borderRadius: radius.lg + 2,
            userSelect: 'none',
            ...RAIL_GLASS,
        }}>
      <div role="button" tabIndex={0} aria-label={t('drawingFav.barMove')} title={t('drawingFav.barMoveHint')} {...{ [UI_ATTR]: 'draw.favoritesBar.grip' }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onDoubleClick={() => {
            setBarPos(null);
            const r = rootRef.current?.getBoundingClientRect();
            if (r)
                setAt(resetBarAt(r.width, r.height, chartBox()));
        }} onKeyDown={onKeyDown} style={{
            width: 14, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: cssVars.textMuted, cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', borderRadius: radius.sm,
        }}>
        <GripVertical size={13} aria-hidden/>
      </div>
      <button type="button" aria-label={t('drawingFav.barHide')} title={t('drawingFav.barHide')} onClick={onHide} style={{
            width: 22, height: 26, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: 'none', background: 'transparent', cursor: 'pointer', color: cssVars.amber, borderRadius: radius.sm,
        }}>
        <Star size={12} fill="currentColor" aria-hidden/>
      </button>
      {items.map((it) => (<button key={it.tool} type="button" aria-label={it.label} title={it.label} aria-pressed={it.active} {...{ [UI_ATTR]: `draw.fav.${it.tool}` }} onClick={() => onPick(it.tool)} onMouseEnter={(e) => { if (!it.active)
            e.currentTarget.style.color = cssVars.text; }} onMouseLeave={(e) => { if (!it.active)
            e.currentTarget.style.color = cssVars.textSec; }} style={{
                width: 30, height: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                border: 'none', borderRadius: radius.md, cursor: 'pointer',
                background: it.active ? RAIL_ACTIVE_BG : 'transparent',
                color: it.active ? cssVars.blue : cssVars.textSec,
                outline: it.active ? `1.5px solid ${cssVars.blue}` : 'none',
                outlineOffset: '-1.5px',
            }}>
          {it.icon}
        </button>))}
    </div>);
}
export default DrawingFavoritesBar;
