export const FINGER_HIT_RADIUS = 14;
export interface FingerHit<T> {
    value: T;
    dx: number;
    dy: number;
}
const DIRS: ReadonlyArray<readonly [
    number,
    number
]> = [
    [0, -1], [0, 1], [-1, 0], [1, 0],
    [-Math.SQRT1_2, -Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2],
    [-Math.SQRT1_2, Math.SQRT1_2], [Math.SQRT1_2, Math.SQRT1_2],
];
export interface FingerHitOptions<T> {
    prefer?: T | null;
    bounds?: {
        w: number;
        h: number;
    };
}
export function fingerHit<T>(hit: (px: number, py: number) => T | null | undefined, px: number, py: number, radius: number = FINGER_HIT_RADIUS, opts: FingerHitOptions<T> = {}): FingerHit<T> | null {
    const exact = hit(px, py);
    if (exact != null)
        return { value: exact, dx: 0, dy: 0 };
    if (!(radius > 0))
        return null;
    const b = opts.bounds;
    for (const r of [radius / 2, radius]) {
        let first: FingerHit<T> | null = null;
        for (const [ux, uy] of DIRS) {
            const dx = Math.round(ux * r);
            const dy = Math.round(uy * r);
            const x = px + dx, y = py + dy;
            if (b && (x < 0 || y < 0 || x > b.w || y > b.h))
                continue;
            const v = hit(x, y);
            if (v == null)
                continue;
            if (opts.prefer != null && v === opts.prefer)
                return { value: v, dx, dy };
            if (!first)
                first = { value: v, dx, dy };
        }
        if (first)
            return first;
    }
    return null;
}
