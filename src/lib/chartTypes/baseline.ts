export interface BaselinePoint {
    x: number;
    v: number;
}
export interface BaselineSegment {
    above: boolean;
    points: BaselinePoint[];
}
export function baselineLevel(minPrice: number, maxPrice: number): number {
    if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice))
        return NaN;
    return (minPrice + maxPrice) / 2;
}
export function splitSegments(values: readonly number[], level: number): BaselineSegment[] {
    if (values.length === 0)
        return [];
    if (!Number.isFinite(level)) {
        return [{ above: true, points: values.map((v, i) => ({ x: i, v })) }];
    }
    const segments: BaselineSegment[] = [];
    const sideOf = (v: number): 1 | -1 | 0 => (v > level ? 1 : v < level ? -1 : 0);
    let firstSide: 1 | -1 = 1;
    for (const v of values) {
        const s = sideOf(v);
        if (s !== 0) {
            firstSide = s;
            break;
        }
    }
    let cur: BaselineSegment = { above: firstSide === 1, points: [{ x: 0, v: values[0] }] };
    let curSide: 1 | -1 = firstSide;
    for (let i = 1; i < values.length; i++) {
        const v = values[i];
        const s = sideOf(v);
        if (s === 0) {
            cur.points.push({ x: i, v });
            continue;
        }
        if (s === curSide) {
            cur.points.push({ x: i, v });
            continue;
        }
        const prev = values[i - 1];
        let boundary: BaselinePoint;
        if (sideOf(prev) === 0) {
            boundary = { x: i - 1, v: prev };
        }
        else {
            const t = (level - prev) / (v - prev);
            boundary = { x: i - 1 + t, v: level };
            cur.points.push(boundary);
        }
        segments.push(cur);
        cur = { above: s === 1, points: [boundary, { x: i, v }] };
        curSide = s;
    }
    segments.push(cur);
    return segments;
}
