'use client';
import React, { useRef, useCallback, useState, useEffect, useLayoutEffect, useContext, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, Clock, Crosshair, Eraser, Eye, EyeOff, GripHorizontal, Layers, Magnet, Lock, LockOpen, Pencil, Star, Zap, ZoomIn } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { planClearForSymbol, effectiveLockAll, useDrawingStore } from '@/stores/drawingStore';
import { useChartStore } from '@/stores/chartStore';
import { activeChartSymbolNow } from '@/stores/gridStore';
import { useDrawingFavoritesStore, selectFavoriteTools } from '@/stores/drawingFavoritesStore';
import { useTvDrawingRail } from '@/hooks/useTvDrawingFlags';
import { selectHideAll, selectLockAll, useDrawingViewStore } from '@/stores/drawingViewStore';
import { armZoomArea, chooseRailCursor, railCursorKind, selectCursorDot, selectEraser, selectZoomArea, useDrawingCursorStore, type RailCursorKind } from '@/stores/drawingCursorStore';
import { DrawingRailContext, TOUR_ATTR, UI_ATTR } from '@/lib/frame/contract';
import { RAIL_UI, availableGroupTools, groupOfTool, railGroupButtonTool, railGroupLabelKey, railGroupUiId, railGroupsFor, railToolUiId, type RailGroupId, } from '@/lib/drawingRailGroups';
import { RAIL_ACTIVE_BG, RAIL_HOVER_BG, RailClearDialog, RailCursorMenu, RailPopover, RailToolMenu, isRailFocusable, railFocusables, type RailMenuTool } from './DrawingRailMenus';
import { DrawingFavoritesBar, type FavBarItem } from './DrawingFavoritesBar';
import { useFinePointer, useTouchPointer } from '@/hooks/useFinePointer';
import { useHotkeyLabels } from '@/hooks/useHotkeyLabels';
import type { ActiveDrawingTool as DrawingTool, DrawingStyle, ZoneType } from '@/stores/drawingStore';
import { ZONE_COLORS } from '@/stores/drawingStore';
import { cssVars, radius } from '@/lib/designTokens';
import { vpAnchoredUiEnabled } from '@/lib/volumeProfileTool';
import { FIB_EXTENSION_ENABLED } from '@/lib/tvParityFlags';
import { DRAWING_TOOLS_V2_ENABLED } from '@/lib/drawingToolsV2Flags';
import { useV3ToolTables } from '@/components/drawingTools/useV3ToolTables';
import { DRAWING_STYLE_KEY, TOOLBAR_ZONE_TYPES, drawingToolClickHintKey, drawingToolLabelKey, drawingToolShortLabelKey, zoneTypeLabelKey, } from '@/lib/drawingToolLabels';
const T = {
    bg: cssVars.bg,
    border: cssVars.border,
    active: cssVars.blue,
    activeBg: RAIL_ACTIVE_BG,
    hoverBg: RAIL_HOVER_BG,
    text: cssVars.textSec,
    textHover: cssVars.text,
    danger: cssVars.red,
    dangerBg: 'rgba(248,81,73,0.10)',
    divider: cssVars.surfaceHover,
    radius: '5px',
    btnSize: 38,
};
export const POS_STORAGE_KEY = 'tpopen_drawtoolbar_pos_v2';
export const LEGACY_POS_STORAGE_KEY = 'tpopen_drawtoolbar_pos_v1';
const POS_MARGIN = 8;
const DOCK_LEFT = 8;
const DOCK_TOP = 8;
const clampPos = (x: number, y: number, w: number, h: number) => ({
    x: Math.min(Math.max(x, POS_MARGIN), Math.max(POS_MARGIN, window.innerWidth - w - POS_MARGIN)),
    y: Math.min(Math.max(y, POS_MARGIN), Math.max(POS_MARGIN, window.innerHeight - h - POS_MARGIN)),
});
const MIN_VISIBLE_H = 140;
const SCROLLBAR_GUTTER = 8;
export const RAIL_HOVER_OPEN_MS = 150;
export const RAIL_HOVER_CLOSE_MS = 200;
const STYLE_INLINE_EXTRA = 124;
const RAIL_KEY_IDS = ['view.toggleCrosshair'] as const;
const RAIL_KEY_IDS_TV = ['view.toggleCrosshair', 'drawing.hideAll', 'drawing.undo', 'drawing.redo'] as const;
type RailKeyId = (typeof RAIL_KEY_IDS_TV)[number];
type FlyoutKind = 'group' | 'cursor' | 'style';
type FlyoutVia = 'click' | 'hover' | 'key';
const SCROLL_CSS = `
.nx-drawtb-scroll::-webkit-scrollbar { width: 4px }
.nx-drawtb-scroll::-webkit-scrollbar-track { background: transparent }
.nx-drawtb-scroll::-webkit-scrollbar-thumb { background: var(--nx-border); border-radius: 2px }
@supports not selector(::-webkit-scrollbar) {
  .nx-drawtb-scroll { scrollbar-width: thin; scrollbar-color: var(--nx-border) transparent }
}
`;
const portalToBody = (node: React.ReactNode): React.ReactNode => createPortal(node, document.body) as unknown as React.ReactNode;
const FadeChevron: React.FC<{
    dir: 'up' | 'down';
}> = ({ dir }) => (<svg width={10} height={6} viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
    {dir === 'up' ? <polyline points="1,5 5,1 9,5"/> : <polyline points="1,1 5,5 9,1"/>}
  </svg>);
const Ic = {
    Cursor: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 3l14 9-7 1-4 6z"/>
    </svg>),
    HLine: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
      <line x1="2" y1="12" x2="22" y2="12"/>
      <line x1="2" y1="9" x2="2" y2="15"/>
      <line x1="22" y1="9" x2="22" y2="15"/>
    </svg>),
    VLine: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
      <line x1="12" y1="2" x2="12" y2="22"/>
      <line x1="9" y1="2" x2="15" y2="2"/>
      <line x1="9" y1="22" x2="15" y2="22"/>
    </svg>),
    Crossline: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
      <line x1="2" y1="12" x2="22" y2="12"/>
      <line x1="12" y1="2" x2="12" y2="22"/>
      <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/>
    </svg>),
    Trendline: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
      <line x1="4" y1="20" x2="20" y2="4"/>
      <circle cx="4" cy="20" r="1.5" fill="currentColor" stroke="none"/>
      <circle cx="20" cy="4" r="1.5" fill="currentColor" stroke="none"/>
    </svg>),
    Ray: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
      <line x1="4" y1="20" x2="22" y2="4"/>
      <circle cx="4" cy="20" r="1.5" fill="currentColor" stroke="none"/>
      <polyline points="17,3 22,4 21,9" strokeWidth={1.8} fill="none"/>
    </svg>),
    Extended: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
      <line x1="2" y1="22" x2="22" y2="2"/>
      <line x1="2" y1="19" x2="2" y2="22" strokeDasharray="0"/>
      <line x1="22" y1="2" x2="22" y2="5" strokeDasharray="0"/>
    </svg>),
    Rectangle: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="6" width="16" height="12" rx="1"/>
      <circle cx="4" cy="6" r="1.5" fill="currentColor" stroke="none"/>
      <circle cx="20" cy="18" r="1.5" fill="currentColor" stroke="none"/>
    </svg>),
    Fibonacci: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
      <line x1="3" y1="20" x2="21" y2="20"/>
      <line x1="3" y1="15" x2="21" y2="15"/>
      <line x1="3" y1="12" x2="21" y2="12"/>
      <line x1="3" y1="9" x2="21" y2="9"/>
      <line x1="3" y1="4" x2="21" y2="4"/>
      <line x1="3" y1="4" x2="3" y2="20" strokeWidth={1.8}/>
    </svg>),
    FibExtension: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3,20 8,8 11,14" strokeWidth={1.8}/>
      <line x1="11" y1="14" x2="21" y2="14"/>
      <line x1="11" y1="9" x2="21" y2="9"/>
      <line x1="11" y1="4" x2="21" y2="4"/>
    </svg>),
    Arrow: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="19" x2="19" y2="5"/>
      <polyline points="10,5 19,5 19,14"/>
    </svg>),
    Measure: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
      <line x1="4" y1="12" x2="20" y2="12"/>
      <line x1="4" y1="8" x2="4" y2="16"/>
      <line x1="20" y1="8" x2="20" y2="16"/>
      <line x1="12" y1="9" x2="12" y2="15" strokeDasharray="2,2"/>
    </svg>),
    LongPos: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      
      <rect x="3" y="4" width="18" height="6" rx="1" fill="#3FB950" fillOpacity={0.18} stroke="#3FB950"/>
      <line x1="3" y1="12" x2="21" y2="12" stroke="#8B79D4" strokeWidth={2}/>
      <rect x="3" y="14" width="18" height="6" rx="1" fill="#F85149" fillOpacity={0.18} stroke="#F85149"/>
    </svg>),
    ShortPos: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      
      <rect x="3" y="4" width="18" height="6" rx="1" fill="#F85149" fillOpacity={0.18} stroke="#F85149"/>
      <line x1="3" y1="12" x2="21" y2="12" stroke="#8B79D4" strokeWidth={2}/>
      <rect x="3" y="14" width="18" height="6" rx="1" fill="#3FB950" fillOpacity={0.18} stroke="#3FB950"/>
    </svg>),
    VolumeProfile: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      
      <line x1="4" y1="4" x2="4" y2="20"/>
      <line x1="4" y1="6" x2="13" y2="6"/>
      <line x1="4" y1="10" x2="20" y2="10"/>
      <line x1="4" y1="14" x2="10" y2="14"/>
      <line x1="4" y1="18" x2="16" y2="18"/>
    </svg>),
    AnchoredVolumeProfile: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="3" x2="5" y2="21"/>
      <circle cx="5" cy="12" r="2" fill="currentColor" stroke="none"/>
      <line x1="9" y1="7" x2="15" y2="7"/>
      <line x1="9" y1="11" x2="21" y2="11"/>
      <line x1="9" y1="15" x2="13" y2="15"/>
      <line x1="9" y1="19" x2="17" y2="19"/>
    </svg>),
    AutoAnchoredVolumeProfile: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="9" x2="5" y2="21"/>
      <path d="M6.5 2.5 3.5 6.5h3l-2 3.5" strokeWidth={1.4}/>
      <line x1="9" y1="9" x2="15" y2="9"/>
      <line x1="9" y1="13" x2="21" y2="13"/>
      <line x1="9" y1="17" x2="13" y2="17"/>
      <line x1="9" y1="21" x2="17" y2="21"/>
    </svg>),
    ParallelChannel: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
      <line x1="3" y1="16" x2="19" y2="4"/>
      <line x1="5" y1="22" x2="21" y2="10"/>
      <circle cx="3" cy="16" r="1.5" fill="currentColor" stroke="none"/>
      <circle cx="19" cy="4" r="1.5" fill="currentColor" stroke="none"/>
      <circle cx="21" cy="10" r="1.5" fill="currentColor" stroke="none"/>
    </svg>),
    Pitchfork: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      
      <line x1="3" y1="12" x2="11" y2="12"/>
      <line x1="11" y1="4" x2="11" y2="20"/>
      <line x1="11" y1="4" x2="21" y2="4"/>
      <line x1="11" y1="12" x2="21" y2="12"/>
      <line x1="11" y1="20" x2="21" y2="20"/>
      <circle cx="3" cy="12" r="1.6" fill="currentColor" stroke="none"/>
    </svg>),
    Pitchfan: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      
      <line x1="4" y1="20" x2="21" y2="4"/>
      <line x1="4" y1="20" x2="21" y2="10"/>
      <line x1="4" y1="20" x2="21" y2="16"/>
      <line x1="20" y1="3" x2="20" y2="18" strokeWidth={1.2}/>
      <circle cx="4" cy="20" r="1.6" fill="currentColor" stroke="none"/>
    </svg>),
    AnchoredVwap: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      
      <circle cx="4" cy="18" r="1.8" fill="currentColor" stroke="none"/>
      <path d="M4 18 C 9 16, 13 11, 21 5"/>
      <line x1="4" y1="3" x2="4" y2="18" strokeWidth={1.1} strokeDasharray="2,2"/>
    </svg>),
    Brush: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.5 3.5 12.2 11.8"/>
      <path d="M12.2 11.8c1.9.3 2.9 1.8 2.5 3.6-.7 2.9-4 4.7-10.7 4.5 2.1-1.2 2.6-2.5 2.9-4.3.4-2.3 2.5-4.1 5.3-3.8z"/>
    </svg>),
    TextNote: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="2"/>
      <line x1="8" y1="9" x2="16" y2="9"/>
      <line x1="12" y1="9" x2="12" y2="16"/>
    </svg>),
    Triangle: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4 21 20H3z"/>
      <circle cx="12" cy="4" r="1.5" fill="currentColor" stroke="none"/>
      <circle cx="21" cy="20" r="1.5" fill="currentColor" stroke="none"/>
      <circle cx="3" cy="20" r="1.5" fill="currentColor" stroke="none"/>
    </svg>),
    Ellipse: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="12" cy="12" rx="9" ry="6"/>
    </svg>),
    Polygon: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 8 12 3l8 6-3 11H7z"/>
      <circle cx="5" cy="8" r="1.4" fill="currentColor" stroke="none"/>
      <circle cx="12" cy="3" r="1.4" fill="currentColor" stroke="none"/>
      <circle cx="20" cy="9" r="1.4" fill="currentColor" stroke="none"/>
      <circle cx="17" cy="20" r="1.4" fill="currentColor" stroke="none"/>
      <circle cx="7" cy="20" r="1.4" fill="currentColor" stroke="none"/>
    </svg>),
    FibFan: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="20" x2="21" y2="3"/>
      <line x1="3" y1="20" x2="21" y2="9"/>
      <line x1="3" y1="20" x2="21" y2="14"/>
      <line x1="3" y1="20" x2="21" y2="20"/>
      <line x1="16" y1="7" x2="16" y2="20" strokeDasharray="2,2" strokeWidth={1.1}/>
      <circle cx="3" cy="20" r="1.6" fill="currentColor" stroke="none"/>
    </svg>),
    ElliottImpulse: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="2,21 7,13 10,17 16,6 18,10 22,3"/>
      <circle cx="7" cy="13" r="1.3" fill="currentColor" stroke="none"/>
      <circle cx="16" cy="6" r="1.3" fill="currentColor" stroke="none"/>
      <circle cx="22" cy="3" r="1.3" fill="currentColor" stroke="none"/>
    </svg>),
    ElliottCorrection: () => (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3,4 10,15 14,9 21,20"/>
      <circle cx="10" cy="15" r="1.3" fill="currentColor" stroke="none"/>
      <circle cx="14" cy="9" r="1.3" fill="currentColor" stroke="none"/>
      <circle cx="21" cy="20" r="1.3" fill="currentColor" stroke="none"/>
    </svg>),
    Pencil: () => (<svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9"/>
      <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4 12.5-12.5z"/>
    </svg>),
    Trash: () => (<svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3,6 5,6 21,6"/>
      <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
      <path d="M10 11v6M14 11v6M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/>
    </svg>),
    Undo: () => (<svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7v6h6"/>
      <path d="M21 17a9 9 0 00-9-9 9 9 0 00-6.7 3L3 13"/>
    </svg>),
    Redo: () => (<svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 7v6h-6"/>
      <path d="M3 17a9 9 0 019-9 9 9 0 016.7 3L21 13"/>
    </svg>),
    Eye: () => (<svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>),
    EyeOff: () => (<svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/>
      <line x1="1" y1="1" x2="23" y2="23"/>
    </svg>),
    Close: () => (<svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>),
    StyleSolid: () => (<svg width={28} height={10} viewBox="0 0 28 10">
      <line x1="2" y1="5" x2="26" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </svg>),
    StyleDashed: () => (<svg width={28} height={10} viewBox="0 0 28 10">
      <line x1="2" y1="5" x2="26" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="5,3"/>
    </svg>),
    StyleDotted: () => (<svg width={28} height={10} viewBox="0 0 28 10">
      <line x1="2" y1="5" x2="26" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="2,3"/>
    </svg>),
};
const Tip: React.FC<{
    label: string;
    children: React.ReactNode;
    off?: boolean;
}> = ({ label, children, off = false }) => {
    const wrapRef = useRef<HTMLDivElement>(null);
    const [tipAt, setTipAt] = useState<{
        x: number;
        y: number;
    } | null>(null);
    return (<div ref={wrapRef} style={{ position: 'relative', display: 'flex' }} onMouseEnter={() => {
            const r = wrapRef.current?.getBoundingClientRect();
            if (r)
                setTipAt({ x: r.right + 6, y: r.top + r.height / 2 });
        }} onMouseLeave={() => setTipAt(null)} onMouseDown={() => setTipAt(null)}>
      {children}
      
      {tipAt && !off && portalToBody(<div style={{
                position: 'fixed',
                left: tipAt.x,
                top: tipAt.y,
                transform: 'translateY(-50%)',
                background: cssVars.surface,
                color: cssVars.text,
                border: `1px solid ${T.border}`,
                borderRadius: T.radius,
                padding: '5px 10px',
                fontSize: 11,
                fontFamily: 'inherit',
                whiteSpace: 'nowrap',
                pointerEvents: 'none',
                zIndex: 9999,
                boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
            }}>
          {label}
        </div>)}
    </div>);
};
interface BtnProps {
    tool: DrawingTool;
    active: boolean;
    icon: React.ReactNode;
    label: string;
    onSelect: (t: DrawingTool) => void;
    uiId?: string;
    tipOff?: boolean;
}
const ToolBtn: React.FC<BtnProps> = ({ tool, active, icon, label, onSelect, uiId, tipOff }) => {
    const [hov, setHov] = useState(false);
    return (<Tip label={label} off={tipOff}>
      <button onClick={() => onSelect(tool)} aria-label={label} {...(uiId ? { [UI_ATTR]: uiId } : {})} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{
            width: T.btnSize,
            height: T.btnSize,
            border: 'none',
            borderRadius: T.radius,
            background: active ? T.activeBg : hov ? T.hoverBg : 'transparent',
            color: active ? T.active : hov ? T.textHover : T.text,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.15s, color 0.15s',
            outline: active ? `1.5px solid ${T.active}` : 'none',
            outlineOffset: '-1.5px',
        }}>
        {icon}
      </button>
    </Tip>);
};
const Divider = () => (<div style={{ height: 1, background: T.divider, margin: '3px 4px' }}/>);
const SectionLabel: React.FC<{
    text: string;
}> = ({ text }) => (<div style={{
        fontSize: 9,
        fontFamily: 'inherit',
        color: cssVars.textMuted,
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
        padding: '2px 4px',
        userSelect: 'none',
    }}>
    {text}
  </div>);
const ColorSwatch: React.FC<{
    color: string;
    onChange: (c: string) => void;
}> = ({ color, onChange }) => {
    const t = useTranslations('common');
    const inputRef = useRef<HTMLInputElement>(null);
    const [hov, setHov] = useState(false);
    const pickingRef = useRef(false);
    useEffect(() => {
        const el = inputRef.current;
        if (!el || typeof el.addEventListener !== 'function')
            return;
        const onCommit = () => {
            if (!pickingRef.current)
                return;
            pickingRef.current = false;
            el.blur();
        };
        const onWinFocus = (ev: Event) => { if (ev.target === window)
            onCommit(); };
        el.addEventListener('change', onCommit);
        window.addEventListener('focus', onWinFocus);
        return () => {
            el.removeEventListener('change', onCommit);
            window.removeEventListener('focus', onWinFocus);
        };
    }, []);
    return (<Tip label={t('chart.drawing.bar.lineColor')}>
      
      <button type="button" aria-label={t('chart.drawing.bar.lineColor')} onClick={() => {
            const el = inputRef.current;
            if (!el)
                return;
            pickingRef.current = true;
            el.focus({ preventScroll: true });
            el.click();
        }} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{
            position: 'relative',
            width: T.btnSize,
            height: T.btnSize,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            border: 'none',
            padding: 0,
            borderRadius: T.radius,
            background: hov ? T.hoverBg : 'transparent',
            transition: 'background 0.15s',
        }}>
        <div style={{
            width: 22,
            height: 22,
            borderRadius: 3,
            background: color,
            border: `2px solid rgba(255,255,255,0.15)`,
            boxShadow: hov ? `0 0 0 2px ${color}55` : 'none',
            transition: 'box-shadow 0.15s',
        }}/>
        <input ref={inputRef} type="color" value={color} tabIndex={-1} aria-hidden onChange={(e) => onChange(e.target.value)} style={{ position: 'absolute', opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}/>
      </button>
    </Tip>);
};
const WidthStepper: React.FC<{
    value: number;
    onChange: (v: number) => void;
}> = ({ value, onChange }) => {
    const t = useTranslations('common');
    const [hov, setHov] = useState(false);
    return (<Tip label={t('chart.drawing.bar.lineWidth', { n: value })}>
      <div onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{
            width: T.btnSize,
            height: T.btnSize,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: T.radius,
            background: hov ? T.hoverBg : 'transparent',
            transition: 'background 0.15s',
            gap: 2,
            flexDirection: 'column',
        }}>
        <button onClick={() => onChange(Math.min(6, value + 1))} aria-label={t('chart.drawing.bar.lineWidthUp')} style={{
            border: 'none', background: 'transparent', color: T.text,
            cursor: 'pointer', padding: 0, lineHeight: 1, fontSize: 10,
        }}>▲</button>
        <div style={{
            width: 22,
            height: value,
            background: cssVars.text,
            borderRadius: value / 2,
            minHeight: 1,
        }}/>
        <button onClick={() => onChange(Math.max(1, value - 1))} aria-label={t('chart.drawing.bar.lineWidthDown')} style={{
            border: 'none', background: 'transparent', color: T.text,
            cursor: 'pointer', padding: 0, lineHeight: 1, fontSize: 10,
        }}>▼</button>
      </div>
    </Tip>);
};
const STYLES: {
    style: DrawingStyle;
    icon: React.ReactNode;
}[] = [
    { style: 'solid', icon: <Ic.StyleSolid /> },
    { style: 'dashed', icon: <Ic.StyleDashed /> },
    { style: 'dotted', icon: <Ic.StyleDotted /> },
];
const StyleSelector: React.FC<{
    value: DrawingStyle;
    onChange: (s: DrawingStyle) => void;
}> = ({ value, onChange }) => {
    const t = useTranslations('common');
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
    {STYLES.map(({ style, icon }) => {
            const active = value === style;
            return (<Tip key={style} label={t(DRAWING_STYLE_KEY[style])}>
          <button onClick={() => onChange(style)} aria-label={t(DRAWING_STYLE_KEY[style])} style={{
                    width: T.btnSize,
                    height: 26,
                    border: 'none',
                    borderRadius: T.radius,
                    background: active ? T.activeBg : 'transparent',
                    color: active ? T.active : T.text,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    outline: active ? `1.5px solid ${T.active}` : 'none',
                    outlineOffset: '-1.5px',
                    transition: 'background 0.15s, color 0.15s',
                }}>
            {icon}
          </button>
        </Tip>);
        })}
  </div>);
};
export const RailStyleControls: React.FC = () => {
    const activeColor = useDrawingStore((s) => s.activeColor);
    const setActiveColor = useDrawingStore((s) => s.setActiveColor);
    const activeLineWidth = useDrawingStore((s) => s.activeLineWidth);
    const setActiveLineWidth = useDrawingStore((s) => s.setActiveLineWidth);
    const activeStyle = useDrawingStore((s) => s.activeStyle);
    const setActiveStyle = useDrawingStore((s) => s.setActiveStyle);
    return (<div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: 2 }}>
      <ColorSwatch color={activeColor} onChange={setActiveColor}/>
      <WidthStepper value={activeLineWidth} onChange={setActiveLineWidth}/>
      <StyleSelector value={activeStyle} onChange={setActiveStyle}/>
    </div>);
};
const barBtnStyle = (on: boolean): React.CSSProperties => ({
    width: T.btnSize, height: T.btnSize,
    border: 'none', borderRadius: T.radius,
    background: on ? T.activeBg : 'transparent',
    color: on ? T.active : T.text,
    cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    transition: 'background 0.15s, color 0.15s',
});
const StickyToggle: React.FC<{
    uiId?: string;
}> = ({ uiId }) => {
    const t = useTranslations('common');
    const stickyMode = useDrawingStore((s) => s.stickyMode);
    const setStickyMode = useDrawingStore((s) => s.setStickyMode);
    const label = stickyMode ? t('chart.drawing.stickyOn') : t('chart.drawing.stickyOff');
    return (<Tip label={label}>
      <button onClick={() => setStickyMode(!stickyMode)} aria-pressed={stickyMode} aria-label={label} {...(uiId ? { [UI_ATTR]: uiId } : {})} style={barBtnStyle(stickyMode)} onMouseEnter={(e) => { if (!stickyMode)
        e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (!stickyMode)
        e.currentTarget.style.background = 'transparent'; }}>
        <span style={{ position: 'relative', width: 16, height: 16, display: 'inline-flex' }}>
          <Lock size={14} style={{ position: 'absolute', top: 0, left: 0 }}/>
          <Pencil size={9} style={{ position: 'absolute', bottom: -2, right: -3 }}/>
        </span>
      </button>
    </Tip>);
};
const MagnetControl: React.FC<{
    uiId?: string;
}> = ({ uiId }) => {
    const t = useTranslations('common');
    const magnetMode = useDrawingStore((s) => s.magnetMode);
    const setMagnetMode = useDrawingStore((s) => s.setMagnetMode);
    const [menuAt, setMenuAt] = useState<{
        x: number;
        y: number;
    } | null>(null);
    const lastMagnetRef = useRef<'weak' | 'strong'>(magnetMode === 'strong' ? 'strong' : 'weak');
    const magnetHoldRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const magnetHeldRef = useRef(false);
    const btnRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!menuAt)
            return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setMenuAt(null); };
        const onDown = (e: PointerEvent) => {
            const n = e.target as Node | null;
            if (n && (menuRef.current?.contains(n) || btnRef.current?.contains(n)))
                return;
            setMenuAt(null);
        };
        window.addEventListener('keydown', onKey);
        document.addEventListener('pointerdown', onDown, true);
        return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown, true); };
    }, [menuAt]);
    useEffect(() => () => { if (magnetHoldRef.current)
        clearTimeout(magnetHoldRef.current); }, []);
    const stateLabel = magnetMode === 'off' ? t('chart.drawing.magnetOff') : magnetMode === 'weak' ? t('chart.drawing.magnetWeak') : t('chart.drawing.magnetStrong');
    return (<Tip label={`${stateLabel} · ${t('chart.drawing.magnetHold')}`}>
      <div style={{ position: 'relative' }}>
        <button ref={btnRef} aria-pressed={magnetMode !== 'off'} aria-label={stateLabel} aria-haspopup="menu" aria-expanded={menuAt !== null} {...(uiId ? { [UI_ATTR]: uiId } : {})} onPointerDown={() => {
            magnetHeldRef.current = false;
            magnetHoldRef.current = setTimeout(() => {
                magnetHeldRef.current = true;
                const r = btnRef.current?.getBoundingClientRect();
                setMenuAt(r ? { x: r.right + 8, y: r.top } : { x: 8, y: 8 });
            }, 450);
        }} onPointerUp={() => {
            if (magnetHoldRef.current) {
                clearTimeout(magnetHoldRef.current);
                magnetHoldRef.current = null;
            }
            if (magnetHeldRef.current)
                return;
            if (magnetMode === 'off') {
                setMagnetMode(lastMagnetRef.current);
            }
            else {
                lastMagnetRef.current = magnetMode;
                setMagnetMode('off');
            }
        }} onPointerLeave={() => {
            if (magnetHoldRef.current) {
                clearTimeout(magnetHoldRef.current);
                magnetHoldRef.current = null;
            }
        }} style={{
            ...barBtnStyle(magnetMode !== 'off'),
            opacity: magnetMode === 'weak' ? 0.75 : 1,
            transition: 'background 0.15s, color 0.15s, opacity 0.15s',
        }} onMouseEnter={(e) => { if (magnetMode === 'off')
        e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (magnetMode === 'off')
        e.currentTarget.style.background = 'transparent'; }}>
          <span style={{ position: 'relative', width: 16, height: 16, display: 'inline-flex' }}>
            <Magnet size={16} style={{ position: 'absolute', top: 0, left: 0 }}/>
            {magnetMode === 'strong' && (<Zap size={9} fill="currentColor" style={{ position: 'absolute', bottom: -2, right: -4 }}/>)}
          </span>
        </button>
        {menuAt && portalToBody(<div ref={menuRef} role="menu" aria-label={t('chart.drawing.magnetHold')} style={{
                position: 'fixed', left: menuAt.x, top: menuAt.y, zIndex: 200,
                display: 'flex', flexDirection: 'column', gap: 2, padding: 4,
                borderRadius: 10, minWidth: 150,
                background: 'var(--nx-glass-bg-strong)',
                backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
                WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
                border: '1px solid var(--nx-glass-border)',
                boxShadow: 'var(--nx-glass-shadow)',
            }} onPointerLeave={() => setMenuAt(null)}>
            {(['weak', 'strong'] as const).map(m => (<button key={m} role="menuitemradio" aria-checked={magnetMode === m} aria-label={m === 'weak' ? t('chart.drawing.magnetWeak') : t('chart.drawing.magnetStrong')} onClick={() => { lastMagnetRef.current = m; setMagnetMode(m); setMenuAt(null); }} style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '6px 10px', border: 'none', borderRadius: 7,
                    background: magnetMode === m ? T.activeBg : 'transparent',
                    color: magnetMode === m ? T.active : T.text,
                    cursor: 'pointer', fontSize: 12, textAlign: 'left',
                    transition: 'background 0.15s, color 0.15s',
                }} onMouseEnter={(e) => { if (magnetMode !== m)
                e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (magnetMode !== m)
                e.currentTarget.style.background = 'transparent'; }}>
                <Magnet size={13}/>
                {m === 'strong' && <Zap size={10} fill="currentColor"/>}
                {m === 'weak' ? t('chart.drawing.magnetWeak') : t('chart.drawing.magnetStrong')}
              </button>))}
          </div>)}
      </div>
    </Tip>);
};
const ClearAllButton: React.FC<{
    onClear: () => void;
    uiId?: string;
}> = ({ onClear, uiId }) => {
    const t = useTranslations('common');
    const [hov, setHov] = useState(false);
    return (<Tip label={t('chart.drawing.bar.clearAll')}>
      <button onClick={onClear} aria-label={t('chart.drawing.bar.clearAll')} {...(uiId ? { [UI_ATTR]: uiId } : {})} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{
            width: T.btnSize,
            height: T.btnSize,
            border: 'none',
            borderRadius: T.radius,
            background: hov ? T.dangerBg : 'transparent',
            color: hov ? T.danger : T.text,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.15s, color 0.15s',
        }}>
        <Ic.Trash />
      </button>
    </Tip>);
};
type ToolDef = {
    tool: DrawingTool;
    icon: React.ReactNode;
};
const LINE_TOOLS: ToolDef[] = [
    { tool: 'hline', icon: <Ic.HLine /> },
    { tool: 'vline', icon: <Ic.VLine /> },
    { tool: 'crossline', icon: <Ic.Crossline /> },
    { tool: 'trendline', icon: <Ic.Trendline /> },
    { tool: 'ray', icon: <Ic.Ray /> },
    { tool: 'extended', icon: <Ic.Extended /> },
];
const SHAPE_TOOLS: ToolDef[] = [
    { tool: 'brush', icon: <Ic.Brush /> },
    { tool: 'rectangle', icon: <Ic.Rectangle /> },
    ...(DRAWING_TOOLS_V2_ENABLED
        ? [
            { tool: 'triangle' as const, icon: <Ic.Triangle /> },
            { tool: 'ellipse' as const, icon: <Ic.Ellipse /> },
            { tool: 'polygon' as const, icon: <Ic.Polygon /> },
        ]
        : []),
    { tool: 'fibonacci', icon: <Ic.Fibonacci /> },
    ...(FIB_EXTENSION_ENABLED ? [{ tool: 'fib_extension' as const, icon: <Ic.FibExtension /> }] : []),
    ...(DRAWING_TOOLS_V2_ENABLED ? [{ tool: 'fib_fan' as const, icon: <Ic.FibFan /> }] : []),
    { tool: 'arrow', icon: <Ic.Arrow /> },
    ...(DRAWING_TOOLS_V2_ENABLED ? [{ tool: 'text' as const, icon: <Ic.TextNote /> }] : []),
    { tool: 'measure', icon: <Ic.Measure /> },
    { tool: 'parallel_channel', icon: <Ic.ParallelChannel /> },
    { tool: 'pitchfork', icon: <Ic.Pitchfork /> },
    { tool: 'pitchfan', icon: <Ic.Pitchfan /> },
    ...(DRAWING_TOOLS_V2_ENABLED
        ? [
            { tool: 'elliott_impulse' as const, icon: <Ic.ElliottImpulse /> },
            { tool: 'elliott_correction' as const, icon: <Ic.ElliottCorrection /> },
        ]
        : []),
    { tool: 'anchored_vwap', icon: <Ic.AnchoredVwap /> },
];
const POSITION_TOOLS: ToolDef[] = [
    { tool: 'long_position', icon: <Ic.LongPos /> },
    { tool: 'short_position', icon: <Ic.ShortPos /> },
    { tool: 'vp_fixed_range', icon: <Ic.VolumeProfile /> },
    ...(vpAnchoredUiEnabled()
        ? [
            { tool: 'vp_anchored' as const, icon: <Ic.AnchoredVolumeProfile /> },
            { tool: 'vp_auto_anchored' as const, icon: <Ic.AutoAnchoredVolumeProfile /> },
        ]
        : []),
];
const ALL_TOOLS: ToolDef[] = [
    { tool: 'none', icon: <Ic.Cursor /> },
    ...LINE_TOOLS,
    ...SHAPE_TOOLS,
    ...POSITION_TOOLS,
    { tool: 'zone', icon: <ZoneIcon /> },
];
const TOOL_ICON: Readonly<Record<string, React.ReactNode>> = Object.fromEntries(ALL_TOOLS.map((d) => [d.tool, d.icon]));
const OFFERED_TOOLS: ReadonlySet<string> = new Set(ALL_TOOLS.map((d) => d.tool));
const BASE_TABLES = { LINE_TOOLS, SHAPE_TOOLS, POSITION_TOOLS, ALL_TOOLS, TOOL_ICON, OFFERED_TOOLS };
const ZONE_TYPES: readonly ZoneType[] = TOOLBAR_ZONE_TYPES;
function ZoneIcon() {
    return (<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
      <rect x="3" y="8" width="18" height="8" rx="1" fill="currentColor" fillOpacity={0.12}/>
      <line x1="3" y1="8" x2="21" y2="8" strokeWidth={2}/>
      <line x1="3" y1="16" x2="21" y2="16" strokeWidth={2}/>
    </svg>);
}
type Translate = ReturnType<typeof useTranslations>;
function zoneName(t: Translate, type: ZoneType): string {
    const key = zoneTypeLabelKey(type);
    return key ? t(key) : type;
}
const ZoneTypePicker: React.FC<{
    value: ZoneType;
    onChange: (t: ZoneType) => void;
    x: number;
    y: number;
}> = ({ value, onChange, x, y }) => {
    const t = useTranslations('common');
    return (<div style={{
            position: 'fixed',
            left: x,
            top: y,
            background: T.bg,
            border: `1px solid ${T.border}`,
            borderRadius: 7,
            padding: '6px 4px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            zIndex: 200,
            width: 120,
        }}>
    <div style={{ fontSize: 9, color: cssVars.textMuted, textTransform: 'uppercase', letterSpacing: '0.06em', padding: '2px 6px', marginBottom: 2 }}>
      {t('chart.drawing.bar.zoneType')}
    </div>
    {ZONE_TYPES.map((type) => {
            const color = ZONE_COLORS[type];
            const active = value === type;
            return (<button key={type} onClick={() => onChange(type)} aria-label={zoneName(t, type)} style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '5px 8px', border: 'none',
                    background: active ? `${color}22` : 'transparent',
                    borderRadius: 4, cursor: 'pointer',
                    outline: active ? `1px solid ${color}88` : 'none',
                }}>
          <div style={{ width: 10, height: 10, borderRadius: 2, background: color, flexShrink: 0 }}/>
          <span style={{ fontSize: 11, color: active ? color : T.text }}>{zoneName(t, type)}</span>
        </button>);
        })}
  </div>);
};
export const RailGroupMenu: React.FC<{
    group: RailGroupId;
    onChoose: (tool: string) => void;
    onChooseZoneType: (type: ZoneType) => void;
    tv?: boolean;
}> = ({ group, onChoose, onChooseZoneType, tv = false }) => {
    const t = useTranslations('common');
    const activeTool = useDrawingStore((s) => s.activeTool);
    const activeZoneType = useDrawingStore((s) => s.activeZoneType);
    const favTools = useDrawingFavoritesStore(selectFavoriteTools);
    const toggleFavorite = useDrawingFavoritesStore((s) => s.toggleFavorite);
    const { TOOL_ICON, OFFERED_TOOLS } = useV3ToolTables(BASE_TABLES);
    const tools: RailMenuTool[] = availableGroupTools(group, OFFERED_TOOLS, tv).map((tool) => {
        const key = drawingToolLabelKey(tool);
        const hint = drawingToolClickHintKey(tool);
        return {
            tool,
            icon: TOOL_ICON[tool],
            label: key ? t(key) : tool,
            hint: hint ? t(hint) : undefined,
            active: activeTool === tool,
            favorite: favTools.includes(tool),
        };
    });
    return (<RailToolMenu tools={tools} onChoose={onChoose} onToggleFavorite={toggleFavorite}>
      {group === 'zones' && (<div role="group" aria-label={t('chart.drawing.bar.zoneType')} style={{ borderTop: `1px solid ${T.divider}`, marginTop: 2, paddingTop: 4, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <div style={{ fontSize: 9, color: cssVars.textMuted, textTransform: 'uppercase', letterSpacing: '0.06em', padding: '2px 8px' }}>
            {t('chart.drawing.bar.zoneType')}
          </div>
          {ZONE_TYPES.map((type) => {
                const color = ZONE_COLORS[type];
                const on = activeZoneType === type;
                return (<button key={type} type="button" role="menuitemradio" aria-checked={on} aria-label={zoneName(t, type)} {...{ [UI_ATTR]: `draw.zone.${type}` }} onClick={() => onChooseZoneType(type)} style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px', border: 'none',
                        background: on ? `${color}22` : 'transparent', borderRadius: 4, cursor: 'pointer',
                        outline: on ? `1px solid ${color}88` : 'none', fontFamily: 'inherit',
                    }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: color, flexShrink: 0 }}/>
                <span style={{ fontSize: 11, color: on ? color : T.text }}>{zoneName(t, type)}</span>
              </button>);
            })}
        </div>)}
    </RailToolMenu>);
};
export const ClearAllDialogHost: React.FC<{
    symbol: string;
    undoKey?: string;
    onClose: () => void;
}> = ({ symbol, undoKey, onClose }) => {
    const drawings = useDrawingStore((s) => s.drawings);
    const lockAll = useDrawingViewStore(selectLockAll);
    const [includeLegacy, setIncludeLegacy] = useState(false);
    const { without, withLegacy } = useMemo(() => {
        void lockAll;
        const lockAllNow = effectiveLockAll();
        return {
            without: planClearForSymbol(drawings, symbol, { lockAll: lockAllNow }),
            withLegacy: planClearForSymbol(drawings, symbol, { lockAll: lockAllNow, includeLegacy: true }),
        };
    }, [drawings, symbol, lockAll]);
    const legacyCount = withLegacy.removeIds.length - without.removeIds.length;
    const useLegacy = includeLegacy && legacyCount > 0;
    const plan = useLegacy ? withLegacy : without;
    const confirm = () => {
        useDrawingStore.getState().clearDrawingsForSymbol(symbol, { includeLegacy: useLegacy });
        onClose();
    };
    return (<RailClearDialog symbol={(without.symbol || symbol).toUpperCase()} count={plan.removeIds.length} skippedLocked={plan.skippedLocked} legacyCount={legacyCount} includeLegacy={useLegacy} onIncludeLegacy={setIncludeLegacy} undoKey={undoKey} onCancel={onClose} onConfirm={confirm}/>);
};
export const DrawingToolbar: React.FC = () => {
    const activeTool = useDrawingStore((s) => s.activeTool);
    const setActiveTool = useDrawingStore((s) => s.setActiveTool);
    const activeZoneType = useDrawingStore((s) => s.activeZoneType);
    const setActiveZoneType = useDrawingStore((s) => s.setActiveZoneType);
    const activeColor = useDrawingStore((s) => s.activeColor);
    const setActiveColor = useDrawingStore((s) => s.setActiveColor);
    const activeLineWidth = useDrawingStore((s) => s.activeLineWidth);
    const setActiveLineWidth = useDrawingStore((s) => s.setActiveLineWidth);
    const activeStyle = useDrawingStore((s) => s.activeStyle);
    const setActiveStyle = useDrawingStore((s) => s.setActiveStyle);
    const undoLastDrawing = useDrawingStore((s) => s.undoLastDrawing);
    const redoLastDrawing = useDrawingStore((s) => s.redoLastDrawing);
    const showAllTimeframes = useDrawingStore((s) => s.showAllTimeframes);
    const setShowAllTimeframes = useDrawingStore((s) => s.setShowAllTimeframes);
    const drawingCount = useDrawingStore((s) => s.drawings.length);
    const t = useTranslations('common');
    const { LINE_TOOLS, SHAPE_TOOLS, POSITION_TOOLS, ALL_TOOLS, TOOL_ICON, OFFERED_TOOLS } = useV3ToolTables(BASE_TABLES);
    const railTv = useTvDrawingRail();
    const lockAllOn = useDrawingViewStore(selectLockAll);
    const hideAllOn = useDrawingViewStore(selectHideAll);
    const cursorDot = useDrawingCursorStore(selectCursorDot);
    const eraserOn = useDrawingCursorStore(selectEraser);
    const zoomAreaOn = useDrawingCursorStore(selectZoomArea);
    const [clearFor, setClearFor] = useState<string | null>(null);
    const [showZonePicker, setShowZonePicker] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const rail = useContext(DrawingRailContext);
    const favTools = useDrawingFavoritesStore(selectFavoriteTools);
    const lastByGroup = useDrawingFavoritesStore((s) => s.lastByGroup);
    const barHidden = useDrawingFavoritesStore((s) => s.barHidden);
    const setLastTool = useDrawingFavoritesStore((s) => s.setLastTool);
    const setBarHidden = useDrawingFavoritesStore((s) => s.setBarHidden);
    const setRailMounted = useDrawingFavoritesStore((s) => s.setRailMounted);
    const crosshairMode = useChartStore((s) => s.crosshairMode);
    const setCrosshairMode = useChartStore((s) => s.setCrosshairMode);
    const objectTreeOpen = useChartStore((s) => s.objectTreeOpen);
    const setObjectTreeOpen = useChartStore((s) => s.setObjectTreeOpen);
    const [flyout, setFlyout] = useState<{
        kind: FlyoutKind;
        group?: RailGroupId;
        via: FlyoutVia;
        x: number;
        y: number;
    } | null>(null);
    const flyoutRef = useRef<HTMLDivElement | null>(null);
    const flyoutTriggerRef = useRef<HTMLElement | null>(null);
    const flyoutAnchorRef = useRef<HTMLElement | null>(null);
    const pointerInFlyoutRef = useRef(false);
    const finePointer = useFinePointer();
    const touchRail = useTouchPointer();
    const hoverOpenRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hoverCloseRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const railKeys: Partial<Record<RailKeyId, string>> = useHotkeyLabels<RailKeyId>(railTv ? RAIL_KEY_IDS_TV : RAIL_KEY_IDS);
    const [styleInline, setStyleInline] = useState(false);
    const bottomRef = useRef<HTMLDivElement | null>(null);
    const styleBlockRef = useRef<HTMLDivElement | null>(null);
    const styleExtraRef = useRef(STYLE_INLINE_EXTRA);
    const [mounted, setMounted] = useState(false);
    useEffect(() => { setMounted(true); }, []);
    useEffect(() => {
        const check = () => setIsMobile(window.innerWidth < 768);
        check();
        window.addEventListener('resize', check);
        return () => window.removeEventListener('resize', check);
    }, []);
    const railActive = rail && !isMobile;
    useEffect(() => {
        if (!railActive)
            return;
        setRailMounted(true);
        return () => setRailMounted(false);
    }, [railActive, setRailMounted]);
    const rootRef = useRef<HTMLDivElement>(null);
    const dragRef = useRef<{
        dx: number;
        dy: number;
        sx: number;
        sy: number;
        w: number;
        h: number;
        x: number;
        y: number;
        moved: boolean;
        fromDock: boolean;
        deferFixed: boolean;
        raf: number;
        prevUserSelect: string;
    } | null>(null);
    const [pos, setPos] = useState<{
        x: number;
        y: number;
    } | null>(null);
    const [gripDragging, setGripDragging] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const [maxH, setMaxH] = useState<number | null>(null);
    const [scrollUp, setScrollUp] = useState(false);
    const [scrollDown, setScrollDown] = useState(false);
    const overflowing = scrollUp || scrollDown;
    const [zonePickerAt, setZonePickerAt] = useState<{
        x: number;
        y: number;
    } | null>(null);
    const zoneWrapRef = useRef<HTMLDivElement>(null);
    const updateScrollHints = useCallback(() => {
        const sc = scrollRef.current;
        if (!sc)
            return;
        setScrollUp(sc.scrollTop > 1);
        setScrollDown(sc.scrollTop + sc.clientHeight < sc.scrollHeight - 1);
    }, []);
    const measureNaturalH = useCallback(() => {
        const el = rootRef.current;
        if (!el)
            return 0;
        const sc = scrollRef.current;
        const hidden = sc ? Math.max(0, sc.scrollHeight - sc.clientHeight) : 0;
        return el.getBoundingClientRect().height + hidden;
    }, []);
    const computeMaxH = useCallback(() => {
        if (typeof window === 'undefined')
            return null;
        if (pos)
            return Math.max(MIN_VISIBLE_H, Math.round(window.innerHeight - pos.y - POS_MARGIN));
        if (rail)
            return null;
        const parent = rootRef.current?.offsetParent as HTMLElement | null;
        if (!parent)
            return null;
        const pr = parent.getBoundingClientRect();
        const bottom = Math.min(pr.bottom, window.innerHeight);
        return Math.max(MIN_VISIBLE_H, Math.round(bottom - pr.top - DOCK_TOP - POS_MARGIN));
    }, [pos, rail]);
    const persistPos = useCallback((p: {
        x: number;
        y: number;
    } | null) => {
        try {
            if (p)
                localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(p));
            else
                localStorage.removeItem(POS_STORAGE_KEY);
        }
        catch { }
    }, []);
    useEffect(() => () => {
        const d = dragRef.current;
        if (d) {
            document.body.style.userSelect = d.prevUserSelect;
            if (d.raf)
                cancelAnimationFrame(d.raf);
            dragRef.current = null;
        }
    }, []);
    useEffect(() => {
        try {
            const raw = localStorage.getItem(POS_STORAGE_KEY);
            if (!raw)
                return;
            const p = JSON.parse(raw);
            if (typeof p?.x === 'number' && typeof p?.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y)) {
                setPos({ x: p.x, y: p.y });
            }
        }
        catch { }
    }, []);
    useLayoutEffect(() => {
        const sync = () => {
            setMaxH(computeMaxH());
            if (!pos)
                return;
            const el = rootRef.current;
            if (!el)
                return;
            const r = el.getBoundingClientRect();
            const naturalH = measureNaturalH();
            const c = clampPos(pos.x, pos.y, r.width, Math.min(naturalH || r.height, MIN_VISIBLE_H));
            if (c.x !== pos.x || c.y !== pos.y)
                setPos(c);
        };
        sync();
        window.addEventListener('resize', sync);
        let ro: ResizeObserver | null = null;
        const parent = rootRef.current?.offsetParent;
        if (!pos && parent && typeof ResizeObserver !== 'undefined') {
            ro = new ResizeObserver(sync);
            ro.observe(parent);
        }
        return () => { window.removeEventListener('resize', sync); ro?.disconnect(); };
    }, [pos, computeMaxH, measureNaturalH, overflowing]);
    useLayoutEffect(() => { updateScrollHints(); }, [maxH, updateScrollHints]);
    const syncStyleFit = useCallback(() => {
        const sc = scrollRef.current;
        const bottom = bottomRef.current;
        const root = rootRef.current;
        if (!sc || !bottom || !root)
            return;
        const block = styleBlockRef.current;
        if (block && Number.isFinite(block.offsetHeight)) {
            styleExtraRef.current = Math.max(styleExtraRef.current, block.offsetHeight - T.btnSize);
        }
        const contentH = bottom.offsetTop + bottom.offsetHeight;
        const avail = pos
            ? (maxH ?? window.innerHeight) - (root.offsetHeight - sc.clientHeight)
            : sc.clientHeight;
        if (!Number.isFinite(contentH) || !Number.isFinite(avail) || avail <= 0)
            return;
        setStyleInline((inline) => (inline ? contentH <= avail + 1 : contentH + styleExtraRef.current <= avail));
    }, [pos, maxH]);
    const railScrollWatch = rail && !isMobile;
    useLayoutEffect(() => {
        if (!railScrollWatch)
            return;
        const sc = scrollRef.current;
        const sync = () => { updateScrollHints(); syncStyleFit(); };
        if (!sc || typeof ResizeObserver === 'undefined') {
            sync();
            return;
        }
        const ro = new ResizeObserver(sync);
        ro.observe(sc);
        for (const child of Array.from(sc.children))
            ro.observe(child);
        sync();
        return () => ro.disconnect();
    }, [railScrollWatch, pos, updateScrollHints, syncStyleFit, styleInline]);
    const onGripPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0)
            return;
        const el = rootRef.current;
        if (!el)
            return;
        e.preventDefault();
        const r = el.getBoundingClientRect();
        const naturalH = measureNaturalH();
        dragRef.current = {
            dx: e.clientX - r.left, dy: e.clientY - r.top,
            sx: e.clientX, sy: e.clientY,
            w: r.width, h: Math.min(naturalH || r.height, MIN_VISIBLE_H),
            x: r.left, y: r.top,
            moved: false, fromDock: pos === null, raf: 0,
            deferFixed: rail && pos === null,
            prevUserSelect: document.body.style.userSelect,
        };
        setShowZonePicker(false);
        setFlyout(null);
        if (hoverOpenRef.current) {
            clearTimeout(hoverOpenRef.current);
            hoverOpenRef.current = null;
        }
        if (pos === null && !rail)
            setPos({ x: r.left, y: r.top });
        e.currentTarget.setPointerCapture(e.pointerId);
        setGripDragging(true);
        document.body.style.userSelect = 'none';
    }, [pos, rail, measureNaturalH]);
    const onGripPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        if (!d)
            return;
        if (Math.abs(e.clientX - d.sx) > 2 || Math.abs(e.clientY - d.sy) > 2)
            d.moved = true;
        const c = clampPos(e.clientX - d.dx, e.clientY - d.dy, d.w, d.h);
        d.x = c.x;
        d.y = c.y;
        if (d.deferFixed) {
            if (!d.moved)
                return;
            d.deferFixed = false;
            setPos({ x: c.x, y: c.y });
        }
        if (!d.raf) {
            d.raf = requestAnimationFrame(() => {
                d.raf = 0;
                const el = rootRef.current;
                if (el) {
                    el.style.left = `${d.x}px`;
                    el.style.top = `${d.y}px`;
                    el.style.maxHeight = `${Math.max(MIN_VISIBLE_H, Math.round(window.innerHeight - d.y - POS_MARGIN))}px`;
                }
            });
        }
    }, []);
    const endGripDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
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
        setGripDragging(false);
        if (!d.moved && d.fromDock) {
            setPos(null);
            return;
        }
        const p = { x: d.x, y: d.y };
        setPos(p);
        persistPos(p);
    }, [persistPos]);
    const onGripDoubleClick = useCallback(() => {
        setPos(null);
        persistPos(null);
    }, [persistPos]);
    const onGripKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
        const step = 16;
        let dx = 0, dy = 0;
        if (e.key === 'ArrowLeft')
            dx = -step;
        else if (e.key === 'ArrowRight')
            dx = step;
        else if (e.key === 'ArrowUp')
            dy = -step;
        else if (e.key === 'ArrowDown')
            dy = step;
        else
            return;
        e.preventDefault();
        const el = rootRef.current;
        if (!el)
            return;
        const r = el.getBoundingClientRect();
        const naturalH = measureNaturalH();
        const p = clampPos(r.left + dx, r.top + dy, r.width, Math.min(naturalH || r.height, MIN_VISIBLE_H));
        setPos(p);
        persistPos(p);
    }, [persistPos, measureNaturalH]);
    const toolLabel = (tool: DrawingTool): string => {
        const key = drawingToolLabelKey(tool);
        return key ? t(key) : tool;
    };
    const toolShortLabel = (tool: DrawingTool): string => {
        const key = drawingToolShortLabelKey(tool);
        return key ? t(key) : tool;
    };
    const toolTip = (tool: DrawingTool): string => {
        const hint = drawingToolClickHintKey(tool);
        return hint ? `${toolLabel(tool)} — ${t(hint)}` : toolLabel(tool);
    };
    const pick = useCallback((tool: DrawingTool) => {
        setActiveTool(activeTool === tool ? 'none' : tool);
        if (tool === 'zone') {
            const r = zoneWrapRef.current?.getBoundingClientRect();
            if (r) {
                setZonePickerAt({
                    x: r.right + 16,
                    y: Math.max(POS_MARGIN, Math.min(r.top, window.innerHeight - 248)),
                });
            }
            setShowZonePicker(true);
        }
        else
            setShowZonePicker(false);
    }, [activeTool, setActiveTool]);
    const lastStripTopRef = useRef(0);
    const onStripScroll = useCallback(() => {
        updateScrollHints();
        const top = Number(scrollRef.current?.scrollTop) || 0;
        const moved = top !== lastStripTopRef.current;
        lastStripTopRef.current = top;
        if (railTv && !moved)
            return;
        setShowZonePicker(false);
        setFlyout(null);
        if (hoverOpenRef.current) {
            clearTimeout(hoverOpenRef.current);
            hoverOpenRef.current = null;
        }
    }, [updateScrollHints, railTv]);
    const handleClear = useCallback(() => {
        const primary = useChartStore.getState().symbol;
        const symbol = railTv ? activeChartSymbolNow(primary, true) : primary;
        if (railTv && symbol === null)
            return;
        if (railTv) {
            setClearFor(symbol);
            return;
        }
        const plan = planClearForSymbol(useDrawingStore.getState().drawings, symbol, { lockAll: effectiveLockAll() });
        const shown = (plan.symbol || symbol || '').toUpperCase();
        if (plan.removeIds.length === 0) {
            window.confirm(t('chart.drawing.bar.clearNothing', { symbol: shown }));
            return;
        }
        if (window.confirm(t('chart.drawing.bar.clearConfirmCount', { count: plan.removeIds.length, symbol: shown }))) {
            useDrawingStore.getState().clearDrawingsForSymbol(symbol);
        }
    }, [railTv, t]);
    const clearDialog = mounted && clearFor !== null
        ? portalToBody(<ClearAllDialogHost symbol={clearFor} undoKey={railKeys['drawing.undo']} onClose={() => setClearFor(null)}/>)
        : null;
    const withKey = (label: string, key: string | undefined) => (key ? t('frame.rail.withKey', { label, key }) : label);
    const undoLabel = railTv ? withKey(t('chart.drawing.bar.undoTv'), railKeys['drawing.undo']) : t('chart.drawing.bar.undo');
    const redoLabel = railTv ? withKey(t('chart.drawing.bar.redoTv'), railKeys['drawing.redo']) : t('chart.drawing.bar.redo');
    const zoneColor = ZONE_COLORS[activeZoneType];
    useEffect(() => {
        if (!railActive)
            return;
        const g = groupOfTool(activeTool, railTv);
        if (g && OFFERED_TOOLS.has(activeTool))
            setLastTool(g, activeTool);
    }, [activeTool, railActive, railTv, setLastTool, OFFERED_TOOLS]);
    const focusTrigger = useCallback(() => {
        const trig = flyoutTriggerRef.current;
        if (!trig)
            return;
        const el = isRailFocusable(trig) ? trig : railFocusables(trig)[0];
        el?.focus();
    }, []);
    const clearHoverTimers = useCallback(() => {
        if (hoverOpenRef.current) {
            clearTimeout(hoverOpenRef.current);
            hoverOpenRef.current = null;
        }
        if (hoverCloseRef.current) {
            clearTimeout(hoverCloseRef.current);
            hoverCloseRef.current = null;
        }
    }, []);
    useEffect(() => clearHoverTimers, [clearHoverTimers]);
    useEffect(() => {
        if (!flyout)
            return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape')
                return;
            const a = typeof document !== 'undefined' ? (document.activeElement as Node | null) : null;
            const focusInside = !!a && !!flyoutRef.current?.contains(a);
            clearHoverTimers();
            setFlyout(null);
            if (focusInside)
                focusTrigger();
        };
        const onDown = (e: PointerEvent) => {
            const n = e.target as Node | null;
            if (n && (flyoutRef.current?.contains(n) || flyoutTriggerRef.current?.contains(n)))
                return;
            setFlyout(null);
        };
        const onResize = () => setFlyout(null);
        window.addEventListener('keydown', onKey);
        document.addEventListener('pointerdown', onDown, true);
        window.addEventListener('resize', onResize);
        return () => {
            window.removeEventListener('keydown', onKey);
            document.removeEventListener('pointerdown', onDown, true);
            window.removeEventListener('resize', onResize);
        };
    }, [flyout, focusTrigger, clearHoverTimers]);
    const flyoutKey = flyout && flyout.via !== 'hover' ? `${flyout.kind}:${flyout.group ?? ''}` : '';
    useEffect(() => {
        if (!flyoutKey)
            return;
        const id = requestAnimationFrame(() => {
            const first = flyoutRef.current?.querySelector<HTMLElement>('button, [tabindex="0"]');
            first?.focus({ preventScroll: true });
        });
        return () => cancelAnimationFrame(id);
    }, [flyoutKey]);
    const openFlyout = useCallback((kind: FlyoutKind, trigger: HTMLElement, group?: RailGroupId, via: FlyoutVia = 'click') => {
        clearHoverTimers();
        setShowZonePicker(false);
        const rr = rootRef.current?.getBoundingClientRect();
        const tr = trigger.getBoundingClientRect();
        flyoutTriggerRef.current = trigger;
        let anchor: HTMLElement = trigger;
        for (let n: HTMLElement | null = trigger; n; n = n.parentNode as HTMLElement | null) {
            if (typeof n.getAttribute === 'function' && n.getAttribute('data-rail-anchor') != null) {
                anchor = n;
                break;
            }
        }
        flyoutAnchorRef.current = anchor;
        pointerInFlyoutRef.current = false;
        setFlyout((cur) => {
            const same = !!cur && cur.kind === kind && cur.group === group;
            if (same && via === 'click')
                return cur.via === 'hover' ? { ...cur, via: 'click' } : null;
            if (same && via === 'key' && cur.via === 'hover')
                return { ...cur, via: 'key' };
            if (same)
                return cur;
            return { kind, group, via, x: Math.round((rr?.right ?? tr.right) + 6), y: Math.round(tr.top) };
        });
    }, [clearHoverTimers]);
    const scheduleHoverClose = useCallback(() => {
        if (hoverCloseRef.current)
            clearTimeout(hoverCloseRef.current);
        hoverCloseRef.current = setTimeout(() => {
            hoverCloseRef.current = null;
            const a = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
            if (a && String(a.tagName).toUpperCase() === 'INPUT' && flyoutRef.current?.contains(a))
                return;
            setFlyout((cur) => (cur && cur.via === 'hover' ? null : cur));
        }, RAIL_HOVER_CLOSE_MS);
    }, []);
    const hoverEnter = useCallback((e: React.PointerEvent<HTMLElement>, kind: FlyoutKind, group?: RailGroupId) => {
        if (!finePointer || e.pointerType === 'touch' || dragRef.current)
            return;
        if (hoverCloseRef.current) {
            clearTimeout(hoverCloseRef.current);
            hoverCloseRef.current = null;
        }
        if (hoverOpenRef.current)
            clearTimeout(hoverOpenRef.current);
        const el = e.currentTarget;
        hoverOpenRef.current = setTimeout(() => {
            hoverOpenRef.current = null;
            openFlyout(kind, el, group, 'hover');
        }, RAIL_HOVER_OPEN_MS);
    }, [finePointer, openFlyout]);
    const hoverLeave = useCallback(() => {
        if (hoverOpenRef.current) {
            clearTimeout(hoverOpenRef.current);
            hoverOpenRef.current = null;
        }
        scheduleHoverClose();
    }, [scheduleHoverClose]);
    const keyOpen = useCallback((e: React.KeyboardEvent<HTMLElement>, kind: FlyoutKind, group?: RailGroupId) => {
        if (e.key !== 'ArrowRight')
            return;
        e.preventDefault();
        e.stopPropagation();
        openFlyout(kind, e.target as HTMLElement, group, 'key');
    }, [openFlyout]);
    const onFlyoutPointerEnter = useCallback(() => {
        pointerInFlyoutRef.current = true;
        if (hoverCloseRef.current) {
            clearTimeout(hoverCloseRef.current);
            hoverCloseRef.current = null;
        }
    }, []);
    const onFlyoutPointerLeave = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        pointerInFlyoutRef.current = false;
        if (e.pointerType === 'touch')
            return;
        scheduleHoverClose();
    }, [scheduleHoverClose]);
    const onFlyoutPointerDown = useCallback(() => {
        if (hoverCloseRef.current) {
            clearTimeout(hoverCloseRef.current);
            hoverCloseRef.current = null;
        }
    }, []);
    const onFlyoutBlur = useCallback((e: React.FocusEvent<HTMLDivElement>) => {
        const next = e.relatedTarget as Node | null;
        if (next && flyoutRef.current?.contains(next))
            return;
        if (!pointerInFlyoutRef.current)
            scheduleHoverClose();
    }, [scheduleHoverClose]);
    const onFlyoutKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'Escape')
            return;
        e.preventDefault();
        e.stopPropagation();
        clearHoverTimers();
        setFlyout(null);
        focusTrigger();
    }, [clearHoverTimers, focusTrigger]);
    const tabOutOfFlyout = useCallback((dir: 1 | -1) => {
        const anchor = flyoutAnchorRef.current;
        clearHoverTimers();
        setFlyout(null);
        if (dir < 0 || !anchor) {
            focusTrigger();
            return;
        }
        const all = railFocusables(rootRef.current);
        let last = -1;
        all.forEach((el, i) => { if (el === anchor || anchor.contains(el))
            last = i; });
        const next = last >= 0 ? all[last + 1] : undefined;
        if (next)
            next.focus();
        else
            focusTrigger();
    }, [clearHoverTimers, focusTrigger]);
    const pickFromRail = useCallback((tool: DrawingTool) => {
        clearHoverTimers();
        setFlyout(null);
        pick(tool);
    }, [clearHoverTimers, pick]);
    const chooseTool = useCallback((tool: string) => {
        setFlyout(null);
        if (activeTool !== tool)
            pick(tool as DrawingTool);
    }, [activeTool, pick]);
    const chooseZoneType = useCallback((type: ZoneType) => {
        setActiveZoneType(type);
        if (activeTool !== 'zone')
            setActiveTool('zone');
        setShowZonePicker(false);
        setFlyout(null);
    }, [activeTool, setActiveTool, setActiveZoneType]);
    const favItems: FavBarItem[] = railActive
        ? favTools.filter((tool) => OFFERED_TOOLS.has(tool)).map((tool) => ({
            tool, icon: TOOL_ICON[tool], label: toolTip(tool as DrawingTool), active: activeTool === tool,
        }))
        : [];
    if (isMobile) {
        if (rail)
            return null;
        return (<>
        
        <button onClick={() => setMobileOpen(v => !v)} aria-label={t('chart.drawing.bar.title')} title={t('chart.drawing.bar.title')} {...{ [TOUR_ATTR]: 'draw' }} style={{
                position: 'absolute',
                left: 8,
                bottom: 66,
                zIndex: 100,
                width: 44,
                height: 44,
                borderRadius: 7,
                border: `1px solid ${mobileOpen ? T.active : T.border}`,
                background: mobileOpen ? T.activeBg : T.bg,
                color: mobileOpen ? T.active : T.text,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
                transition: 'background 0.15s, color 0.15s, border-color 0.15s',
            }}>
          <Ic.Pencil />
        </button>

        
        {mobileOpen && (<>
            
            <div onClick={() => setMobileOpen(false)} style={{
                    position: 'fixed',
                    inset: 0,
                    background: 'rgba(0,0,0,0.6)',
                    zIndex: 498,
                }}/>

            
            <div style={{
                    position: 'fixed',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    background: cssVars.surface,
                    borderTop: `1px solid ${T.border}`,
                    borderRadius: '14px 14px 0 0',
                    zIndex: 499,
                    padding: '10px 14px 28px',
                    userSelect: 'none',
                }}>
              
              <div style={{
                    width: 36,
                    height: 4,
                    borderRadius: 2,
                    background: T.border,
                    margin: '0 auto 12px',
                }}/>

              
              <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 12,
                }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: cssVars.text, fontFamily: 'inherit' }}>
                  {t('chart.drawing.bar.title')}
                </span>
                <button onClick={() => setMobileOpen(false)} aria-label={t('chart.drawing.bar.close')} title={t('chart.drawing.bar.close')} style={{
                    width: 32,
                    height: 32,
                    border: 'none',
                    borderRadius: T.radius,
                    background: 'transparent',
                    color: T.text,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}>
                  <Ic.Close />
                </button>
              </div>

              
              <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(6, 1fr)',
                    gap: 6,
                    marginBottom: 12,
                }}>
                {ALL_TOOLS.map(({ tool, icon }) => {
                    const active = activeTool === tool;
                    const isZone = tool === 'zone';
                    const zc = isZone ? ZONE_COLORS[activeZoneType] : null;
                    return (<button key={tool} onClick={() => {
                            pick(tool);
                            if (tool !== 'zone')
                                setMobileOpen(false);
                        }} title={toolLabel(tool)} aria-label={toolLabel(tool)} style={{
                            minWidth: 44,
                            minHeight: 44,
                            border: 'none',
                            borderRadius: T.radius,
                            background: active
                                ? (isZone ? `${zc}22` : T.activeBg)
                                : T.hoverBg,
                            color: active
                                ? (isZone ? zc! : T.active)
                                : T.text,
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 3,
                            outline: active
                                ? `1.5px solid ${isZone ? zc : T.active}`
                                : 'none',
                            outlineOffset: '-1.5px',
                            padding: '4px 2px',
                            position: 'relative',
                            fontFamily: 'inherit',
                        }}>
                      {icon}
                      
                      {isZone && (<div style={{
                                position: 'absolute', bottom: 4, right: 4,
                                width: 5, height: 5, borderRadius: '50%',
                                background: zc!,
                            }}/>)}
                      <span style={{
                            fontSize: 8,
                            color: 'inherit',
                            lineHeight: 1,
                            textAlign: 'center',
                        }}>
                        {toolShortLabel(tool)}
                      </span>
                    </button>);
                })}
              </div>

              
              <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    borderTop: `1px solid ${T.divider}`,
                    paddingTop: 10,
                    flexWrap: 'wrap',
                }}>
                
                <ColorSwatch color={activeColor} onChange={setActiveColor}/>
                
                <WidthStepper value={activeLineWidth} onChange={setActiveLineWidth}/>
                
                {STYLES.map(({ style, icon }) => {
                    const active = activeStyle === style;
                    return (<button key={style} onClick={() => setActiveStyle(style)} title={t(DRAWING_STYLE_KEY[style])} aria-label={t(DRAWING_STYLE_KEY[style])} style={{
                            minWidth: 44,
                            minHeight: 32,
                            border: 'none',
                            borderRadius: T.radius,
                            background: active ? T.activeBg : 'transparent',
                            color: active ? T.active : T.text,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            outline: active ? `1.5px solid ${T.active}` : 'none',
                            outlineOffset: '-1.5px',
                        }}>
                      {icon}
                    </button>);
                })}
                
                <div style={{ flex: 1 }}/>
                
                <button onClick={() => { handleClear(); setMobileOpen(false); }} aria-label={t('chart.drawing.bar.clearAll')} title={t('chart.drawing.bar.clearAll')} style={{
                    minWidth: 44,
                    minHeight: 44,
                    border: 'none',
                    borderRadius: T.radius,
                    background: T.dangerBg,
                    color: T.danger,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}>
                  <Ic.Trash />
                </button>
              </div>

              
              {activeTool === 'zone' && (<div style={{
                        marginTop: 10,
                        borderTop: `1px solid ${T.divider}`,
                        paddingTop: 10,
                    }}>
                  <div style={{
                        fontSize: 9,
                        color: cssVars.textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        marginBottom: 8,
                        fontFamily: 'inherit',
                    }}>
                    {t('chart.drawing.bar.zoneType')}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {ZONE_TYPES.map((type) => {
                        const color = ZONE_COLORS[type];
                        const active = activeZoneType === type;
                        return (<button key={type} onClick={() => { setActiveZoneType(type); setMobileOpen(false); }} aria-label={zoneName(t, type)} style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '6px 10px',
                                border: 'none',
                                background: active ? `${color}22` : T.bg,
                                borderRadius: 4,
                                cursor: 'pointer',
                                outline: active ? `1px solid ${color}88` : `1px solid ${T.border}`,
                                minHeight: 36,
                                fontFamily: 'inherit',
                            }}>
                          <div style={{ width: 8, height: 8, borderRadius: 2, background: color, flexShrink: 0 }}/>
                          <span style={{ fontSize: 11, color: active ? color : T.text }}>{zoneName(t, type)}</span>
                        </button>);
                    })}
                  </div>
                </div>)}
            </div>
          </>)}
        {clearDialog}
      </>);
    }
    const gripEl = (<div role="button" tabIndex={0} {...{ [UI_ATTR]: RAIL_UI.grip }} aria-label={t('chart.drawing.bar.move')} title={t('chart.drawing.bar.moveHint')} onPointerDown={onGripPointerDown} onPointerMove={onGripPointerMove} onPointerUp={endGripDrag} onPointerCancel={endGripDrag} onDoubleClick={onGripDoubleClick} onKeyDown={onGripKeyDown} onMouseEnter={(e) => { e.currentTarget.style.background = T.hoverBg; e.currentTarget.style.color = T.textHover; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = cssVars.textMuted; }} style={{
            width: '100%',
            height: 28,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: T.radius,
            color: cssVars.textMuted,
            background: 'transparent',
            cursor: gripDragging ? 'grabbing' : 'grab',
            touchAction: 'none',
            transition: 'background 0.15s, color 0.15s',
        }}>
        <GripHorizontal size={14} strokeWidth={2}/>
      </div>);
    const scrollShell = (content: React.ReactNode) => (<div style={{
            position: 'relative',
            flex: '1 1 auto',
            minHeight: 0,
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
        }}>
        <div ref={scrollRef} className="nx-drawtb-scroll" onScroll={onStripScroll} style={{
            flex: '1 1 auto',
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            overscrollBehavior: 'contain',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 1,
            width: '100%',
        }}>
          {content}
        </div>

        
        {scrollUp && (<div aria-hidden style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 24,
                background: `linear-gradient(to bottom, ${T.bg}, transparent)`,
                color: cssVars.textMuted,
                pointerEvents: 'none',
                zIndex: 2,
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
                paddingTop: 2,
            }}>
            <FadeChevron dir="up"/>
          </div>)}
        {scrollDown && (<div aria-hidden style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: 24,
                background: `linear-gradient(to top, ${T.bg}, transparent)`,
                color: cssVars.textMuted,
                pointerEvents: 'none',
                zIndex: 2,
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center',
                paddingBottom: 2,
            }}>
            <FadeChevron dir="down"/>
          </div>)}
      </div>);
    if (rail) {
        const caret = (label: string, uiId: string, open: boolean, onOpen: (el: HTMLElement) => void) => (<button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} {...{ [UI_ATTR]: uiId }} onClick={(e) => onOpen(e.currentTarget)} style={{
                position: 'absolute', right: 0, bottom: 0, width: 14, height: 14, padding: 1,
                border: 'none', borderRadius: T.radius, background: 'transparent', color: 'inherit',
                cursor: 'pointer', display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end',
            }}>
        <svg width={6} height={6} viewBox="0 0 6 6" aria-hidden><path d="M6 0V6H0z" fill="currentColor" fillOpacity={0.6}/></svg>
      </button>);
        const zoneButton = (uiId: string, tipOff: boolean) => {
            const zLabel = t('chart.drawing.bar.zone', { type: zoneName(t, activeZoneType) });
            return (<>
          <Tip label={zLabel} off={tipOff}>
            <button onClick={() => pickFromRail('zone')} aria-label={zLabel} {...{ [UI_ATTR]: uiId }} style={{
                    width: T.btnSize, height: T.btnSize, border: 'none', borderRadius: T.radius,
                    background: activeTool === 'zone' ? `${zoneColor}22` : 'transparent',
                    color: activeTool === 'zone' ? zoneColor : T.text,
                    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    outline: activeTool === 'zone' ? `1.5px solid ${zoneColor}` : 'none', outlineOffset: '-1.5px',
                    transition: 'background 0.15s, color 0.15s', position: 'relative',
                }}>
              <ZoneIcon />
              <div style={{ position: 'absolute', top: 4, right: 4, width: 5, height: 5, borderRadius: '50%', background: zoneColor }}/>
            </button>
          </Tip>
          {activeTool === 'zone' && showZonePicker && zonePickerAt && mounted && portalToBody(<ZoneTypePicker value={activeZoneType} x={zonePickerAt.x} y={zonePickerAt.y} onChange={(zt) => { setActiveZoneType(zt); setShowZonePicker(false); }}/>)}
        </>);
        };
        const renderGroupTouch = (g: RailGroupId, index: number) => {
            const tools = availableGroupTools(g, OFFERED_TOOLS, railTv);
            if (tools.length === 0)
                return null;
            const open = flyout?.kind === 'group' && flyout.group === g;
            const groupName = t(railGroupLabelKey(g, railTv));
            return (<React.Fragment key={g}>
          {index > 0 && <Divider />}
          <div role="group" aria-label={groupName} {...{ [UI_ATTR]: railGroupUiId(g) }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
            {tools.map((tool, i) => (<div key={tool} ref={tool === 'zone' ? zoneWrapRef : undefined} data-rail-anchor="" onKeyDown={i === 0 ? (e: React.KeyboardEvent<HTMLDivElement>) => keyOpen(e, 'group', g) : undefined} style={{ position: 'relative', display: 'flex', color: T.text }}>
                {tool === 'zone'
                        ? zoneButton(railToolUiId(tool), open && i === 0)
                        : (<ToolBtn tool={tool} active={activeTool === tool} icon={TOOL_ICON[tool]} label={toolTip(tool)} uiId={railToolUiId(tool)} onSelect={pickFromRail} tipOff={open && i === 0}/>)}
                {i === 0 && caret(t('drawingFav.moreTools', { group: groupName }), `${railGroupUiId(g)}.menu`, open, (el) => openFlyout('group', el, g))}
              </div>))}
          </div>
        </React.Fragment>);
        };
        const renderGroup = (g: RailGroupId) => {
            if (availableGroupTools(g, OFFERED_TOOLS, railTv).length === 0)
                return null;
            const inGroup = groupOfTool(activeTool, railTv) === g && OFFERED_TOOLS.has(activeTool);
            const shown = inGroup ? activeTool : railGroupButtonTool(g, lastByGroup, OFFERED_TOOLS, railTv);
            if (!shown)
                return null;
            const open = flyout?.kind === 'group' && flyout.group === g;
            const groupName = t(railGroupLabelKey(g, railTv));
            const menuCaret = caret(t('drawingFav.moreTools', { group: groupName }), `${railGroupUiId(g)}.menu`, open, (el) => openFlyout('group', el, g));
            const groupHover = {
                onPointerEnter: (e: React.PointerEvent<HTMLDivElement>) => hoverEnter(e, 'group', g),
                onPointerLeave: hoverLeave,
                onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => keyOpen(e, 'group', g),
            };
            if (g === 'zones') {
                return (<div key={g} ref={zoneWrapRef} data-rail-anchor="" {...groupHover} style={{ position: 'relative', display: 'flex', color: T.text }}>
            {zoneButton(railGroupUiId(g), open)}
            {menuCaret}
          </div>);
            }
            return (<div key={g} data-rail-anchor="" {...groupHover} style={{ position: 'relative', display: 'flex', color: T.text }}>
          <ToolBtn tool={shown} active={activeTool === shown} icon={TOOL_ICON[shown]} label={toolTip(shown)} uiId={railGroupUiId(g)} onSelect={pickFromRail} tipOff={open}/>
          {menuCaret}
        </div>);
        };
        const favOffered = favItems.length;
        const treeLabel = t('chart.drawing.tree.openAria', { count: drawingCount });
        const tfLabel = showAllTimeframes ? t('drawingFav.tfAll') : t('drawingFav.tfCurrent');
        const styleOpen = flyout?.kind === 'style';
        const cursorOpen = flyout?.kind === 'cursor';
        const crossKey = railKeys['view.toggleCrosshair'];
        const miraLabel = withKey(t('chart.toolbar.crosshair.title'), crossKey);
        const groups = railGroupsFor(railTv);
        const cursorKind: RailCursorKind = railCursorKind(crosshairMode, cursorDot, eraserOn);
        const eraserShown = railTv && eraserOn;
        const pickCursor = (kind: RailCursorKind) => {
            clearHoverTimers();
            chooseRailCursor(kind, { setCrosshairMode, setActiveTool });
            setShowZonePicker(false);
            setFlyout(null);
        };
        const hideKey = railKeys['drawing.hideAll'];
        const onRailKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
            if (!e.key.startsWith('Arrow'))
                return;
            const tgt = e.target as HTMLElement | null;
            const onGrip = !!tgt && typeof tgt.getAttribute === 'function' && tgt.getAttribute(UI_ATTR) === RAIL_UI.grip;
            if (flyout || onGrip)
                e.stopPropagation();
        };
        return (<>
        <div ref={rootRef} role="toolbar" aria-orientation="vertical" aria-label={t('chart.drawing.bar.title')} {...{ [UI_ATTR]: RAIL_UI.rail, [TOUR_ATTR]: 'draw' }} onKeyDown={onRailKeyDown} style={{
                ...(pos
                    ? { position: 'fixed', left: pos.x, top: pos.y, zIndex: 100, borderRadius: 10, maxHeight: maxH ?? undefined }
                    : { position: 'relative', height: '100%', minHeight: 0, alignSelf: 'stretch', borderRadius: radius.xl }),
                background: 'var(--nx-glass-bg-strong)',
                backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
                WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
                border: '1px solid var(--nx-glass-border)',
                boxShadow: 'var(--nx-glass-shadow)',
                padding: '5px 4px',
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 1,
                userSelect: 'none',
                flexShrink: 0,
                width: T.btnSize + 8 + (overflowing ? SCROLLBAR_GUTTER : 0),
            }}>
          <style>{SCROLL_CSS}</style>
          {gripEl}

          <Divider />

          {scrollShell(<>
            
            <div data-rail-anchor="" onKeyDown={(e) => keyOpen(e, 'cursor')} style={{ position: 'relative', display: 'flex', color: T.text }}>
              <ToolBtn tool="none" active={activeTool === 'none'} icon={eraserShown ? <Eraser size={16} strokeWidth={1.8}/> : <Ic.Cursor />} label={eraserShown ? t('drawingFav.eraserActive') : t('chart.drawing.bar.select')} uiId={RAIL_UI.cursor} onSelect={() => { clearHoverTimers(); if (railTv)
                useDrawingCursorStore.getState().setEraser(false); setActiveTool('none'); setShowZonePicker(false); setFlyout(null); }} tipOff={cursorOpen}/>
              {caret(withKey(t(railTv ? 'drawingFav.cursorTypeAriaTv' : 'drawingFav.cursorTypeAria'), crossKey), RAIL_UI.cursorMenu, cursorOpen, (el) => openFlyout('cursor', el))}
            </div>

            
            <Tip label={miraLabel}>
              <button type="button" onClick={() => setCrosshairMode(!crosshairMode)} aria-label={miraLabel} aria-pressed={crosshairMode} {...{ [UI_ATTR]: RAIL_UI.crosshair }} style={barBtnStyle(crosshairMode)} onMouseEnter={(e) => { if (!crosshairMode)
                e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (!crosshairMode)
                e.currentTarget.style.background = 'transparent'; }}>
                <Crosshair size={16} strokeWidth={1.8}/>
              </button>
            </Tip>

            <Divider />

            
            {touchRail
                    ? groups.filter((g) => availableGroupTools(g.id, OFFERED_TOOLS, railTv).length > 0).map((g, i) => renderGroupTouch(g.id, i))
                    : groups.map((g) => renderGroup(g.id))}

            <Divider />

            
            {styleInline || touchRail ? (<div ref={styleBlockRef} role="group" aria-label={t('drawingFav.style')} {...{ [UI_ATTR]: RAIL_UI.style }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                <ColorSwatch color={activeColor} onChange={setActiveColor}/>
                <WidthStepper value={activeLineWidth} onChange={setActiveLineWidth}/>
                <StyleSelector value={activeStyle} onChange={setActiveStyle}/>
              </div>) : (<div data-rail-anchor="" onPointerEnter={(e) => hoverEnter(e, 'style')} onPointerLeave={hoverLeave} onKeyDown={(e) => keyOpen(e, 'style')} style={{ display: 'flex' }}>
                <Tip label={t('drawingFav.style')} off={styleOpen}>
                  <button aria-label={t('drawingFav.style')} aria-haspopup="dialog" aria-expanded={styleOpen} {...{ [UI_ATTR]: RAIL_UI.style }} onClick={(e) => openFlyout('style', e.currentTarget)} style={barBtnStyle(styleOpen)}>
                    <span aria-hidden style={{ width: 16, height: 16, borderRadius: '50%', border: '1.8px solid currentColor', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: activeColor }}/>
                    </span>
                  </button>
                </Tip>
              </div>)}

            
            <div ref={bottomRef} {...{ [UI_ATTR]: RAIL_UI.bottom }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
              <MagnetControl uiId={RAIL_UI.magnet}/>
              <StickyToggle uiId={RAIL_UI.sticky}/>
              
              {railTv && (<Tip label={t('drawingFav.zoomArea')}>
                  <button type="button" onClick={() => (zoomAreaOn ? useDrawingCursorStore.getState().setZoomArea(false) : armZoomArea({ setActiveTool }))} aria-label={t('drawingFav.zoomArea')} aria-pressed={zoomAreaOn} style={barBtnStyle(zoomAreaOn)} onMouseEnter={(e) => { if (!zoomAreaOn)
                    e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (!zoomAreaOn)
                    e.currentTarget.style.background = 'transparent'; }}>
                    <ZoomIn size={16} strokeWidth={1.8}/>
                  </button>
                </Tip>)}
              
              {railTv && (<Tip label={lockAllOn ? t('drawingFav.unlockAll') : t('drawingFav.lockAll')}>
                  <button type="button" onClick={() => useDrawingStore.getState().setLockAll(!lockAllOn)} aria-label={t('drawingFav.lockAll')} aria-pressed={lockAllOn} {...{ [UI_ATTR]: RAIL_UI.lockAll }} style={barBtnStyle(lockAllOn)} onMouseEnter={(e) => { if (!lockAllOn)
                    e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (!lockAllOn)
                    e.currentTarget.style.background = 'transparent'; }}>
                    {lockAllOn ? <Lock size={16} strokeWidth={1.8}/> : <LockOpen size={16} strokeWidth={1.8}/>}
                  </button>
                </Tip>)}
              {railTv && (<Tip label={withKey(hideAllOn ? t('drawingFav.showAll') : t('drawingFav.hideAll'), hideKey)}>
                  <button type="button" onClick={() => useDrawingViewStore.getState().setHideAll(!hideAllOn)} aria-label={withKey(t('drawingFav.hideAll'), hideKey)} aria-pressed={hideAllOn} {...{ [UI_ATTR]: RAIL_UI.hideAll }} style={barBtnStyle(hideAllOn)} onMouseEnter={(e) => { if (!hideAllOn)
                    e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (!hideAllOn)
                    e.currentTarget.style.background = 'transparent'; }}>
                    {hideAllOn ? <EyeOff size={16} strokeWidth={1.8}/> : <Eye size={16} strokeWidth={1.8}/>}
                  </button>
                </Tip>)}
              
              <Tip label={tfLabel}>
                <button onClick={() => setShowAllTimeframes(!showAllTimeframes)} aria-label={tfLabel} {...{ [UI_ATTR]: RAIL_UI.tfVisibility }} style={barBtnStyle(!showAllTimeframes)} onMouseEnter={(e) => { if (showAllTimeframes)
                e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (showAllTimeframes)
                e.currentTarget.style.background = 'transparent'; }}>
                  {showAllTimeframes ? <CalendarClock size={16} strokeWidth={1.8}/> : <Clock size={16} strokeWidth={1.8}/>}
                </button>
              </Tip>
              
              <Tip label={treeLabel}>
                <button onClick={() => setObjectTreeOpen(!objectTreeOpen)} aria-label={treeLabel} aria-pressed={objectTreeOpen} {...{ [UI_ATTR]: RAIL_UI.objectTree }} style={{ ...barBtnStyle(objectTreeOpen), position: 'relative' }} onMouseEnter={(e) => { if (!objectTreeOpen)
                e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (!objectTreeOpen)
                e.currentTarget.style.background = 'transparent'; }}>
                  <Layers size={16} strokeWidth={1.8}/>
                  {drawingCount > 0 && (<span aria-hidden style={{
                        position: 'absolute', top: 3, right: 2, minWidth: 13, height: 13, padding: '0 3px',
                        borderRadius: radius.full, background: cssVars.surfaceHover, color: cssVars.textSec,
                        fontSize: 9, lineHeight: '13px', textAlign: 'center', fontWeight: 600, boxSizing: 'border-box',
                    }}>
                      {Math.min(drawingCount, 99)}
                    </span>)}
                </button>
              </Tip>
              
              {favOffered > 0 && (<Tip label={barHidden ? t('drawingFav.barShow') : t('drawingFav.barHide')}>
                  <button onClick={() => setBarHidden(!barHidden)} aria-label={barHidden ? t('drawingFav.barShow') : t('drawingFav.barHide')} {...{ [UI_ATTR]: RAIL_UI.favoritesToggle }} style={{ ...barBtnStyle(false), color: barHidden ? T.text : cssVars.amber }} onMouseEnter={(e) => { e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                    <Star size={15} strokeWidth={1.8} fill={barHidden ? 'none' : 'currentColor'}/>
                  </button>
                </Tip>)}

              <Divider />

              <ClearAllButton onClear={handleClear} uiId={RAIL_UI.clearAll}/>
            </div>
          </>)}
        </div>

        
        {mounted && flyout && portalToBody(<RailPopover ref={flyoutRef} x={flyout.x} y={flyout.y} onPointerEnter={onFlyoutPointerEnter} onPointerLeave={onFlyoutPointerLeave} onPointerDown={onFlyoutPointerDown} onKeyDown={onFlyoutKeyDown} onBlur={onFlyoutBlur} onTabOut={tabOutOfFlyout} role={flyout.kind === 'style' ? 'dialog' : 'menu'} minWidth={flyout.kind === 'style' ? 0 : 200} label={flyout.kind === 'cursor'
                    ? t('drawingFav.cursorMenu')
                    : flyout.kind === 'style'
                        ? t('drawingFav.styleMenu')
                        : t(railGroupLabelKey(flyout.group ?? 'lines', railTv))}>
            {flyout.kind === 'cursor' && (<RailCursorMenu crosshair={crosshairMode} onChange={(on) => { setCrosshairMode(on); setFlyout(null); }} tv={railTv} kind={cursorKind} onChoose={pickCursor}/>)}
            {flyout.kind === 'style' && <RailStyleControls />}
            {flyout.kind === 'group' && flyout.group && (<RailGroupMenu group={flyout.group} onChoose={chooseTool} onChooseZoneType={chooseZoneType} tv={railTv}/>)}
          </RailPopover>)}

        
        {railActive && mounted && !barHidden && favItems.length > 0 && portalToBody(<DrawingFavoritesBar items={favItems} onPick={(tool) => pick(tool as DrawingTool)} onHide={() => setBarHidden(true)}/>)}
        {clearDialog}
      </>);
    }
    return (<div ref={rootRef} {...{ [TOUR_ATTR]: 'draw' }} style={{
            position: pos ? 'fixed' : 'absolute',
            left: pos ? pos.x : DOCK_LEFT,
            top: pos ? pos.y : DOCK_TOP,
            zIndex: 100,
            background: 'var(--nx-glass-bg-strong)',
            backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            border: '1px solid var(--nx-glass-border)',
            borderRadius: 10,
            padding: '5px 4px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 1,
            userSelect: 'none',
            boxShadow: 'var(--nx-glass-shadow)',
            width: T.btnSize + 8 + (overflowing ? SCROLLBAR_GUTTER : 0),
            maxHeight: maxH ?? undefined,
        }}>
      <style>{SCROLL_CSS}</style>
      {gripEl}

      <Divider />

      {scrollShell(<>
      
      <ToolBtn tool="none" active={activeTool === 'none'} icon={<Ic.Cursor />} label={t('chart.drawing.bar.select')} onSelect={() => { setActiveTool('none'); setShowZonePicker(false); }}/>

      <Divider />

      
      <SectionLabel text={t('chart.drawing.bar.sectionLines')}/>
      {LINE_TOOLS.map(({ tool, icon }) => (<ToolBtn key={tool} tool={tool} active={activeTool === tool} icon={icon} label={toolTip(tool)} onSelect={pick}/>))}

      <Divider />

      
      <SectionLabel text={t('chart.drawing.bar.sectionShapes')}/>
      {SHAPE_TOOLS.map(({ tool, icon }) => (<ToolBtn key={tool} tool={tool} active={activeTool === tool} icon={icon} label={toolTip(tool)} onSelect={pick}/>))}

      <Divider />

      
      <SectionLabel text={t('chart.drawing.bar.sectionPosition')}/>
      {POSITION_TOOLS.map(({ tool, icon }) => (<ToolBtn key={tool} tool={tool} active={activeTool === tool} icon={icon} label={toolTip(tool)} onSelect={pick}/>))}

      <Divider />

      
      <SectionLabel text={t('chart.drawing.bar.sectionStrategy')}/>
      <div ref={zoneWrapRef} style={{ position: 'relative' }}>
        <Tip label={t('chart.drawing.bar.zone', { type: zoneName(t, activeZoneType) })}>
          <button onClick={() => pick('zone')} aria-label={t('chart.drawing.bar.zone', { type: zoneName(t, activeZoneType) })} style={{
                width: T.btnSize,
                height: T.btnSize,
                border: 'none',
                borderRadius: T.radius,
                background: activeTool === 'zone' ? `${zoneColor}22` : 'transparent',
                color: activeTool === 'zone' ? zoneColor : T.text,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                outline: activeTool === 'zone' ? `1.5px solid ${zoneColor}` : 'none',
                outlineOffset: '-1.5px',
                transition: 'background 0.15s, color 0.15s',
                position: 'relative',
            }}>
            <ZoneIcon />
            <div style={{
                position: 'absolute', bottom: 4, right: 4,
                width: 5, height: 5, borderRadius: '50%',
                background: zoneColor,
            }}/>
          </button>
        </Tip>
        {activeTool === 'zone' && showZonePicker && zonePickerAt && portalToBody(<ZoneTypePicker value={activeZoneType} x={zonePickerAt.x} y={zonePickerAt.y} onChange={(t) => {
                    setActiveZoneType(t);
                    setShowZonePicker(false);
                }}/>)}
      </div>

      <Divider />

      
      <SectionLabel text={t('chart.drawing.bar.sectionStyle')}/>
      <ColorSwatch color={activeColor} onChange={setActiveColor}/>
      <WidthStepper value={activeLineWidth} onChange={setActiveLineWidth}/>
      <StyleSelector value={activeStyle} onChange={setActiveStyle}/>

      <Divider />

      
      <Tip label={undoLabel}>
        <button onClick={undoLastDrawing} aria-label={undoLabel} style={{
                width: T.btnSize, height: T.btnSize,
                border: 'none', borderRadius: T.radius,
                background: 'transparent', color: T.text,
                cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'background 0.15s, color 0.15s',
            }} onMouseEnter={(e) => (e.currentTarget.style.background = T.hoverBg)} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
          <Ic.Undo />
        </button>
      </Tip>
      <Tip label={redoLabel}>
        <button onClick={redoLastDrawing} aria-label={redoLabel} style={{
                width: T.btnSize, height: T.btnSize,
                border: 'none', borderRadius: T.radius,
                background: 'transparent', color: T.text,
                cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'background 0.15s, color 0.15s',
            }} onMouseEnter={(e) => (e.currentTarget.style.background = T.hoverBg)} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
          <Ic.Redo />
        </button>
      </Tip>
      <Tip label={showAllTimeframes ? t('chart.drawing.bar.tfAll') : t('chart.drawing.bar.tfCurrent')}>
        <button onClick={() => setShowAllTimeframes(!showAllTimeframes)} aria-label={showAllTimeframes ? t('chart.drawing.bar.tfAll') : t('chart.drawing.bar.tfCurrent')} style={{
                width: T.btnSize, height: T.btnSize,
                border: 'none', borderRadius: T.radius,
                background: showAllTimeframes ? 'transparent' : T.activeBg,
                color: showAllTimeframes ? T.text : T.active,
                cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'background 0.15s, color 0.15s',
            }} onMouseEnter={(e) => { if (showAllTimeframes)
            e.currentTarget.style.background = T.hoverBg; }} onMouseLeave={(e) => { if (showAllTimeframes)
            e.currentTarget.style.background = 'transparent'; }}>
          {showAllTimeframes ? <Ic.Eye /> : <Ic.EyeOff />}
        </button>
      </Tip>
      
      <StickyToggle />
      
      <MagnetControl />

      <Divider />

      
      <ClearAllButton onClear={handleClear}/>

      </>)}
      {clearDialog}
    </div>);
};
