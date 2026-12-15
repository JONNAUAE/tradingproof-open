let owner: string | null = null;
let lastRaw = '';
let lastUpper = '';
function upper(s: string): string {
    if (s !== lastRaw) {
        lastRaw = s;
        lastUpper = s.toUpperCase();
    }
    return lastUpper;
}
export function setOf2LensOwner(symbol: string | null): void {
    owner = symbol ? symbol.toUpperCase() : null;
}
export function releaseOf2LensOwner(symbol: string): void {
    if (owner !== null && owner === symbol.toUpperCase())
        owner = null;
}
export function of2LensOwns(symbol: string): boolean {
    return owner !== null && typeof symbol === 'string' && upper(symbol) === owner;
}
