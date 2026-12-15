export interface PanePasteTarget {
    symbol: string;
    tf?: string;
}
export interface PaneDrawingActions {
    selectAll(): boolean;
    paste(target?: PanePasteTarget): string[];
}
let current: PaneDrawingActions | null = null;
export function setPaneDrawingActions(next: PaneDrawingActions | null): void {
    current = next;
}
export function getPaneDrawingActions(): PaneDrawingActions | null {
    return current;
}
