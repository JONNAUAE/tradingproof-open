export interface XrayTile {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    bw: number;
    bh: number;
    tw: number;
    th: number;
    pad: number;
    sig: number;
    epoch: number;
    hard: number;
    spacing0: number;
    s0: number;
    pTop: number;
    used: number;
}
export const TILE_PIXEL_BUDGET = 10000000;
export class XrayTiles {
    private readonly map = new Map<number, XrayTile>();
    private pixels = 0;
    constructor(public max = 160, public pixelBudget = TILE_PIXEL_BUDGET) { }
    get size(): number {
        return this.map.size;
    }
    get pixelsInUse(): number {
        return this.pixels;
    }
    get(key: number): XrayTile | undefined {
        return this.map.get(key);
    }
    acquire(key: number, bw: number, bh: number, frame: number): XrayTile | null {
        const need = bw * bh;
        if (need > this.pixelBudget)
            return null;
        let tile = this.map.get(key);
        if (!tile) {
            if (this.map.size >= this.max)
                tile = this.evictLru(frame);
            if (!tile) {
                if (typeof document === 'undefined')
                    return null;
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                if (!ctx)
                    return null;
                tile = { canvas, ctx, bw: 0, bh: 0, tw: 0, th: 0, pad: 0, sig: NaN, epoch: -1, hard: -1, spacing0: NaN, s0: NaN, pTop: NaN, used: frame };
            }
            tile.sig = NaN;
            tile.epoch = -1;
            tile.hard = -1;
            this.map.set(key, tile);
        }
        if (tile.bw !== bw || tile.bh !== bh) {
            this.pixels += need - tile.bw * tile.bh;
            tile.canvas.width = bw;
            tile.canvas.height = bh;
            tile.bw = bw;
            tile.bh = bh;
            tile.sig = NaN;
        }
        tile.used = frame;
        while (this.pixels > this.pixelBudget) {
            const victim = this.evictLru(frame);
            if (!victim)
                break;
            this.release(victim);
        }
        return tile;
    }
    private evictLru(frame: number): XrayTile | undefined {
        let oldKey: number | null = null;
        let oldUsed = Infinity;
        for (const [k, t] of this.map) {
            if (t.used < oldUsed && t.used !== frame) {
                oldUsed = t.used;
                oldKey = k;
            }
        }
        if (oldKey === null)
            return undefined;
        const t = this.map.get(oldKey);
        this.map.delete(oldKey);
        return t;
    }
    private release(t: XrayTile): void {
        this.pixels -= t.bw * t.bh;
        t.canvas.width = 0;
        t.canvas.height = 0;
        t.bw = 0;
        t.bh = 0;
    }
    clear(): void {
        for (const t of this.map.values())
            this.release(t);
        this.map.clear();
        this.pixels = 0;
    }
}
