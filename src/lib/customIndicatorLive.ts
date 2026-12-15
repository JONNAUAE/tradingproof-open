import type { CustomIndicatorStyle } from '@tp/indicators';
import type { ActiveIndicator } from '@/stores/chartStore';
import { drawPlacementOf, type DrawPlacement } from '@/lib/indicatorOutputStyle';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CUSTOM_INDICATOR_CHANGED_EVENT = 'custom_indicator:changed';
export type CustomChangeOp = 'create' | 'update' | 'delete';
export interface CustomIndicatorChangedRow {
    id: string;
    name?: string;
    formula?: string;
    params?: Record<string, number> | null;
    style?: CustomIndicatorStyle | null;
    origin?: string;
    kind?: 'code';
    outputs?: string[];
    created_at?: string;
    updated_at?: string;
}
export interface CustomIndicatorChangedEvent {
    op: CustomChangeOp;
    autoShow: boolean;
    row: CustomIndicatorChangedRow;
    params?: unknown;
    ackId?: string;
}
export const SHOWN_ACK_ID_RE = /^show_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function shownAckIdOf(raw: unknown): string | null {
    if (!raw || typeof raw !== 'object')
        return null;
    const a = (raw as Record<string, unknown>).ackId;
    return typeof a === 'string' && SHOWN_ACK_ID_RE.test(a) ? a : null;
}
export function ignoredEventReason(raw: unknown): 'code_not_live' | 'invalid_event' {
    if (raw && typeof raw === 'object') {
        const p = raw as Record<string, unknown>;
        const ci = p.customIndicator;
        if (p.codeLive !== true && ci && typeof ci === 'object' && (ci as Record<string, unknown>).kind === 'code')
            return 'code_not_live';
    }
    return 'invalid_event';
}
function sanitizeParamMap(raw: unknown): Record<string, number> | null {
    if (raw === null || raw === undefined)
        return null;
    if (typeof raw !== 'object' || Array.isArray(raw))
        return null;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (typeof v !== 'number' || !Number.isFinite(v))
            return null;
        out[k] = v;
    }
    return out;
}
export function parseCustomIndicatorChanged(raw: unknown): CustomIndicatorChangedEvent | null {
    if (!raw || typeof raw !== 'object')
        return null;
    const p = raw as Record<string, unknown>;
    const op = p.op;
    if (op !== 'create' && op !== 'update' && op !== 'delete')
        return null;
    const ci = p.customIndicator;
    if (!ci || typeof ci !== 'object')
        return null;
    const rowIn = ci as Record<string, unknown>;
    const id = rowIn.id;
    if (typeof id !== 'string' || !UUID_RE.test(id))
        return null;
    const row: CustomIndicatorChangedRow = { id };
    if (op === 'create' || op === 'update') {
        const name = rowIn.name;
        if (typeof name !== 'string' || name.trim().length === 0)
            return null;
        row.name = name;
        if (p.codeLive === true && rowIn.kind === 'code') {
            if (!Array.isArray(rowIn.outputs))
                return null;
            row.kind = 'code';
            row.outputs = rowIn.outputs.filter((o): o is string => typeof o === 'string');
        }
        else {
            const formula = rowIn.formula;
            if (typeof formula !== 'string' || formula.trim().length === 0)
                return null;
            row.formula = formula;
        }
        if (rowIn.params !== undefined) {
            const params = sanitizeParamMap(rowIn.params);
            row.params = params;
        }
        if (rowIn.style !== undefined && rowIn.style !== null && typeof rowIn.style === 'object') {
            row.style = rowIn.style as CustomIndicatorStyle;
        }
        if (typeof rowIn.origin === 'string')
            row.origin = rowIn.origin;
    }
    const autoShow = p.autoShow !== false;
    const ackId = shownAckIdOf(raw);
    return ackId ? { op, autoShow, row, params: p.params, ackId } : { op, autoShow, row, params: p.params };
}
export interface CustomMetaParam {
    key: string;
    default: number | boolean | string;
}
export interface BuildActiveIndicatorInput {
    fullId: string;
    metaParams: ReadonlyArray<CustomMetaParam>;
    style: CustomIndicatorStyle | null | undefined;
    fallbackColor: string;
    codePlacement?: {
        isCode: boolean;
        active: ReadonlyArray<FreeSubPaneInput>;
    };
}
export interface FreeSubPaneInput {
    pane?: number;
    visible?: boolean;
}
export const FREE_SUB_PANE_MAX = 9;
export function freeSubPane(active: ReadonlyArray<FreeSubPaneInput> | null | undefined): number {
    const used = new Set<number>();
    for (const a of Array.isArray(active) ? active : []) {
        if (a && a.visible !== false && typeof a.pane === 'number' && a.pane > 0)
            used.add(a.pane);
    }
    for (let p = 1; p <= FREE_SUB_PANE_MAX; p++)
        if (!used.has(p))
            return p;
    return 1;
}
export function buildCustomActiveIndicator(input: BuildActiveIndicatorInput): Omit<ActiveIndicator, 'instanceId'> {
    const { fullId, metaParams, style, fallbackColor, codePlacement } = input;
    const params: Record<string, number | boolean | string> = {};
    for (const p of metaParams)
        params[p.key] = p.default;
    const ownPane = codePlacement?.isCode === true && drawPlacementOf(style) === 'pane';
    return {
        id: fullId,
        params,
        visible: true,
        color: style?.color ?? fallbackColor,
        ...(typeof style?.lineWidth === 'number' ? { lineWidth: style.lineWidth } : {}),
        pane: ownPane ? freeSubPane(codePlacement!.active) : style?.display === 'overlay' ? 0 : 1,
    };
}
export interface PaneTransitionInstance extends FreeSubPaneInput {
    instanceId: string;
    id: string;
}
export function planPaneTransitions(prev: ReadonlyMap<string, DrawPlacement>, next: ReadonlyMap<string, DrawPlacement>, active: ReadonlyArray<PaneTransitionInstance> | null | undefined): Array<{
    instanceId: string;
    pane: number;
}> {
    const list = Array.isArray(active) ? active : [];
    const toPane = new Set<string>();
    for (const [id, placement] of next) {
        const before = prev.get(id);
        if (placement === 'pane' && before !== undefined && before !== 'pane')
            toPane.add(id);
    }
    if (toPane.size === 0)
        return [];
    const occupied: FreeSubPaneInput[] = list.map((a) => ({ pane: a.pane, visible: a.visible }));
    const moves: Array<{
        instanceId: string;
        pane: number;
    }> = [];
    for (const a of list) {
        if (!a || !toPane.has(a.id) || (a.pane ?? 0) !== 0)
            continue;
        const pane = freeSubPane(occupied);
        moves.push({ instanceId: a.instanceId, pane });
        occupied.push({ pane, visible: true });
    }
    return moves;
}
export type CustomSyncAction = 'add' | 'reset' | 'prune' | 'dedupe' | 'cap_reached' | 'compile_failed' | 'skip';
export interface CustomSyncInput {
    op: CustomChangeOp;
    autoShow: boolean;
    globalAutoShow: boolean;
    registered: boolean;
    alreadyActive: boolean;
    activeCount: number;
    cap: number;
}
export interface CustomSyncPlan {
    action: CustomSyncAction;
}
export function planCustomIndicatorSync(i: CustomSyncInput): CustomSyncPlan {
    if (i.op === 'delete')
        return { action: 'prune' };
    if (!i.registered)
        return { action: 'compile_failed' };
    if (i.op === 'update' && i.alreadyActive)
        return { action: 'reset' };
    if (!(i.autoShow && i.globalAutoShow))
        return { action: 'skip' };
    if (i.alreadyActive)
        return { action: 'dedupe' };
    if (i.activeCount >= i.cap)
        return { action: 'cap_reached' };
    return { action: 'add' };
}
