'use client';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Crosshair, Eraser, MousePointer2, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cssVars, radius, styles } from '@/lib/designTokens';
import { UI_ATTR } from '@/lib/frame/contract';
import { RAIL_UI, railStarUiId, railToolUiId } from '@/lib/drawingRailGroups';
import type { RailCursorKind } from '@/stores/drawingCursorStore';
const POP_MARGIN = 8;
const FOCUSABLE_TAGS = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA']);
export function isRailFocusable(el: HTMLElement): boolean {
    if (typeof el.getAttribute !== 'function')
        return false;
    if (el.hasAttribute?.('disabled'))
        return false;
    const ti = el.getAttribute('tabindex');
    if (ti !== null && Number(ti) < 0)
        return false;
    const tag = String(el.tagName ?? '').toUpperCase();
    if (FOCUSABLE_TAGS.has(tag))
        return !(tag === 'INPUT' && el.getAttribute('type') === 'hidden');
    if (tag === 'A')
        return el.hasAttribute?.('href') ?? false;
    return ti !== null;
}
export function railFocusables(root: Node | null | undefined): HTMLElement[] {
    const out: HTMLElement[] = [];
    const visit = (n: Node) => {
        const kids = n.childNodes;
        if (!kids)
            return;
        for (let i = 0; i < kids.length; i++) {
            const c = kids[i] as HTMLElement;
            if (c.nodeType !== 1)
                continue;
            if (isRailFocusable(c))
                out.push(c);
            visit(c);
        }
    };
    if (root)
        visit(root);
    return out;
}
export function railMenuItems(root: Node | null | undefined): HTMLElement[] {
    const all = railFocusables(root);
    const items = all.filter((el) => String(el.getAttribute('role') ?? '').startsWith('menuitem'));
    return items.length > 0 ? items : all;
}
const indexOfTarget = (list: HTMLElement[], target: unknown): number => list.findIndex((el) => el === target || (typeof el.contains === 'function' && el.contains(target as Node)));
export const RAIL_ACTIVE_BG = 'rgba(56,139,253,0.18)';
export const RAIL_HOVER_BG = 'rgba(88,166,255,0.08)';
export const RAIL_GLASS: React.CSSProperties = {
    background: 'var(--nx-glass-bg-strong)',
    backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
    WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
    border: '1px solid var(--nx-glass-border)',
    boxShadow: 'var(--nx-glass-shadow)',
};
export const RailPopover = React.forwardRef<HTMLDivElement, {
    x: number;
    y: number;
    label: string;
    role?: 'menu' | 'dialog';
    minWidth?: number;
    children: React.ReactNode;
    dataUi?: string;
    onPointerEnter?: React.PointerEventHandler<HTMLDivElement>;
    onPointerLeave?: React.PointerEventHandler<HTMLDivElement>;
    onPointerDown?: React.PointerEventHandler<HTMLDivElement>;
    onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
    onBlur?: React.FocusEventHandler<HTMLDivElement>;
    onTabOut?: (dir: 1 | -1) => void;
}>(function RailPopover({ x, y, label, role = 'menu', minWidth = 200, children, dataUi, onPointerEnter, onPointerLeave, onPointerDown, onKeyDown, onBlur, onTabOut }, ref) {
    const innerRef = useRef<HTMLDivElement | null>(null);
    const [top, setTop] = useState(y);
    const [left, setLeft] = useState(x);
    useLayoutEffect(() => {
        const el = innerRef.current;
        if (!el || typeof window === 'undefined') {
            setTop(y);
            setLeft(x);
            return;
        }
        const r = el.getBoundingClientRect();
        setTop(Math.max(POP_MARGIN, Math.min(y, window.innerHeight - r.height - POP_MARGIN)));
        setLeft(Math.max(POP_MARGIN, Math.min(x, window.innerWidth - r.width - POP_MARGIN)));
    }, [x, y]);
    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        const box = innerRef.current;
        const k = e.key;
        if (box && (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End')) {
            const items = railMenuItems(box);
            if (items.length > 0) {
                const all = railFocusables(box);
                const pos = indexOfTarget(all, e.target);
                const order = items.map((el) => all.indexOf(el));
                const n = items.length;
                let next: number;
                if (k === 'Home')
                    next = 0;
                else if (k === 'End')
                    next = n - 1;
                else if (k === 'ArrowDown') {
                    const j = order.findIndex((i) => i > pos);
                    next = j < 0 ? 0 : j;
                }
                else {
                    let j = -1;
                    order.forEach((i, q) => { if (i < pos)
                        j = q; });
                    next = j < 0 ? n - 1 : j;
                }
                e.preventDefault();
                e.stopPropagation();
                items[next].focus();
                return;
            }
        }
        if (box && k === 'Tab' && onTabOut) {
            const f = railFocusables(box);
            const at = indexOfTarget(f, e.target);
            if (at >= 0 && (e.shiftKey ? at === 0 : at === f.length - 1)) {
                e.preventDefault();
                e.stopPropagation();
                onTabOut(e.shiftKey ? -1 : 1);
                return;
            }
        }
        if (k.startsWith('Arrow'))
            e.stopPropagation();
        onKeyDown?.(e);
    };
    return (<div ref={(el) => {
            innerRef.current = el;
            if (typeof ref === 'function')
                ref(el);
            else if (ref)
                ref.current = el;
        }} role={role} aria-label={label} data-hotkey-scope="menu" {...(dataUi ? { [UI_ATTR]: dataUi } : {})} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave} onPointerDown={onPointerDown} onKeyDown={handleKeyDown} onBlur={onBlur} style={{
            position: 'fixed',
            left,
            top,
            zIndex: 200,
            minWidth,
            maxHeight: `calc(100vh - ${POP_MARGIN * 2}px)`,
            overflowY: 'auto',
            padding: 4,
            borderRadius: radius.lg + 2,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            ...RAIL_GLASS,
        }}>
      {children}
    </div>);
});
export interface RailMenuTool {
    tool: string;
    icon: React.ReactNode;
    label: string;
    hint?: string;
    active: boolean;
    favorite: boolean;
}
const rowStyle = (active: boolean): React.CSSProperties => ({
    flex: 1,
    minWidth: 0,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '6px 8px',
    border: 'none',
    borderRadius: radius.md,
    background: active ? RAIL_ACTIVE_BG : 'transparent',
    color: active ? cssVars.blue : cssVars.text,
    cursor: 'pointer',
    fontSize: 12,
    fontFamily: 'inherit',
    textAlign: 'left',
});
export function RailToolMenu({ tools, onChoose, onToggleFavorite, children }: {
    tools: RailMenuTool[];
    onChoose: (tool: string) => void;
    onToggleFavorite: (tool: string) => void;
    children?: React.ReactNode;
}) {
    const t = useTranslations('common');
    return (<>
      {tools.map((it) => (<div key={it.tool} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <button type="button" role="menuitem" aria-label={it.hint ? `${it.label} — ${it.hint}` : it.label} aria-current={it.active ? 'true' : undefined} {...{ [UI_ATTR]: railToolUiId(it.tool) }} onClick={() => onChoose(it.tool)} onMouseEnter={(e) => { if (!it.active)
            e.currentTarget.style.background = RAIL_HOVER_BG; }} onMouseLeave={(e) => { if (!it.active)
            e.currentTarget.style.background = 'transparent'; }} style={rowStyle(it.active)}>
            <span aria-hidden style={{ display: 'inline-flex', width: 18, justifyContent: 'center', flexShrink: 0 }}>{it.icon}</span>
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.label}</span>
          </button>
          <button type="button" aria-pressed={it.favorite} aria-label={t(it.favorite ? 'drawingFav.unstar' : 'drawingFav.star', { tool: it.label })} title={t(it.favorite ? 'drawingFav.unstar' : 'drawingFav.star', { tool: it.label })} {...{ [UI_ATTR]: railStarUiId(it.tool) }} onClick={() => onToggleFavorite(it.tool)} style={{
                width: 28, height: 28, flexShrink: 0,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                border: 'none', borderRadius: radius.md, background: 'transparent', cursor: 'pointer',
                color: it.favorite ? cssVars.amber : cssVars.textMuted,
            }}>
            <Star size={13} fill={it.favorite ? 'currentColor' : 'none'} aria-hidden/>
          </button>
        </div>))}
      {children}
      <p style={{ margin: '4px 8px 2px', fontSize: 10.5, lineHeight: 1.4, color: cssVars.textMuted, maxWidth: 220 }}>
        {t('drawingFav.starHint')}
      </p>
    </>);
}
const DotIcon = ({ size = 15 }: {
    size?: number;
}) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="3.5" fill="currentColor"/></svg>);
export function RailCursorMenu({ crosshair, onChange, tv = false, kind, onChoose }: {
    crosshair: boolean;
    onChange: (crosshair: boolean) => void;
    tv?: boolean;
    kind?: RailCursorKind;
    onChoose?: (kind: RailCursorKind) => void;
}) {
    const t = useTranslations('common');
    if (tv) {
        const checkedKind: RailCursorKind = kind ?? (crosshair ? 'cross' : 'arrow');
        const tvOpts: {
            k: RailCursorKind;
            label: string;
            icon: React.ReactNode;
            ui: string;
        }[] = [
            { k: 'cross', label: t('drawingFav.cursorCross'), icon: <Crosshair size={15}/>, ui: 'draw.cursor.cross' },
            { k: 'dot', label: t('drawingFav.cursorDot'), icon: <DotIcon />, ui: RAIL_UI.cursorDot },
            { k: 'arrow', label: t('drawingFav.cursorArrow'), icon: <MousePointer2 size={15}/>, ui: 'draw.cursor.arrow' },
            { k: 'eraser', label: t('drawingFav.cursorEraser'), icon: <Eraser size={15}/>, ui: RAIL_UI.eraser },
        ];
        return (<>
        {tvOpts.map(({ k, label, icon, ui }) => {
                const checked = checkedKind === k;
                return (<button key={ui} type="button" role="menuitemradio" aria-checked={checked} aria-label={label} {...{ [UI_ATTR]: ui }} onClick={() => onChoose?.(k)} style={rowStyle(checked)}>
              <span aria-hidden style={{ display: 'inline-flex', width: 18, justifyContent: 'center' }}>{icon}</span>
              <span>{label}</span>
            </button>);
            })}
      </>);
    }
    const opts = [
        { on: true, label: t('drawingFav.cursorCross'), Icon: Crosshair, ui: 'draw.cursor.cross' },
        { on: false, label: t('drawingFav.cursorArrow'), Icon: MousePointer2, ui: 'draw.cursor.arrow' },
    ];
    return (<>
      {opts.map(({ on, label, Icon, ui }) => {
            const checked = crosshair === on;
            return (<button key={ui} type="button" role="menuitemradio" aria-checked={checked} aria-label={label} {...{ [UI_ATTR]: ui }} onClick={() => onChange(on)} style={rowStyle(checked)}>
            <span aria-hidden style={{ display: 'inline-flex', width: 18, justifyContent: 'center' }}><Icon size={15}/></span>
            <span>{label}</span>
          </button>);
        })}
    </>);
}
export interface RailClearDialogProps {
    symbol: string;
    count: number;
    skippedLocked: number;
    legacyCount: number;
    includeLegacy: boolean;
    onIncludeLegacy: (include: boolean) => void;
    undoKey?: string;
    onCancel: () => void;
    onConfirm: () => void;
}
const CLEAR_BACKDROP = 'rgba(0,0,0,0.6)';
export function RailClearDialog({ symbol, count, skippedLocked, legacyCount, includeLegacy, onIncludeLegacy, undoKey, onCancel, onConfirm, }: RailClearDialogProps) {
    const t = useTranslations('common');
    const titleId = useId();
    const descId = useId();
    const boxRef = useRef<HTMLDivElement | null>(null);
    const cancelRef = useRef<HTMLButtonElement | null>(null);
    const downOnBackdrop = useRef(false);
    const upOnBackdrop = useRef(false);
    useEffect(() => {
        const prev = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
        cancelRef.current?.focus({ preventScroll: true });
        return () => { if (prev && typeof prev.focus === 'function')
            prev.focus({ preventScroll: true }); };
    }, []);
    const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            onCancel();
            return;
        }
        if (e.key === 'Tab') {
            const f = railFocusables(boxRef.current);
            if (f.length === 0)
                return;
            const at = indexOfTarget(f, e.target);
            if (e.shiftKey ? at <= 0 : at === f.length - 1) {
                e.preventDefault();
                f[e.shiftKey ? f.length - 1 : 0].focus();
            }
            return;
        }
        e.stopPropagation();
    };
    const has = count > 0;
    return (<div data-hotkey-scope="menu" {...{ [UI_ATTR]: RAIL_UI.clearDialog }} onPointerDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget; upOnBackdrop.current = false; }} onPointerUp={(e) => { upOnBackdrop.current = e.target === e.currentTarget; }} onMouseDown={(e) => { if (e.target === e.currentTarget)
        e.preventDefault(); }} onClick={(e) => {
            const close = downOnBackdrop.current && upOnBackdrop.current && e.target === e.currentTarget;
            downOnBackdrop.current = false;
            upOnBackdrop.current = false;
            if (close)
                onCancel();
        }} style={{
            position: 'fixed', inset: 0, zIndex: 600,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: CLEAR_BACKDROP, padding: 16,
        }}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId} data-hotkey-capture="" tabIndex={-1} onKeyDown={onKeyDown} style={{
            ...RAIL_GLASS,
            width: 'min(380px, 100%)',
            borderRadius: radius.lg + 2,
            padding: '16px 16px 14px',
            color: cssVars.text,
            fontFamily: 'inherit',
            display: 'flex', flexDirection: 'column', gap: 10,
        }}>
        <h2 id={titleId} style={{ margin: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>
          {t('drawingFav.clear.title')}
        </h2>
        <div id={descId} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, lineHeight: 1.45 }}>
          <p style={{ margin: 0, color: cssVars.text }}>
            {has ? t('drawingFav.clear.question', { count, symbol }) : t('drawingFav.clear.nothing', { symbol })}
          </p>
          <p style={{ margin: 0, color: cssVars.textSec, fontSize: 12 }}>{t('drawingFav.clear.keepOthers')}</p>
          {skippedLocked > 0 && (<p style={{ margin: 0, color: cssVars.textSec, fontSize: 12 }}>{t('drawingFav.clear.keepLocked', { count: skippedLocked })}</p>)}
        </div>
        {legacyCount > 0 && (<label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, lineHeight: 1.4, color: cssVars.textSec, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeLegacy} onChange={(e) => onIncludeLegacy(e.target.checked)} style={{ marginTop: 2, accentColor: cssVars.blue, cursor: 'pointer' }}/>
            <span>{t('drawingFav.clear.legacy', { count: legacyCount })}</span>
          </label>)}
        {has && (<p style={{ margin: 0, color: cssVars.textMuted, fontSize: 11.5 }}>
            {undoKey ? t('drawingFav.clear.undoHint', { key: undoKey }) : t('drawingFav.clear.undoHintNoKey')}
          </p>)}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 2 }}>
          <button ref={cancelRef} type="button" onClick={onCancel} style={{ ...styles.buttonSecondary, padding: '7px 14px', fontFamily: 'inherit' }}>
            {t('drawingFav.clear.cancel')}
          </button>
          <button type="button" onClick={onConfirm} disabled={!has} style={{
            ...styles.buttonDanger,
            color: cssVars.redText,
            padding: '7px 14px',
            fontFamily: 'inherit',
            opacity: has ? 1 : 0.45,
            cursor: has ? 'pointer' : 'default',
        }}>
            {t('drawingFav.clear.confirm')}
          </button>
        </div>
      </div>
    </div>);
}
