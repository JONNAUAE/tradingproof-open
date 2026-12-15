'use client';
import React, { useMemo } from 'react';
import { useDrawingToolsV3 } from '@/hooks/useDrawingToolsV3';
import { v3IsLineSection, v3IsPositionSection, v3ToolbarEntries, type V3ToolbarEntry } from '@/lib/drawingTools/v3Registry';
import { V3ToolIcon } from './V3ToolIcon';
export interface ToolbarToolDef<T extends string = string> {
    tool: T;
    icon: React.ReactNode;
}
export interface ToolbarTables<D extends ToolbarToolDef> {
    LINE_TOOLS: D[];
    SHAPE_TOOLS: D[];
    POSITION_TOOLS: D[];
    ALL_TOOLS: D[];
    TOOL_ICON: Readonly<Record<string, React.ReactNode>>;
    OFFERED_TOOLS: ReadonlySet<string>;
}
export function withV3ToolTables<D extends ToolbarToolDef>(base: ToolbarTables<D>, entries: readonly V3ToolbarEntry[]): ToolbarTables<D> {
    if (entries.length === 0)
        return base;
    const defs = entries.map((e) => ({ tool: e.tool, icon: <V3ToolIcon spec={e.icon}/> }) as unknown as D);
    const line = defs.filter((d) => v3IsLineSection(d.tool as V3ToolbarEntry['tool']));
    const pos = defs.filter((d) => v3IsPositionSection(d.tool as V3ToolbarEntry['tool']));
    const shape = defs.filter((d) => !line.includes(d) && !pos.includes(d));
    return {
        LINE_TOOLS: [...base.LINE_TOOLS, ...line],
        SHAPE_TOOLS: [...base.SHAPE_TOOLS, ...shape],
        POSITION_TOOLS: [...base.POSITION_TOOLS, ...pos],
        ALL_TOOLS: [...base.ALL_TOOLS, ...defs],
        TOOL_ICON: { ...base.TOOL_ICON, ...Object.fromEntries(defs.map((d) => [d.tool, d.icon])) },
        OFFERED_TOOLS: new Set([...base.OFFERED_TOOLS, ...defs.map((d) => d.tool)]),
    };
}
export function useV3ToolTables<D extends ToolbarToolDef>(base: ToolbarTables<D>): ToolbarTables<D> {
    const entries = v3ToolbarEntries(useDrawingToolsV3());
    return useMemo(() => withV3ToolTables(base, entries), [base, entries]);
}
