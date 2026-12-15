'use client';
import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cssVars } from '@/lib/designTokens';
import { ALERTS_INDEX_UNAVAILABLE_KEY } from '@/lib/alertMarket';
export function IndexAlertsUnavailable({ fontSize = 10 }: {
    fontSize?: number;
}) {
    const t = useTranslations('common');
    return (<p role="note" data-nx-index-alerts-unavailable="" className="flex items-start gap-1.5 leading-snug" style={{ fontSize, color: cssVars.textSec, margin: 0 }}>
      <Info size={fontSize + 1} aria-hidden style={{ flexShrink: 0, marginTop: 1, color: cssVars.amber }}/>
      <span>{t(ALERTS_INDEX_UNAVAILABLE_KEY)}</span>
    </p>);
}
export default IndexAlertsUnavailable;
