import { onChartFrame } from '@/lib/chartLayers/frameBus';
export interface TailFrameLike {
    sFloat: number;
    eAdj: number;
    candles: ReadonlyArray<{
        time: number;
    }>;
    replayActive?: boolean;
}
export interface TailFollowTarget {
    oldLast: number;
    oldLen: number;
    newLast: number;
}
export type TailFollowStep = {
    kind: 'wait';
} | {
    kind: 'done';
} | {
    kind: 'follow';
    time: number;
};
function lastAtOrBefore(candles: ReadonlyArray<{
    time: number;
}>, t: number): number {
    let lo = 0;
    let hi = candles.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (candles[mid].time <= t)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo - 1;
}
export function tailFollowStep(frame: TailFrameLike, target: TailFollowTarget): TailFollowStep {
    const candles = frame.candles;
    const n = Array.isArray(candles) ? candles.length : 0;
    if (frame.replayActive)
        return { kind: 'done' };
    if (n < 2 || !Number.isFinite(frame.eAdj) || !Number.isFinite(frame.sFloat))
        return { kind: 'wait' };
    if (candles[n - 1].time < target.newLast)
        return { kind: 'wait' };
    if (frame.eAdj >= n - 2)
        return { kind: 'done' };
    const at = candles[0].time <= target.oldLast ? lastAtOrBefore(candles, target.oldLast) : target.oldLen - 1;
    if (frame.eAdj < at - 1 || frame.eAdj > at + 2)
        return { kind: 'wait' };
    const span = Math.max(20, frame.eAdj - frame.sFloat);
    const idx = Math.min(n - 1, Math.max(0, n - Math.floor(span / 2)));
    return { kind: 'follow', time: candles[idx].time };
}
const MAX_FRAMES = 600;
const INPUT_EVENTS = ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const;
let _disarm: (() => void) | null = null;
export interface ArmTailFollowOptions extends TailFollowTarget {
    isCurrent: () => boolean;
    navigate: (time: number) => void;
}
export function armTailFollow(o: ArmTailFollowOptions): void {
    disarmTailFollow();
    if (!(o.newLast > o.oldLast))
        return;
    let frames = 0;
    let live = true;
    const stop = () => {
        if (!live)
            return;
        live = false;
        off();
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            for (const ev of INPUT_EVENTS)
                window.removeEventListener(ev, stop, true);
        }
        if (_disarm === stop)
            _disarm = null;
    };
    const off = onChartFrame((frame) => {
        if (!live)
            return;
        if (!o.isCurrent()) {
            stop();
            return;
        }
        const step = tailFollowStep(frame, o);
        if (step.kind === 'wait') {
            if (frame.candles.length > 0 && frame.candles[frame.candles.length - 1].time >= o.newLast && ++frames >= MAX_FRAMES)
                stop();
            return;
        }
        stop();
        if (step.kind !== 'follow')
            return;
        const time = step.time;
        setTimeout(() => { if (o.isCurrent())
            o.navigate(time); }, 0);
    });
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        for (const ev of INPUT_EVENTS)
            window.addEventListener(ev, stop, { capture: true, passive: true });
    }
    _disarm = stop;
}
export function disarmTailFollow(): void {
    _disarm?.();
    _disarm = null;
}
export function tailFollowArmed(): boolean {
    return _disarm !== null;
}
