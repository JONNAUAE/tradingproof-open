'use client';
import { useTier } from '@/hooks/useTier';
import { isOfTapeOnlySymbol, of2ChartAllows, of2ChartSpecFor, of2MountsFor, useCgPairsOn } from '@/lib/orderflow2/cgTape';
import { useEffect, useMemo, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { TF_MS, cgPairSymbolMeta, ofSessionWindowAt, type OfEvent, type OfHeatColumn, type OfSessionMode } from '@tp/types';
import { useChartStore } from '@/stores/chartStore';
import { sessionModeOf, useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { sessionsFitTf } from '@/lib/orderflow2/render/sessions';
import { subscribeOrderFlowEngine, type OfSession } from '@/lib/orderflow2/engine';
import { ensureOrderFlowEngine } from '@/lib/orderflow2/session/load';
import { acquireChartOfSession } from '@/lib/orderflow2/replayCursor';
import type { OfSessionLease } from '@/lib/orderflow2/pool';
import { requestCoreRedraw, setCoreCandlePainter, type CoreCandleArgs } from '@/lib/chartLayers/coreCandles';
import { useChartLayer } from '@/lib/chartLayers/useChartLayer';
import { invalidateChartLayers } from '@/lib/chartLayers/registry';
import { layerZ } from '@/lib/chartLayers/zIndex';
import type { ChartLayer } from '@/lib/chartLayers/types';
import { selectChartLabelZone } from '@/lib/chartTimezone';
import { buildXrayModel } from '@/lib/orderflow2/render/model';
import { autoBinK, binTimes, userBin } from '@/lib/orderflow2/render/lod';
import { createXrayPaintState, pxPerPriceAt, setXrayIntroFrameRequest, DAY_MS, xrayPaintAfter, xrayPaintCandles, xrayPaintVolume, type XrayPaintState, } from '@/lib/orderflow2/render/paint';
import { createXrayDetailState, paintXrayDetail, type DetailInputs } from '@/lib/orderflow2/render/detail';
import { buildMarks, createMarksState, markRowsAt, paintMarks, type MarksOn, type OfMark } from '@/lib/orderflow2/render/marks';
import { markXraySummary, setXraySummary, summarize, EMPTY_SUMMARY } from '@/lib/orderflow2/render/summary';
import { sessionUsd, setSessionUsd } from '@/open/bar/sessionUsd';
import { ofLocaleOf, priceDigits } from '@/lib/orderflow2/render/format';
import { getActiveXrayState, lensWanted, noteXrayCandleColors, setActiveXrayState } from '@/lib/orderflow2/render/shared';
export function ofUnitFor(symbol: string, locale: 'es' | 'en'): string {
    const s = symbol.toUpperCase();
    if (s === 'XAUUSDT' || s === 'XAGUSDT')
        return 'oz';
    if (s === 'CLUSDT')
        return locale === 'es' ? 'barriles' : 'barrels';
    if (s === 'QQQUSDT' || s === 'SPYUSDT' || s === 'NVDAUSDT')
        return locale === 'es' ? 'acciones' : 'shares';
    if (s === 'SOLUSDCCG')
        return 'SOL';
    if (s === 'CBBTCUSDCCG')
        return 'cbBTC';
    const cg = cgPairSymbolMeta(s);
    if (cg)
        return cg.providerSymbol.split('/')[0] || cg.display;
    return s.replace(/USDT$/, '');
}
interface DataRefs {
    session: OfSession | null;
    lastRev: number;
    from: number;
    to: number;
    binK: number;
    bin: number;
    ratio: number;
    bigUsd: number;
    builtRatio: number;
    builtBigUsd: number;
    cap: number;
    sessMode: OfSessionMode | null;
}
export function XrayLayer() {
    const symbol = useChartStore((s) => s.symbol);
    const timeframe = useChartStore((s) => s.timeframe);
    const key = String(symbol ?? '').toUpperCase();
    const cgOn = useCgPairsOn();
    const spec = of2ChartSpecFor(key, cgOn);
    const planAllows = of2ChartAllows(useTier().tier, key, cgOn);
    const active = useOrderFlow2Store((s) => of2MountsFor(s.on, key, cgOn) && s.active[key] === true) && planAllows;
    const settings = useOrderFlow2Store((s) => s.settings);
    const chosenBin = useOrderFlow2Store((s) => s.binBySymbol[key] ?? s.settings.bin ?? 0);
    const sessionMode = useOrderFlow2Store((s) => sessionModeOf(s, key));
    const t = useTranslations('orderflow2');
    const locale = ofLocaleOf(useLocale());
    const labelZone = useChartStore(selectChartLabelZone);
    const tfMsRaw = (TF_MS as Record<string, number>)[timeframe];
    const tfMs = tfMsRaw && tfMsRaw > 0 ? tfMsRaw : 0;
    const on = active && spec !== null && tfMs > 0;
    const st: XrayPaintState = useMemo(() => createXrayPaintState(), []);
    const detail = useMemo(() => createXrayDetailState(), []);
    const marks = useMemo(() => createMarksState(), []);
    const data = useRef<DataRefs>({ session: null, lastRev: -1, from: 0, to: 0, binK: 0, bin: 0, ratio: 3, bigUsd: 0, builtRatio: NaN, builtBigUsd: NaN, cap: Infinity, sessMode: null });
    const onRef = useRef(on);
    onRef.current = on;
    const symbolRef = useRef(key);
    symbolRef.current = key;
    const specRef = useRef(spec);
    specRef.current = spec;
    const chosenRef = useRef(chosenBin);
    chosenRef.current = chosenBin;
    st.texts = useMemo(() => ({
        valueTop: t('xray.valueTop'), valueBottom: t('xray.valueBottom'), mostTraded: t('xray.mostTraded'),
        delta: t('xray.delta'), cumulative: t('xray.cumulative'),
    }), [t]);
    st.sessions.texts = useMemo(() => ({
        untouchedPoc: t('sessions.untouchedPoc'), hvn: t('sessions.hvn'), lvn: t('sessions.lvn'),
        names: { asia: t('sessions.asia'), london: t('sessions.london'), new_york: t('sessions.newYork'), close: t('sessions.close'), day: t('sessions.day') },
    }), [t]);
    st.sessions.mode = sessionMode;
    st.locale = locale;
    st.tapeOnly = isOfTapeOnlySymbol(key);
    const sessionsOn = settings.sessions === true && cgOn;
    st.layers = useMemo(() => ({ xray: settings.xray, profile: settings.profile, bigTrades: settings.bigTrades, deltaStrips: settings.deltaStrips, sessions: sessionsOn }), [settings.xray, settings.profile, settings.bigTrades, settings.deltaStrips, sessionsOn]);
    data.current.sessMode = sessionsOn ? sessionMode : null;
    data.current.ratio = settings.imbalanceRatio > 1 ? settings.imbalanceRatio : 3;
    data.current.bigUsd = settings.bigTradeUsd ?? spec?.bigTradeUsd ?? 1000000;
    const markTexts = useMemo(() => ({
        iceberg: t('marks.iceberg'), absorption: t('marks.absorption'), sweep: t('marks.sweep'),
        wallStanding: t('marks.wallStanding'), wallFilled: t('marks.wallFilled'), wallPulled: t('marks.wallPulled'),
        shown: t('marks.shown'), levels: t('marks.levels'), fromBook: t('marks.fromBook'), fromTape: t('marks.fromTape'),
    }), [t]);
    const detailInputs = useRef<DetailInputs | null>(null);
    detailInputs.current = {
        st,
        texts: {
            price: t('detail.price'), bought: t('detail.bought'), sold: t('detail.sold'), delta: t('detail.delta'),
            ofCandle: t('detail.ofCandle'), candle: t('detail.candle'), cumulative: t('detail.cumulative'), resting: t('detail.resting'),
        },
        unit: ofUnitFor(key, locale),
        priceDigits: spec ? priceDigits(spec.bin, spec.tick) : 2,
        timeZone: labelZone,
        locale,
        heatAt: (ts: number): ReadonlyArray<OfHeatColumn> => data.current.session?.heat(ts - tfMs, ts + tfMs) ?? NO_HEAT,
        marksAt: (x: number, y: number) => markRowsAt(marks, x, y, markTexts, ofUnitFor(key, locale), locale),
    };
    const marksOn = useRef<MarksOn>({ iceberg: true, walls: true, sweeps: true });
    marksOn.current.iceberg = settings.iceberg;
    marksOn.current.walls = settings.walls;
    marksOn.current.sweeps = settings.bigTrades;
    useEffect(() => { requestCoreRedraw(); invalidateChartLayers(); }, [st.texts, st.layers, locale, chosenBin, settings.imbalanceRatio, settings.bigTradeUsd, settings.iceberg, settings.walls, settings.bigTrades, labelZone, sessionMode]);
    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
            return;
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        const apply = () => { st.reducedMotion = mq.matches; };
        apply();
        mq.addEventListener?.('change', apply);
        return () => mq.removeEventListener?.('change', apply);
    }, [st]);
    const wasOn = useRef(on);
    useEffect(() => {
        if (on && !wasOn.current)
            st.introStart = performance.now();
        if (!on)
            st.introStart = -1;
        wasOn.current = on;
    }, [on, st]);
    useEffect(() => {
        if (!on)
            return;
        let cancelled = false;
        let off: (() => void) | null = null;
        let lease: OfSessionLease | null = null;
        const open = (): boolean => {
            if (cancelled || lease)
                return true;
            lease = acquireChartOfSession(key, tfMs);
            if (!lease)
                return false;
            const s = lease.session;
            data.current = { ...data.current, session: s, lastRev: -1, from: 0, to: 0, binK: 0, bin: 0, cap: Infinity };
            off = s.onChange(() => { requestCoreRedraw(); invalidateChartLayers(); });
            requestCoreRedraw();
            return true;
        };
        let offEngine: (() => void) | null = null;
        if (!open()) {
            offEngine = subscribeOrderFlowEngine(() => { if (open()) {
                offEngine?.();
                offEngine = null;
            } });
            ensureOrderFlowEngine();
        }
        return () => {
            cancelled = true;
            offEngine?.();
            off?.();
            lease?.release();
            data.current.session = null;
            st.model = null;
            st.painted.ok = false;
            st.painted.reason = 'none';
            st.tiles.clear();
            marks.marks = [];
            marks.rev = -1;
            marks.n = 0;
            setXraySummary({ ...EMPTY_SUMMARY, symbol: key });
            requestCoreRedraw();
        };
    }, [on, key, tfMs, st, marks]);
    useEffect(() => {
        if (!on)
            return;
        setActiveXrayState(st);
        invalidateChartLayers();
        return () => {
            if (getActiveXrayState() === st)
                setActiveXrayState(null);
            invalidateChartLayers();
        };
    }, [on, st]);
    useEffect(() => {
        if (!on)
            return;
        setXrayIntroFrameRequest(requestCoreRedraw);
        const makeSummary = () => {
            const out = summarize(symbolRef.current, st.model, st.view, st.painted.reason);
            const usd = out.hasData && st.model ? sessionUsd(st.model.candles, st.view.first, st.view.last) : { buyUsd: 0, sellUsd: 0 };
            setSessionUsd({ symbol: out.symbol, ...usd });
            return out;
        };
        st.onViewChange = () => markXraySummary(makeSummary);
        const off = setCoreCandlePainter({
            id: 'of2_xray',
            candles: (a) => {
                if (!onRef.current)
                    return false;
                noteXrayCandleColors(a.bull, a.bear);
                refreshModel(a, st, data.current, specRef.current?.bin ?? 1, chosenRef.current);
                refreshMarks(data.current, marks);
                return xrayPaintCandles(a, st, performance.now());
            },
            afterCandles: (a) => {
                if (!onRef.current)
                    return;
                xrayPaintAfter(a, st, performance.now());
                if (st.painted.ok)
                    paintMarks(a, marks, marksOn.current);
                else
                    marks.n = 0;
            },
            volumePane: (a) => (onRef.current ? xrayPaintVolume(a, st, performance.now()) : false),
        });
        return () => {
            off();
            st.onViewChange = null;
            setXrayIntroFrameRequest(null);
        };
    }, [on, st, marks]);
    const detailLayer = useMemo<ChartLayer>(() => ({
        id: 'of2_detail',
        slot: 'over',
        z: layerZ('over', 'of2_detail'),
        clip: 'main',
        isActive: (lc) => onRef.current && st.painted.ok && st.painted.lod !== 'candles' && !!lc.frame.cross && lc.frame.cross.pane === 'main' && !lensWanted(lc),
        paint: (ctx, lc) => { if (detailInputs.current)
            paintXrayDetail(ctx, lc, detail, detailInputs.current); },
    }), [st, detail]);
    useChartLayer(() => detailLayer, [detailLayer]);
    return null;
}
const NO_HEAT: ReadonlyArray<OfHeatColumn> = Object.freeze([]);
function refreshModel(a: CoreCandleArgs, st: XrayPaintState, d: DataRefs, nativeBin: number, chosen: number): void {
    const s = d.session;
    if (!s) {
        st.model = null;
        return;
    }
    const f = a.frame;
    const firstC = f.candles[f.S];
    const lastC = f.candles[Math.min(f.candles.length - 1, f.S + f.N - 1)];
    if (!firstC || !lastC)
        return;
    const mid = (f.minP + f.maxP) / 2;
    const k = pxPerPriceAt(a.pToY, mid);
    let bin: number;
    if (chosen > 0)
        bin = userBin(nativeBin, chosen);
    else {
        d.binK = autoBinK(nativeBin, k, d.binK);
        bin = binTimes(nativeBin, d.binK);
    }
    const dayStart = f.tfMs < DAY_MS ? Math.floor(lastC.time / DAY_MS) * DAY_MS : firstC.time;
    const sessStart = d.sessMode !== null && sessionsFitTf(f.tfMs, d.sessMode) ? ofSessionWindowAt(firstC.time, d.sessMode).start : Infinity;
    const needFrom = Math.min(firstC.time, dayStart, sessStart);
    const cap = f.replayActive && f.candles.length > 0 ? f.candles[f.candles.length - 1].time - 1 : Infinity;
    const covered = d.from <= needFrom && d.to >= Math.min(cap, lastC.time + f.tfMs) && d.cap === cap;
    if (!covered) {
        const span = Math.max(lastC.time - firstC.time, f.tfMs * 20);
        d.from = Math.min(firstC.time - Math.round(span / 2), needFrom);
        d.to = Math.min(cap, lastC.time + Math.round(span / 2) + f.tfMs);
        d.cap = cap;
        s.ensure(d.from, d.to);
    }
    const rev = s.rev();
    if (rev === d.lastRev && covered && bin === d.bin && st.model !== null && d.builtRatio === d.ratio && d.builtBigUsd === d.bigUsd)
        return;
    d.lastRev = rev;
    d.bin = bin;
    d.builtRatio = d.ratio;
    d.builtBigUsd = d.bigUsd;
    st.model = buildXrayModel(st.model, s.candles(d.from, d.to), s.events(d.from, d.to), {
        bin, imbalanceRatio: d.ratio, bigTradeUsd: d.bigUsd,
    });
}
function refreshMarks(d: DataRefs, m: ReturnType<typeof createMarksState>): void {
    const s = d.session;
    if (!s) {
        m.marks = [];
        m.rev = -1;
        return;
    }
    const rev = s.rev();
    if (rev === m.rev && d.from === m.from && d.to === m.to)
        return;
    m.rev = rev;
    m.from = d.from;
    m.to = d.to;
    const evs = s.events(d.from, d.to);
    if (evs === lastEvents.list) {
        m.marks = lastEvents.marks;
        return;
    }
    lastEvents.list = evs;
    lastEvents.marks = buildMarks(evs);
    m.marks = lastEvents.marks;
}
const lastEvents: {
    list: ReadonlyArray<OfEvent> | null;
    marks: ReadonlyArray<OfMark>;
} = { list: null, marks: [] };
export default XrayLayer;
