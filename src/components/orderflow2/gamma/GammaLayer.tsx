'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useChartStore } from '@/stores/chartStore';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { useChartLayer } from '@/lib/chartLayers/useChartLayer';
import { invalidateChartLayers } from '@/lib/chartLayers/registry';
import { layerZ } from '@/lib/chartLayers/zIndex';
import { ofLocaleOf } from '@/lib/orderflow2/render/format';
import { gammaUnderlyingForSymbol, selectGammaLayerOn, selectGammaPreviewOn, useGammaLayerStore, useGammaPreviewStore } from '@/lib/gamma/gammaStore';
import { fetchGamma, GAMMA_REFRESH_MS } from '@/lib/gamma/gammaClient';
import { paintGamma, type GammaData, type GammaTexts } from '@/lib/gamma/paint';
import { isOfTapeOnlySymbol } from '@/lib/orderflow2/cgTape';
export function GammaLayer() {
    const symbol = useChartStore((s) => String(s.symbol ?? '').toUpperCase());
    const previewOn = useGammaPreviewStore(selectGammaPreviewOn);
    const layerOn = useGammaLayerStore(selectGammaLayerOn);
    const active = useOrderFlow2Store((s) => s.active[symbol] === true);
    const underlying = gammaUnderlyingForSymbol(symbol);
    const on = previewOn && layerOn && active && underlying !== null;
    const t = useTranslations('orderflow2');
    const locale = ofLocaleOf(useLocale());
    const dataRef = useRef<GammaData | null>(null);
    const onRef = useRef(on);
    onRef.current = on;
    const localeRef = useRef(locale);
    localeRef.current = locale;
    const tc = useTranslations('common');
    const inFooter = isOfTapeOnlySymbol(symbol) && tc.has('markets.attributionGamma');
    const baseTexts = useMemo(() => ({
        title: t('gamma.title'), callWall: t('gamma.callWall'), putWall: t('gamma.putWall'), flip: t('gamma.flip'),
        attribution: inFooter ? '' : t('gamma.attribution'),
    }), [t, inFooter]);
    const textsRef = useRef<GammaTexts>({ ...baseTexts, stale: '' });
    const staleText = (d: GammaData | null): string => d && d.stale ? t('gamma.stale', { min: Math.max(1, Math.round((Date.now() - d.asOf) / 60000)) }) : '';
    textsRef.current = { ...baseTexts, stale: staleText(dataRef.current) };
    useEffect(() => {
        dataRef.current = null;
        invalidateChartLayers();
        if (!on || !underlying)
            return;
        let alive = true;
        const load = async () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden')
                return;
            const d = await fetchGamma(underlying);
            if (!alive)
                return;
            if (d && d.underlying === underlying) {
                dataRef.current = d;
                textsRef.current = { ...textsRef.current, stale: staleText(d) };
                invalidateChartLayers();
            }
        };
        void load();
        const h = setInterval(() => { void load(); }, GAMMA_REFRESH_MS);
        return () => { alive = false; clearInterval(h); };
    }, [on, underlying]);
    useEffect(() => { invalidateChartLayers(); }, [baseTexts, locale]);
    useChartLayer(() => ({
        id: 'of2_gamma',
        slot: 'over',
        z: layerZ('over', 'of2_gamma'),
        clip: 'full',
        isActive: () => onRef.current && dataRef.current !== null,
        paint: (ctx, lc) => {
            const d = dataRef.current;
            if (!d)
                return;
            const L = lc.frame.layout;
            paintGamma(ctx, {
                W: L.W, chartW: L.chartW, mainH: L.mainH, stripW: L.rightStrip?.w ?? 0,
                minP: lc.frame.minP, maxP: lc.frame.maxP, pToY: lc.scales.pToY,
            }, d, textsRef.current, lc.palette, localeRef.current);
        },
    }), []);
    return null;
}
export default GammaLayer;
