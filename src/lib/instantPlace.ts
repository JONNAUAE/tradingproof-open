export type InstantTool = 'hline' | 'vline';
type Placer = (tool: InstantTool) => boolean;
const placers = new Set<Placer>();
export function registerInstantPlacer(fn: Placer): () => void {
    placers.add(fn);
    return () => { placers.delete(fn); };
}
export function tryInstantPlace(tool: InstantTool): boolean {
    for (const p of [...placers]) {
        if (p(tool))
            return true;
    }
    return false;
}
