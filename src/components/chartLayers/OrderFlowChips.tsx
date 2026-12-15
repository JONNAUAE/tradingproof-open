'use client';
import React, { useState } from 'react';
import { Settings2 } from 'lucide-react';
import { hasOrderFlow } from '@tp/types';
import { cssVars, glass, motion } from '@/lib/designTokens';
import { useChartStore } from '@/stores/chartStore';
import type { OrderFlowState } from '@/stores/orderFlowStore';
import { useN3Capability } from '@/stores/n3CapabilitiesStore';
import { isPlaceableChartLayer } from '@/lib/paneLayout';
import { placementDragSourceProps } from '@/components/chartLayers/PlacementDragLayer';
export interface OrderFlowChipDef {
    id: string;
    z: number;
    Chip: React.FC;
    enabledSelector?: (st: OrderFlowState, chart: OrderFlowChipChart) => boolean;
    visibleSelector?: (st: OrderFlowState, chart: OrderFlowChipChart) => boolean;
    Settings?: React.ComponentType;
}
export interface OrderFlowChipChart {
    symbol: string;
    timeframe: string;
    chartType: string;
}
export function countShownOrderFlowChips(st: OrderFlowState, chart: OrderFlowChipChart): number {
    let n = 0;
    for (const def of ORDER_FLOW_CHIPS) {
        if (!def.enabledSelector) {
            n++;
            continue;
        }
        try {
            if (def.enabledSelector(st, chart))
                n++;
        }
        catch { }
    }
    return n;
}
export function countVisibleOrderFlowChips(st: OrderFlowState, chart: OrderFlowChipChart): number {
    let n = 0;
    for (const def of ORDER_FLOW_CHIPS) {
        const sel = def.visibleSelector ?? def.enabledSelector;
        if (!sel) {
            n++;
            continue;
        }
        try {
            if (sel(st, chart))
                n++;
        }
        catch { }
    }
    return n;
}
export const ORDER_FLOW_CHIPS: OrderFlowChipDef[] = [];
export function registerOrderFlowChip(def: OrderFlowChipDef): void {
    if (ORDER_FLOW_CHIPS.some((d) => d.id === def.id))
        return;
    ORDER_FLOW_CHIPS.push(def);
}
export function orderedOrderFlowChips(): OrderFlowChipDef[] {
    return [...ORDER_FLOW_CHIPS].sort((a, b) => (a.z - b.z) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
export interface OrderFlowChipProps {
    color: string;
    label: string;
    summary?: string;
    onSettings?: () => void;
    settingsLabel?: string;
}
export const OrderFlowChip: React.FC<OrderFlowChipProps> = ({ color, label, summary, onSettings, settingsLabel, }) => {
    const [hov, setHov] = useState(false);
    return (<div onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '1px 5px', borderRadius: 5,
            background: hov ? glass.bg : 'transparent',
            fontSize: 10, lineHeight: '15px',
            fontFamily: 'var(--font-mono, monospace)',
            color: cssVars.textSec,
            pointerEvents: 'auto',
            transition: `background ${motion.durFast} ${motion.easeOut}`,
        }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }}/>
      <span>{label}</span>
      {summary ? <span style={{ color: cssVars.textMuted }}>{summary}</span> : null}
      {onSettings && hov ? (<button type="button" onClick={onSettings} title={settingsLabel} aria-label={settingsLabel} style={{ display: 'flex', padding: 1, border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
          <Settings2 size={10}/>
        </button>) : null}
    </div>);
};
export interface OrderFlowChipsProps {
    symbol?: string;
}
const OrderFlowChipsForMarket: React.FC<OrderFlowChipsProps> = ({ symbol }) => {
    const activeSymbol = useChartStore((s) => s.symbol);
    const paneLayoutOn = useN3Capability('paneLayout');
    if (!hasOrderFlow(symbol ?? activeSymbol))
        return null;
    return (<>
      {orderedOrderFlowChips().map((def) => (paneLayoutOn && isPlaceableChartLayer(def.id)
            ? <span key={def.id} {...placementDragSourceProps(def.id, true)} style={{ display: 'contents' }}><def.Chip /></span>
            : <def.Chip key={def.id}/>))}
    </>);
};
export const OrderFlowChips: React.FC<OrderFlowChipsProps> = ({ symbol } = {}) => {
    if (ORDER_FLOW_CHIPS.length === 0)
        return null;
    return <OrderFlowChipsForMarket symbol={symbol}/>;
};
export default OrderFlowChips;
