import { secondaryCountFor, type GridLayout, type GridPane } from './gridLayout';
export const MULTICHART_CELL_ATTR = 'data-multichart-cell';
export const MULTICHART_CELL_SELECTOR = `[${MULTICHART_CELL_ATTR}]`;
export const MULTICHART_NEUTRAL_SELECTOR = '[data-ui="draw.objectTree.panel"]';
export function paneEffectiveSymbol(pane: Pick<GridPane, 'symbol' | 'linked'> | null | undefined, primarySymbol: string | null | undefined): string {
    const primary = (primarySymbol ?? '').toLowerCase();
    return pane?.linked && primary ? primary : pane?.symbol ?? '';
}
export function isActivePaneIndex(id: unknown, visibleSecondaries: number): id is number {
    return typeof id === 'number' && Number.isInteger(id) && id >= 0 && id < visibleSecondaries;
}
export function effectiveActivePane(activePaneId: number | null | undefined, visibleSecondaries: number, railOn: boolean): number | null {
    if (!railOn)
        return null;
    return isActivePaneIndex(activePaneId, visibleSecondaries) ? activePaneId : null;
}
export interface ActiveChartInput {
    railOn: boolean;
    activePaneId: number | null | undefined;
    layout: GridLayout;
    panes: readonly GridPane[];
    primarySymbol: string | null | undefined;
}
export function activeChartSymbol(input: ActiveChartInput): string | null {
    const primary = input.primarySymbol ?? '';
    const id = effectiveActivePane(input.activePaneId, secondaryCountFor(input.layout), input.railOn);
    if (id === null)
        return primary;
    return paneEffectiveSymbol(input.panes[id], primary) || null;
}
