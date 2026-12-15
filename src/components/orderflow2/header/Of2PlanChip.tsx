'use client';
import { useTranslations } from 'next-intl';
import type { UpgradeFeature } from '@/hooks/useUpgradeModal';
import { of2TierOf } from '@/lib/orderflow2/plan';
export function Of2PlanChip({ tier, onUpgrade, compact = false }: {
    tier: unknown;
    onUpgrade: (feature: UpgradeFeature) => void;
    compact?: boolean;
}) {
    const t = useTranslations('orderflow2');
    const plan = of2TierOf(tier);
    if (plan === 'quant')
        return null;
    const free = plan === 'free';
    return (<button type="button" data-of2-plan-chip={plan} onClick={() => onUpgrade(free ? 'orderflow_history' : 'orderflow_history_quant')} title={free ? t('plan.liveOnlyHelp') : t('plan.sevenDaysHelp')} style={compact ? { pointerEvents: 'auto' } : undefined} className={`${compact ? "relative h-5 px-1.5 after:absolute after:-inset-y-3 after:inset-x-0 after:content-['']" : 'px-2 py-1 min-h-[28px] text-[11px]'} flex items-center gap-1 rounded font-semibold bg-[var(--nx-glass-bg)] hover:bg-[var(--nx-glass-bg-strong)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] transition-colors whitespace-nowrap`}>
      <span>{free ? t('plan.liveOnly') : t('plan.sevenDays')}</span>
      <span className="text-[var(--nx-accent-blue)]">{free ? t('plan.historyWithPro') : t('plan.thirtyWithQuant')}</span>
    </button>);
}
export default Of2PlanChip;
