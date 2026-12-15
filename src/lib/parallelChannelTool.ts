export interface Px {
    x: number;
    y: number;
}
export interface ParallelChannelGeometry {
    base: [
        Px,
        Px
    ];
    parallel: [
        Px,
        Px
    ];
    median: [
        Px,
        Px
    ];
    fill: [
        Px,
        Px,
        Px,
        Px
    ];
}
export function parallelChannelGeometry(a: Px, b: Px, c: Px): ParallelChannelGeometry {
    const dx = b.x - a.x, dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    let ox: number, oy: number;
    if (lenSq < 1e-9) {
        ox = c.x - a.x;
        oy = c.y - a.y;
    }
    else {
        const t = ((c.x - a.x) * dx + (c.y - a.y) * dy) / lenSq;
        const footX = a.x + t * dx, footY = a.y + t * dy;
        ox = c.x - footX;
        oy = c.y - footY;
    }
    const a2: Px = { x: a.x + ox, y: a.y + oy };
    const b2: Px = { x: b.x + ox, y: b.y + oy };
    const am: Px = { x: a.x + ox / 2, y: a.y + oy / 2 };
    const bm: Px = { x: b.x + ox / 2, y: b.y + oy / 2 };
    return { base: [a, b], parallel: [a2, b2], median: [am, bm], fill: [a, b, b2, a2] };
}
function segDist(px: number, py: number, s0: Px, s1: Px): number {
    const dx = s1.x - s0.x, dy = s1.y - s0.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-9)
        return Math.hypot(px - s0.x, py - s0.y);
    const t = Math.max(0, Math.min(1, ((px - s0.x) * dx + (py - s0.y) * dy) / lenSq));
    return Math.hypot(px - (s0.x + t * dx), py - (s0.y + t * dy));
}
function pointInQuad(px: number, py: number, q: [
    Px,
    Px,
    Px,
    Px
]): boolean {
    let inside = false;
    for (let i = 0, j = 3; i < 4; j = i++) {
        const xi = q[i].x, yi = q[i].y, xj = q[j].x, yj = q[j].y;
        const denom = (yj - yi) || 1e-9;
        const intersect = ((yi > py) !== (yj > py)) &&
            (px < (xj - xi) * (py - yi) / denom + xi);
        if (intersect)
            inside = !inside;
    }
    return inside;
}
export function hitTestParallelChannel(a: Px, b: Px, c: Px, px: number, py: number, tol: number): boolean {
    const g = parallelChannelGeometry(a, b, c);
    if (segDist(px, py, g.base[0], g.base[1]) < tol)
        return true;
    if (segDist(px, py, g.parallel[0], g.parallel[1]) < tol)
        return true;
    if (segDist(px, py, g.median[0], g.median[1]) < tol)
        return true;
    return pointInQuad(px, py, g.fill);
}
