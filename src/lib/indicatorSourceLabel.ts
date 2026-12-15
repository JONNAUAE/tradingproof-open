import { INDICATOR_BY_ID, MAX_SOURCE_DEPTH, isCustomIndicatorId, isNestableIndicator, sourceOutputsOf, sourceRefProblem, type IndicatorSourceNode, type IndicatorSourceRef, } from '@tp/indicators';
export function indicatorBaseLabel(id: string): string {
    return isCustomIndicatorId(id) ? (INDICATOR_BY_ID[id]?.name ?? id) : id.toUpperCase();
}
export function nestedIndicatorLabel(ind: Pick<IndicatorSourceNode, 'id' | 'source'>, list: readonly IndicatorSourceNode[], depth = 0): string {
    const base = indicatorBaseLabel(ind.id);
    const ref = ind.source;
    if (!ref)
        return base;
    const src = list.find(i => i && i.instanceId === ref.instanceId);
    if (!src || depth >= MAX_SOURCE_DEPTH)
        return `${base}(—)`;
    const outs = sourceOutputsOf(src.id);
    const suffix = outs.length > 1 && ref.output !== outs[0] ? `.${ref.output}` : '';
    return `${base}(${nestedIndicatorLabel(src, list, depth + 1)}${suffix})`;
}
export interface SourceOption {
    value: string;
    ref: IndicatorSourceRef;
    label: string;
}
export const SOURCE_OPTION_SEP = '::';
export function sourceOptionValue(ref: IndicatorSourceRef): string {
    return `${ref.instanceId}${SOURCE_OPTION_SEP}${ref.output}`;
}
export function parseSourceOptionValue(v: string): IndicatorSourceRef | null {
    const i = v.lastIndexOf(SOURCE_OPTION_SEP);
    if (i <= 0)
        return null;
    const instanceId = v.slice(0, i);
    const output = v.slice(i + SOURCE_OPTION_SEP.length);
    return instanceId && output ? { instanceId, output } : null;
}
export function sourceOptionsFor(target: IndicatorSourceNode, list: readonly IndicatorSourceNode[]): SourceOption[] {
    if (!isNestableIndicator(target.id))
        return [];
    const out: SourceOption[] = [];
    for (const cand of list) {
        if (!cand || cand.instanceId === target.instanceId)
            continue;
        const outs = sourceOutputsOf(cand.id);
        for (const output of outs) {
            const ref = { instanceId: cand.instanceId, output };
            const self: IndicatorSourceNode = { ...target, source: ref };
            const next = list.map(i => (i.instanceId === target.instanceId ? self : i));
            if (sourceRefProblem(next, self, ref) !== null)
                continue;
            const name = nestedIndicatorLabel(cand, list);
            const params = Object.values(cand.params ?? {}).filter(v => typeof v === 'number').join(' ');
            out.push({
                value: sourceOptionValue(ref),
                ref,
                label: `${name}${params ? ` ${params}` : ''}${outs.length > 1 ? ` · ${output}` : ''}`,
            });
        }
    }
    return out;
}
