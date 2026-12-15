'use client';
import { useTranslations } from 'next-intl';
import { gammaUnderlyingForSymbol, selectGammaLayerOn, selectGammaPreviewOn, useGammaLayerStore, useGammaPreviewStore } from '@/lib/gamma/gammaStore';
export function GammaSettingsRow({ symbol }: {
    symbol: string;
}) {
    const t = useTranslations('orderflow2');
    const previewOn = useGammaPreviewStore(selectGammaPreviewOn);
    const on = useGammaLayerStore(selectGammaLayerOn);
    const underlying = gammaUnderlyingForSymbol(symbol);
    if (!previewOn || !underlying)
        return null;
    return (<div data-of2-gamma className="-mt-1 mb-3">
      <label className="flex items-center justify-between gap-3 py-1.5 min-h-[36px] text-xs cursor-pointer">
        <span>{t('gamma.layer')}</span>
        <input type="checkbox" role="switch" aria-checked={on} checked={on} onChange={(e) => useGammaLayerStore.getState().setOn(e.currentTarget.checked)} className="h-4 w-4 accent-[var(--nx-accent-blue)]"/>
      </label>
      <p className="text-[10px] leading-snug text-[var(--nx-text-muted)]">{t('gamma.help', { asset: underlying })}</p>
    </div>);
}
export default GammaSettingsRow;
