export interface ChartOrderEntryState {
    tradingPanelEnabled: boolean;
    replayActive: boolean;
}
export function chartOrderEntryOffered(s: ChartOrderEntryState): boolean {
    return s.tradingPanelEnabled === true && s.replayActive !== true;
}
