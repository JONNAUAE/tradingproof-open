export interface ActivePaneKeyInfo {
    index: number;
    symbol: string;
    tf: string;
}
export interface ActivePaneKeys {
    active(): ActivePaneKeyInfo | null;
    setTf(index: number, tf: string): boolean;
    setSymbol(index: number, symbol: string): void;
    paneSymbols(list: readonly string[]): string[];
}
let current: ActivePaneKeys | null = null;
export function setActivePaneKeys(next: ActivePaneKeys | null): void {
    current = next;
}
export function getActivePaneKeys(): ActivePaneKeys | null {
    return current;
}
