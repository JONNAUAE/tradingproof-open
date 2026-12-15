import type { ActiveDrawingTool } from '@/stores/drawingStore';
import { withV3RailTools } from './drawingTools/v3Registry';
export type RailGroupId = 'lines' | 'fib' | 'shapes' | 'positions' | 'volume' | 'zones' | 'measure' | 'patterns' | 'annotations';
export interface RailGroupDef {
    id: RailGroupId;
    tools: readonly ActiveDrawingTool[];
}
export const RAIL_GROUPS: readonly RailGroupDef[] = [
    { id: 'lines', tools: ['hline', 'vline', 'crossline', 'trendline', 'ray', 'extended'] },
    { id: 'fib', tools: ['fibonacci', 'fib_extension', 'fib_fan', 'parallel_channel', 'pitchfork', 'pitchfan', 'elliott_impulse', 'elliott_correction'] },
    { id: 'shapes', tools: ['brush', 'rectangle', 'triangle', 'ellipse', 'polygon', 'arrow', 'text'] },
    { id: 'positions', tools: ['long_position', 'short_position'] },
    { id: 'volume', tools: ['anchored_vwap', 'vp_fixed_range', 'vp_anchored', 'vp_auto_anchored'] },
    { id: 'zones', tools: ['zone'] },
    { id: 'measure', tools: ['measure'] },
];
export const RAIL_GROUP_IDS: readonly RailGroupId[] = RAIL_GROUPS.map((g) => g.id);
export const RAIL_GROUPS_TV: readonly RailGroupDef[] = [
    { id: 'lines', tools: ['trendline', 'ray', 'extended', 'hline', 'vline', 'crossline', 'parallel_channel', 'pitchfork'] },
    { id: 'fib', tools: ['fibonacci', 'fib_extension', 'fib_fan', 'pitchfan'] },
    { id: 'patterns', tools: ['elliott_impulse', 'elliott_correction'] },
    { id: 'positions', tools: ['long_position', 'short_position'] },
    { id: 'volume', tools: ['anchored_vwap', 'vp_fixed_range', 'vp_anchored', 'vp_auto_anchored'] },
    { id: 'shapes', tools: ['brush', 'arrow', 'rectangle', 'ellipse', 'polygon', 'triangle'] },
    { id: 'annotations', tools: ['text'] },
    { id: 'zones', tools: ['zone'] },
    { id: 'measure', tools: ['measure'] },
];
export const RAIL_GROUP_IDS_TV: readonly RailGroupId[] = RAIL_GROUPS_TV.map((g) => g.id);
export const ALL_RAIL_GROUP_IDS: readonly RailGroupId[] = [...RAIL_GROUP_IDS, ...RAIL_GROUP_IDS_TV.filter((g) => !RAIL_GROUP_IDS.includes(g))];
export function railGroupsFor(tv: boolean = false): readonly RailGroupDef[] {
    return tv ? RAIL_GROUPS_TV : RAIL_GROUPS;
}
const V3_LEGACY_RAIL_GROUPS = { patterns: 'fib', annotations: 'shapes' } as const;
const RAIL_GROUPS_V3: readonly RailGroupDef[] = withV3RailTools<RailGroupDef>(RAIL_GROUPS, V3_LEGACY_RAIL_GROUPS);
const RAIL_GROUPS_TV_V3: readonly RailGroupDef[] = withV3RailTools<RailGroupDef>(RAIL_GROUPS_TV);
function queryGroups(tv: boolean): readonly RailGroupDef[] {
    return tv ? RAIL_GROUPS_TV_V3 : RAIL_GROUPS_V3;
}
export function railGroupLabelKey(group: RailGroupId, tv: boolean = false): string {
    if (tv && (group === 'lines' || group === 'fib'))
        return `drawingFav.groupsTv.${group}`;
    return `drawingFav.groups.${group}`;
}
export function groupOfTool(tool: string, tv: boolean = false): RailGroupId | null {
    for (const g of queryGroups(tv))
        if ((g.tools as readonly string[]).includes(tool))
            return g.id;
    return null;
}
export function isRailGroupId(v: unknown): v is RailGroupId {
    return typeof v === 'string' && (ALL_RAIL_GROUP_IDS as readonly string[]).includes(v);
}
export function availableGroupTools(group: RailGroupId, offered: ReadonlySet<string>, tv: boolean = false): ActiveDrawingTool[] {
    const def = queryGroups(tv).find((g) => g.id === group);
    return def ? def.tools.filter((t) => offered.has(t)) : [];
}
export function railGroupButtonTool(group: RailGroupId, lastByGroup: Partial<Record<RailGroupId, string>>, offered: ReadonlySet<string>, tv: boolean = false): ActiveDrawingTool | null {
    const tools = availableGroupTools(group, offered, tv);
    const last = lastByGroup[group];
    if (last && (tools as readonly string[]).includes(last))
        return last as ActiveDrawingTool;
    return tools[0] ?? null;
}
export const RAIL_UI = {
    rail: 'draw.rail',
    grip: 'draw.grip',
    cursor: 'draw.cursor',
    cursorMenu: 'draw.cursor.menu',
    crosshair: 'draw.crosshair',
    style: 'draw.style',
    bottom: 'draw.bottom',
    objectTree: 'draw.objectTree',
    magnet: 'draw.magnet',
    sticky: 'draw.sticky',
    tfVisibility: 'draw.tfVisibility',
    clearAll: 'draw.clearAll',
    favoritesBar: 'draw.favoritesBar',
    favoritesToggle: 'draw.favoritesToggle',
    lockAll: 'draw.lockAll',
    hideAll: 'draw.hideAll',
    eraser: 'draw.eraser',
    cursorDot: 'draw.cursor.dot',
    clearDialog: 'draw.clearAll.dialog',
} as const;
export const ACTION_BAR_UI_ID = 'draw.actionBar';
const GROUP_UI: Readonly<Record<RailGroupId, string>> = {
    lines: 'draw.lines',
    fib: 'draw.fib',
    shapes: 'draw.shapes',
    positions: 'draw.positions',
    volume: 'draw.volume',
    zones: 'draw.zones',
    measure: 'draw.measure',
    patterns: 'draw.patterns',
    annotations: 'draw.annotations',
};
export function railGroupUiId(group: RailGroupId): string {
    return GROUP_UI[group];
}
export function railToolUiId(tool: string): string {
    return `draw.tool.${tool}`;
}
export function railStarUiId(tool: string): string {
    return `draw.star.${tool}`;
}
