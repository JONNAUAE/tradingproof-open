export interface FanPt {
    x: number;
    y: number;
}
export const DEFAULT_PITCHFAN_FRACTIONS: readonly number[] = [0.25, 0.382, 0.5, 0.618, 0.75];
export function lerpFanPoint(a: FanPt, b: FanPt, f: number): FanPt {
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}
export function pitchfanAnchors(p1: FanPt, p2: FanPt, fractions: readonly number[] = DEFAULT_PITCHFAN_FRACTIONS): FanPt[] {
    return fractions.map(f => lerpFanPoint(p1, p2, f));
}
export function pitchfanFarPoint(p0: FanPt, anchor: FanPt, reach: number): FanPt {
    const dx = anchor.x - p0.x, dy = anchor.y - p0.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6)
        return { x: anchor.x, y: anchor.y };
    return { x: p0.x + (dx / len) * reach, y: p0.y + (dy / len) * reach };
}
export function pitchfanRays(p0: FanPt, p1: FanPt, p2: FanPt, reach: number, fractions: readonly number[] = DEFAULT_PITCHFAN_FRACTIONS): {
    anchor: FanPt;
    far: FanPt;
}[] {
    return pitchfanAnchors(p1, p2, fractions).map(anchor => ({
        anchor,
        far: pitchfanFarPoint(p0, anchor, reach),
    }));
}
