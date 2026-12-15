import type { OHLCV, VolumeProfileData, VolumeNode } from '@tp/types';
export interface VolumeNodeOptions {
    hvnPct?: number;
    lvnPct?: number;
    maxNodes?: number;
}
export const DEFAULT_HVN_PCT = 70;
export const DEFAULT_LVN_PCT = 30;
export const DEFAULT_MAX_NODES = 6;
function clampPct(v: number | undefined, fallback: number): number {
    if (typeof v !== 'number' || !Number.isFinite(v))
        return fallback;
    if (v < 0)
        return 0;
    if (v > 100)
        return 100;
    return v;
}
export function detectVolumeNodes(profile: VolumeProfileData, opts: VolumeNodeOptions = {}): VolumeNode[] {
    const bins = profile.bins;
    const r = bins.length;
    if (r < 3)
        return [];
    const pocIdx = profile.pocIdx;
    const pocVol = pocIdx >= 0 && pocIdx < r ? bins[pocIdx].volume : 0;
    if (!(pocVol > 0))
        return [];
    const hvnPct = clampPct(opts.hvnPct, DEFAULT_HVN_PCT);
    const lvnPct = clampPct(opts.lvnPct, DEFAULT_LVN_PCT);
    const maxNodes = Math.max(1, Math.floor(opts.maxNodes ?? DEFAULT_MAX_NODES));
    const hvnThresh = (hvnPct / 100) * pocVol;
    const lvnThresh = (lvnPct / 100) * pocVol;
    const found: VolumeNode[] = [];
    let i = 0;
    while (i < r) {
        let j = i;
        while (j + 1 < r && bins[j + 1].volume === bins[i].volume)
            j++;
        const v = bins[i].volume;
        const touchesEdge = i === 0 || j === r - 1;
        const runHasPoc = pocIdx >= i && pocIdx <= j;
        if (!touchesEdge && !runHasPoc) {
            const left = bins[i - 1].volume;
            const right = bins[j + 1].volume;
            const center = Math.floor((i + j) / 2);
            const src = bins[center];
            const strength = v / pocVol;
            if (v > left && v > right && v >= hvnThresh) {
                found.push({
                    kind: 'hvn', binIdx: center,
                    price: src.price, priceLow: src.low, priceHigh: src.high,
                    volume: v, strength,
                    startIdx: profile.startIdx, endIdx: profile.endIdx,
                });
            }
            else if (v < left && v < right && v <= lvnThresh) {
                found.push({
                    kind: 'lvn', binIdx: center,
                    price: src.price, priceLow: src.low, priceHigh: src.high,
                    volume: v, strength,
                    startIdx: profile.startIdx, endIdx: profile.endIdx,
                });
            }
        }
        i = j + 1;
    }
    if (found.length <= maxNodes)
        return found;
    const significance = (nd: VolumeNode): number => (nd.kind === 'hvn' ? nd.strength : 1 - nd.strength);
    const kept = found
        .slice()
        .sort((a, b) => significance(b) - significance(a))
        .slice(0, maxNodes);
    kept.sort((a, b) => a.binIdx - b.binIdx);
    return kept;
}
export function volumeNodeTouchCounts(volumes: ArrayLike<number>, r: number, pocIdx: number, edge: ArrayLike<number>, opts: VolumeNodeOptions, low: number, high: number): {
    hvn: number;
    lvn: number;
} {
    let hvn = 0;
    let lvn = 0;
    if (r < 3)
        return { hvn, lvn };
    const pocVol = pocIdx >= 0 && pocIdx < r ? volumes[pocIdx] : 0;
    if (!(pocVol > 0))
        return { hvn, lvn };
    const hvnPct = clampPct(opts.hvnPct, DEFAULT_HVN_PCT);
    const lvnPct = clampPct(opts.lvnPct, DEFAULT_LVN_PCT);
    const maxNodes = Math.max(1, Math.floor(opts.maxNodes ?? DEFAULT_MAX_NODES));
    const hvnThresh = (hvnPct / 100) * pocVol;
    const lvnThresh = (lvnPct / 100) * pocVol;
    const scan = (onNode: (kind: 'hvn' | 'lvn', binIdx: number, strength: number) => void): void => {
        let i = 0;
        while (i < r) {
            let j = i;
            while (j + 1 < r && volumes[j + 1] === volumes[i])
                j++;
            const v = volumes[i];
            const touchesEdge = i === 0 || j === r - 1;
            const runHasPoc = pocIdx >= i && pocIdx <= j;
            if (!touchesEdge && !runHasPoc) {
                const left = volumes[i - 1];
                const right = volumes[j + 1];
                const center = Math.floor((i + j) / 2);
                const strength = v / pocVol;
                if (v > left && v > right && v >= hvnThresh)
                    onNode('hvn', center, strength);
                else if (v < left && v < right && v <= lvnThresh)
                    onNode('lvn', center, strength);
            }
            i = j + 1;
        }
    };
    let kept: Array<{
        kind: 'hvn' | 'lvn';
        binIdx: number;
        sig: number;
    }> = [];
    let nFound = 0;
    let finite = true;
    scan((kind, binIdx, strength) => {
        nFound++;
        const sig = kind === 'hvn' ? strength : 1 - strength;
        if (sig !== sig)
            finite = false;
        let p = kept.length;
        while (p > 0 && kept[p - 1].sig < sig)
            p--;
        if (p < maxNodes) {
            kept.splice(p, 0, { kind, binIdx, sig });
            if (kept.length > maxNodes)
                kept.pop();
        }
    });
    if (!finite && nFound > maxNodes) {
        const found: Array<{
            kind: 'hvn' | 'lvn';
            binIdx: number;
            strength: number;
        }> = [];
        scan((kind, binIdx, strength) => { found.push({ kind, binIdx, strength }); });
        const significance = (nd: {
            kind: 'hvn' | 'lvn';
            strength: number;
        }): number => (nd.kind === 'hvn' ? nd.strength : 1 - nd.strength);
        kept = found.slice().sort((a, b) => significance(b) - significance(a)).slice(0, maxNodes)
            .map((nd) => ({ kind: nd.kind, binIdx: nd.binIdx, sig: significance(nd) }));
    }
    for (const nd of kept) {
        if (low <= edge[nd.binIdx + 1] && high >= edge[nd.binIdx]) {
            if (nd.kind === 'hvn')
                hvn++;
            else
                lvn++;
        }
    }
    return { hvn, lvn };
}
export function nodeTouchSeries(candles: ReadonlyArray<OHLCV>, nodes: ReadonlyArray<VolumeNode>, n: number): {
    hvn_touch: number[];
    lvn_touch: number[];
} {
    const hvn_touch = new Array<number>(n).fill(0);
    const lvn_touch = new Array<number>(n).fill(0);
    if (nodes.length === 0)
        return { hvn_touch, lvn_touch };
    for (let i = 0; i < n; i++) {
        const c = candles[i];
        if (!c)
            continue;
        let hc = 0;
        let lc = 0;
        for (const nd of nodes) {
            if (i < nd.startIdx || i > nd.endIdx)
                continue;
            if (c.low <= nd.priceHigh && c.high >= nd.priceLow) {
                if (nd.kind === 'hvn')
                    hc++;
                else
                    lc++;
            }
        }
        hvn_touch[i] = hc;
        lvn_touch[i] = lc;
    }
    return { hvn_touch, lvn_touch };
}
export function extendNodeEndIdx(node: VolumeNode, toIdx: number): VolumeNode {
    if (toIdx <= node.endIdx)
        return node;
    return { ...node, endIdx: toIdx };
}
