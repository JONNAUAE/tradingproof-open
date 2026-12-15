import type { V3PaintCtx, V3Px, V3ToolDef } from './v3Registry';
import { colorWithAlpha, textNoteFontSize, textNoteLineHeight, textNoteLines, TEXT_NOTE_FONT_DEFAULT } from '@/lib/drawingToolsV2';
import { V3_FONT_FAMILY, v3ClampCenter, v3InBox, v3RoundRectPath, v3TextWidth, type V3Box } from './v3Shared';
export const NOTE_MARKER = 18;
export const NOTE_TAIL = 6;
const PAD = 6;
export function noteMarkerBox(anchor: V3Px, maxX?: number): V3Box {
    const cx = v3ClampCenter(anchor.x, NOTE_MARKER, maxX);
    return { x: cx - NOTE_MARKER / 2, y: anchor.y - NOTE_TAIL - NOTE_MARKER, w: NOTE_MARKER, h: NOTE_MARKER };
}
export function noteBubbleBox(anchor: V3Px, textW: number, lines: number, fontPx: number, maxX?: number): V3Box {
    const lh = textNoteLineHeight(fontPx);
    const w = Math.ceil(textW) + PAD * 2;
    const h = Math.max(1, lines) * lh + PAD * 2;
    const marker = noteMarkerBox(anchor, maxX);
    const above = marker.y - 4 - h;
    const cx = v3ClampCenter(anchor.x, w, maxX);
    return { x: cx - w / 2, y: above >= 2 ? above : anchor.y + 6, w, h };
}
export const NOTE_TOOL: V3ToolDef = {
    id: 'note',
    icon: { paths: [
            { d: 'M6 4h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-4l-2 3-2-3H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z' },
            { d: 'M8 8.5h8' },
            { d: 'M8 12h5' },
        ] },
    barStyle: 'swatches',
    hintKey: 'chart.drawing.bar.hintText',
    create: () => ({ text: '', textFontSize: TEXT_NOTE_FONT_DEFAULT }),
    handles: (_d, pts) => pts.slice(0, 1),
    hitBody: (_d, pts, p, ctx) => {
        if (pts.length === 0)
            return false;
        if (v3InBox(noteMarkerBox(pts[0], ctx.areaW), p, 3))
            return true;
        return v3InBox(ctx.box, p, 2);
    },
    paint: (ctx: V3PaintCtx, d, pts, o) => {
        const a = pts[0];
        if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y))
            return;
        const marker = noteMarkerBox(a, o.areaW);
        const tx = Math.max(marker.x + 5, Math.min(marker.x + marker.w - 5, a.x));
        ctx.save();
        v3RoundRectPath(ctx, marker.x, marker.y, marker.w, marker.h, 4);
        ctx.fillStyle = d.color;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tx - 4, marker.y + marker.h - 0.5);
        ctx.lineTo(tx + 4, marker.y + marker.h - 0.5);
        ctx.lineTo(a.x, a.y);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);
        ctx.strokeStyle = o.palette.inkOnBright;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(marker.x + 4.5, marker.y + 6);
        ctx.lineTo(marker.x + marker.w - 4.5, marker.y + 6);
        ctx.moveTo(marker.x + 4.5, marker.y + 9.5);
        ctx.lineTo(marker.x + marker.w - 4.5, marker.y + 9.5);
        ctx.moveTo(marker.x + 4.5, marker.y + 13);
        ctx.lineTo(marker.x + marker.w - 7.5, marker.y + 13);
        ctx.stroke();
        ctx.restore();
        const lines = textNoteLines(d.text);
        if (!o.isActive || o.isDraft || lines.length === 0)
            return;
        const fs = textNoteFontSize(d);
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);
        ctx.font = `${fs}px ${o.fontFamily ?? V3_FONT_FAMILY}`;
        const tw = Math.max(...lines.map((l) => v3TextWidth(ctx, l, fs)));
        const bubble = noteBubbleBox(a, tw, lines.length, fs, o.areaW);
        v3RoundRectPath(ctx, bubble.x, bubble.y, bubble.w, bubble.h, 4);
        ctx.fillStyle = o.palette.overlayBg85;
        ctx.fill();
        ctx.fillStyle = colorWithAlpha(d.color, 0.1);
        ctx.fill();
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = d.textColor ?? o.palette.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const lh = textNoteLineHeight(fs);
        lines.forEach((l, i) => ctx.fillText(l, bubble.x + PAD, bubble.y + PAD + i * lh + Math.round((lh - fs) / 2)));
        ctx.restore();
        return { box: bubble };
    },
};
