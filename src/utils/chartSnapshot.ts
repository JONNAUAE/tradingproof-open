import { colors } from '@/lib/designTokens';
import { fitCaptureSize } from '@/lib/journalCapturesApi';
export async function downloadChartSnapshot(symbol: string, timeframe: string): Promise<void> {
    const container = document.querySelector('.chart-container') as HTMLElement | null;
    if (!container) {
        console.warn('[snapshot] .chart-container not found');
        return;
    }
    const canvases = Array.from(container.querySelectorAll('canvas')) as HTMLCanvasElement[];
    if (canvases.length === 0) {
        console.warn('[snapshot] No canvas found inside .chart-container');
        return;
    }
    const width = canvases[0].width;
    const height = canvases[0].height;
    if (width === 0 || height === 0) {
        console.warn('[snapshot] Canvas has zero dimensions — chart may not be mounted yet');
        return;
    }
    const composite = document.createElement('canvas');
    composite.width = width;
    composite.height = height;
    const ctx = composite.getContext('2d');
    if (!ctx)
        return;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);
    for (const c of canvases) {
        try {
            ctx.drawImage(c, 0, 0);
        }
        catch {
        }
    }
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(139,148,158,0.55)';
    ctx.textAlign = 'right';
    ctx.fillText(`TradingProof · ${symbol} ${timeframe}`, width - 12, height - 10);
    composite.toBlob(blob => {
        if (!blob)
            return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tpopen_${symbol}_${timeframe}_${new Date().toISOString().slice(0, 16).replace('T', '_')}.png`;
        a.click();
        URL.revokeObjectURL(url);
    }, 'image/png');
}
export const SNAPSHOT_SCALES = [1, 0.75, 0.5, 0.35, 0.25] as const;
export const SNAPSHOT_QUALITIES = [0.85, 0.72, 0.6, 0.45] as const;
export type SnapshotEncode = (canvas: HTMLCanvasElement, type: 'image/webp' | 'image/jpeg', quality: number) => Promise<Blob | null>;
const canvasToBlob: SnapshotEncode = (canvas, type, quality) => new Promise<Blob | null>((resolve) => {
    try {
        canvas.toBlob(resolve, type, quality);
    }
    catch {
        resolve(null);
    }
});
export async function encodeWithinCap(render: (scale: number) => HTMLCanvasElement | null, maxBytes: number, encode: SnapshotEncode = canvasToBlob): Promise<Blob | null> {
    if (!(maxBytes > 0))
        return null;
    let type: 'image/webp' | 'image/jpeg' = 'image/webp';
    for (const scale of SNAPSHOT_SCALES) {
        const canvas = render(scale);
        if (!canvas)
            return null;
        for (let i = 0; i < SNAPSHOT_QUALITIES.length; i++) {
            const blob = await encode(canvas, type, SNAPSHOT_QUALITIES[i]);
            if (!blob)
                return null;
            if (type === 'image/webp' && blob.type !== 'image/webp') {
                type = 'image/jpeg';
                i--;
                continue;
            }
            if (blob.size > 0 && blob.size <= maxBytes && /^image\/(webp|jpeg|png)$/.test(blob.type))
                return blob;
        }
    }
    return null;
}
function chartBackground(container: HTMLElement): string {
    try {
        const bg = getComputedStyle(container).backgroundColor;
        if (bg && bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg))
            return bg;
    }
    catch { }
    return colors.bg;
}
export function composeChartSnapshot(opts: {
    symbol: string;
    timeframe: string;
    root?: ParentNode | null;
}): HTMLCanvasElement | null {
    if (typeof document === 'undefined')
        return null;
    const scope: ParentNode = opts.root ?? document;
    const container = scope.querySelector('.chart-container') as HTMLElement | null;
    if (!container)
        return null;
    const canvases = Array.from(container.querySelectorAll('canvas')) as HTMLCanvasElement[];
    if (canvases.length === 0)
        return null;
    const width = canvases[0].width;
    const height = canvases[0].height;
    if (!(width > 0) || !(height > 0))
        return null;
    const composite = document.createElement('canvas');
    composite.width = width;
    composite.height = height;
    const ctx = composite.getContext('2d');
    if (!ctx)
        return null;
    ctx.fillStyle = chartBackground(container);
    ctx.fillRect(0, 0, width, height);
    for (const c of canvases) {
        try {
            ctx.drawImage(c, 0, 0);
        }
        catch { }
    }
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(139,148,158,0.55)';
    ctx.textAlign = 'right';
    ctx.fillText(`TradingProof · ${opts.symbol} ${opts.timeframe}`, width - 12, height - 10);
    return composite;
}
export function encodeChartCanvas(composite: HTMLCanvasElement, maxBytes: number, encode?: SnapshotEncode): Promise<Blob | null> {
    const width = composite.width;
    const height = composite.height;
    const base = fitCaptureSize(width, height);
    const render = (scale: number): HTMLCanvasElement | null => {
        const w = Math.max(1, Math.round(base.width * scale));
        const h = Math.max(1, Math.round(base.height * scale));
        if (base.width === 0)
            return null;
        if (w === width && h === height)
            return composite;
        const out = document.createElement('canvas');
        out.width = w;
        out.height = h;
        const octx = out.getContext('2d');
        if (!octx)
            return null;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(composite, 0, 0, w, h);
        return out;
    };
    return encodeWithinCap(render, maxBytes, encode);
}
export function chartCanvasPng(composite: HTMLCanvasElement): Promise<Blob | null> {
    return new Promise<Blob | null>((resolve) => {
        try {
            composite.toBlob(resolve, 'image/png');
        }
        catch {
            resolve(null);
        }
    });
}
export async function captureChartBlob(opts: {
    symbol: string;
    timeframe: string;
    maxBytes: number;
    root?: ParentNode | null;
    encode?: SnapshotEncode;
}): Promise<Blob | null> {
    const composite = composeChartSnapshot(opts);
    if (!composite)
        return null;
    return encodeChartCanvas(composite, opts.maxBytes, opts.encode);
}
