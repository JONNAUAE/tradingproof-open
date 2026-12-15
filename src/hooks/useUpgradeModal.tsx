'use client';
import type { ReactNode } from 'react';
export type UpgradeFeature = 'multi_timeframe' | 'backtest_extended' | 'builder_quota' | 'more_indicators' | 'optimizer' | 'custom_indicator' | 'multi_chart_custom' | 'full_history' | 'device_cap' | 'live_strategy_alert' | 'broker_execution' | 'broker_execution_quant' | 'metatrader_connect' | 'metatrader_connect_quant' | 'metatrader_quant_only' | 'alerts_cap' | 'voice' | 'orderflow_pairs' | 'orderflow_history' | 'orderflow_history_quant' | 'default';
interface UpgradeModalState {
    isOpen: boolean;
    feature: UpgradeFeature;
    openUpgrade: (feature?: UpgradeFeature) => void;
    close: () => void;
}
const CLOSED: UpgradeModalState = Object.freeze({
    isOpen: false,
    feature: 'default' as UpgradeFeature,
    openUpgrade: () => { },
    close: () => { },
});
export function UpgradeModalProvider({ children }: {
    children: ReactNode;
}) {
    return <>{children}</>;
}
export function useUpgradeModal(): UpgradeModalState {
    return CLOSED;
}
