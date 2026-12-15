import { ofAccumulateProfile, ofSpecFor, ofValueArea, type OfCandle, type OfLevel } from '@tp/types';
import { clearMagnetExtraProvider, setMagnetExtraProvider, type MagnetExtraProvider } from '@/lib/magnetSnap';
import type { OfBookSnapshot, OfSession } from './engine';
import { peekOfSession } from './pool';
import { chartTfMs, ofCandleEndMs } from './replay';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
const DAY_MS = 86400000;
export function profileSnapLevels(levels: ReadonlyArray<OfLevel>, bin: number): number[] {
    if (!(bin > 0))
        return [];
    const va = ofValueArea(levels);
    if (!va)
        return [];
    return [va.poc + bin / 2, va.vah + bin, va.val].map((p) => Math.round(p * 1e8) / 1e8);
}
export function candleSnapLevels(c: OfCandle): number[] {
    return profileSnapLevels(c.levels, c.bin);
}
export function sessionProfileUpTo(candles: ReadonlyArray<OfCandle>, t: number): {
    levels: OfLevel[];
    bin: number;
} | null {
    return ofAccumulateProfile(candles, Math.floor(t / DAY_MS) * DAY_MS, t);
}
export function wallSnapLevels(book: OfBookSnapshot | null, wallUsd: number, max = 8): number[] {
    if (!book || !(wallUsd > 0))
        return [];
    const walls: Array<{
        p: number;
        usd: number;
    }> = [];
    for (const side of [book.bids, book.asks]) {
        for (const [p, q] of side) {
            const usd = p * q;
            if (Number.isFinite(usd) && usd >= wallUsd)
                walls.push({ p, usd });
        }
    }
    walls.sort((a, b) => b.usd - a.usd);
    return walls.slice(0, Math.max(0, max)).map((w) => w.p);
}
export function ofSnapTargetsAt(session: OfSession, t: number, wallUsd: number | null): number[] {
    const tf = session.tfMs;
    const day0 = Math.floor(t / DAY_MS) * DAY_MS;
    const cs = session.candles(Math.min(day0, t), t);
    const own = cs.find((c) => c.t === t);
    if (!own)
        return [];
    const out = new Set<number>(candleSnapLevels(own));
    if (tf < DAY_MS) {
        const sess = sessionProfileUpTo(cs, t);
        if (sess)
            for (const p of profileSnapLevels(sess.levels, sess.bin))
                out.add(p);
    }
    if (own.live && wallUsd !== null)
        for (const p of wallSnapLevels(session.book(), wallUsd))
            out.add(p);
    return [...out].filter((p) => Number.isFinite(p));
}
export interface OfMagnetDeps {
    activeFor(symbol: string): boolean;
    peek(symbol: string, tfMs: number): OfSession | null;
    wallUsdFor(symbol: string): number | null;
    horizon?(): number | null;
}
export function createOfMagnetProvider(deps: OfMagnetDeps): MagnetExtraProvider {
    return ({ symbol, timeframe, time }) => {
        if (!symbol || !Number.isFinite(time))
            return undefined;
        if (!deps.activeFor(symbol))
            return undefined;
        const tfMs = chartTfMs(timeframe);
        if (!(tfMs > 0))
            return undefined;
        const h = deps.horizon?.() ?? null;
        if (h !== null && ofCandleEndMs(time, tfMs) > h)
            return undefined;
        const s = deps.peek(symbol, tfMs);
        if (!s)
            return undefined;
        const targets = ofSnapTargetsAt(s, time, h === null ? deps.wallUsdFor(symbol) : null);
        return targets.length > 0 ? targets : undefined;
    };
}
export const OF_MAGNET_DEPS: OfMagnetDeps = {
    activeFor: (symbol) => {
        const s = useOrderFlow2Store.getState();
        return s.on === true && s.active[symbol.toUpperCase()] === true;
    },
    peek: peekOfSession,
    wallUsdFor: (symbol) => ofSpecFor(symbol)?.wallUsd ?? null,
};
let installed: MagnetExtraProvider | null = null;
export function installOfMagnet(deps: OfMagnetDeps = OF_MAGNET_DEPS): () => void {
    if (installed === null) {
        installed = createOfMagnetProvider(deps);
        setMagnetExtraProvider(installed);
    }
    const mine = installed;
    return () => {
        if (installed !== mine)
            return;
        clearMagnetExtraProvider(mine);
        installed = null;
    };
}
