'use client';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical } from 'lucide-react';
import { useMobileV2Store, selectMobileV2On } from '@/stores/mobileV2Store';
import { mobileSpace0303BuildEnabled } from '@/lib/mobileApp/flags';
import { cssVars } from '@/lib/designTokens';
import { clampOffset, orientationOf, parseSavedOffsets, REPLAY_PANEL_POS_KEY, type Offset, type Rect, } from '@/lib/replay/replayPanelDrag';
const KEY_STEP = 16;
function coarsePointer(): boolean {
    try {
        return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    }
    catch {
        return false;
    }
}
function viewport(): {
    vw: number;
    vh: number;
} {
    return { vw: window.innerWidth, vh: window.innerHeight };
}
function bottomBarInset(): number {
    try {
        const p = document.createElement('div');
        p.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:var(--nx-mtb-h, 0px);visibility:hidden;pointer-events:none';
        document.body.appendChild(p);
        const h = p.getBoundingClientRect().height;
        p.remove();
        return Number.isFinite(h) ? h : 0;
    }
    catch {
        return 0;
    }
}
function readSaved(): ReturnType<typeof parseSavedOffsets> {
    try {
        return parseSavedOffsets(window.localStorage.getItem(REPLAY_PANEL_POS_KEY));
    }
    catch {
        return {};
    }
}
export function useReplayCompact(): boolean {
    const m2On = useMobileV2Store(selectMobileV2On);
    return m2On && mobileSpace0303BuildEnabled() && coarsePointer();
}
export function useReplayPanelDrag() {
    const enabled = useReplayCompact();
    const elRef = useRef<HTMLDivElement | null>(null);
    const [el, setEl] = useState<HTMLDivElement | null>(null);
    const ref = useCallback((node: HTMLDivElement | null) => { elRef.current = node; setEl(node); }, []);
    const [off, setOff] = useState<Offset>({ dx: 0, dy: 0 });
    const offRef = useRef(off);
    offRef.current = off;
    const drag = useRef<{
        id: number;
        x: number;
        y: number;
        start: Offset;
    } | null>(null);
    const insetRef = useRef(0);
    const [dragging, setDragging] = useState(false);
    const baseRect = useCallback((): Rect | null => {
        const node = elRef.current;
        if (!node)
            return null;
        const r = node.getBoundingClientRect();
        const o = offRef.current;
        return { left: r.left - o.dx, top: r.top - o.dy, width: r.width, height: r.height };
    }, []);
    const apply = useCallback((want: Offset) => {
        const base = baseRect();
        if (!base)
            return;
        const { vw, vh } = viewport();
        const next = clampOffset(want, base, vw, vh, insetRef.current);
        const cur = offRef.current;
        if (next.dx !== cur.dx || next.dy !== cur.dy) {
            offRef.current = next;
            setOff(next);
        }
    }, [baseRect]);
    const save = useCallback(() => {
        const { vw, vh } = viewport();
        const all = readSaved();
        all[orientationOf(vw, vh)] = offRef.current;
        try {
            window.localStorage.setItem(REPLAY_PANEL_POS_KEY, JSON.stringify(all));
        }
        catch { }
    }, []);
    useEffect(() => {
        if (!enabled || !el)
            return;
        const restore = () => {
            if (drag.current)
                return;
            insetRef.current = bottomBarInset();
            const { vw, vh } = viewport();
            apply(readSaved()[orientationOf(vw, vh)] ?? { dx: 0, dy: 0 });
        };
        restore();
        window.addEventListener('resize', restore);
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { if (!drag.current)
            apply(offRef.current); }) : null;
        ro?.observe(el);
        return () => {
            window.removeEventListener('resize', restore);
            ro?.disconnect();
        };
    }, [enabled, el, apply]);
    const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0)
            return;
        e.preventDefault();
        e.stopPropagation();
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        }
        catch { }
        insetRef.current = bottomBarInset();
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: offRef.current };
        setDragging(true);
    };
    const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId)
            return;
        e.preventDefault();
        apply({ dx: d.start.dx + e.clientX - d.x, dy: d.start.dy + e.clientY - d.y });
    };
    const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId)
            return;
        drag.current = null;
        setDragging(false);
        save();
    };
    const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
        const step: Record<string, [
            number,
            number
        ]> = {
            ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, -KEY_STEP], ArrowDown: [0, KEY_STEP],
        };
        const s = step[e.key];
        if (!s)
            return;
        e.preventDefault();
        apply({ dx: offRef.current.dx + s[0], dy: offRef.current.dy + s[1] });
        save();
    };
    return {
        enabled,
        ref,
        translate: enabled ? `translate(${off.dx}px, ${off.dy}px)` : '',
        dragging,
        handleProps: { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag, onKeyDown },
    };
}
export function ReplayDragGrip(props: {
    label: string;
    dragging: boolean;
    handleProps: ReturnType<typeof useReplayPanelDrag>['handleProps'];
    style?: CSSProperties;
}) {
    return (<button type="button" data-replay-grip="" aria-label={props.label} title={props.label} {...props.handleProps} style={{
            width: 32,
            height: 44,
            flex: '0 0 auto',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 10,
            background: 'transparent',
            border: '1px solid transparent',
            color: props.dragging ? cssVars.text : cssVars.textSec,
            cursor: props.dragging ? 'grabbing' : 'grab',
            touchAction: 'none',
            padding: 0,
            ...props.style,
        }}>
      <GripVertical size={18} aria-hidden/>
    </button>);
}
