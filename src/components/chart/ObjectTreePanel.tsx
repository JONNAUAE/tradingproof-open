'use client';
import { useMemo, useState } from 'react';
import { Layers, FolderPlus, ChevronDown, ChevronRight, Eye, EyeOff, Lock, Unlock, Trash2, X } from 'lucide-react';
import { useDrawingStore } from '@/stores/drawingStore';
import { useChartStore } from '@/stores/chartStore';
import type { Drawing } from '@/stores/drawingStore';
import { cssVars } from '@/lib/designTokens';
import { useTranslations } from 'next-intl';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useMobileV2Store, selectMobileV2On } from '@/stores/mobileV2Store';
import { useDrawingFavoritesStore, selectRailMounted } from '@/stores/drawingFavoritesStore';
import { UI_ATTR } from '@/lib/frame/contract';
import { FRAME_LEGEND_CLEAR_TOP } from '@/lib/frame/layout';
import { drawingTreeGroupLabelKey, zoneTypeLabelKey } from '@/lib/drawingToolLabels';
type Translate = ReturnType<typeof useTranslations>;
const TOOL_ICON: Record<string, string> = {
    hline: '─',
    vline: '│',
    crossline: '✛',
    trendline: '╱',
    ray: '➤',
    extended: '↔',
    rectangle: '▭',
    fibonacci: 'F',
    fib_extension: 'F',
    brush: '✎',
    arrow: '↗',
    measure: '⟷',
    zone: '▣',
    long_position: '↑',
    short_position: '↓',
    none: '◎',
};
function toolName(t: Translate, tool: string): string {
    const key = drawingTreeGroupLabelKey(tool);
    return key ? t(key) : tool;
}
function describeDrawing(d: Drawing, t: Translate): string {
    if (d.name)
        return d.name;
    if (d.tool === 'zone' && (d.zoneLabel || d.zoneType)) {
        const raw = String(d.zoneLabel ?? d.zoneType);
        const key = zoneTypeLabelKey(raw);
        return key ? t(key) : raw;
    }
    if (d.tool === 'long_position' || d.tool === 'short_position') {
        const entry = d.points[0]?.price;
        if (entry != null)
            return t('chart.drawing.tree.entry', { price: formatPrice(entry) });
    }
    if (d.points.length > 0) {
        return formatPrice(d.points[0].price);
    }
    return toolName(t, d.tool);
}
function formatPrice(p: number): string {
    if (p == null || !Number.isFinite(p))
        return '—';
    if (Math.abs(p) >= 1000)
        return p.toFixed(2);
    if (Math.abs(p) >= 1)
        return p.toFixed(4);
    return p.toPrecision(4);
}
export function treeAccessInRail(isDesktop: boolean, railMounted: boolean): boolean {
    return isDesktop && railMounted;
}
export function ObjectTreePanel() {
    const t = useTranslations('common');
    const objectTreeOpen = useChartStore(s => s.objectTreeOpen);
    const setObjectTreeOpen = useChartStore(s => s.setObjectTreeOpen);
    const isDesktop = useIsDesktop();
    const m2On = useMobileV2Store(selectMobileV2On);
    const railMounted = useDrawingFavoritesStore(selectRailMounted);
    const railOwnsAccess = treeAccessInRail(isDesktop, railMounted);
    const drawings = useDrawingStore(s => s.drawings);
    const folders = useDrawingStore(s => s.folders);
    const selectedDrawingId = useDrawingStore(s => s.selectedDrawingId);
    const multiSelectIds = useDrawingStore(s => s.multiSelectIds);
    const selectDrawing = useDrawingStore(s => s.selectDrawing);
    const toggleMultiSelect = useDrawingStore(s => s.toggleMultiSelectDrawing);
    const toggleVisibility = useDrawingStore(s => s.toggleDrawingVisibility);
    const toggleLock = useDrawingStore(s => s.toggleDrawingLock);
    const deleteDrawing = useDrawingStore(s => s.deleteDrawing);
    const clearDrawings = useDrawingStore(s => s.clearDrawings);
    const setHighlighted = useDrawingStore(s => s.setHighlightedDrawing);
    const createFolder = useDrawingStore(s => s.createFolder);
    const renameFolder = useDrawingStore(s => s.renameFolder);
    const renameDrawing = useDrawingStore(s => s.renameDrawing);
    const moveToFolder = useDrawingStore(s => s.moveDrawingToFolder);
    const deleteFolderWithChildren = useDrawingStore(s => s.deleteFolderWithChildren);
    const toggleFolderCollapsed = useDrawingStore(s => s.toggleFolderCollapsed);
    const setFolderVisibility = useDrawingStore(s => s.setFolderVisibility);
    const setFolderLocked = useDrawingStore(s => s.setFolderLocked);
    const [renaming, setRenaming] = useState<{
        kind: 'folder' | 'drawing';
        id: string;
        value: string;
    } | null>(null);
    const [dropTarget, setDropTarget] = useState<string | null>(null);
    const byFolder = useMemo(() => {
        const map: Record<string, Drawing[]> = {};
        for (const d of drawings) {
            if (d.folderId) {
                if (!map[d.folderId])
                    map[d.folderId] = [];
                map[d.folderId].push(d);
            }
        }
        for (const k of Object.keys(map))
            map[k].sort((a, b) => b.createdAt - a.createdAt);
        return map;
    }, [drawings]);
    const grouped = useMemo(() => {
        const buckets: Record<string, Drawing[]> = {};
        for (const d of drawings) {
            if (d.folderId)
                continue;
            const k = d.tool;
            if (!buckets[k])
                buckets[k] = [];
            buckets[k].push(d);
        }
        for (const k of Object.keys(buckets)) {
            buckets[k].sort((a, b) => b.createdAt - a.createdAt);
        }
        return buckets;
    }, [drawings]);
    const commitRename = () => {
        if (!renaming)
            return;
        if (renaming.kind === 'folder')
            renameFolder(renaming.id, renaming.value);
        else
            renameDrawing(renaming.id, renaming.value);
        setRenaming(null);
    };
    if (!objectTreeOpen) {
        if (railOwnsAccess)
            return null;
        return (<button onClick={() => setObjectTreeOpen(true)} title={t('chart.drawing.tree.openAria', { count: drawings.length })} aria-label={t('chart.drawing.tree.openAria', { count: drawings.length })} className={m2On && !isDesktop ? 'nx-m2-hit-pos' : undefined} data-nx-m2-float={m2On && !isDesktop ? 'tree' : undefined} data-nx-tree-open="" style={{
                position: 'absolute',
                right: 88,
                bottom: 40,
                zIndex: 95,
                width: 28,
                height: 28,
                padding: 0,
                background: 'var(--nx-glass-bg-strong)',
                backdropFilter: 'blur(var(--nx-glass-blur))',
                WebkitBackdropFilter: 'blur(var(--nx-glass-blur))',
                border: '1px solid var(--nx-glass-border)',
                borderRadius: 7,
                color: cssVars.textSec,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'inherit',
                boxShadow: 'var(--nx-glass-shadow)',
            }}>
        <Layers size={14}/>
      </button>);
    }
    const groupKeys = Object.keys(grouped).sort();
    const renderRow = (d: Drawing, indent: number) => {
        const isSelected = d.id === selectedDrawingId || multiSelectIds.includes(d.id);
        const dimStyle: React.CSSProperties = d.visible
            ? { color: cssVars.text }
            : { color: cssVars.textMuted, textDecoration: 'line-through' };
        const isRenaming = renaming?.kind === 'drawing' && renaming.id === d.id;
        return (<div key={d.id} draggable={!isRenaming} onDragStart={(e) => {
                e.dataTransfer.setData('text/nx-drawing-id', d.id);
                e.dataTransfer.effectAllowed = 'move';
            }} onClick={(e) => {
                if (e.ctrlKey || e.metaKey)
                    toggleMultiSelect(d.id);
                else
                    selectDrawing(d.id);
            }} onDoubleClick={() => setRenaming({ kind: 'drawing', id: d.id, value: d.name ?? '' })} onMouseEnter={(e) => {
                setHighlighted(d.id);
                if (!isSelected)
                    e.currentTarget.style.background = cssVars.surfaceHover;
            }} onMouseLeave={(e) => {
                setHighlighted(null);
                if (!isSelected)
                    e.currentTarget.style.background = 'transparent';
            }} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                padding: `4px 10px 4px ${indent}px`,
                cursor: 'pointer',
                background: isSelected ? 'rgba(56,139,253,0.16)' : 'transparent',
                borderLeft: isSelected ? `2px solid ${cssVars.blue}` : '2px solid transparent',
                fontSize: 11,
                fontFamily: 'inherit',
                transition: 'background 0.1s',
            }}>
        
        <span style={{
                width: 8, height: 8, borderRadius: 2,
                background: d.color, flexShrink: 0,
                opacity: d.visible ? 1 : 0.4,
            }}/>
        
        {isRenaming ? (<input autoFocus value={renaming.value} onChange={(e) => setRenaming({ ...renaming, value: e.target.value })} onBlur={commitRename} onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Return')
                        commitRename();
                    else if (e.key === 'Escape')
                        setRenaming(null);
                }} onClick={(e) => e.stopPropagation()} style={{
                    flex: 1, minWidth: 0, fontSize: 11,
                    background: cssVars.bg, color: cssVars.text,
                    border: `1px solid ${cssVars.blue}`, borderRadius: 3, padding: '1px 4px',
                }}/>) : (<span style={{
                    flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    ...dimStyle,
                }}>
            {describeDrawing(d, t)}
            {d.tf && (<span style={{ color: cssVars.textMuted, marginLeft: 4, fontSize: 9 }}>
                {d.tf}
              </span>)}
            
            {d.symbol && (<span style={{ color: cssVars.textMuted, marginLeft: 4, fontSize: 9, textTransform: 'uppercase' }}>
                {d.symbol}
              </span>)}
          </span>)}
        
        <button onClick={(e) => { e.stopPropagation(); toggleVisibility(d.id); }} title={d.visible ? t('chart.drawing.tree.hide') : t('chart.drawing.tree.show')} style={miniIcon}>
          {d.visible
                ? <Eye size={11} style={{ color: cssVars.textSec }}/>
                : <EyeOff size={11} style={{ color: cssVars.textMuted }}/>}
        </button>
        <button onClick={(e) => { e.stopPropagation(); toggleLock(d.id); }} title={d.locked ? t('chart.drawing.tree.unlock') : t('chart.drawing.tree.lock')} style={miniIcon}>
          {d.locked
                ? <Lock size={11} style={{ color: '#F0B90B' }}/>
                : <Unlock size={11} style={{ color: cssVars.textSec }}/>}
        </button>
        <button onClick={(e) => { e.stopPropagation(); deleteDrawing(d.id); }} title={t('chart.drawing.tree.delete')} style={miniIcon}>
          <Trash2 size={11} style={{ color: '#F85149' }}/>
        </button>
      </div>);
    };
    return (<div onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} {...(railOwnsAccess ? { [UI_ATTR]: 'draw.objectTree.panel' } : {})} style={{
            position: 'absolute',
            ...(railOwnsAccess ? { left: 8 } : { right: 88 }),
            ...(railOwnsAccess
                ? { top: FRAME_LEGEND_CLEAR_TOP, maxHeight: `calc(100% - ${FRAME_LEGEND_CLEAR_TOP + 92}px)` }
                : { top: 8, maxHeight: 'calc(100% - 100px)' }),
            zIndex: 95,
            width: 250,
            background: 'var(--nx-glass-bg-strong)',
            backdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            WebkitBackdropFilter: 'blur(var(--nx-glass-blur)) saturate(140%)',
            border: '1px solid var(--nx-glass-border)',
            borderRadius: 10,
            boxShadow: 'var(--nx-glass-shadow)',
            display: 'flex',
            flexDirection: 'column',
            fontFamily: 'inherit',
            color: cssVars.text,
            overflow: 'hidden',
        }}>
      
      <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '7px 10px',
            borderBottom: `1px solid ${cssVars.border}`,
        }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <strong style={{ fontSize: 11, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            {t('chart.drawing.tree.title')}
          </strong>
          <span style={{
            background: cssVars.surfaceHover,
            color: cssVars.textSec,
            fontSize: 9,
            fontWeight: 600,
            padding: '1px 6px',
            borderRadius: 8,
        }}>
            {drawings.length}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          
          <button onClick={() => {
            const sel = multiSelectIds.length
                ? multiSelectIds
                : (selectedDrawingId ? [selectedDrawingId] : []);
            const folderName = t('chart.drawing.tree.folderDefault');
            const id = createFolder(folderName, sel);
            setRenaming({ kind: 'folder', id, value: folderName });
        }} title={t('chart.drawing.tree.newFolderHint')} aria-label={t('chart.drawing.tree.newFolder')} style={iconBtn}>
            <FolderPlus size={12} style={{ color: cssVars.textSec }}/>
          </button>
          {drawings.length > 0 && (<button onClick={() => {
                if (window.confirm(t('chart.drawing.tree.clearConfirm', { count: drawings.length })))
                    clearDrawings();
            }} title={t('chart.drawing.tree.clearAll')} aria-label={t('chart.drawing.tree.clearAll')} style={iconBtn}>
              <Trash2 size={12} style={{ color: '#F85149' }}/>
            </button>)}
          <button onClick={() => setObjectTreeOpen(false)} title={t('chart.drawing.tree.close')} aria-label={t('chart.drawing.tree.close')} style={iconBtn}>
            <X size={12} style={{ color: cssVars.textSec }}/>
          </button>
        </div>
      </div>

      
      <div style={{ overflowY: 'auto', flex: 1, minHeight: 0 }}>
        {drawings.length === 0 && folders.length === 0 && (<div style={{ padding: 14, textAlign: 'center', color: cssVars.textMuted, fontSize: 11 }}>
            {t('chart.drawing.tree.empty')}<br />
            {t('chart.drawing.tree.emptyHint')}
          </div>)}

        
        {folders.map(f => {
            const children = byFolder[f.id] ?? [];
            const allLocked = children.length > 0 && children.every(d => d.locked);
            const allHidden = children.length > 0 && children.every(d => !d.visible);
            const someHidden = children.some(d => !d.visible);
            const isRenamingF = renaming?.kind === 'folder' && renaming.id === f.id;
            const isDrop = dropTarget === f.id;
            return (<div key={f.id} onDragOver={(e) => { e.preventDefault(); setDropTarget(f.id); }} onDragLeave={() => setDropTarget(t => t === f.id ? null : t)} onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/nx-drawing-id');
                    if (id)
                        moveToFolder(id, f.id);
                    setDropTarget(null);
                }} style={{ background: isDrop ? 'rgba(56,139,253,0.10)' : 'transparent', transition: 'background 0.1s' }}>
              
              <div onClick={() => toggleFolderCollapsed(f.id)} onDoubleClick={() => setRenaming({ kind: 'folder', id: f.id, value: f.name })} style={{
                    display: 'flex', alignItems: 'center', gap: 5,
                    padding: '6px 10px 4px', cursor: 'pointer',
                    fontSize: 10, fontWeight: 600, color: cssVars.textSec,
                }}>
                {f.collapsed ? <ChevronRight size={11}/> : <ChevronDown size={11}/>}
                
                <span style={{
                    width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
                    background: allHidden ? cssVars.textMuted : someHidden ? '#D29922' : '#3FB950',
                }}/>
                {isRenamingF ? (<input autoFocus value={renaming.value} onChange={(e) => setRenaming({ ...renaming, value: e.target.value })} onBlur={commitRename} onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Return')
                            commitRename();
                        else if (e.key === 'Escape')
                            setRenaming(null);
                    }} onClick={(e) => e.stopPropagation()} style={{
                        flex: 1, minWidth: 0, fontSize: 10,
                        background: cssVars.bg, color: cssVars.text,
                        border: `1px solid ${cssVars.blue}`, borderRadius: 3, padding: '1px 4px',
                    }}/>) : (<span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {f.name}
                  </span>)}
                <span style={{ color: cssVars.textMuted, fontSize: 9 }}>{children.length}</span>
                
                <button onClick={(e) => { e.stopPropagation(); setFolderVisibility(f.id, allHidden); }} title={allHidden ? t('chart.drawing.tree.showAll') : t('chart.drawing.tree.hideAll')} style={miniIcon}>
                  {allHidden
                    ? <EyeOff size={11} style={{ color: cssVars.textMuted }}/>
                    : <Eye size={11} style={{ color: cssVars.textSec }}/>}
                </button>
                <button onClick={(e) => { e.stopPropagation(); setFolderLocked(f.id, !allLocked); }} title={allLocked ? t('chart.drawing.tree.unlockAll') : t('chart.drawing.tree.lockAll')} style={miniIcon}>
                  {allLocked
                    ? <Lock size={11} style={{ color: '#F0B90B' }}/>
                    : <Unlock size={11} style={{ color: cssVars.textSec }}/>}
                </button>
                <button onClick={(e) => {
                    e.stopPropagation();
                    if (children.length === 0 || window.confirm(t('chart.drawing.tree.deleteFolderConfirm', { name: f.name, count: children.length }))) {
                        deleteFolderWithChildren(f.id);
                    }
                }} title={t('chart.drawing.tree.deleteFolder')} style={miniIcon}>
                  <Trash2 size={11} style={{ color: '#F85149' }}/>
                </button>
              </div>
              {!f.collapsed && children.map(d => renderRow(d, 30))}
              {!f.collapsed && children.length === 0 && (<div style={{ padding: '2px 10px 6px 30px', fontSize: 9, color: cssVars.textMuted }}>
                  {t('chart.drawing.tree.dropHere')}
                </div>)}
            </div>);
        })}

        
        <div onDragOver={(e) => { e.preventDefault(); setDropTarget('__loose__'); }} onDragLeave={() => setDropTarget(t => t === '__loose__' ? null : t)} onDrop={(e) => {
            e.preventDefault();
            const id = e.dataTransfer.getData('text/nx-drawing-id');
            if (id)
                moveToFolder(id, null);
            setDropTarget(null);
        }} style={{ background: dropTarget === '__loose__' ? 'rgba(56,139,253,0.08)' : 'transparent', minHeight: 8 }}>
          {groupKeys.map((tool) => {
            const items = grouped[tool];
            const meta = { label: toolName(t, tool), icon: TOOL_ICON[tool] ?? '·' };
            return (<div key={tool}>
                
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 10px 4px',
                    fontSize: 9,
                    color: cssVars.textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    fontWeight: 600,
                }}>
                  <span style={{ width: 12, textAlign: 'center', color: cssVars.textSec, fontFamily: 'monospace' }}>
                    {meta.icon}
                  </span>
                  <span>{meta.label}</span>
                  <span style={{ marginLeft: 'auto', color: cssVars.textMuted }}>{items.length}</span>
                </div>
                {items.map((d) => renderRow(d, 28))}
              </div>);
        })}
        </div>
      </div>
    </div>);
}
const iconBtn: React.CSSProperties = {
    width: 22,
    height: 22,
    padding: 0,
    background: 'transparent',
    border: 'none',
    borderRadius: 4,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
};
const miniIcon: React.CSSProperties = {
    ...iconBtn,
    width: 18,
    height: 18,
};
