export type PitchforkVariant = 'original' | 'schiff' | 'modified' | 'inside';
export interface PfPoint {
    x: number;
    y: number;
}
export interface PfSegment {
    a: PfPoint;
    b: PfPoint;
}
export interface PitchforkGeometry {
    origin: PfPoint;
    median: PfSegment;
    upperTine: PfSegment;
    lowerTine: PfSegment;
    baseLine: PfSegment;
    handle: PfSegment | null;
}
const mid = (a: PfPoint, b: PfPoint): PfPoint => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function projectForward(S: PfPoint, dir: PfPoint, xMax: number): PfPoint {
    if (dir.x > 1e-6) {
        const t = Math.max(0, (xMax - S.x) / dir.x);
        return { x: S.x + dir.x * t, y: S.y + dir.y * t };
    }
    const len = Math.hypot(dir.x, dir.y) || 1;
    const k = 100000 / len;
    return { x: S.x + dir.x * k, y: S.y + dir.y * k };
}
export function computePitchfork(p0: PfPoint, p1: PfPoint, p2: PfPoint, xMax: number, variant: PitchforkVariant = 'original'): PitchforkGeometry {
    const M = mid(p1, p2);
    let origin: PfPoint;
    switch (variant) {
        case 'schiff':
            origin = { x: p0.x, y: mid(p0, M).y };
            break;
        case 'modified':
            origin = mid(p0, M);
            break;
        case 'original':
        case 'inside':
        default:
            origin = p0;
            break;
    }
    const dir = { x: M.x - origin.x, y: M.y - origin.y };
    const base1 = variant === 'inside' ? mid(p0, p1) : p1;
    const base2 = variant === 'inside' ? mid(p0, p2) : p2;
    return {
        origin,
        median: { a: origin, b: projectForward(origin, dir, xMax) },
        upperTine: { a: base1, b: projectForward(base1, dir, xMax) },
        lowerTine: { a: base2, b: projectForward(base2, dir, xMax) },
        baseLine: { a: base1, b: base2 },
        handle: (origin.x === p0.x && origin.y === p0.y) ? null : { a: p0, b: origin },
    };
}
